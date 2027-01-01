import { downloadDocumentFile } from './download-document-file';
import { downloadExport } from './download-export';
import { downloadSignatureImage } from './download-signature-image';
import { downloadWorkflowImage } from './download-workflow-image';
import { uploadDetachedSignature } from './upload-detached-signature';
import { pageImages } from './download-page-image';
import { exportDocumentVersion } from './export-document-version';
import { uploadDocument } from './upload-document';
import { uploadDocumentFile } from './upload-file';
import { waitForDocument } from './wait-for-document';

export const fileActions = [
  uploadDocument,
  uploadDocumentFile,
  waitForDocument,
  downloadDocumentFile,
  exportDocumentVersion,
  downloadExport,
  ...pageImages,
  downloadWorkflowImage,
  downloadSignatureImage,
  uploadDetachedSignature,
];
