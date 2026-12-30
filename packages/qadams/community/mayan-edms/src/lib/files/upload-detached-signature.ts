import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { transfer } from './transfer';

export const uploadDetachedSignature = createAction({
  name: 'upload_detached_signature',
  displayName: 'Upload detached signature',
  description:
    'Attach a detached signature file to an existing original. Successful storage alone does not establish signature validity.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    documentId: mayanProps.picker({ label: 'Document', path: 'documents/' }),
    fileId: mayanProps.picker({
      label: 'Signed file',
      path: 'documents/{documentId}/files/',
      parentKeys: ['documentId'],
    }),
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
    const documentId = mayanProps.id(propsValue.documentId);
    const fileId = mayanProps.id(propsValue.fileId);
    const { body } = transfer.multipart({ file: propsValue.signature, field: 'signature_file' });
    const data = await mayanClient.request<{ id: number }>({
      auth: auth.props,
      path: `documents/${documentId}/files/${fileId}/signatures/detached/upload/`,
      options: { method: 'POST', body, timeout: 120000 },
    });
    return { documentId, fileId, signatureId: mayanProps.id(data?.id) };
  },
});
