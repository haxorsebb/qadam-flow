import { httpClient } from '@aiqadam/qadams-common';
import { AppConnectionType, createMockActionContext } from '@aiqadam/qadams-framework';
import { afterEach, expect, it, vi } from 'vitest';
import { mayanEdms } from '../src';
import { actions, operations } from '../src/lib/actions';
import { fileActions } from '../src/lib/files';
import { triggers } from '../src/lib/triggers';

const root = 'https://archive.example.org/api/v4/';
const auth = {
  type: AppConnectionType.CUSTOM_AUTH as const,
  props: { baseUrl: 'https://archive.example.org', token: 'fake-token' },
};

function run(name: string, propsValue: Record<string, unknown>) {
  const step = mayanEdms.getAction(name);
  if (!step) throw new Error('Missing action ' + name);
  return step.run({ ...createMockActionContext({ propsValue }), auth });
}

afterEach(() => vi.restoreAllMocks());

it('registers unique actions, triggers and complete picker dependencies', () => {
  expect(Object.keys(mayanEdms.actions())).toHaveLength(actions.length + fileActions.length);
  expect(Object.keys(mayanEdms.triggers())).toHaveLength(triggers.length);
  for (const entry of [...actions, ...fileActions, ...triggers]) {
    expect(entry.description).toBeTruthy();
    for (const prop of Object.values(entry.props)) {
      if ('refreshers' in prop)
        for (const key of prop.refreshers) expect(entry.props).toHaveProperty(key);
    }
  }
  expect(() => JSON.stringify(mayanEdms.metadata())).not.toThrow();
});

it('routes every catalog action with only declared fields and its own HTTP method', async () => {
  const send = vi.spyOn(httpClient, 'sendRequest');
  for (const op of operations) {
    const fields = Object.fromEntries(
      Object.keys(op.fields).map((k) => [k, k === 'extra_data' ? { ref: 1 } : 1])
    );
    const ids = Object.fromEntries(Array.from(op.path.matchAll(/\{(\w+)\}/g), (m) => [m[1], 5]));
    send.mockResolvedValueOnce({
      status: 200,
      body: op.paged ? { count: 0, results: [], next: null } : { id: 42 },
    });
    await run(op.name, { ...ids, ...fields, confirm: true, unrelated: 'IGNORE' });
    const req = send.mock.lastCall?.[0];
    expect(req?.method).toBe(op.method);
    expect(req?.url).toBe(root + op.path.replace(/\{\w+\}/g, '5'));
    expect(req?.body ?? {}).not.toHaveProperty('unrelated');
    expect(req?.body ?? {}).not.toHaveProperty('confirm');
  }
  expect(send).toHaveBeenCalledTimes(operations.length);
});

it('rejects invalid IDs, unbounded pagination, empty changes and unsafe deletion', async () => {
  const send = vi.spyOn(httpClient, 'sendRequest');
  for (const documentId of [-1, 0, 1.1, '1/../3', 1e30, true])
    await expect(run('get_document', { documentId })).rejects.toThrow();
  await expect(run('purge_document', { trashedDocumentId: 7, confirm: 'true' })).rejects.toThrow(
    /Confirm/
  );
  await expect(run('update_document', { documentId: 2 })).rejects.toThrow(/field/);
  await expect(run('list_documents', { pageSize: 101 })).rejects.toThrow(/page size/);
  expect(send).not.toHaveBeenCalled();
});

it('returns numeric pagination without following or forwarding response URLs', async () => {
  const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
    status: 200,
    body: { next: 'https://third.invalid/', results: [{ id: 2 }], count: 9 },
  });
  expect(await run('list_documents', { page: 2, pageSize: 1 })).toEqual({
    results: [{ id: 2 }],
    count: 9,
    page: 2,
    nextPage: 3,
  });
  expect(send).toHaveBeenCalledTimes(1);
});

it('uses query parameters for saved results and encodes transition inputs exactly once', async () => {
  const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ status: 201, body: { id: 7 } });
  await run('save_search_results', { label: 'north', fields: { uuid: 'foo' } });
  expect(send.mock.calls[0][0]).toMatchObject({
    queryParams: { _match_all: 'yes', label: 'north', uuid: 'foo' },
    method: 'POST',
    body: undefined,
  });
  await run('transition_workflow', {
    documentId: 3,
    workflowInstanceId: 4,
    transition_id: 2,
    extra_data: { approved: true },
  });
  expect(send.mock.calls[1][0]).toMatchObject({
    url: root + 'documents/3/workflow_instances/4/log_entries/',
    body: { transition_id: 2, extra_data: '{"approved":true}' },
  });
});

it('loads one dependent page using the selected connection and parent', async () => {
  const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
    status: 200,
    body: { results: [{ id: 47, filename: 'receipt.pdf' }], next: 'untrusted' },
  });
  const picker = mayanEdms.getAction('get_file')?.props['fileId'];
  if (picker?.type !== 'DROPDOWN') throw new Error('File dropdown missing');
  const ctx = { ...createMockActionContext({ propsValue: {} }), searchValue: 'receipt #2' };
  expect((await picker.options({ auth }, ctx)).disabled).toBe(true);
  expect((await picker.options({ auth, documentId: 4 }, ctx)).options).toEqual([
    { label: 'receipt.pdf (#47)', value: 47 },
  ]);
  expect(send).toHaveBeenCalledTimes(1);
  expect(send.mock.calls[0][0]).toMatchObject({
    url: root + 'documents/4/files/',
    queryParams: { page: '2', filter_q: 'receipt' },
  });
});

it('preserves untouched settings on edits and passes an explicit false', async () => {
  const step = mayanEdms.getAction('update_source');
  expect(step?.props['enabled']).toMatchObject({ type: 'STATIC_DROPDOWN', required: false });
  const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ status: 200, body: { id: 4 } });
  await run('update_source', { sourceId: 4, label: 'New name', enabled: null });
  expect(send.mock.lastCall?.[0].body).toEqual({ label: 'New name' });
  await run('update_source', { sourceId: 4, enabled: false });
  expect(send.mock.lastCall?.[0].body).toEqual({ enabled: false });
});

it('filters the selected page of sources when Mayan ignores filter_q', async () => {
  const request = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
    status: 200,
    body: {
      results: [
        { id: 5, label: 'Web form' },
        { id: 6, label: 'Office scanner' },
      ],
      next: null,
    },
  });
  const source = mayanEdms.getAction('upload_document')?.props['sourceId'];
  if (source?.type !== 'DROPDOWN') throw new Error('Source dropdown missing');
  const ctx = { ...createMockActionContext({ propsValue: {} }), searchValue: 'OFFICE #2' };
  expect((await source.options({ auth }, ctx)).options).toEqual([
    { label: 'Office scanner (#6)', value: 6 },
  ]);
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][0].queryParams).toMatchObject({ page: '2' });
});
