import { eventTrigger } from './trigger';

export const workflowTransition = eventTrigger({
  name: 'workflow_transition',
  displayName: 'Workflow Transition',
  description:
    'When a Mayan workflow changes state on the selected document. Use the workflow instance ID to read its transition history.',
  scope: 'document',
  eventTypes: ['document_states.workflow_instance_transitioned'],
});
