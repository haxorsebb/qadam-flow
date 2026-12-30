import { Property } from '@aiqadam/qadams-framework';
import { picker } from '../common/props';
import { count, flag, get, list, operation, resource, text } from './operation';
import { model } from './search';

const doc = 'documents/{documentId}/';
const file = doc + 'files/{fileId}/';
const version = doc + 'versions/{versionId}/';
const page = version + 'pages/{pageId}/';
const properties = {
  label: text('Document label', false),
  description: text('Description', false),
  language: text('Language', false, 'Use a Mayan language code such as eng or deu.'),
};
const mimeMetadata = file + 'file_metadata/drivers/';
const type = picker('Document type', 'document_types/');
const attachment = {
  mailing_profile: picker('Mailing profile', 'mailing_profiles/'),
  recipient: text('Recipient email'),
  subject: text('Subject', false),
  body: text('Message', false),
};

export const documentOperations = [
  list('documents', 'Documents', 'documents/'),
  get('document', 'Document', doc),
  operation(
    'create_document',
    'Create Document Stub',
    'POST',
    'documents/',
    { document_type_id: type, ...properties },
    'Create an empty document. Use Upload Document to import a file immediately.'
  ),
  operation('update_document', 'Update Document', 'PATCH', doc, properties),
  operation('change_document_type', 'Change Document Type', 'POST', doc + 'type/change/', {
    document_type_id: type,
  }),
  operation('trash_document', 'Move Document to Trash', 'DELETE', doc),
  list('trashed_documents', 'Trashed Documents', 'trashed_documents/'),
  get('trashed_document', 'Trashed Document', 'trashed_documents/{trashedDocumentId}/'),
  operation(
    'restore_document',
    'Restore Document',
    'POST',
    'trashed_documents/{trashedDocumentId}/restore/'
  ),
  operation(
    'purge_document',
    'Permanently Delete Document',
    'DELETE',
    'trashed_documents/{trashedDocumentId}/',
    {},
    'This permanently deletes a trashed document and its contents. It cannot be undone.'
  ),
  list('duplicates', 'Document Duplicates', doc + 'duplicates/'),
  list('checkouts', 'Checkouts', 'checkouts/'),
  get('checkout', 'Document Checkout', doc + 'checkout/'),
  operation('check_out', 'Check Out Document', 'POST', 'checkouts/', {
    document_pk: picker('Document', 'documents/'),
    block_new_file: flag('Block new files', true),
    expiration_datetime: Property.DateTime({ displayName: 'Checkout expires at', required: true }),
  }),
  operation('check_in', 'Check In Document', 'DELETE', doc + 'checkout/'),
  list('search_models', 'Search Models', 'search_models/'),
  get('document_search_fields', 'Document Search Fields', 'search_models/' + model),
  list('saved_searches', 'Saved Searches', 'saved_resultsets/'),
  get('saved_search', 'Saved Search', 'saved_resultsets/{resultSetId}/'),
  list('saved_results', 'Saved Results', 'saved_resultsets/{resultSetId}/results/'),
  operation('delete_saved_search', 'Delete Saved Search', 'DELETE', 'saved_resultsets/{resultSetId}/'),
  ...resource({
    name: 'comment',
    key: 'commentId',
    label: 'Document Comment',
    path: doc + 'comments/',
    fields: { text: text('Comment') },
  }),
  ...resource({
    name: 'file',
    key: 'fileId',
    label: 'Document File',
    path: doc + 'files/',
    editable: { comment: text('Comment'), filename: text('Filename') },
  }),
  list('file_pages', 'File Pages', file + 'pages/'),
  get('file_page', 'File Page', file + 'pages/{pageId}/'),
  get('parsed_text', 'Parsed Page Text', file + 'pages/{pageId}/content/'),
  list('file_metadata_drivers', 'File Metadata Drivers', mimeMetadata),
  list('file_metadata_entries', 'Extracted File Metadata', mimeMetadata + '{driverId}/entries/'),
  operation('extract_file_metadata', 'Extract File Metadata', 'POST', file + 'file_metadata/submit/'),
  list('source_metadata', 'Source Metadata', file + 'source_metadata/'),
  ...resource({
    name: 'version',
    key: 'versionId',
    label: 'Document Version',
    path: doc + 'versions/',
    fields: { active: flag('Active'), comment: text('Comment', false) },
  }),
  ...resource({
    name: 'version_page',
    key: 'pageId',
    label: 'Version Page',
    path: version + 'pages/',
    fields: {
      content_type_id: picker('Content type', 'content_types/'),
      object_id: count('Source object ID'),
      page_number: count('Page number', false),
    },
  }),
  get('ocr_text', 'Page OCR Text', page + 'ocr/'),
  operation('edit_ocr_text', 'Correct Page OCR Text', 'PATCH', page + 'ocr/', {
    content: Property.LongText({ displayName: 'Corrected text', required: true }),
  }),
  operation('submit_ocr', 'Request Document OCR', 'POST', doc + 'ocr/submit/'),
  operation('submit_version_ocr', 'Request Version OCR', 'POST', version + 'ocr/submit/'),
  list('downloads', 'Downloads', 'downloads/'),
  get('download', 'Download Details', 'downloads/{downloadId}/'),
  operation('delete_download', 'Delete Download', 'DELETE', 'downloads/{downloadId}/'),
  list('detached_signatures', 'Detached Signatures', file + 'signatures/detached/'),
  list('embedded_signatures', 'Embedded Signatures', file + 'signatures/embedded/'),
  list('signature_captures', 'Captured Signatures', doc + 'signature_captures/'),
  operation(
    'delete_detached_signature',
    'Remove Detached Signature',
    'DELETE',
    file + 'signatures/detached/{signatureId}/'
  ),
  operation(
    'sign_detached',
    'Sign File with Detached Signature',
    'POST',
    file + 'signatures/detached/sign/',
    { key: picker('Signing key', 'keys/') },
    'Use a Mayan signing key that does not require entering a passphrase in the flow.'
  ),
  operation(
    'sign_embedded',
    'Sign File with Embedded Signature',
    'POST',
    file + 'signatures/embedded/sign/',
    { key: picker('Signing key', 'keys/') },
    'Use a Mayan signing key that does not require entering a passphrase in the flow.'
  ),
  operation(
    'email_document_link',
    'Email Document Link',
    'POST',
    'objects/documents/document/{documentId}/mailing/link/',
    attachment
  ),
  operation(
    'email_document_attachment',
    'Email Document Attachment',
    'POST',
    'objects/documents/document/{documentId}/mailing/attachment/',
    attachment
  ),
];
