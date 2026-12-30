import {
  createTrigger,
  InputPropertyMap,
  Property,
  TriggerHookContext,
  TriggerStrategy,
} from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { feed } from './feed';

export function eventTrigger(config: Config) {
  const props: InputPropertyMap = {};
  if (config.scope === 'either') {
    props['allDocuments'] = Property.Checkbox({
      displayName: 'Use the global event feed',
      description:
        'Requires global event access. Leave off and select one document for narrower permissions.',
      required: false,
      defaultValue: false,
    });
  }
  if (config.scope !== 'global') {
    props['documentId'] = mayanProps.picker({
      label: 'Document',
      path: 'documents/',
      parentKeys: [],
      required: config.scope === 'document',
    });
  }
  if (!config.eventTypes) {
    props['eventType'] = eventPicker();
  }

  function settings(context: Context) {
    const { propsValue } = context;
    const global =
      config.scope === 'global' || (config.scope === 'either' && propsValue['allDocuments'] === true);
    const selected = propsValue['documentId'];
    if (global && selected !== undefined && selected !== null && selected !== '') {
      throw new Error('Choose a single document or clear Document to use the global event feed.');
    }
    const documentId = global ? undefined : mayanProps.id(selected);
    const eventTypes = config.eventTypes ?? [validateType(propsValue['eventType'])];
    if (
      global &&
      eventTypes.some((t) =>
        ['documents.document_file_created', 'document_states.workflow_instance_transitioned'].includes(t)
      )
    ) {
      throw new Error('Select one document to verify access to files and workflow instances.');
    }
    return {
      auth: context.auth.props,
      store: context.store,
      key: key(context),
      eventTypes,
      documentId,
    };
  }

  return createTrigger({
    auth: mayanAuth,
    name: config.name,
    displayName: config.displayName,
    description: config.description,
    type: TriggerStrategy.POLLING,
    props,
    sampleData: {
      event_id: 3187,
      event_type: config.eventTypes?.[0] ?? 'documents.document_edit',
      timestamp: '2026-01-19T13:45:00Z',
      document_id: 42,
      file_id: config.name === 'new_file' ? 123 : null,
      workflow_instance_id: config.name === 'workflow_transition' ? 12 : null,
    },
    outputSchema: {
      fields: [
        { key: 'event_id', label: 'Event ID', format: 'number' },
        { key: 'event_type', label: 'Event type' },
        { key: 'timestamp', label: 'Event time', format: 'datetime' },
        { key: 'document_id', label: 'Document ID', format: 'number' },
        { key: 'file_id', label: 'File ID', format: 'number' },
        { key: 'workflow_instance_id', label: 'Workflow instance ID', format: 'number' },
      ],
    },
    onEnable: (context) => feed.enable(settings(context)),
    onDisable: (context) => context.store.delete(key(context)),
    test: (context) => feed.preview(settings(context)),
    run: (context) => feed.poll(settings(context)),
  });
}

function key(context: Context) {
  return `mayan:events:v1:${context.flows.current.version.id}`;
}

function validateType(value: unknown) {
  if (typeof value !== 'string' || !/^[\w-]+\.[\w-]+$/.test(value)) {
    throw new Error('Choose an event type or enter its namespace and name, for example tags.attach.');
  }
  return value;
}

function eventPicker() {
  return Property.Dropdown({
    displayName: 'Event type',
    description: 'Choose a Mayan event. For file and workflow events, select one document above.',
    auth: mayanAuth,
    refreshers: [],
    required: true,
    options: async ({ auth }) => {
      if (!auth) return { disabled: true, placeholder: 'Connect to Mayan first', options: [] };
      const options = [];
      // This catalog contains event definitions only, never archive records.
      for (let page = 1; page <= 10; page++) {
        const { results, next } = await mayanClient.request<EventCatalog>({
          auth: auth.props,
          path: 'event_types/',
          options: {
            query: { page, page_size: 100 },
          },
        });
        for (const type of results) {
          options.push({ label: `${type.label} (${type.id})`, value: type.id });
        }
        if (!next) break;
      }
      return { options };
    },
  });
}

type Context = TriggerHookContext<typeof mayanAuth, InputPropertyMap, TriggerStrategy.POLLING>;
type Config = {
  name: string;
  displayName: string;
  description: string;
  scope: 'document' | 'global' | 'either';
  eventTypes?: string[];
};
type EventCatalog = { results: { id: string; label: string }[]; next: string | null };
