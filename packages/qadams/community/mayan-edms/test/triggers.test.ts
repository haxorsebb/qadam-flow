import { httpClient } from '@aiqadam/qadams-common';
import {
  AppConnectionType,
  Store,
  TriggerStrategy,
  createMockActionContext,
  tryCatch,
} from '@aiqadam/qadams-framework';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mayanEdms } from '../src';
import { MayanError } from '../src/lib/common/client';
import { mayanProps } from '../src/lib/common/props';
import { triggers } from '../src/lib/triggers';

function polling(name: string) {
  const found = triggers.find((t) => t.name === name);
  if (found?.type !== TriggerStrategy.POLLING) throw new Error('Missing Mayan polling trigger ' + name);
  return found;
}

const newDocument = polling('new_document');
const metadataOrTagChanged = polling('metadata_or_tag_changed');
const newFile = polling('new_file');
const workflowTransition = polling('workflow_transition');
const mayanEvent = polling('mayan_event');
const baseUrl = 'https://archive.example.org/dms';
const timestamp = '2026-04-04T13:00:00Z';

function context(propsValue: Record<string, unknown> = {}) {
  const values = new Map<string, string>();
  const store: Store = {
    async get<T>(key: string): Promise<T | null> {
      return JSON.parse(values.get(key) ?? 'null');
    },
    async put(key, value) {
      values.set(key, JSON.stringify(value));
      return value;
    },
    async delete(key) {
      values.delete(key);
    },
    async putIfAbsent(key, value) {
      const stored = !values.has(key);
      if (stored) values.set(key, JSON.stringify(value));
      return { stored, value };
    },
  };
  return {
    ...createMockActionContext({ propsValue: {} }),
    auth: { type: AppConnectionType.CUSTOM_AUTH as const, props: { baseUrl, token: 'fictional-key' } },
    propsValue,
    store,
    authMetadata: undefined,
    setSchedule: vi.fn(),
  };
}

function event(
  id: number,
  type = 'documents.document_create',
  target = 'documents.document',
  targetId = 42
) {
  const [app_label, model] = target.split('.');
  return {
    id,
    timestamp,
    verb: { id: type },
    target_content_type: { app_label, model },
    target_object_id: String(targetId),
    actor: { email: 'private@example.org' },
    target: { label: 'private' },
  };
}

function pages(ids: number[], more = false) {
  return ok({ results: ids.map((n) => event(n)), next: more ? 'https://other.invalid/page' : null });
}

function ok(body: object) {
  return { status: 200, body };
}

afterEach(() => vi.restoreAllMocks());

describe('Mayan event feeds', () => {
  it('exposes five polling triggers with stable samples', () => {
    expect(triggers).toHaveLength(5);
    for (const trigger of triggers) {
      expect(trigger.type).toBe(TriggerStrategy.POLLING);
      expect(mayanEdms.getTrigger(trigger.name)).toBe(trigger);
      expect(trigger.sampleData).toMatchObject({ event_id: 3187, document_id: 42 });
    }
  });

  it('starts at the latest event, skips duplicates across pages and resumes after restart', async () => {
    const ctx = context();
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([5]))
      .mockResolvedValueOnce(pages([9, 8], true))
      .mockResolvedValueOnce(pages([8, 6, 5]))
      .mockResolvedValueOnce(ok({ id: 42 }))
      .mockResolvedValueOnce(pages([9, 8, 7, 6, 5]))
      .mockResolvedValueOnce(ok({ id: 42 }))
      .mockResolvedValueOnce(pages([9, 8, 7, 6, 5]));
    await newDocument.onEnable(ctx);
    const first = await newDocument.run(ctx);
    expect(first).toEqual(
      [6, 8, 9].map((n) => ({
        event_id: n,
        event_type: 'documents.document_create',
        timestamp,
        document_id: 42,
        file_id: null,
        workflow_instance_id: null,
        _dedupe_key: 'mayan:' + n,
      }))
    );
    expect(send.mock.calls[2][0]).toMatchObject({
      url: baseUrl + '/api/v4/events/',
      queryParams: { page: '2', _ordering: '-id' },
    });
    const restarted = { ...context(), store: ctx.store };
    expect(await newDocument.run(restarted)).toMatchObject([{ event_id: 7 }]);
    expect(await newDocument.run(restarted)).toEqual([]);
    await newDocument.onDisable(ctx);
    await expect(newDocument.run(ctx)).rejects.toThrow('Missing Mayan event checkpoint');
  });

  it('keeps test samples out of the checkpoint and handles overlapping polls after an empty start', async () => {
    const ctx = context();
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([]))
      .mockResolvedValueOnce(pages([1]))
      .mockResolvedValueOnce(ok({ id: 42 }))
      .mockResolvedValueOnce(pages([1]))
      .mockResolvedValueOnce(ok({ id: 42 }));
    await newDocument.onEnable(ctx);
    expect(await newDocument.test(ctx)).toMatchObject([{ event_id: 1 }]);
    const both = await Promise.all([newDocument.run(ctx), newDocument.run(ctx)]);
    expect(both.flat()).toMatchObject([{ event_id: 1 }]);
  });

  it('does not drop a checkpointed batch if lease cleanup fails', async () => {
    const ctx = context();
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([1]))
      .mockResolvedValueOnce(pages([2, 1]))
      .mockResolvedValueOnce(ok({ id: 42 }));
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(ctx.store, 'delete').mockRejectedValueOnce(new Error('private details'));
    await newDocument.onEnable(ctx);
    expect(await newDocument.run(ctx)).toMatchObject([{ event_id: 2 }]);
    expect(warn).toHaveBeenCalledWith(
      'Mayan poll lease could not be released. It expires automatically.'
    );
  });

  it('stops work before a late poll can update a successor’s checkpoint', async () => {
    const ctx = context();
    const clock = vi.spyOn(Date, 'now').mockReturnValue(1000);
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([1]))
      .mockImplementationOnce(async () => {
        clock.mockReturnValue(200000);
        return pages([2, 1]);
      });
    const put = vi.spyOn(ctx.store, 'put');
    const release = vi.spyOn(ctx.store, 'delete');
    await newDocument.onEnable(ctx);
    await expect(newDocument.run(ctx)).rejects.toThrow('exceeded two minutes');
    expect(put).toHaveBeenCalledTimes(1);
    expect(release).not.toHaveBeenCalled();
  });

  it('drains matching bursts over multiple runs in ID order', async () => {
    const ids = Array.from({ length: 53 }, (_, i) => 53 - i);
    const ctx = context();
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([1]))
      .mockResolvedValueOnce(pages(ids.slice(0, 50), true))
      .mockResolvedValueOnce(pages(ids.slice(50)))
      .mockResolvedValueOnce(ok({ id: 42 }))
      .mockResolvedValueOnce(pages(ids.slice(0, 50)))
      .mockResolvedValueOnce(ok({ id: 42 }));
    await newDocument.onEnable(ctx);
    expect(await newDocument.run(ctx)).toHaveLength(50);
    expect(await newDocument.run(ctx)).toMatchObject([{ event_id: 52 }, { event_id: 53 }]);
  });

  it('surfaces retention gaps, malformed ordering and limits without advancing', async () => {
    const ctx = context();
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([8]))
      .mockResolvedValueOnce(pages([12, 9]))
      .mockResolvedValueOnce(pages([8, 9]))
      .mockResolvedValue(pages([9], true));
    await newDocument.onEnable(ctx);
    await expect(newDocument.run(ctx)).rejects.toThrow('history no longer contains');
    await expect(newDocument.run(ctx)).rejects.toThrow('ordering');
    await expect(newDocument.run(ctx)).rejects.toThrow('20 pages');
    send.mockResolvedValueOnce(pages([9, 8])).mockResolvedValueOnce(ok({ id: 42 }));
    expect(await newDocument.run(ctx)).toMatchObject([{ event_id: 9 }]);
  });

  it('drops inaccessible targets, refuses an invalid token and retries without losing the batch', async () => {
    const ctx = context();
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(pages([3]))
      .mockResolvedValueOnce(pages([4, 3]))
      .mockResolvedValueOnce({ status: 401, body: {} })
      .mockResolvedValueOnce(
        ok({
          results: [
            event(6, undefined, undefined, 44),
            event(5, undefined, undefined, 43),
            event(4),
            event(3),
          ],
          next: null,
        })
      )
      .mockResolvedValueOnce({ status: 404, body: {} })
      .mockResolvedValueOnce({ status: 403, body: {} })
      .mockResolvedValueOnce(ok({ id: 44 }));
    await newDocument.onEnable(ctx);
    await expect(newDocument.run(ctx)).rejects.toMatchObject({ status: 401 });
    expect(await newDocument.run(ctx)).toMatchObject([{ event_id: 6, document_id: 44 }]);
  });

  it.each([
    {
      trigger: newFile,
      verb: 'documents.document_file_created',
      model: 'documents.documentfile',
      path: 'files',
      field: 'file_id',
    },
    {
      trigger: workflowTransition,
      verb: 'document_states.workflow_instance_transitioned',
      model: 'document_states.workflowinstance',
      path: 'workflow_instances',
      field: 'workflow_instance_id',
    },
  ])(
    'checks scoped $path against the selected parent and suppresses inaccessible children',
    async ({ trigger, verb, model, path, field }) => {
      const ctx = context({ documentId: '42' });
      const send = vi
        .spyOn(httpClient, 'sendRequest')
        .mockResolvedValueOnce(ok({ id: 42 }))
        .mockResolvedValueOnce(
          ok({ results: [event(3, verb, model, 5), event(2, verb, model, 4)], next: null })
        )
        .mockResolvedValueOnce(ok({ id: 5 }))
        .mockResolvedValueOnce({ status: 403, body: {} });
      expect(await trigger.test(ctx)).toMatchObject([{ event_id: 3, document_id: 42, [field]: 5 }]);
      expect(send.mock.calls[1][0].url).toBe(baseUrl + '/api/v4/objects/documents/document/42/events/');
      expect(send.mock.calls[2][0].url).toBe(baseUrl + '/api/v4/documents/42/' + path + '/5/');
    }
  );

  it('requires an explicit global feed and never falls back when document access is revoked', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ status: 403, body: {} });
    await expect(metadataOrTagChanged.onEnable(context({ documentId: 42 }))).rejects.toMatchObject({
      status: 403,
    });
    expect(send).toHaveBeenCalledTimes(1);
    expect(() => metadataOrTagChanged.onEnable(context())).toThrow('numeric Mayan ID');
    expect(() =>
      mayanEvent.onEnable(context({ allDocuments: true, documentId: 42, eventType: 'tags.attach' }))
    ).toThrow('clear Document');
    expect(() =>
      mayanEvent.onEnable(context({ allDocuments: true, eventType: 'documents.document_file_created' }))
    ).toThrow('one document');
  });

  it('filters using stable event type IDs instead of localized labels', async () => {
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce(
        ok({
          results: [event(6, 'metadata.document_metadata_added'), event(5, 'tags.attach'), event(4)],
          next: null,
        })
      )
      .mockResolvedValueOnce(ok({ id: 42 }))
      .mockResolvedValueOnce(ok({ results: [event(5, 'tags.attach'), event(4)], next: null }))
      .mockResolvedValueOnce(ok({ id: 42 }));
    expect(await metadataOrTagChanged.test(context({ allDocuments: true }))).toHaveLength(2);
    expect(
      await mayanEvent.test(context({ allDocuments: true, eventType: 'tags.attach' }))
    ).toMatchObject([{ event_id: 5 }]);
  });
});

// This mutates one preconfigured disposable document. Never infer consent from
// connection variables, which are also used by the read-only tests.
it.runIf(process.env['MAYAN_TRIGGER_FIXTURES'] === '1')(
  'stock Mayan: scoped tag event → transition → workflow event',
  async () => {
    const documentId = mayanProps.id(process.env['MAYAN_DOCUMENT_ID']);
    const otherDocumentId = mayanProps.id(process.env['MAYAN_OTHER_DOCUMENT_ID']);
    const tag = mayanProps.id(process.env['MAYAN_TAG_ID']);
    const workflowTemplateId = mayanProps.id(process.env['MAYAN_WORKFLOW_TEMPLATE_ID']);
    const transitionId = mayanProps.id(process.env['MAYAN_TRANSITION_ID']);
    const baseUrl = process.env['MAYAN_URL'];
    const token = process.env['MAYAN_TOKEN'];
    const restrictedToken = process.env['MAYAN_RESTRICTED_TOKEN'];
    if (
      !baseUrl ||
      !token ||
      !restrictedToken ||
      token === restrictedToken ||
      documentId === otherDocumentId
    ) {
      throw new Error(
        'Provide the Mayan test URL, two separate tokens and documents with disjoint permissions.'
      );
    }
    const admin = {
      ...context({ documentId }),
      auth: { type: AppConnectionType.CUSTOM_AUTH as const, props: { baseUrl, token } },
    };
    const reader = {
      ...context({ documentId }),
      auth: { ...admin.auth, props: { baseUrl, token: restrictedToken } },
    };
    async function run(name: string, values: Record<string, unknown> = {}) {
      const operation = mayanEdms.getAction(name);
      if (!operation) throw new Error('Missing Mayan action ' + name);
      return operation.run({ ...admin, propsValue: { documentId, ...values } });
    }
    await expect(newDocument.test({ ...reader, propsValue: {} })).rejects.toMatchObject({ status: 403 });
    const { error } = await tryCatch(() =>
      newFile.test({ ...reader, propsValue: { documentId: otherDocumentId } })
    );
    expect(error).toBeInstanceOf(MayanError);
    expect([403, 404]).toContain(error instanceof MayanError && error.status);
    expect(await newFile.test(reader)).toContainEqual(
      expect.objectContaining({ document_id: documentId, file_id: expect.any(Number) })
    );
    await run('launch_workflow', { workflow_template_id: workflowTemplateId });
    const result = await run('list_workflow_instances');
    if (!mayanProps.record(result) || !Array.isArray(result['results']))
      throw new Error('Expected a page of workflow instances.');
    const instance = result['results'].filter(mayanProps.record).find((row) => {
      const template = row['workflow_template'];
      return mayanProps.record(template) && template['id'] === workflowTemplateId;
    });
    const workflowInstanceId = mayanProps.id(instance?.['id']);
    expect(await run('list_transitions', { workflowInstanceId })).toMatchObject({
      results: expect.arrayContaining([expect.objectContaining({ id: transitionId })]),
    });
    await workflowTransition.onEnable(admin);
    await metadataOrTagChanged.onEnable(reader);
    await run('attach_tag', { tag });
    const tagged = await awaitEvent(() => metadataOrTagChanged.run(reader));
    expect(tagged).toMatchObject({ event_type: 'tags.attach', document_id: documentId });
    await run('transition_workflow', {
      documentId: tagged['document_id'],
      workflowInstanceId,
      transition_id: transitionId,
      comment: 'Mayan connector acceptance',
      extra_data: {},
    });
    const transitioned = await awaitEvent(() => workflowTransition.run(admin));
    expect(transitioned).toMatchObject({
      document_id: documentId,
      workflow_instance_id: workflowInstanceId,
    });
    expect(await workflowTransition.run(admin)).toEqual([]);
    expect(await metadataOrTagChanged.run(reader)).toEqual([]);
  },
  90000
);

async function awaitEvent(poll: () => Promise<unknown[]>) {
  for (let attempt = 0; attempt < 30; attempt++) {
    const rows = await poll();
    if (rows.length === 1 && mayanProps.record(rows[0])) return rows[0];
    if (rows.length) throw new Error('Expected a single new fixture event.');
    await new Promise((resolve) => setTimeout(resolve, 750));
  }
  throw new Error('Mayan did not publish the expected event within 30 polls.');
}
