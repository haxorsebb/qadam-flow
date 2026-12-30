import { eventTrigger } from './trigger';

export const metadataOrTagChanged = eventTrigger({
  name: 'metadata_or_tag_changed',
  displayName: 'Metadata or Tag Changed',
  description: 'When document metadata is added, edited or removed, or a tag is attached or removed.',
  scope: 'either',
  eventTypes: [
    'metadata.document_metadata_added',
    'metadata.document_metadata_edited',
    'metadata.document_metadata_removed',
    'tags.attach',
    'tags.remove',
  ],
});
