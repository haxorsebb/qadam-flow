import { eventTrigger } from './trigger';

export const newFile = eventTrigger({
  name: 'new_file',
  displayName: 'New File',
  description: 'When a file is added to the selected document, including a replacement scan.',
  scope: 'document',
  eventTypes: ['documents.document_file_created'],
});
