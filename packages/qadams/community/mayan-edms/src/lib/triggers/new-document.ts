import { eventTrigger } from './trigger';

export const newDocument = eventTrigger({
  name: 'new_document',
  displayName: 'New Document',
  description:
    'When Mayan records a new accessible document. Requires global event access. The first file may still be processing.',
  scope: 'global',
  eventTypes: ['documents.document_create'],
});
