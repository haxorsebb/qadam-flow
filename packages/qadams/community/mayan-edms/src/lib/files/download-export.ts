import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { request } from '../common/client';
import { id, picker } from '../common/props';
import { transfer } from './transfer';

export const downloadExport = createAction({
  name: 'download_export',
  displayName: 'Download export',
  description: 'Save a completed file from the Mayan downloads area as a flow file.',
  auth: mayanAuth,
  props: { downloadId: picker('Completed download', 'downloads/') },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const path = `downloads/${id(propsValue.downloadId)}/`;
    const info = await request<{ filename: string }>(auth.props, path);
    const data = await request<Buffer>(auth.props, path + 'download/', {
      binary: true,
      timeout: 120000,
    });
    return transfer.save({ files, data, name: info.filename });
  },
});
