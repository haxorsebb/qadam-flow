import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { saveImage } from './image';
import { id, picker } from '../common/props';
import { transfer } from './transfer';

export const pageImages = [pageImage('file'), pageImage('version')];

function pageImage(kind: 'file' | 'version') {
  const parent = kind === 'file' ? 'fileId' : 'versionId';
  const base = `documents/{documentId}/${kind}s/`;
  return createAction({
    name: `download_${kind}_page_image`,
    displayName: kind === 'file' ? 'Download file page image' : 'Download version page image',
    description: 'Save one rendered page as a flow file. Map the page ID from a previous step.',
    auth: mayanAuth,
    props: {
      documentId: picker('Document', 'documents/'),
      [parent]: picker(kind === 'file' ? 'File' : 'Version', base, ['documentId']),
      pageId: picker('Page', `${base}{${parent}}/pages/`, ['documentId', parent]),
    },
    outputSchema: transfer.downloadSchema,
    async run({ auth, propsValue, files }) {
      const documentId = id(propsValue.documentId);
      const parentId = id(propsValue[parent]);
      const pageId = id(propsValue.pageId);
      const path = `documents/${documentId}/${kind}s/${parentId}/pages/${pageId}/image/`;
      return saveImage({ auth: auth.props, path, files, base: `${kind}-${parentId}-page-${pageId}` });
    },
  });
}
