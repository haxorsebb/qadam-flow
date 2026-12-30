import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { id, picker } from '../common/props';
import { transfer } from './transfer';

export const exportDocumentVersion = createAction({
  name: 'export_document_version',
  displayName: 'Export document version',
  description:
    'Queue a PDF in the connection owner’s Mayan downloads. Mayan returns no download ID. Select the completed export in Download export.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    documentId: picker('Document', 'documents/'),
    versionId: picker('Version', 'documents/{documentId}/versions/', ['documentId']),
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
    const documentId = id(propsValue.documentId);
    const versionId = id(propsValue.versionId);
    await request(auth.props, `documents/${documentId}/versions/${versionId}/export/`, {
      method: 'POST',
    });
    return { status: 'accepted', documentId, versionId };
  },
});
