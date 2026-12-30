import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { transfer } from './transfer';

export const exportDocumentVersion = createAction({
  name: 'export_document_version',
  displayName: 'Export document version',
  description:
    'Queue a PDF in the connection owner’s Mayan downloads. Mayan returns no download ID. Select the completed export in Download export.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    documentId: mayanProps.picker({ label: 'Document', path: 'documents/' }),
    versionId: mayanProps.picker({
      label: 'Version',
      path: 'documents/{documentId}/versions/',
      parentKeys: ['documentId'],
    }),
  },
  outputSchema: {
    fields: [
      { key: 'status' },
      { key: 'documentId', format: 'number' },
      { key: 'versionId', format: 'number' },
    ],
  },
  errorHandlingOptions: transfer.noRetry,
  async run({ auth, propsValue }) {
    const documentId = mayanProps.id(propsValue.documentId);
    const versionId = mayanProps.id(propsValue.versionId);
    await mayanClient.request({
      auth: auth.props,
      path: `documents/${documentId}/versions/${versionId}/export/`,
      options: {
        method: 'POST',
      },
    });
    return { status: 'accepted', documentId, versionId };
  },
});
