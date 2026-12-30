import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { transfer } from './transfer';

export const downloadExport = createAction({
  name: 'download_export',
  displayName: 'Download export',
  description: 'Save a completed file from the Mayan downloads area as a flow file.',
  auth: mayanAuth,
  props: { downloadId: mayanProps.picker({ label: 'Completed download', path: 'downloads/' }) },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const path = `downloads/${mayanProps.id(propsValue.downloadId)}/`;
    const info = await mayanClient.request<{ filename: string }>({ auth: auth.props, path });
    const data = await mayanClient.request<Buffer>({
      auth: auth.props,
      path: path + 'download/',
      options: {
        binary: true,
        timeout: 120000,
      },
    });
    return transfer.save({ files, data, name: info.filename });
  },
});
