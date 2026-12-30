import { createAction } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanProps } from '../common/props';
import { saveImage } from './image';
import { transfer } from './transfer';

export const downloadWorkflowImage = createAction({
  name: 'download_workflow_image',
  displayName: 'Download workflow diagram',
  description: 'Save a rendered diagram of a Mayan workflow template as a flow file.',
  auth: mayanAuth,
  props: { templateId: mayanProps.picker({ label: 'Workflow template', path: 'workflow_templates/' }) },
  outputSchema: transfer.downloadSchema,
  async run({ auth, propsValue, files }) {
    const templateId = mayanProps.id(propsValue.templateId);
    return saveImage({
      auth: auth.props,
      files,
      base: `workflow-${templateId}`,
      path: `workflow_templates/${templateId}/image/`,
    });
  },
});
