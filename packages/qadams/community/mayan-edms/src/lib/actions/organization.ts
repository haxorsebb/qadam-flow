import { mayanProps } from '../common/props';
import { catalog } from './operation';

const doc = 'documents/{documentId}/';
const metadata = doc + 'metadata/';
const cabinet = 'cabinets/{cabinetId}/documents/';
const type = 'document_types/{documentTypeId}/';
const links = doc + 'resolved_smart_links/';
const index = 'index_instances/{indexId}/nodes/';
const tag = { tag: mayanProps.picker({ label: 'Tag', path: 'tags/' }) };
const document = { document: mayanProps.picker({ label: 'Document', path: 'documents/' }) };
const metadataType = mayanProps.picker({ label: 'Metadata type', path: 'metadata_types/' });
const label = catalog.text({ displayName: 'Label' });
const value = catalog.text({ displayName: 'Metadata value' });

export const organizationOperations = [
  catalog.list({ name: 'document_tags', displayName: 'Document Tags', path: doc + 'tags/' }),
  catalog.list({
    name: 'tag_documents',
    displayName: 'Tagged Documents',
    path: 'tags/{tagId}/documents/',
  }),
  catalog.operation({
    name: 'attach_tag',
    displayName: 'Attach Tag',
    method: 'POST',
    path: doc + 'tags/attach/',
    fields: tag,
  }),
  catalog.operation({
    name: 'remove_tag',
    displayName: 'Remove Tag',
    method: 'POST',
    path: doc + 'tags/remove/',
    fields: tag,
  }),
  ...catalog.resource({
    name: 'tag',
    label: 'Tag',
    key: 'tagId',
    path: 'tags/',
    fields: {
      label,
      color: catalog.text({
        displayName: 'Color',
        required: true,
        description: 'Enter a six-digit hex color including #, for example #006699.',
      }),
    },
  }),
  catalog.list({ name: 'document_cabinets', displayName: 'Document Cabinets', path: doc + 'cabinets/' }),
  catalog.list({ name: 'cabinet_documents', displayName: 'Cabinet Documents', path: cabinet }),
  catalog.operation({
    name: 'add_to_cabinet',
    displayName: 'Add Document to Cabinet',
    method: 'POST',
    path: cabinet + 'add/',
    fields: document,
  }),
  catalog.operation({
    name: 'remove_from_cabinet',
    displayName: 'Remove Document from Cabinet',
    method: 'POST',
    path: cabinet + 'remove/',
    fields: document,
  }),
  ...catalog.resource({
    name: 'cabinet',
    label: 'Cabinet',
    key: 'cabinetId',
    path: 'cabinets/',
    fields: {
      label,
      parent: mayanProps.picker({
        label: 'Parent cabinet',
        path: 'cabinets/',
        parentKeys: [],
        required: false,
      }),
    },
  }),
  catalog.list({ name: 'metadata', displayName: 'Document Metadata', path: metadata }),
  catalog.get({
    name: 'metadata',
    displayName: 'Document Metadata Value',
    path: metadata + '{metadataId}/',
  }),
  catalog.operation({
    name: 'add_metadata',
    displayName: 'Add Document Metadata',
    method: 'POST',
    path: metadata,
    fields: {
      metadata_type_id: metadataType,
      value,
    },
  }),
  catalog.operation({
    name: 'update_metadata',
    displayName: 'Update Document Metadata',
    method: 'PATCH',
    path: metadata + '{metadataId}/',
    fields: {
      value,
    },
  }),
  catalog.operation({
    name: 'delete_metadata',
    displayName: 'Remove Document Metadata',
    method: 'DELETE',
    path: metadata + '{metadataId}/',
  }),
  ...catalog.resource({
    name: 'metadata_type',
    label: 'Metadata Type',
    key: 'metadataTypeId',
    path: 'metadata_types/',
    fields: {
      label,
      name: catalog.text({ displayName: 'Internal name' }),
      default: catalog.text({ displayName: 'Default value', required: false }),
      lookup: catalog.text({ displayName: 'Lookup expression', required: false }),
    },
  }),
  ...catalog.resource({
    name: 'document_type',
    label: 'Document Type',
    path: 'document_types/',
    key: 'documentTypeId',
    fields: { label },
  }),
  catalog.list({ name: 'type_documents', displayName: 'Documents of Type', path: type + 'documents/' }),
  catalog.list({
    name: 'type_metadata',
    displayName: 'Metadata Types for Document Type',
    path: type + 'metadata_types/',
  }),
  catalog.operation({
    name: 'assign_metadata_type',
    displayName: 'Assign Metadata Type',
    method: 'POST',
    path: type + 'metadata_types/',
    fields: {
      metadata_type_id: metadataType,
      required: catalog.flag({ displayName: 'Required' }),
    },
  }),
  catalog.operation({
    name: 'unassign_metadata_type',
    displayName: 'Unassign Metadata Type',
    method: 'DELETE',
    path: type + 'metadata_types/{assignmentId}/',
  }),
  catalog.get({ name: 'ocr_settings', displayName: 'OCR Settings', path: type + 'ocr/settings/' }),
  catalog.operation({
    name: 'configure_ocr',
    displayName: 'Configure Automatic OCR',
    method: 'PATCH',
    path: type + 'ocr/settings/',
    fields: {
      auto_ocr: catalog.flag({ displayName: 'Run OCR automatically', required: true }),
    },
  }),
  catalog.get({
    name: 'parsing_settings',
    displayName: 'Parsing Settings',
    path: type + 'parsing/settings/',
  }),
  catalog.operation({
    name: 'configure_parsing',
    displayName: 'Configure Automatic File Parsing',
    method: 'PATCH',
    path: type + 'parsing/settings/',
    fields: { auto_parsing: catalog.flag({ displayName: 'Parse files automatically', required: true }) },
  }),
  catalog.list({ name: 'document_indexes', displayName: 'Document Indexes', path: doc + 'indexes/' }),
  ...catalog.resource({
    name: 'index',
    label: 'Index',
    plural: 'Indexes',
    many: 'indexes',
    path: 'index_instances/',
    key: 'indexId',
    readOnly: true,
  }),
  catalog.list({ name: 'index_nodes', displayName: 'Index Nodes', path: index }),
  catalog.list({
    name: 'index_children',
    displayName: 'Child Index Nodes',
    path: index + '{nodeId}/nodes/',
  }),
  catalog.list({
    name: 'index_documents',
    displayName: 'Indexed Documents',
    path: index + '{nodeId}/documents/',
  }),
  ...catalog.resource({
    name: 'index_template',
    label: 'Index Template',
    path: 'index_templates/',
    key: 'indexTemplateId',
    fields: {
      label,
      slug: catalog.text({ displayName: 'Slug' }),
      enabled: catalog.flag({ displayName: 'Enabled' }),
    },
  }),
  catalog.list({ name: 'document_smart_links', displayName: 'Document Smart Links', path: links }),
  catalog.list({
    name: 'linked_documents',
    displayName: 'Linked Documents',
    path: links + '{smartLinkId}/documents/',
  }),
  catalog.list({
    name: 'document_web_links',
    displayName: 'Document Web Links',
    path: doc + 'resolved_web_links/',
  }),
  ...catalog.resource({
    name: 'smart_link',
    label: 'Smart Link',
    path: 'smart_links/',
    key: 'smartLinkId',
    fields: {
      label,
      dynamic_label: catalog.text({ displayName: 'Dynamic label', required: false }),
      enabled: catalog.flag({ displayName: 'Enabled' }),
    },
  }),
  ...catalog.resource({
    name: 'web_link',
    label: 'Web Link',
    path: 'web_links/',
    key: 'webLinkId',
    fields: {
      label,
      template: catalog.text({ displayName: 'URL template' }),
      enabled: catalog.flag({ displayName: 'Enabled' }),
    },
  }),
];
