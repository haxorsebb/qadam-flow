import { Property } from '@aiqadam/qadams-framework';
import { mayanProps } from '../common/props';
import { catalog } from './operation';

const instances = 'documents/{documentId}/workflow_instances/';
const instance = instances + '{workflowInstanceId}/';
const history = instance + 'log_entries/';
const templates = 'workflow_templates/';
const template = templates + '{templateId}/';
const states = template + 'states/';
const transitions = template + 'transitions/';

export const workflowOperations = [
  catalog.operation({
    name: 'launch_workflow',
    displayName: 'Launch Workflow',
    method: 'POST',
    path: instances + 'launch/',
    fields: {
      workflow_template_id: mayanProps.picker({ label: 'Workflow template', path: templates }),
    },
    description: 'Start the selected workflow template on this document.',
  }),
  catalog.list({ name: 'workflow_instances', displayName: 'Document Workflows', path: instances }),
  catalog.get({ name: 'workflow_instance', displayName: 'Document Workflow', path: instance }),
  catalog.list({
    name: 'transitions',
    displayName: 'Available Transitions',
    path: history + 'transitions/',
  }),
  catalog.operation({
    name: 'transition_workflow',
    displayName: 'Transition Workflow',
    method: 'POST',
    path: history,
    fields: {
      transition_id: mayanProps.picker({
        label: 'Available transition',
        path: history + 'transitions/',
        parentKeys: ['documentId', 'workflowInstanceId'],
      }),
      comment: catalog.text({ displayName: 'Comment', required: false }),
      extra_data: Property.Json({
        displayName: 'Transition fields',
        description:
          'Map the field names configured on the transition to their values in a JSON object.',
        required: false,
      }),
    },
    description: 'Move the document to a new workflow state using an available transition.',
  }),
  catalog.list({ name: 'workflow_history', displayName: 'Workflow History', path: history }),
  catalog.get({
    name: 'workflow_log_entry',
    displayName: 'Workflow History Entry',
    path: history + '{entryId}/',
  }),
  catalog.operation({
    name: 'delete_workflow_instance',
    displayName: 'Delete Workflow Instance',
    method: 'DELETE',
    path: instance,
  }),
  catalog.list({
    name: 'workflow_documents',
    displayName: 'Workflow Documents',
    path: template + 'documents/',
  }),
  catalog.list({
    name: 'state_documents',
    displayName: 'Documents in State',
    path: states + '{stateId}/documents/',
  }),
  catalog.list({
    name: 'workflow_types',
    displayName: 'Workflow Document Types',
    path: template + 'document_types/',
  }),
  catalog.list({
    name: 'transition_fields',
    displayName: 'Transition Fields',
    path: transitions + '{transitionId}/fields/',
  }),
  catalog.list({
    name: 'transition_triggers',
    displayName: 'Transition Event Triggers',
    path: transitions + '{transitionId}/triggers/',
  }),
  catalog.list({
    name: 'state_actions',
    displayName: 'State Actions',
    path: states + '{stateId}/actions/',
  }),
  catalog.list({
    name: 'escalations',
    displayName: 'State Escalations',
    path: states + '{stateId}/escalations/',
  }),
  ...catalog.resource({
    name: 'workflow_template',
    label: 'Workflow Template',
    path: templates,
    key: 'templateId',
    fields: {
      label: catalog.text({ displayName: 'Label' }),
      internal_name: catalog.text({ displayName: 'Internal name' }),
      auto_launch: catalog.flag({ displayName: 'Launch automatically' }),
      ignore_completed: catalog.flag({ displayName: 'Ignore completed instances' }),
    },
  }),
  ...catalog.resource({
    name: 'workflow_state',
    label: 'Workflow State',
    path: states,
    key: 'stateId',
    fields: {
      label: catalog.text({ displayName: 'Label' }),
      initial: catalog.flag({ displayName: 'Initial state' }),
      final: catalog.flag({ displayName: 'Final state' }),
    },
  }),
  ...catalog.resource({
    name: 'template_transition',
    label: 'Template Transition',
    path: transitions,
    key: 'transitionId',
    fields: {
      label: catalog.text({ displayName: 'Label' }),
      origin_state_id: mayanProps.picker({
        label: 'From state',
        path: states,
        parentKeys: ['templateId'],
      }),
      destination_state_id: mayanProps.picker({
        label: 'To state',
        path: states,
        parentKeys: ['templateId'],
      }),
      condition: catalog.text({ displayName: 'Condition', required: false }),
    },
  }),
];

export const eventOperations = [
  catalog.list({ name: 'event_types', displayName: 'Event Types', path: 'event_types/' }),
  catalog.list({ name: 'events', displayName: 'Global Events', path: 'events/' }),
  catalog.list({
    name: 'document_events',
    displayName: 'Document Events',
    path: 'objects/documents/document/{documentId}/events/',
  }),
  catalog.list({ name: 'notifications', displayName: 'Notifications', path: 'notifications/' }),
  catalog.get({
    name: 'notification',
    displayName: 'Notification',
    path: 'notifications/{notificationId}/',
  }),
  catalog.operation({
    name: 'mark_notification',
    displayName: 'Mark Notification Read or Unread',
    method: 'PATCH',
    path: 'notifications/{notificationId}/',
    fields: { read: catalog.flag({ displayName: 'Read', required: true }) },
  }),
  catalog.operation({
    name: 'delete_notification',
    displayName: 'Delete Notification',
    method: 'DELETE',
    path: 'notifications/{notificationId}/',
  }),
];
