import { Property } from '@aiqadam/qadams-framework';
import { mayanProps } from '../common/props';
import { catalog } from './operation';
import { model } from './search';

const doc = 'documents/{documentId}/';
const file = doc + 'files/{fileId}/';
const version = doc + 'versions/{versionId}/';
const page = version + 'pages/{pageId}/';
const properties = {
  label: catalog.text({ displayName: 'Document label', required: false }),
  description: catalog.text({ displayName: 'Description', required: false }),
  language: catalog.text({
    displayName: 'Language',
    required: false,
    description: 'Use a Mayan language code such as eng or deu.',
  }),
};
const mimeMetadata = file + 'file_metadata/drivers/';
const type = mayanProps.picker({ label: 'Document type', path: 'document_types/' });
const attachment = {
  mailing_profile: mayanProps.picker({ label: 'Mailing profile', path: 'mailing_profiles/' }),
  recipient: catalog.text({ displayName: 'Recipient email' }),
  subject: catalog.text({ displayName: 'Subject', required: false }),
  body: catalog.text({ displayName: 'Message', required: false }),
};

export const documentOperations = [
  catalog.list({ name: 'documents', displayName: 'Documents', path: 'documents/' }),
  catalog.get({ name: 'document', displayName: 'Document', path: doc }),
  catalog.operation({
    name: 'create_document',
    displayName: 'Create Document Stub',
    method: 'POST',
    path: 'documents/',
    fields: { document_type_id: type, ...properties },
    description: 'Create an empty document. Use Upload Document to import a file immediately.',
  }),
  catalog.operation({
    name: 'update_document',
    displayName: 'Update Document',
    method: 'PATCH',
    path: doc,
    fields: properties,
  }),
  catalog.operation({
    name: 'change_document_type',
    displayName: 'Change Document Type',
    method: 'POST',
    path: doc + 'type/change/',
    fields: {
      document_type_id: type,
    },
  }),
  catalog.operation({
    name: 'trash_document',
    displayName: 'Move Document to Trash',
    method: 'DELETE',
    path: doc,
  }),
  catalog.list({
    name: 'trashed_documents',
    displayName: 'Trashed Documents',
    path: 'trashed_documents/',
  }),
  catalog.get({
    name: 'trashed_document',
    displayName: 'Trashed Document',
    path: 'trashed_documents/{trashedDocumentId}/',
  }),
  catalog.operation({
    name: 'restore_document',
    displayName: 'Restore Document',
    method: 'POST',
    path: 'trashed_documents/{trashedDocumentId}/restore/',
  }),
  catalog.operation({
    name: 'purge_document',
    displayName: 'Permanently Delete Document',
    method: 'DELETE',
    path: 'trashed_documents/{trashedDocumentId}/',
    fields: {},
    description: 'This permanently deletes a trashed document and its contents. It cannot be undone.',
  }),
  catalog.list({ name: 'duplicates', displayName: 'Document Duplicates', path: doc + 'duplicates/' }),
  catalog.list({ name: 'checkouts', displayName: 'Checkouts', path: 'checkouts/' }),
  catalog.get({ name: 'checkout', displayName: 'Document Checkout', path: doc + 'checkout/' }),
  catalog.operation({
    name: 'check_out',
    displayName: 'Check Out Document',
    method: 'POST',
    path: 'checkouts/',
    fields: {
      document_pk: mayanProps.picker({ label: 'Document', path: 'documents/' }),
      block_new_file: catalog.flag({ displayName: 'Block new files', required: true }),
      expiration_datetime: Property.DateTime({ displayName: 'Checkout expires at', required: true }),
    },
  }),
  catalog.operation({
    name: 'check_in',
    displayName: 'Check In Document',
    method: 'DELETE',
    path: doc + 'checkout/',
  }),
  catalog.list({ name: 'search_models', displayName: 'Search Models', path: 'search_models/' }),
  catalog.get({
    name: 'document_search_fields',
    displayName: 'Document Search Fields',
    path: 'search_models/' + model,
  }),
  catalog.list({ name: 'saved_searches', displayName: 'Saved Searches', path: 'saved_resultsets/' }),
  catalog.get({
    name: 'saved_search',
    displayName: 'Saved Search',
    path: 'saved_resultsets/{resultSetId}/',
  }),
  catalog.list({
    name: 'saved_results',
    displayName: 'Saved Results',
    path: 'saved_resultsets/{resultSetId}/results/',
  }),
  catalog.operation({
    name: 'delete_saved_search',
    displayName: 'Delete Saved Search',
    method: 'DELETE',
    path: 'saved_resultsets/{resultSetId}/',
  }),
  ...catalog.resource({
    name: 'comment',
    key: 'commentId',
    label: 'Document Comment',
    path: doc + 'comments/',
    fields: { text: catalog.text({ displayName: 'Comment' }) },
  }),
  ...catalog.resource({
    name: 'file',
    key: 'fileId',
    label: 'Document File',
    path: doc + 'files/',
    editable: {
      comment: catalog.text({ displayName: 'Comment' }),
      filename: catalog.text({ displayName: 'Filename' }),
    },
  }),
  catalog.list({ name: 'file_pages', displayName: 'File Pages', path: file + 'pages/' }),
  catalog.get({ name: 'file_page', displayName: 'File Page', path: file + 'pages/{pageId}/' }),
  catalog.get({
    name: 'parsed_text',
    displayName: 'Parsed Page Text',
    path: file + 'pages/{pageId}/content/',
  }),
  catalog.list({
    name: 'file_metadata_drivers',
    displayName: 'File Metadata Drivers',
    path: mimeMetadata,
  }),
  catalog.list({
    name: 'file_metadata_entries',
    displayName: 'Extracted File Metadata',
    path: mimeMetadata + '{driverId}/entries/',
  }),
  catalog.operation({
    name: 'extract_file_metadata',
    displayName: 'Extract File Metadata',
    method: 'POST',
    path: file + 'file_metadata/submit/',
  }),
  catalog.list({
    name: 'source_metadata',
    displayName: 'Source Metadata',
    path: file + 'source_metadata/',
  }),
  ...catalog.resource({
    name: 'version',
    key: 'versionId',
    label: 'Document Version',
    path: doc + 'versions/',
    fields: {
      active: catalog.flag({ displayName: 'Active' }),
      comment: catalog.text({ displayName: 'Comment', required: false }),
    },
  }),
  ...catalog.resource({
    name: 'version_page',
    key: 'pageId',
    label: 'Version Page',
    path: version + 'pages/',
    fields: {
      content_type_id: mayanProps.picker({ label: 'Content type', path: 'content_types/' }),
      object_id: catalog.count({ displayName: 'Source object ID' }),
      page_number: catalog.count({ displayName: 'Page number', required: false }),
    },
  }),
  catalog.get({ name: 'ocr_text', displayName: 'Page OCR Text', path: page + 'ocr/' }),
  catalog.operation({
    name: 'edit_ocr_text',
    displayName: 'Correct Page OCR Text',
    method: 'PATCH',
    path: page + 'ocr/',
    fields: {
      content: Property.LongText({ displayName: 'Corrected text', required: true }),
    },
  }),
  catalog.operation({
    name: 'submit_ocr',
    displayName: 'Request Document OCR',
    method: 'POST',
    path: doc + 'ocr/submit/',
  }),
  catalog.operation({
    name: 'submit_version_ocr',
    displayName: 'Request Version OCR',
    method: 'POST',
    path: version + 'ocr/submit/',
  }),
  catalog.list({ name: 'downloads', displayName: 'Downloads', path: 'downloads/' }),
  catalog.get({ name: 'download', displayName: 'Download Details', path: 'downloads/{downloadId}/' }),
  catalog.operation({
    name: 'delete_download',
    displayName: 'Delete Download',
    method: 'DELETE',
    path: 'downloads/{downloadId}/',
  }),
  catalog.list({
    name: 'detached_signatures',
    displayName: 'Detached Signatures',
    path: file + 'signatures/detached/',
  }),
  catalog.list({
    name: 'embedded_signatures',
    displayName: 'Embedded Signatures',
    path: file + 'signatures/embedded/',
  }),
  catalog.list({
    name: 'signature_captures',
    displayName: 'Captured Signatures',
    path: doc + 'signature_captures/',
  }),
  catalog.operation({
    name: 'delete_detached_signature',
    displayName: 'Remove Detached Signature',
    method: 'DELETE',
    path: file + 'signatures/detached/{signatureId}/',
  }),
  catalog.operation({
    name: 'sign_detached',
    displayName: 'Sign File with Detached Signature',
    method: 'POST',
    path: file + 'signatures/detached/sign/',
    fields: { key: mayanProps.picker({ label: 'Signing key', path: 'keys/' }) },
    description: 'Use a Mayan signing key that does not require entering a passphrase in the flow.',
  }),
  catalog.operation({
    name: 'sign_embedded',
    displayName: 'Sign File with Embedded Signature',
    method: 'POST',
    path: file + 'signatures/embedded/sign/',
    fields: { key: mayanProps.picker({ label: 'Signing key', path: 'keys/' }) },
    description: 'Use a Mayan signing key that does not require entering a passphrase in the flow.',
  }),
  catalog.operation({
    name: 'email_document_link',
    displayName: 'Email Document Link',
    method: 'POST',
    path: 'objects/documents/document/{documentId}/mailing/link/',
    fields: attachment,
  }),
  catalog.operation({
    name: 'email_document_attachment',
    displayName: 'Email Document Attachment',
    method: 'POST',
    path: 'objects/documents/document/{documentId}/mailing/attachment/',
    fields: attachment,
  }),
];
