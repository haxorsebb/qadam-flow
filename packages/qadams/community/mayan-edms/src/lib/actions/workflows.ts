import { Property } from '@aiqadam/qadams-framework';
import { picker } from '../common/props';
import { flag, get, list, operation, resource, text } from './operation';

const instances = 'documents/{documentId}/workflow_instances/';
const instance = instances + '{workflowInstanceId}/';
const history = instance + 'log_entries/';
const templates = 'workflow_templates/';
const template = templates + '{templateId}/';
const states = template + 'states/';
const transitions = template + 'transitions/';

export const workflowOperations = [
  operation(
    'launch_workflow',
    'Launch Workflow',
    'POST',
    instances + 'launch/',
    {
      workflow_template_id: picker('Workflow template', templates),
    },
    'Start the selected workflow template on this document.'
  ),
  list('workflow_instances', 'Document Workflows', instances),
  get('workflow_instance', 'Document Workflow', instance),
  list('transitions', 'Available Transitions', history + 'transitions/'),
  operation(
    'transition_workflow',
    'Transition Workflow',
    'POST',
    history,
    {
      transition_id: picker('Available transition', history + 'transitions/', [
        'documentId',
        'workflowInstanceId',
      ]),
      comment: text('Comment', false),
      extra_data: Property.Json({
        displayName: 'Transition fields',
        description:
          'Map the field names configured on the transition to their values in a JSON object.',
        required: false,
      }),
    },
    'Move the document to a new workflow state using an available transition.'
  ),
  list('workflow_history', 'Workflow History', history),
  get('workflow_log_entry', 'Workflow History Entry', history + '{entryId}/'),
  operation('delete_workflow_instance', 'Delete Workflow Instance', 'DELETE', instance),
  list('workflow_documents', 'Workflow Documents', template + 'documents/'),
  list('state_documents', 'Documents in State', states + '{stateId}/documents/'),
  list('workflow_types', 'Workflow Document Types', template + 'document_types/'),
  list('transition_fields', 'Transition Fields', transitions + '{transitionId}/fields/'),
  list('transition_triggers', 'Transition Event Triggers', transitions + '{transitionId}/triggers/'),
  list('state_actions', 'State Actions', states + '{stateId}/actions/'),
  list('escalations', 'State Escalations', states + '{stateId}/escalations/'),
  ...resource({
    name: 'workflow_template',
    label: 'Workflow Template',
    path: templates,
    key: 'templateId',
    fields: {
      label: text('Label'),
      internal_name: text('Internal name'),
      auto_launch: flag('Launch automatically'),
      ignore_completed: flag('Ignore completed instances'),
    },
  }),
  ...resource({
    name: 'workflow_state',
    label: 'Workflow State',
    path: states,
    key: 'stateId',
    fields: {
      label: text('Label'),
      initial: flag('Initial state'),
      final: flag('Final state'),
    },
  }),
  ...resource({
    name: 'template_transition',
    label: 'Template Transition',
    path: transitions,
    key: 'transitionId',
    fields: {
      label: text('Label'),
      origin_state_id: picker('From state', states, ['templateId']),
      destination_state_id: picker('To state', states, ['templateId']),
      condition: text('Condition', false),
    },
  }),
];

export const eventOperations = [
  list('event_types', 'Event Types', 'event_types/'),
  list('events', 'Global Events', 'events/'),
  list('document_events', 'Document Events', 'objects/documents/document/{documentId}/events/'),
  list('notifications', 'Notifications', 'notifications/'),
  get('notification', 'Notification', 'notifications/{notificationId}/'),
  operation(
    'mark_notification',
    'Mark Notification Read or Unread',
    'PATCH',
    'notifications/{notificationId}/',
    { read: flag('Read', true) }
  ),
  operation('delete_notification', 'Delete Notification', 'DELETE', 'notifications/{notificationId}/'),
];
