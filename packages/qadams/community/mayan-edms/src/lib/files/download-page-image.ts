import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { saveImage } from './image';
import { mayanProps } from '../common/props';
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
      documentId: mayanProps.picker({ label: 'Document', path: 'documents/' }),
      [parent]: mayanProps.picker({
        label: kind === 'file' ? 'File' : 'Version',
        path: base,
        parentKeys: ['documentId'],
      }),
      pageId: mayanProps.picker({
        label: 'Page',
        path: `${base}{${parent}}/pages/`,
        parentKeys: ['documentId', parent],
      }),
    },
    outputSchema: transfer.downloadSchema,
    async run({ auth, propsValue, files }) {
      const documentId = mayanProps.id(propsValue.documentId);
      const parentId = mayanProps.id(propsValue[parent]);
      const pageId = mayanProps.id(propsValue.pageId);
      const path = `documents/${documentId}/${kind}s/${parentId}/pages/${pageId}/image/`;
      return saveImage({ auth: auth.props, path, files, base: `${kind}-${parentId}-page-${pageId}` });
    },
  });
}
