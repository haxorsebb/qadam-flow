// Run from the package directory against dedicated, disposable test instances.
// See qualify.md. Never print HTTP bodies, tokens, signed URLs or flow exports.
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';

const env = process.env;
const run = randomBytes(6).toString('hex');
const name = '@aiqadam/qadam-mayan-edms';
const enabled = [];
let stage = 'configuration';

class Failure extends Error {}

function check(ok, reason) {
  if (!ok) throw new Failure(reason);
}

function required(key) {
  check(env[key]?.trim(), 'Missing ' + key);
  return env[key].trim();
}

function number(key, fallback = 1) {
  const value = Number(env[key] ?? fallback);
  check(Number.isSafeInteger(value) && value > 0, 'Invalid ' + key);
  return value;
}

function origin(key) {
  const url = new URL(required(key));
  const loopback =
    key === 'QADAM_URL' && url.protocol === 'http:' && ['127.0.0.1', '[::1]'].includes(url.hostname);
  check(
    (url.protocol === 'https:' || loopback) &&
      !url.search &&
      !url.hash &&
      !url.username &&
      !url.password,
    'Unsafe ' + key
  );
  return url.href.replace(/\/$/, '');
}

async function request(url, headers, body) {
  const response = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error',
    signal: AbortSignal.timeout(90000),
  });
  check(response.ok, 'HTTP ' + response.status);
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

function qadam(path, body) {
  return request(
    origin('QADAM_URL') + '/api/v1/' + path,
    { Authorization: 'Bearer ' + required('QADAM_TOKEN') },
    body
  );
}

function mayan(path, body) {
  return request(
    origin('MAYAN_URL') + '/api/v4/' + path,
    { Authorization: 'Token ' + required('MAYAN_TOKEN') },
    body
  );
}

async function until(description, seconds, read) {
  const stop = Date.now() + seconds * 1000;
  do {
    const result = await read();
    if (result) return result;
    await sleep(2000);
  } while (Date.now() < stop);
  throw new Failure('Timed out waiting for ' + description);
}

async function load(kind) {
  const template = JSON.parse(await readFile('examples/mayan-' + kind + '.json', 'utf8'));
  return template.flows[0];
}

async function connect(user, token, version) {
  const externalId = 'mayan-' + run + '-' + user;
  const result = await qadam('app-connections', {
    externalId,
    displayName: externalId,
    projectId: required('QADAM_PROJECT_ID'),
    qadamName: name,
    qadamVersion: version,
    type: 'CUSTOM_AUTH',
    value: { type: 'CUSTOM_AUTH', props: { baseUrl: origin('MAYAN_URL'), token } },
  });
  check(
    result.status === 'ACTIVE' && !JSON.stringify(result).includes(token),
    'Connection inactive or secret returned'
  );
  return "{{connections['" + externalId + "']}}";
}

async function publish(template, connection) {
  const { trigger, schemaVersion } = template;
  const secret = randomBytes(32).toString('hex');
  if (trigger.settings.triggerName === 'catch_webhook') {
    check(trigger.settings.input.authType === 'hmac', 'Expected a signed webhook');
    trigger.settings.input.authFields.hmacSecret = secret;
  }
  for (let step = trigger; step; step = step.nextAction) {
    if (step.settings.qadamName === name) step.settings.input.auth = connection;
    step.valid = true;
  }
  const displayName = template.displayName + ' ' + run;
  const flow = await qadam('flows', { projectId: required('QADAM_PROJECT_ID'), displayName });
  const path = 'flows/' + flow.id;
  const change = (type, payload) => qadam(path, { type, request: payload });
  const imported = await change('IMPORT_FLOW', { displayName, schemaVersion, notes: [], trigger });
  check(imported.version.valid, 'Invalid imported version');
  await change('LOCK_AND_PUBLISH', {});
  enabled.push(() => change('CHANGE_STATUS', { status: 'DISABLED' }));
  await change('CHANGE_STATUS', { status: 'ENABLED' });
  await until('flow activation', 30, async () => (await qadam(path)).status === 'ENABLED');
  return {
    id: flow.id,
    async signed(payload) {
      const signature = createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
      return request(
        origin('QADAM_URL') + '/api/v1/webhooks/' + flow.id + '/sync',
        { 'x-signature': signature },
        payload
      );
    },
  };
}

async function persisted(flow, timeout = 30) {
  const query = new URLSearchParams({ projectId: required('QADAM_PROJECT_ID'), flowId: flow.id });
  const result = await until('a persisted production run', timeout, async () => {
    const { data } = await qadam('flow-runs?' + query);
    const runs = data.filter((row) => row.flowId === flow.id);
    check(runs.length <= 1, 'Multiple runs for a single input');
    return runs[0]?.finishTime ? runs[0] : null;
  });
  check(
    result.status === 'SUCCEEDED' && result.environment === 'PRODUCTION',
    'Published flow did not succeed'
  );
}

async function startEvent(connection, documentId, tag) {
  const prefix = 'documents/' + documentId + '/';
  const instances = prefix + 'workflow_instances/';
  check(
    (await mayan(instances)).count === 0 && (await mayan(prefix + 'tags/')).count === 0,
    'Use a fresh event document with no workflow instances or tags'
  );
  await mayan(instances + 'launch/', { workflow_template_id: number('MAYAN_TEMPLATE_ID') });
  const instance = (await mayan(instances)).results[0];
  check(instance?.id, 'Workflow launch did not create an instance');
  const log = instances + instance.id + '/log_entries/';
  const transitionId = number('MAYAN_TRANSITION_ID');
  const comment = 'Test ' + run;
  const event = await load('event');
  event.trigger.settings.input.documentId = documentId;
  Object.assign(event.trigger.nextAction.settings.input, {
    workflowInstanceId: instance.id,
    transition_id: transitionId,
    comment,
  });
  const flow = await publish(event, connection);
  await mayan(prefix + 'tags/attach/', { tag });
  return async () => {
    await persisted(flow, number('MAYAN_POLL_TIMEOUT', 390));
    const entries = (await mayan(log)).results;
    check(
      entries.filter((e) => e.comment === comment && e.transition?.id === transitionId).length === 1,
      'Expected one matching Mayan workflow transition'
    );
  };
}

async function main() {
  check(env.QADAM_DISPOSABLE === 'YES', 'Set QADAM_DISPOSABLE=YES only for isolated fixtures');
  check(env.NODE_TLS_REJECT_UNAUTHORIZED !== '0', 'Certificate verification is required');
  origin('MAYAN_URL');
  origin('QADAM_URL');
  const pdfPath = required('MAYAN_TEST_PDF');
  check((await stat(pdfPath)).size < 1024 * 1024, 'Use a small PDF under 1 MiB');
  const pdf = await readFile(pdfPath);
  check(pdf.subarray(0, 5).toString() === '%PDF-', 'Expected a PDF fixture');
  const tag = number('MAYAN_TAG_ID');
  const eventDoc = number('MAYAN_EVENT_DOCUMENT_ID');
  const accounts = [
    ['Alice', required('MAYAN_ALICE_TOKEN'), eventDoc],
    ['Bob', required('MAYAN_BOB_TOKEN'), number('MAYAN_SECOND_DOCUMENT_ID', 2)],
  ];
  check(eventDoc !== accounts[1][2], 'Use distinct documents');
  stage = 'Qadam discovery';
  const pkg = JSON.parse(await readFile('package.json', 'utf8'));
  const detail = await qadam('qadams/' + name + '?version=' + encodeURIComponent(pkg.version));
  check(
    detail.version === pkg.version && detail.actions.list_documents && detail.triggers.mayan_event,
    'Check the bundled connector version'
  );
  console.log(
    'Discovery PASS',
    pkg.version,
    Object.keys(detail.actions).length,
    'actions,',
    Object.keys(detail.triggers).length,
    'triggers'
  );
  stage = 'Mayan connection validation';
  const connection = await connect('owner', required('MAYAN_TOKEN'), pkg.version);
  stage = 'event setup';
  const verifyEvent = await startEvent(connection, eventDoc, tag);
  for (const [user, token, expected] of accounts) {
    stage = user + ' list and permissions';
    const restricted = await connect(user, token, pkg.version);
    const flow = await publish(await load('list'), restricted);
    const listing = await flow.signed({ test: run });
    check(
      listing?.count === 1 && listing.results.length === 1 && listing.results[0].id === expected,
      'Unexpected visible documents'
    );
    await persisted(flow);
    console.log(stage, 'PASS');
  }
  stage = 'intake';
  const template = await load('intake');
  const upload = template.trigger.nextAction;
  const classify = upload.nextAction.nextAction;
  Object.assign(upload.settings.input, {
    sourceId: number('MAYAN_SOURCE_ID'),
    documentTypeId: number('MAYAN_TYPE_ID'),
    label: 'qadam' + run + '.pdf',
  });
  classify.settings.input.tag = tag;
  classify.nextAction.settings.input.q = 'qadam' + run;
  const intake = await publish(template, connection);
  const result = await intake.signed({ file: 'data:application/pdf;base64,' + pdf.toString('base64') });
  check(
    result?.status === 'ready' &&
      Number.isSafeInteger(result.id) &&
      result.size === pdf.length &&
      result.sha256 === createHash('sha256').update(pdf).digest('hex'),
    'Expected a ready document and matching original bytes'
  );
  await persisted(intake);
  const tags = await mayan('documents/' + result.id + '/tags/');
  check(
    tags.results.some((item) => item.id === tag),
    'Tag was not applied'
  );
  check(Number.isSafeInteger(result.searchCount), 'Missing search response');
  await until('the new document in the search index', 60, async () =>
    (await mayan('search/documents.documentsearchresult/?q=qadam' + run)).results.some(
      (row) => row.id === result.id
    )
  );
  console.log('Upload, readiness, tag, search, download and SHA-256 PASS');
  stage = 'event poll';
  await verifyEvent();
  console.log('Scoped event and workflow transition PASS');
}

try {
  await main();
} catch (error) {
  console.error(
    stage,
    'FAILED',
    error instanceof Failure
      ? error.message
      : 'Transport, TLS, input or response error. Inspect the disposable instances.'
  );
  process.exitCode = 1;
} finally {
  for (const disable of enabled.reverse()) {
    try {
      await disable();
    } catch {
      console.error('Could not disable a test flow. Dispose of the test project.');
      process.exitCode = 1;
    }
  }
}
