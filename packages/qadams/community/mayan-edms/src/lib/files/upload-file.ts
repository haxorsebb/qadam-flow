import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { id, picker } from '../common/props';
import { DocumentState, transfer } from './transfer';

export const uploadDocumentFile = createAction({
  name: 'upload_document_file',
  displayName: 'Upload additional file',
  description:
    'Attach a file to an existing document. Pass its receipt to Wait for document to check processing.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    ...transfer.uploadProps,
    documentId: picker('Document', 'documents/'),
    versionAction: Property.StaticDropdown({
      displayName: 'Active version',
      required: true,
      defaultValue: 'keep',
      options: {
        options: [
          { label: 'Keep current pages', value: 'keep' },
          { label: 'Create a version with the new pages appended', value: 'append' },
          { label: 'Create a version with only the new pages', value: 'replace' },
        ],
      },
    }),
    comment: Property.LongText({ displayName: 'File comment', required: false }),
  },
  outputSchema: transfer.uploadSchema,
  errorHandlingOptions: transfer.noRetry,
  async run({ auth, propsValue }) {
    const { sourceId, file, filename, comment, versionAction = 'keep' } = propsValue;
    if (!['append', 'replace', 'keep'].includes(versionAction)) {
      throw new Error('Select how the new file affects the active version.');
    }
    const documentId = id(propsValue.documentId);
    const upload = transfer.prepare({
      file,
      override: filename,
      fields: { document_id: documentId, document_file_action_name: versionAction, comment },
    });
    const previous = await request<DocumentState>(auth.props, `documents/${documentId}/`);
    if (previous?.id !== documentId) {
      throw new Error('Could not verify the selected document before upload.');
    }
    await request(auth.props, `sources/${id(sourceId)}/actions/document_file_upload/execute/`, {
      method: 'POST',
      body: upload.body,
      timeout: 120000,
    });
    return transfer.accepted({ documentId, previous, upload, mode: versionAction });
  },
});
