import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { id, picker } from '../common/props';
import { saveImage } from './image';
import { transfer } from './transfer';

export const downloadWorkflowImage = createAction({
  name: 'download_workflow_image',
  displayName: 'Download workflow diagram',
  description: 'Save a rendered diagram of a Mayan workflow template as a flow file.',
  auth: mayanAuth,
  props: { templateId: picker('Workflow template', 'workflow_templates/') },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const templateId = id(propsValue.templateId);
    return saveImage({
      auth: auth.props,
      files,
      base: `workflow-${templateId}`,
      path: `workflow_templates/${templateId}/image/`,
    });
  },
});
