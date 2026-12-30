import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { id, picker } from '../common/props';
import { transfer } from './transfer';

export const uploadDetachedSignature = createAction({
  name: 'upload_detached_signature',
  displayName: 'Upload detached signature',
  description:
    'Attach a detached signature file to an existing original. Successful storage alone does not establish signature validity.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    documentId: picker('Document', 'documents/'),
    fileId: picker('Signed file', 'documents/{documentId}/files/', ['documentId']),
    signature: Property.File({
      displayName: 'Signature file',
      description:
        'Select the detached signature corresponding to the chosen original. Never upload private keys.',
      required: true,
    }),
  },
  outputSchema: {
    fields: [
      { key: 'documentId', format: 'number' },
      { key: 'fileId', format: 'number' },
      { key: 'signatureId', format: 'number' },
    ],
  },
  errorHandlingOptions: transfer.noRetry,
  async run({ auth, propsValue }) {
    const documentId = id(propsValue.documentId);
    const fileId = id(propsValue.fileId);
    const { body } = transfer.multipart({ file: propsValue.signature, field: 'signature_file' });
    const data = await request<{ id: number }>(
      auth.props,
      `documents/${documentId}/files/${fileId}/signatures/detached/upload/`,
      { method: 'POST', body, timeout: 120000 }
    );
    return { documentId, fileId, signatureId: id(data?.id) };
  },
});
