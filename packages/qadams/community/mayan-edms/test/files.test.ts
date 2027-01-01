import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { httpClient } from '@aiqadam/qadams-common';
import {
  Action,
  ApFile,
  AppConnectionType,
  createMockActionContext,
  piecePropertiesUtils,
} from '@aiqadam/qadams-framework';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fileLimit, mayanClient } from '../src/lib/common/client';
import { mayanProps } from '../src/lib/common/props';
import { fileActions } from '../src/lib/files';
import { uploadDocument } from '../src/lib/files/upload-document';

const baseUrl = 'https://archive.example.org/dms';
const root = baseUrl + '/api/v4/';
const bytes = Buffer.from([0x00, 0x7f, 0xff, 0x02]);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const upload = { sourceId: 7, documentTypeId: 4, file: new ApFile('scan.pdf', bytes) };
const receipt = `v1:42:${sha256}:0:0:replace`;
const ready = {
  id: 42,
  file_latest: { id: 9, checksum: sha256, size: 4 },
  version_active: { id: 5 },
};
const files = {
  write: vi.fn(async (_file: { fileName: string; data: Buffer }) => 'file://managed-by-qadam'),
};

function run(
  name: string,
  propsValue: Record<string, unknown>,
  credentials = { baseUrl, token: 'test-token' }
) {
  const action: Action | undefined = fileActions.find((item) => item.name === name);
  if (!action) throw new Error(`Action not registered: ${name}`);
  return action.run({
    ...createMockActionContext({ propsValue }),
    auth: { type: AppConnectionType.CUSTOM_AUTH, props: credentials },
    files,
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  files.write.mockClear();
});

describe('Source-specific upload options', () => {
  const auth = {
    type: AppConnectionType.CUSTOM_AUTH as const,
    props: { baseUrl, token: 'editor-token' },
  };
  const ctx = { ...createMockActionContext({ propsValue: {} }), searchValue: '' };
  const options = uploadDocument.props.parsing;
  const pageContent = ['# First\nGrüße', '', '末页'];
  const parsing = { pageContent, skipAutoParsing: true };
  const actionUrl = root + 'sources/7/actions/document_upload/';
  function controls(fields: Awaited<ReturnType<typeof options.props>>) {
    return Object.keys(fields).filter((key) => fields[key].type !== 'MARKDOWN');
  }
  function source(...names: string[]) {
    return {
      name: 'document_upload',
      source_id: 7,
      interfaces: [
        { name: 'Task', arguments: [{ name: 'page_content' }, { name: 'skip_auto_parsing' }] },
        { name: 'RESTAPI', arguments: names.map((name) => ({ name })) },
      ],
    };
  }

  it.each([
    { names: [], keys: [] },
    { names: ['page_content'], keys: ['pageContent'] },
    { names: ['skip_auto_parsing'], keys: ['skipAutoParsing'] },
    { names: ['page_content', 'skip_auto_parsing'], keys: ['pageContent', 'skipAutoParsing'] },
  ])(
    'shows only the RESTAPI arguments advertised for the selected source: $names',
    async ({ names, keys }) => {
      const send = vi
        .spyOn(httpClient, 'sendRequest')
        .mockResolvedValue({ status: 200, body: source(...names) });
      expect(options.refreshers).toEqual(['sourceId']);
      expect(controls(await options.props({ auth }, ctx))).toEqual([]);
      expect(controls(await options.props({ sourceId: 7 }, ctx))).toEqual([]);
      const fields = await options.props({ auth, sourceId: '7' }, ctx);
      expect(controls(fields)).toEqual(keys);
      if (keys.includes('skipAutoParsing')) {
        expect(fields['skipAutoParsing']).toMatchObject({
          type: 'CHECKBOX',
          required: false,
          defaultValue: false,
        });
      }
      if (keys.includes('pageContent')) {
        expect(fields['pageContent']).toMatchObject({ type: 'ARRAY', required: false });
      }
      expect(send).toHaveBeenCalledTimes(1);
      expect(send.mock.calls[0][0]).toMatchObject({
        method: 'GET',
        url: actionUrl,
        headers: { Authorization: 'Token editor-token' },
      });
    }
  );

  it('lets an upload-only user submit the original request when discovery is denied', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 403, body: {} })
      .mockResolvedValueOnce({ status: 201, body: { id: 42 } });
    const fields = await options.props({ auth, sourceId: 7 }, ctx);
    expect(controls(fields)).toEqual([]);
    const defaults = Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, v.defaultValue]));
    expect(defaults).toEqual({ pageContent: [], skipAutoParsing: false });
    await run(
      'upload_document',
      { ...upload, parsing: defaults },
      auth.props
    );
    expect(send.mock.calls.map(([r]) => r.method)).toEqual(['GET', 'POST']);
    expect(JSON.parse(send.mock.calls[1][0].body.get('arguments'))).toEqual({
      document_type_id: 4,
      immediate_mode: true,
    });
  });

  it.each([
    { status: 403, body: {} },
    { status: 200, body: source('page_content') },
    { status: 200, body: source('skip_auto_parsing') },
  ])('preserves requested options when reopening a draft after capability loss ($status)', async (reply) => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue(reply);
    const fields = await options.props({ auth, sourceId: 7 }, ctx);
    for (const field of Object.values(fields)) {
      if (field.type === 'MARKDOWN') expect(field.description).toBe('');
    }
    // The builder keeps only keys present in the refreshed schema.
    const saved = piecePropertiesUtils.buildSchema(fields, undefined, false).parse(parsing);
    expect(saved).toEqual(parsing);
    await expect(run('upload_document', { ...upload, parsing: saved })).rejects.toThrow(
      /source 7.*No file was uploaded/
    );
    expect(send.mock.calls.map(([r]) => r.method)).toEqual(['GET', 'GET']);
  });

  it('avoids extra discovery when the engine resolves an imported step without a stored schema', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ status: 201, body: { id: 42 } });
    for (const value of [{}, { pageContent: [], skipAutoParsing: false }, parsing]) {
      expect(await options.props({ auth, sourceId: 7, parsing: value }, ctx)).toEqual({});
    }
    expect(send).not.toHaveBeenCalled();
    await run('upload_document', { ...upload, parsing: {} });
    expect(send.mock.calls.map(([r]) => r.method)).toEqual(['POST']);
  });

  it.each([
    {
      names: ['page_content'],
      input: { pageContent, skipAutoParsing: false },
      pages: true,
      skip: false,
    },
    { names: ['skip_auto_parsing'], input: { skipAutoParsing: true }, pages: false, skip: true },
    { names: ['page_content', 'skip_auto_parsing'], input: parsing, pages: true, skip: true },
  ])(
    'binds only the requested arguments to the uploaded bytes: $names',
    async ({ names, input, pages, skip }) => {
      const send = vi
        .spyOn(httpClient, 'sendRequest')
        .mockResolvedValueOnce({ status: 200, body: source(...names) })
        .mockResolvedValueOnce({ status: 201, body: { id: 42 } });
      const result = await run('upload_document', { ...upload, parsing: input });
      expect(result).toMatchObject({ receipt, sha256 });
      expect(send.mock.calls.map(([r]) => [r.method, r.url])).toEqual([
        ['GET', actionUrl],
        ['POST', actionUrl + 'execute/'],
      ]);
      const body = send.mock.calls[1][0].body;
      expect(Buffer.from(await body.get('file').arrayBuffer())).toEqual(bytes);
      expect(JSON.parse(body.get('arguments'))).toEqual({
        document_type_id: 4,
        immediate_mode: true,
        ...(pages ? { expand_mode: 'never', page_content: { pages: pageContent, sha256 } } : {}),
        ...(skip ? { skip_auto_parsing: true } : {}),
      });
    }
  );

  it('checks a saved flow again under the runtime connection and refuses a partial match', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: source('page_content', 'skip_auto_parsing') })
      .mockResolvedValueOnce({ status: 200, body: { ...source('page_content'), source_id: 8 } });
    await options.props({ auth, sourceId: 7 }, ctx);
    await expect(run('upload_document', { ...upload, sourceId: 8, parsing })).rejects.toThrow(
      /source 8.*skip_auto_parsing/
    );
    expect(send.mock.calls[1][0]).toMatchObject({
      url: root + 'sources/8/actions/document_upload/',
      headers: { Authorization: 'Token test-token' },
    });
    expect(send.mock.calls.map(([r]) => r.method)).toEqual(['GET', 'GET']);
  });

  it.each([
    { status: 200, body: source() },
    { status: 200, body: { ...source('page_content'), source_id: 99 } },
    { status: 200, body: { ...source('page_content'), name: undefined } },
    { status: 200, body: { ...source(), interfaces: [null, { name: 'RESTAPI', arguments: 'page_content' }] } },
    { status: 403, body: { message: 'do not echo this' } },
    { status: 404, body: {} },
  ])(
    'refuses requested page content before posting on absent or unverifiable support ($status)',
    async (response) => {
      const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue(response);
      await expect(run('upload_document', { ...upload, parsing: { pageContent } })).rejects.toThrow(
        /source 7.*page_content.*No file was uploaded/
      );
      expect(send.mock.calls.map(([r]) => r.method)).toEqual(['GET']);
    }
  );

  it('never retries a rejected upload without the requested options', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: source('page_content', 'skip_auto_parsing') })
      .mockResolvedValueOnce({ status: 403, body: {} });
    await expect(run('upload_document', { ...upload, parsing })).rejects.toThrow(/403/);
    expect(send.mock.calls.map(([r]) => r.method)).toEqual(['GET', 'POST']);
  });

  it('rejects invalid parsing inputs before making any request', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest');
    for (const invalid of [
      { skipAutoParsing: 'false' },
      { page_content: ['wrong field'] },
      { pageContent: 'one' },
      { pageContent: ['one', null] },
      { pageContent: ['\u0000'] },
      { pageContent: ['\uD800'] },
      { pageContent: new Array(301).fill('') },
      { pageContent: ['x'.repeat(250001)] },
      { pageContent: new Array(4).fill('文'.repeat(200000)) },
    ]) {
      await expect(run('upload_document', { ...upload, parsing: invalid })).rejects.toThrow();
    }
    expect(send).not.toHaveBeenCalled();
  });
});

describe('Mayan source uploads', () => {
  it('sends one multipart body with JSON arguments and returns a resumable receipt, not a ready file', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValue({ status: 201, body: { id: 42 } });
    const output = await run('upload_document', { ...upload, label: 'Invoice', language: 'eng' });
    expect(output).toEqual({
      documentId: 42,
      filename: 'scan.pdf',
      sha256,
      status: 'accepted',
      receipt,
    });
    const call = send.mock.calls[0][0];
    expect(call).toMatchObject({
      url: root + 'sources/7/actions/document_upload/execute/',
      method: 'POST',
      retries: 0,
    });
    const body = call.body;
    if (!(body instanceof FormData)) throw new Error('Missing multipart form.');
    expect(JSON.parse(String(body.get('arguments')))).toEqual({
      document_type_id: 4,
      immediate_mode: true,
      label: 'Invoice',
      language: 'eng',
    });
    const file = body.get('file');
    if (!(file instanceof File)) throw new Error('Missing multipart file.');
    expect(file.name).toBe('scan.pdf');
    expect(Buffer.from(await file.arrayBuffer())).toEqual(bytes);
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('will not replay a write when Mayan returns no ID or the connection drops', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 202, body: '' })
      .mockRejectedValueOnce(new Error('timeout'));
    await expect(run('upload_document', upload)).rejects.toThrow(/no document ID/);
    await expect(run('upload_document', upload)).rejects.toThrow(/before retrying/);
    expect(send).toHaveBeenCalledTimes(2);
  });

  it('rejects empty and oversized files, malformed names and invalid versions before HTTP', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest');
    for (const size of [0, fileLimit + 1]) {
      await expect(
        run('upload_document', { ...upload, file: new ApFile('scan.pdf', Buffer.alloc(size)) })
      ).rejects.toThrow(/64 MiB/);
    }
    await expect(run('upload_document', { ...upload, filename: 'scan\r\npart.pdf' })).rejects.toThrow(
      /filename/
    );
    await expect(
      run('upload_document_file', { ...upload, documentId: 42, versionAction: 'delete' })
    ).rejects.toThrow(/active version/);
    expect(send).not.toHaveBeenCalled();
  });

  it('distinguishes existing bytes and delayed version creation after append', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: ready })
      .mockResolvedValueOnce({ status: 202, body: '' })
      .mockResolvedValueOnce({ status: 200, body: ready })
      .mockResolvedValueOnce({
        status: 200,
        body: { ...ready, file_latest: { id: 10, checksum: sha256 } },
      })
      .mockResolvedValueOnce({
        status: 200,
        body: { id: 42, file_latest: { id: 10, checksum: sha256 }, version_active: { id: 6 } },
      });
    const next = `v1:42:${sha256}:9:5:append`;
    const output = await run('upload_document_file', {
      ...upload,
      documentId: 42,
      versionAction: 'append',
      comment: 'Added',
      filename: 'local/path/other.pdf',
    });
    expect(output).toMatchObject({ status: 'accepted', documentId: 42, receipt: next });
    const call = send.mock.calls[1][0];
    expect(call.url).toBe(root + 'sources/7/actions/document_file_upload/execute/');
    expect(JSON.parse(call.body.get('arguments'))).toEqual({
      document_id: 42,
      document_file_action_name: 'append',
      comment: 'Added',
      filename: 'other.pdf',
    });
    const props = { receipt: next, timeoutSeconds: 1 };
    for (let i = 0; i < 2; i++) {
      await expect(run('wait_for_document', props)).resolves.toMatchObject({
        status: 'pending',
        fileId: null,
        receipt: next,
      });
    }
    await expect(run('wait_for_document', props)).resolves.toMatchObject({
      status: 'ready',
      fileId: 10,
      versionId: 6,
    });
    expect(send.mock.calls.filter(([r]) => r.method === 'POST')).toHaveLength(1);
  });

  it('polls through a stub and an incomplete file, preserving the original ID', async () => {
    vi.useFakeTimers();
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: { id: 42, file_latest: null, version_active: null } })
      .mockResolvedValueOnce({ status: 200, body: { ...ready, file_latest: { id: 9, checksum: null } } })
      .mockResolvedValueOnce({ status: 200, body: ready });
    const result = run('wait_for_document', { receipt, timeoutSeconds: 5 });
    await vi.advanceTimersByTimeAsync(4000);
    await expect(result).resolves.toMatchObject({
      status: 'ready',
      documentId: 42,
      fileId: 9,
      versionId: 5,
    });
    expect(send.mock.calls.map(([r]) => r.url)).toEqual(Array(3).fill(root + 'documents/42/'));
  });

  it('accepts a kept version and detects concurrent writes and revoked access', async () => {
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: ready })
      .mockResolvedValueOnce({
        status: 200,
        body: { ...ready, file_latest: { id: 8, checksum: 'other' } },
      })
      .mockResolvedValueOnce({ status: 403, body: {} });
    await expect(
      run('wait_for_document', { receipt: `v1:42:${sha256}:8:5:keep` })
    ).resolves.toMatchObject({ status: 'ready' });
    await expect(run('wait_for_document', { receipt })).rejects.toThrow(/document 42 differs/);
    await expect(run('wait_for_document', { receipt })).rejects.toThrow(/403/);
  });

  it('rejects invalid receipts and unbounded waits', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest');
    await expect(run('wait_for_document', { receipt: '../documents/1' })).rejects.toThrow(/receipt/);
    await expect(run('wait_for_document', { receipt, timeoutSeconds: 121 })).rejects.toThrow(/120/);
    expect(send).not.toHaveBeenCalled();
  });
});

describe('Mayan file downloads', () => {
  it('writes verified original bytes to the flow file service, ignoring remote download URLs', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({
        status: 200,
        body: {
          ...ready.file_latest,
          filename: '..\\scan.pdf',
          download_url: 'https://external.example.org/',
        },
      })
      .mockResolvedValueOnce({ status: 200, body: bytes });
    await expect(run('download_document_file', { documentId: 42, fileId: 9 })).resolves.toEqual({
      file: 'file://managed-by-qadam',
      size: 4,
      filename: 'scan.pdf',
      sha256,
    });
    expect(send.mock.calls[1][0]).toMatchObject({
      url: root + 'documents/42/files/9/download/',
      responseType: 'arraybuffer',
    });
    expect(files.write).toHaveBeenCalledWith({ fileName: 'scan.pdf', data: bytes });
  });

  it('refuses oversized or corrupt downloads before storing anything', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: { ...ready.file_latest, size: fileLimit + 1 } })
      .mockResolvedValueOnce({ status: 200, body: ready.file_latest })
      .mockResolvedValueOnce({ status: 200, body: Buffer.alloc(4) });
    const props = { documentId: 42, fileId: 9 };
    await expect(run('download_document_file', props)).rejects.toThrow(/64 MiB/);
    await expect(run('download_document_file', props)).rejects.toThrow(/metadata/);
    expect(send).toHaveBeenCalledTimes(3);
    expect(files.write).not.toHaveBeenCalled();
  });

  it('separates export submission from retrieval by explicit download ID', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 202, body: '' })
      .mockResolvedValueOnce({ status: 200, body: { filename: 'version.pdf' } })
      .mockResolvedValueOnce({ status: 200, body: bytes });
    await expect(run('export_document_version', { documentId: 42, versionId: 5 })).resolves.toEqual({
      documentId: 42,
      versionId: 5,
      status: 'accepted',
    });
    expect(send.mock.calls[0][0]).toMatchObject({
      url: root + 'documents/42/versions/5/export/',
      method: 'POST',
    });
    await expect(run('download_export', { downloadId: 17 })).resolves.toMatchObject({
      filename: 'version.pdf',
      sha256,
    });
    expect(send.mock.calls[2][0].url).toBe(root + 'downloads/17/download/');
  });

  it('recovers from a transient image cache lock and stops on a permission error', async () => {
    vi.useFakeTimers();
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 500, body: Buffer.alloc(0) })
      .mockResolvedValueOnce({ status: 200, body: Buffer.from('ffd8ff', 'hex') })
      .mockResolvedValueOnce({ status: 403, body: Buffer.alloc(0) });
    const input = { documentId: 42, fileId: 9, pageId: 31 };
    const output = run('download_file_page_image', input);
    await vi.advanceTimersByTimeAsync(1000);
    await expect(output).resolves.toMatchObject({ filename: 'file-9-page-31.jpg' });
    await expect(run('download_file_page_image', input)).rejects.toThrow(/403/);
    expect(send).toHaveBeenCalledTimes(3);
  });

  it.each(['file', 'version'])('uses scoped %s page IDs and detects the image format', async (kind) => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
      status: 200,
      body: Buffer.from('89504e470d0a1a0a', 'hex'),
    });
    await expect(
      run(`download_${kind}_page_image`, { documentId: 42, [kind + 'Id']: 9, pageId: 31 })
    ).resolves.toMatchObject({ filename: `${kind}-9-page-31.png` });
    expect(send.mock.calls[0][0].url).toBe(root + `documents/42/${kind}s/9/pages/31/image/`);
  });
});

describe('Mayan signatures and workflow diagrams', () => {
  it('sends only the detached signature file and returns stable IDs', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
      status: 201,
      body: { id: 12, signature_file: 'https://storage.example/temporary' },
    });
    const output = await run('upload_detached_signature', {
      documentId: 42,
      fileId: 9,
      signature: new ApFile('scan.pdf.sig', bytes),
    });
    expect(output).toEqual({ documentId: 42, fileId: 9, signatureId: 12 });
    const call = send.mock.calls[0][0];
    expect(call).toMatchObject({
      url: root + 'documents/42/files/9/signatures/detached/upload/',
      method: 'POST',
      retries: 0,
    });
    expect([...call.body.keys()]).toEqual(['signature_file']);
    expect(Buffer.from(await call.body.get('signature_file').arrayBuffer())).toEqual(bytes);
  });

  it('saves a workflow diagram from its template', async () => {
    const send = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
      status: 200,
      body: Buffer.from('89504e470d0a1a0a', 'hex'),
    });
    await expect(run('download_workflow_image', { templateId: 6 })).resolves.toMatchObject({
      filename: 'workflow-6.png',
    });
    expect(send.mock.calls[0][0].url).toBe(root + 'workflow_templates/6/image/');
  });

  it('verifies a signature capture belongs to the selected document before reading the image', async () => {
    const send = vi
      .spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({ status: 200, body: { id: 11, document_id: 43 } })
      .mockResolvedValueOnce({ status: 200, body: { id: 11, document_id: 42 } })
      .mockResolvedValueOnce({ status: 200, body: Buffer.from('89504e470d0a1a0a', 'hex') });
    const props = { documentId: 42, captureId: 11 };
    await expect(run('download_signature_image', props)).rejects.toThrow(/does not belong/);
    expect(send).toHaveBeenCalledTimes(1);
    await expect(run('download_signature_image', props)).resolves.toMatchObject({
      filename: 'signature-11.png',
    });
    expect(send.mock.calls[2][0].url).toBe(root + 'documents/42/signature_captures/11/image/');
  });

  it('accepts a JSON original only after digest and size verification', async () => {
    const json = Buffer.from('{"id":42}');
    const checksum = createHash('sha256').update(json).digest('hex');
    vi.spyOn(httpClient, 'sendRequest')
      .mockResolvedValueOnce({
        status: 200,
        body: { size: json.length, checksum, filename: 'invoice.json' },
      })
      .mockResolvedValueOnce({
        status: 200,
        body: json,
        headers: { 'content-type': 'application/json' },
      });
    await expect(run('download_document_file', { documentId: 42, fileId: 9 })).resolves.toMatchObject({
      filename: 'invoice.json',
      sha256: checksum,
    });
  });
});

function liveInput() {
  const required = (key: string) => {
    const value = process.env[key];
    if (!value) throw new Error('Set ' + key + ' for the live transfer test.');
    return value;
  };
  const pdf = readFileSync(required('MAYAN_TEST_PDF'));
  expect(pdf.toString('ascii', 0, 4)).toBe('%PDF');
  return {
    credentials: { baseUrl: required('MAYAN_URL'), token: required('MAYAN_TOKEN') },
    sourceId: mayanProps.id(required('MAYAN_TEST_SOURCE_ID')),
    documentTypeId: mayanProps.id(required('MAYAN_TEST_DOCUMENT_TYPE_ID')),
    pdf,
  };
}

it.runIf(process.env['MAYAN_TEST_PAGE_CONTENT'] === '1')(
  'preserves supplied text and a blank second page when automatic parsing is explicitly skipped',
  async () => {
    const { credentials, sourceId, documentTypeId, pdf } = liveInput();
    const settings = await mayanClient.request({
      auth: credentials,
      path: `document_types/${documentTypeId}/parsing/settings/`,
    });
    expect(settings).toMatchObject({ auto_parsing: true });
    const label = 'qadam-' + randomUUID();
    const pageContent = ['# ' + label, '', 'Last page · Grüße'];
    const submission = await run(
      'upload_document',
      {
        sourceId,
        documentTypeId,
        file: new ApFile(label + '.pdf', pdf),
        parsing: { pageContent, skipAutoParsing: true },
      },
      credentials
    );
    if (!mayanProps.record(submission)) throw new Error('Missing receipt.');
    expect(submission['sha256']).toBe(createHash('sha256').update(pdf).digest('hex'));
    const result = await run(
      'wait_for_document',
      {
        receipt: submission['receipt'],
        timeoutSeconds: 60,
        requireReady: true,
      },
      credentials
    );
    if (!mayanProps.record(result)) throw new Error('Missing upload result.');
    const path = `documents/${mayanProps.id(submission['documentId'])}/files/${mayanProps.id(result['fileId'])}/pages/`;
    const rows = await mayanClient.request<{
      results: { id: number; page_number: number }[];
      count: number;
    }>({
      auth: credentials,
      path,
    });
    expect(rows.count).toBe(3);
    expect(rows.results.map((page) => page.page_number)).toEqual([1, 2, 3]);
    for (const page of rows.results) {
      await vi.waitFor(
        async () => {
          const content = await mayanClient.request({
            auth: credentials,
            path: `${path}${mayanProps.id(page.id)}/content/`,
          });
          expect(content).toEqual({ content: pageContent[page.page_number - 1] });
        },
        { timeout: 30000, interval: 1000 }
      );
    }
  },
  240000
);

// Opt in only on a disposable instance. This creates a document, three
// further files and a PDF export. It never deletes records or downloads.
it.runIf(process.env['MAYAN_TEST_FILE_TRANSFERS'] === '1')(
  'round-trips an original PDF, both image resources, an export and all file revision modes on stock Mayan',
  async () => {
    const { credentials, sourceId, documentTypeId, pdf } = liveInput();
    const label = 'qadam-' + randomUUID();
    const file = new ApFile(label + '.pdf', pdf);
    const execute = async (name: string, input: Record<string, unknown>) => {
      const output = await run(name, input, credentials);
      if (!mayanProps.record(output)) throw new Error('Unexpected response for ' + name);
      return output;
    };
    const wait = async (submission: Record<string, unknown>) => {
      expect(submission['status']).toBe('accepted');
      const result = await execute('wait_for_document', {
        receipt: submission['receipt'],
        timeoutSeconds: 60,
      });
      expect(result['status']).toBe('ready');
      return { fileId: mayanProps.id(result['fileId']), versionId: mayanProps.id(result['versionId']) };
    };
    const submission = await execute('upload_document', { sourceId, documentTypeId, file, label });
    const documentId = mayanProps.id(submission['documentId']);
    const { fileId, versionId } = await wait(submission);
    await execute('download_document_file', { documentId, fileId });
    expect(files.write.mock.lastCall?.[0].data.equals(pdf)).toBe(true);
    const document = await mayanClient.request<{
      file_latest: { pages_first: { id: number } };
      version_active: { pages_first: { id: number } };
    }>({ auth: credentials, path: `documents/${documentId}/` });
    for (const [kind, pageId] of Object.entries({
      file: document.file_latest.pages_first.id,
      version: document.version_active.pages_first.id,
    })) {
      const page = await execute(`download_${kind}_page_image`, {
        documentId,
        fileId,
        versionId,
        pageId,
      });
      expect(page['size']).toBeGreaterThan(0);
    }
    await execute('export_document_version', { documentId, versionId });
    const downloadId = await vi.waitFor(
      async () => {
        const downloads = await mayanClient.request<{ results: { filename: string; id: number }[] }>({
          auth: credentials,
          path: 'downloads/',
        });
        const match = downloads.results.find((entry) => entry.filename.startsWith(label));
        if (!match) throw new Error('The PDF export is not yet available.');
        return match.id;
      },
      { timeout: 60000, interval: 1500 }
    );
    await execute('download_export', { downloadId });
    expect(files.write.mock.lastCall?.[0].data.toString('ascii', 0, 4)).toBe('%PDF');

    let previous = { fileId, versionId };
    for (const versionAction of ['append', 'keep', 'replace']) {
      const pending = await execute('upload_document_file', {
        documentId,
        sourceId,
        file,
        versionAction,
      });
      const current = await wait(pending);
      expect(current.fileId).not.toBe(previous.fileId);
      expect(current.versionId === previous.versionId).toBe(versionAction === 'keep');
      await execute('download_document_file', { documentId, fileId: current.fileId });
      expect(files.write.mock.lastCall?.[0].data.equals(pdf)).toBe(true);
      previous = current;
    }
  },
  360000
);

it('stops a linear intake before classification if Mayan is still processing', async () => {
  vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({
    status: 200,
    body: { id: 42, file_latest: null },
  });
  await expect(
    run('wait_for_document', { receipt, timeoutSeconds: 1, requireReady: true })
  ).rejects.toThrow(/still pending.*Do not submit/);
});
