import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { fileLimit, request } from '../common/client';
import { id, picker } from '../common/props';
import { transfer } from './transfer';

export const downloadDocumentFile = createAction({
  name: 'download_document_file',
  displayName: 'Download original file',
  description:
    'Save the original bytes as a flow file. Requires view and download access. Checks the size and SHA-256 against Mayan.',
  auth: mayanAuth,
  props: {
    documentId: picker('Document', 'documents/'),
    fileId: picker('File', 'documents/{documentId}/files/', ['documentId']),
  },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const path = `documents/${id(propsValue.documentId)}/files/${id(propsValue.fileId)}/`;
    const info = await request<FileMetadata>(auth.props, path);
    if (!info?.checksum || !Number.isSafeInteger(info.size) || info.size < 1) {
      throw new Error('The original file is not ready. Check its processing status in Mayan.');
    }
    if (info.size > fileLimit) throw new Error('This file exceeds the 64 MiB transfer limit.');
    const data = await request<Buffer>(auth.props, path + 'download/', {
      binary: true,
      checkedOriginal: true,
      timeout: 120000,
    });
    return transfer.save({ files, data, name: info.filename, checksum: info.checksum, size: info.size });
  },
});

type FileMetadata = {
  filename: string;
  checksum: string;
  size: number;
};
