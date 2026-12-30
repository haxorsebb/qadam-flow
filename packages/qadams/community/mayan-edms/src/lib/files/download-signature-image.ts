import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { id, picker } from '../common/props';
import { saveImage } from './image';
import { transfer } from './transfer';

export const downloadSignatureImage = createAction({
  name: 'download_signature_image',
  displayName: 'Download captured signature',
  description: 'Save the image of a handwritten signature attached to a document.',
  auth: mayanAuth,
  audience: 'human',
  props: {
    documentId: picker('Document', 'documents/'),
    captureId: picker('Signature capture', 'documents/{documentId}/signature_captures/', ['documentId']),
  },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const documentId = id(propsValue.documentId);
    const captureId = id(propsValue.captureId);
    const path = `documents/${documentId}/signature_captures/${captureId}/`;
    // Mayan looks up captures by primary key, separately from the parent ID.
    const capture = await request<{ id: number; document_id: number }>(auth.props, path);
    if (capture?.id !== captureId || capture.document_id !== documentId) {
      throw new Error('The selected signature does not belong to this document.');
    }
    return saveImage({ auth: auth.props, files, base: `signature-${captureId}`, path: path + 'image/' });
  },
});
