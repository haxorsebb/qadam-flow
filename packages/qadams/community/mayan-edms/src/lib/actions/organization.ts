import { picker } from '../common/props';
import { flag, get, list, operation, resource, text } from './operation';

const doc = 'documents/{documentId}/';
const metadata = doc + 'metadata/';
const cabinet = 'cabinets/{cabinetId}/documents/';
const type = 'document_types/{documentTypeId}/';
const links = doc + 'resolved_smart_links/';
const index = 'index_instances/{indexId}/nodes/';
const tag = { tag: picker('Tag', 'tags/') };
const document = { document: picker('Document', 'documents/') };
const metadataType = picker('Metadata type', 'metadata_types/');
const label = text('Label');
const value = text('Metadata value');

export const organizationOperations = [
  list('document_tags', 'Document Tags', doc + 'tags/'),
  list('tag_documents', 'Tagged Documents', 'tags/{tagId}/documents/'),
  operation('attach_tag', 'Attach Tag', 'POST', doc + 'tags/attach/', tag),
  operation('remove_tag', 'Remove Tag', 'POST', doc + 'tags/remove/', tag),
  ...resource({
    name: 'tag',
    label: 'Tag',
    key: 'tagId',
    path: 'tags/',
    fields: {
      label,
      color: text('Color', true, 'Enter a six-digit hex color including #, for example #006699.'),
    },
  }),
  list('document_cabinets', 'Document Cabinets', doc + 'cabinets/'),
  list('cabinet_documents', 'Cabinet Documents', cabinet),
  operation('add_to_cabinet', 'Add Document to Cabinet', 'POST', cabinet + 'add/', document),
  operation(
    'remove_from_cabinet',
    'Remove Document from Cabinet',
    'POST',
    cabinet + 'remove/',
    document
  ),
  ...resource({
    name: 'cabinet',
    label: 'Cabinet',
    key: 'cabinetId',
    path: 'cabinets/',
    fields: { label, parent: picker('Parent cabinet', 'cabinets/', [], false) },
  }),
  list('metadata', 'Document Metadata', metadata),
  get('metadata', 'Document Metadata Value', metadata + '{metadataId}/'),
  operation('add_metadata', 'Add Document Metadata', 'POST', metadata, {
    metadata_type_id: metadataType,
    value,
  }),
  operation('update_metadata', 'Update Document Metadata', 'PATCH', metadata + '{metadataId}/', {
    value,
  }),
  operation('delete_metadata', 'Remove Document Metadata', 'DELETE', metadata + '{metadataId}/'),
  ...resource({
    name: 'metadata_type',
    label: 'Metadata Type',
    key: 'metadataTypeId',
    path: 'metadata_types/',
    fields: {
      label,
      name: text('Internal name'),
      default: text('Default value', false),
      lookup: text('Lookup expression', false),
    },
  }),
  ...resource({
    name: 'document_type',
    label: 'Document Type',
    path: 'document_types/',
    key: 'documentTypeId',
    fields: { label },
  }),
  list('type_documents', 'Documents of Type', type + 'documents/'),
  list('type_metadata', 'Metadata Types for Document Type', type + 'metadata_types/'),
  operation('assign_metadata_type', 'Assign Metadata Type', 'POST', type + 'metadata_types/', {
    metadata_type_id: metadataType,
    required: flag('Required'),
  }),
  operation(
    'unassign_metadata_type',
    'Unassign Metadata Type',
    'DELETE',
    type + 'metadata_types/{assignmentId}/'
  ),
  get('ocr_settings', 'OCR Settings', type + 'ocr/settings/'),
  operation('configure_ocr', 'Configure Automatic OCR', 'PATCH', type + 'ocr/settings/', {
    auto_ocr: flag('Run OCR automatically', true),
  }),
  get('parsing_settings', 'Parsing Settings', type + 'parsing/settings/'),
  operation(
    'configure_parsing',
    'Configure Automatic File Parsing',
    'PATCH',
    type + 'parsing/settings/',
    { auto_parsing: flag('Parse files automatically', true) }
  ),
  list('document_indexes', 'Document Indexes', doc + 'indexes/'),
  ...resource({
    name: 'index',
    label: 'Index',
    plural: 'Indexes',
    many: 'indexes',
    path: 'index_instances/',
    key: 'indexId',
    readOnly: true,
  }),
  list('index_nodes', 'Index Nodes', index),
  list('index_children', 'Child Index Nodes', index + '{nodeId}/nodes/'),
  list('index_documents', 'Indexed Documents', index + '{nodeId}/documents/'),
  ...resource({
    name: 'index_template',
    label: 'Index Template',
    path: 'index_templates/',
    key: 'indexTemplateId',
    fields: { label, slug: text('Slug'), enabled: flag('Enabled') },
  }),
  list('document_smart_links', 'Document Smart Links', links),
  list('linked_documents', 'Linked Documents', links + '{smartLinkId}/documents/'),
  list('document_web_links', 'Document Web Links', doc + 'resolved_web_links/'),
  ...resource({
    name: 'smart_link',
    label: 'Smart Link',
    path: 'smart_links/',
    key: 'smartLinkId',
    fields: { label, dynamic_label: text('Dynamic label', false), enabled: flag('Enabled') },
  }),
  ...resource({
    name: 'web_link',
    label: 'Web Link',
    path: 'web_links/',
    key: 'webLinkId',
    fields: { label, template: text('URL template'), enabled: flag('Enabled') },
  }),
];
