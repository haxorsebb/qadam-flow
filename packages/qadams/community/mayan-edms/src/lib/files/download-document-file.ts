import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { fileLimit, mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { transfer } from './transfer';

export const downloadDocumentFile = createAction({
  name: 'download_document_file',
  displayName: 'Download original file',
  description:
    'Save the original bytes as a flow file. Requires view and download access. Checks the size and SHA-256 against Mayan.',
  auth: mayanAuth,
  props: {
    documentId: mayanProps.picker({ label: 'Document', path: 'documents/' }),
    fileId: mayanProps.picker({
      label: 'File',
      path: 'documents/{documentId}/files/',
      parentKeys: ['documentId'],
    }),
  },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const path = `documents/${mayanProps.id(propsValue.documentId)}/files/${mayanProps.id(propsValue.fileId)}/`;
    const info = await mayanClient.request<FileMetadata>({ auth: auth.props, path });
    if (!info?.checksum || !Number.isSafeInteger(info.size) || info.size < 1) {
      throw new Error('The original file is not ready. Check its processing status in Mayan.');
    }
    if (info.size > fileLimit) throw new Error('This file exceeds the 64 MiB transfer limit.');
    const data = await mayanClient.request<Buffer>({
      auth: auth.props,
      path: path + 'download/',
      options: {
        binary: true,
        checkedOriginal: true,
        timeout: 120000,
      },
    });
    return transfer.save({ files, data, name: info.filename, checksum: info.checksum, size: info.size });
  },
});

type FileMetadata = {
  filename: string;
  checksum: string;
  size: number;
};
