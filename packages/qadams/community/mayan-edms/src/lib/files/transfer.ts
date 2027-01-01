import { createHash } from 'node:crypto';
import { ApFile, FilesService, OutputSchema, Property } from '@aiqadam/qadams-framework';
import { fileLimit } from '../common/client';
import { mayanProps } from '../common/props';

export const transfer = {
  uploadProps: {
    sourceId: mayanProps.picker({ label: 'Upload source', path: 'sources/' }),
    file: Property.File({
      displayName: 'File',
      description:
        'Select a file from a previous step. Use an enabled interactive upload source. The maximum file size is 64 MiB.',
      required: true,
    }),
    filename: Property.ShortText({
      displayName: 'Filename',
      description: 'Include the extension. Leave blank to use the incoming filename.',
      required: false,
    }),
  },
  uploadSchema: {
    fields: [
      { key: 'status' },
      { key: 'documentId', format: 'number' },
      { key: 'receipt', label: 'Upload receipt' },
      { key: 'filename' },
      { key: 'sha256' },
    ],
  } satisfies OutputSchema,
  downloadSchema: {
    fields: [
      { key: 'file', label: 'File reference' },
      { key: 'filename' },
      { key: 'size', format: 'filesize' },
      { key: 'sha256' },
    ],
  } satisfies OutputSchema,
  noRetry: {
    retryOnFailure: { defaultValue: false, hide: true },
    continueOnFailure: { defaultValue: false },
  },
  multipart,
  prepare,
  accepted,
  save,
  readReceipt,
};

function sha256(data: Buffer) {
  return createHash('sha256').update(data).digest('hex');
}

function filename(value: string) {
  const name = value.split(/[/\\]/).pop()?.trim();
  if (
    !name ||
    name === '.' ||
    name === '..' ||
    Buffer.byteLength(name) > 255 ||
    Array.from(name).some((char) => char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127)
  ) {
    throw new Error('Provide a valid filename of up to 255 bytes without control characters.');
  }
  return name;
}

function prepare({
  file,
  override,
  fields,
  pages,
}: {
  file: ApFile;
  override?: string;
  fields: Record<string, string | boolean | number | undefined>;
  pages?: string[];
}) {
  const { body, name } = multipart({ file, override, field: 'file' });
  const digest = sha256(file.data);
  body.set(
    'arguments',
    JSON.stringify({
      ...fields,
      filename: 'document_id' in fields ? name : undefined,
      expand_mode: pages ? 'never' : undefined,
      page_content: pages ? { pages, sha256: digest } : undefined,
    })
  );
  return { body, filename: name, sha256: digest };
}

function multipart({
  file,
  override,
  field,
}: {
  file: ApFile;
  override?: string;
  field: 'file' | 'signature_file';
}) {
  if (!Buffer.isBuffer(file?.data) || !file.data.length || file.data.length > fileLimit) {
    throw new Error('Choose a non-empty file of at most 64 MiB.');
  }
  const name = filename(override || file.filename);
  const body = new FormData();
  body.set(field, new Blob([new Uint8Array(file.data)]), name);
  return { body, name };
}

// The source returns no job ID. Correlate the new file with the exact bytes
// and the state before upload, even if an existing file has the same digest.
function accepted({
  documentId,
  upload,
  previous,
  mode,
}: {
  documentId: number;
  upload: ReturnType<typeof prepare>;
  previous?: DocumentState;
  mode: string;
}) {
  const receipt = [
    'v1',
    documentId,
    upload.sha256,
    previous?.file_latest?.id ?? 0,
    previous?.version_active?.id ?? 0,
    mode,
  ].join(':');
  return { status: 'accepted', documentId, receipt, filename: upload.filename, sha256: upload.sha256 };
}

function readReceipt(receipt: string) {
  if (
    typeof receipt !== 'string' ||
    receipt.length > 150 ||
    !/^v1:[1-9]\d*:[a-f0-9]{64}:\d+:\d+:(keep|replace|append)$/.test(receipt)
  ) {
    throw new Error('Select the receipt output of a Mayan upload step.');
  }
  const [, document, digest, previousFile, previousVersion, mode] = receipt.split(':');
  return {
    documentId: mayanProps.id(document),
    sha256: digest,
    previousFileId: previousFile === '0' ? null : mayanProps.id(previousFile),
    previousVersionId: previousVersion === '0' ? null : mayanProps.id(previousVersion),
    mode,
  };
}

async function save({
  files,
  data,
  name,
  checksum,
  size,
}: {
  files: FilesService;
  data: Buffer;
  name: string;
  checksum?: string | null;
  size?: number | null;
}) {
  if (!Buffer.isBuffer(data) || !data.length || data.length > fileLimit) {
    throw new Error('Mayan returned an empty, invalid or oversized download.');
  }
  const digest = sha256(data);
  if ((checksum && digest !== checksum) || (size != null && size !== data.length)) {
    throw new Error('The downloaded bytes do not match the Mayan file metadata.');
  }
  const fileName = filename(name);
  const file = await files.write({ fileName, data });
  return { file, filename: fileName, size: data.length, sha256: digest };
}

export type DocumentState = {
  id: number;
  file_latest: { id: number; checksum: string | null; size: number | null } | null;
  version_active: { id: number } | null;
};
