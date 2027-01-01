import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { transfer } from './transfer';
import { uploadParsing } from './upload-parsing';

export const uploadDocument = createAction({
  name: 'upload_document',
  displayName: 'Upload document',
  description:
    'Create a document from one file. Pass its receipt to Wait for document before using the file. Archives stay intact.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    ...transfer.uploadProps,
    documentTypeId: mayanProps.picker({ label: 'Document type', path: 'document_types/' }),
    label: Property.ShortText({
      displayName: 'Document label',
      description: 'Leave blank to use the filename.',
      required: false,
    }),
    description: Property.LongText({ displayName: 'Description', required: false }),
    language: Property.ShortText({
      displayName: 'Language',
      description:
        'Use a language code configured in Mayan, such as eng or deu. Leave blank for the server default.',
      required: false,
    }),
    parsing: uploadParsing.property,
  },
  outputSchema: transfer.uploadSchema,
  errorHandlingOptions: transfer.noRetry,
  async run({ auth, propsValue }) {
    const { file, filename, label, description, language } = propsValue;
    if ((label?.length ?? 0) > 255 || (language?.length ?? 0) > 8) {
      throw new Error('Use up to 255 characters for the label and 8 for the language code.');
    }
    const sourceId = mayanProps.id(propsValue.sourceId);
    const documentTypeId = mayanProps.id(propsValue.documentTypeId);
    const { pages, skipAutoParsing } = await uploadParsing.resolve({
      auth: auth.props,
      sourceId,
      value: propsValue.parsing,
    });
    const upload = transfer.prepare({
      file,
      override: filename,
      pages,
      fields: {
        document_type_id: documentTypeId,
        immediate_mode: true,
        label,
        description,
        language,
        skip_auto_parsing: skipAutoParsing || undefined,
      },
    });
    const result = await mayanClient.request<{ id?: number } | null>({
      auth: auth.props,
      path: `sources/${sourceId}/actions/document_upload/execute/`,
      options: { method: 'POST', body: upload.body, timeout: 120000 },
    });
    if (!result?.id || !Number.isSafeInteger(result.id) || result.id < 1) {
      throw new Error(
        'The upload returned no document ID. Check Mayan before submitting this file again.'
      );
    }
    return transfer.accepted({ documentId: result.id, upload, mode: 'replace' });
  },
});
