import { DEDUPE_KEY_PROPERTY, Store, StoreScope, tryCatch } from '@aiqadam/qadams-framework';
import { Credentials, MayanError, mayanClient } from '../common/client';
import { mayanProps } from '../common/props';

const PAGE_SIZE = 50;
const PAGE_LIMIT = 20;
const WINDOW = 32;
const MAX_BATCH = 50;
const LEASE_SECONDS = 180;

export const feed = { enable, poll, preview };

async function enable({ auth, store, key, documentId }: Settings) {
  if (documentId) await checkDocument({ auth, documentId });
  const { results } = await page({ auth, documentId, number: 1, size: 1 });
  await store.put<Cursor>(key, { floor: results[0]?.id ?? 0, recent: [] });
}

async function preview(settings: Settings) {
  const { auth, documentId, eventTypes } = settings;
  if (documentId) await checkDocument({ auth, documentId });
  const { results } = await page({ auth, documentId, number: 1 });
  const sample = results.filter((e) => eventTypes.includes(e.verb.id)).slice(0, 5);
  return visible({ settings, events: sample });
}

async function poll(settings: Settings) {
  const { store, key } = settings;
  const lock = key + ':lease';
  const started = Date.now();
  const lease = await store.putIfAbsent(lock, started, StoreScope.FLOW, { ttlSeconds: LEASE_SECONDS });
  if (!lease.stored) return [];

  try {
    const cursor = await store.get<Cursor>(key);
    if (!cursor)
      throw new Error('Missing Mayan event checkpoint. Disable and enable the flow to start from now.');
    const { auth, documentId, eventTypes } = settings;
    if (documentId) await checkDocument({ auth, documentId });
    const budget = () => {
      if (Date.now() - started > (LEASE_SECONDS - 60) * 1000) {
        throw new Error('Mayan event poll exceeded two minutes. The checkpoint has not moved.');
      }
    };
    const incoming = await changes({ settings, cursor, budget });
    const matched = incoming.filter((e) => eventTypes.includes(e.verb.id));
    const batch = matched.slice(0, MAX_BATCH);
    const output = await visible({ settings, events: batch, budget });
    // Do not advance past an unprocessed match when draining a burst.
    const stop = matched[MAX_BATCH]?.id ?? Infinity;
    const processed = incoming.filter((e) => e.id < stop).map((e) => e.id);
    budget();
    if (processed.length) {
      // Re-read a small overlap. Event IDs may be allocated before a concurrent
      // transaction with a higher ID commits, and page boundaries can shift.
      const ids = [...cursor.recent, ...processed].sort((a, b) => b - a);
      await store.put<Cursor>(key, {
        floor: ids[WINDOW] ?? cursor.floor,
        recent: ids.slice(0, WINDOW),
      });
    }
    return output.map((row) => ({ ...row, [DEDUPE_KEY_PROPERTY]: 'mayan:' + row.event_id }));
  } finally {
    // A worker killed during a poll leaves only an expiring lease. Never delete
    // a successor's lease if this worker stalled close to the expiry boundary.
    if (Date.now() - started < (LEASE_SECONDS - 30) * 1000) {
      // A cleanup error must not suppress a batch already checkpointed.
      const { error } = await tryCatch(() => store.delete(lock));
      if (error) console.warn('Mayan poll lease could not be released. It expires automatically.');
    }
  }
}

async function changes({
  settings,
  cursor,
  budget,
}: {
  settings: Settings;
  cursor: Cursor;
  budget: () => void;
}) {
  const { auth, documentId } = settings;
  const head = cursor.recent[0] ?? cursor.floor;
  const rows = new Map<number, EventRow>();
  const known = new Set(cursor.recent);
  for (let number = 1; number <= PAGE_LIMIT; number++) {
    budget();
    const { results, next } = await page({ auth, documentId, number });
    for (const row of results) rows.set(row.id, row);
    if (!next || results.some((e) => e.id <= cursor.floor)) {
      if (head && !rows.has(head)) {
        throw new Error(
          'Mayan event history no longer contains the checkpoint. Reconcile missed events before re-enabling the flow.'
        );
      }
      return [...rows.values()]
        .filter((e) => e.id > cursor.floor && !known.has(e.id))
        .sort((a, b) => a.id - b.id);
    }
  }
  throw new Error(
    'Mayan event history exceeds 20 pages per poll. Reconcile the backlog and narrow the event scope before re-enabling the flow.'
  );
}

async function page({
  auth,
  documentId,
  number,
  size = PAGE_SIZE,
}: Scope & { number: number; size?: number }) {
  const path = documentId ? `objects/documents/document/${documentId}/events/` : 'events/';
  const response = await mayanClient.request<Page>({
    auth,
    path,
    options: {
      query: {
        page: number,
        page_size: size,
        _ordering: '-id',
        _fields_only: 'id,timestamp,verb,target_content_type,target_object_id',
      },
    },
  });
  if (!Array.isArray(response?.results) || !('next' in response)) {
    throw new Error('Mayan did not return a paginated event feed.');
  }
  const results: EventRow[] = [];
  let previous = Infinity;
  for (const row of response.results) {
    if (
      !Number.isSafeInteger(row?.id) ||
      row.id <= 0 ||
      row.id >= previous ||
      typeof row.verb?.id !== 'string' ||
      typeof row.timestamp !== 'string' ||
      !Number.isFinite(Date.parse(row.timestamp))
    ) {
      throw new Error('Unexpected Mayan event format or ordering. Check the API version.');
    }
    previous = row.id;
    // The global feed can ignore _fields_only. Never retain entire document
    // and actor snapshots while scanning for the checkpoint.
    const type = row.target_content_type;
    results.push({
      id: row.id,
      timestamp: row.timestamp,
      verb: { id: row.verb.id },
      target_content_type: type && { app_label: type.app_label, model: type.model },
      target_object_id: row.target_object_id,
    });
  }
  return { results, next: response.next };
}

async function checkDocument({ auth, documentId }: Required<Scope>) {
  const doc = await mayanClient.request<{ id: number }>({ auth, path: `documents/${documentId}/` });
  if (doc.id !== documentId) throw new Error('Mayan returned an unexpected document.');
}

async function visible({
  settings,
  events,
  budget,
}: {
  settings: Settings;
  events: EventRow[];
  budget?: () => void;
}) {
  const { auth, documentId } = settings;
  const permitted = new Map<string, boolean>();
  async function canRead({ path, expected }: { path: string; expected: number }) {
    if (!permitted.has(path)) {
      budget?.();
      const { data, error } = await tryCatch(() => mayanClient.request<{ id: number }>({ auth, path }));
      if (error) {
        if (!(error instanceof MayanError && [403, 404].includes(error.status))) throw error;
        permitted.set(path, false);
      } else {
        if (data.id !== expected) throw new Error('Mayan returned an unexpected event target.');
        permitted.set(path, true);
      }
    }
    return permitted.get(path);
  }

  const output = [];
  for (const event of events) {
    // Never pass through serialized actor/target snapshots. Event visibility
    // alone does not grant current access to the document or its children.
    const type = event.target_content_type;
    const model = type && `${type.app_label}.${type.model}`;
    const document = model === 'documents.document';
    const file = model === 'documents.documentfile';
    const workflow = model === 'document_states.workflowinstance';
    const target = document || file || workflow ? mayanProps.id(event.target_object_id) : null;
    const parent = document ? target : documentId;
    if (document && documentId && parent !== documentId) continue;
    if (
      document &&
      parent &&
      !documentId &&
      !(await canRead({ path: `documents/${parent}/`, expected: parent }))
    )
      continue;

    // Mayan omits action_object (the parent document) from these events.
    // The scoped feed supplies the parent, verified again by the nested GET.
    if (file || workflow) {
      if (!documentId || !target) continue;
      const child = file ? 'files' : 'workflow_instances';
      if (!(await canRead({ path: `documents/${documentId}/${child}/${target}/`, expected: target })))
        continue;
    }
    output.push({
      event_id: event.id,
      event_type: event.verb.id,
      timestamp: event.timestamp,
      document_id: parent ?? null,
      file_id: file ? target : null,
      workflow_instance_id: workflow ? target : null,
    });
  }
  return output;
}

type Cursor = { floor: number; recent: number[] };
type Scope = { auth: Credentials; documentId?: number };
type Settings = Scope & { eventTypes: string[]; store: Store; key: string };
type Page = { next: string | null; results: EventRow[] };
type EventRow = {
  id: number;
  verb: { id: string };
  timestamp: string;
  target_content_type?: { app_label: string; model: string } | null;
  target_object_id?: string | null;
};
