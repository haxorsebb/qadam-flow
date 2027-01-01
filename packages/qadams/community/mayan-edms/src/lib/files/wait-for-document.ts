import { createAction, Property } from '@aiqadam/qadams-framework';
import { mayanAuth } from '../auth';
import { mayanClient } from '../common/client';
import { mayanProps } from '../common/props';
import { DocumentState, transfer } from './transfer';

const POLL_INTERVAL_MS = 1500;

export const waitForDocument = createAction({
  name: 'wait_for_document',
  displayName: 'Wait for document',
  description:
    'Check the uploaded bytes and requested version. Continue on ready. For pending, check the same receipt again without uploading. OCR and indexing can still be running.',
  auth: mayanAuth,
  props: {
    receipt: Property.ShortText({
      displayName: 'Upload receipt',
      description:
        'Select receipt from an upload or previous wait step using the same Mayan connection.',
      required: true,
    }),
    requireReady: Property.Checkbox({
      displayName: 'Stop on timeout',
      description:
        'Stop the flow before later steps use a pending file. Leave off to handle a pending result with a branch.',
      required: false,
      defaultValue: false,
    }),
    timeoutSeconds: Property.Number({
      displayName: 'Maximum wait in seconds',
      description: 'Choose a whole number from 1 to 120. Keep this below your flow timeout.',
      required: true,
      defaultValue: 30,
    }),
  },
  outputSchema: {
    fields: [
      { key: 'status' },
      { key: 'documentId', format: 'number' },
      { key: 'fileId', format: 'number' },
      { key: 'versionId', format: 'number' },
      { key: 'sha256' },
      { key: 'receipt' },
    ],
  },
  async run({ auth, propsValue }) {
    const { receipt, timeoutSeconds = 30 } = propsValue;
    if (!Number.isInteger(timeoutSeconds) || timeoutSeconds < 1 || timeoutSeconds > 120) {
      throw new Error('Choose a maximum wait between 1 and 120 seconds.');
    }
    const { documentId, sha256, previousFileId, previousVersionId, mode } =
      transfer.readReceipt(receipt);
    const result = { documentId, sha256, receipt };
    const deadline = Date.now() + timeoutSeconds * 1000;
    while (Date.now() < deadline) {
      const doc = await mayanClient.request<DocumentState>({
        auth: auth.props,
        path: `documents/${documentId}/`,
        options: {
          timeout: Math.max(1, deadline - Date.now()),
        },
      });
      if (doc?.id !== documentId) {
        throw new Error(`The response does not identify document ${documentId}.`);
      }
      const file = doc.file_latest;
      const versionId = doc.version_active ? mayanProps.id(doc.version_active.id) : null;
      if (file && mayanProps.id(file.id) !== previousFileId && file.checksum) {
        if (file.checksum !== sha256) {
          throw new Error(
            `The latest file of document ${documentId} differs from the upload. Check concurrent changes before proceeding.`
          );
        }
        // Mayan stores a file before creating its version. The keep action
        // explicitly skips version creation, including on an empty document.
        if (mode === 'keep' || (versionId && versionId !== previousVersionId)) {
          return { ...result, status: 'ready', fileId: file.id, versionId };
        }
      }
      const remaining = deadline - Date.now();
      if (remaining <= POLL_INTERVAL_MS) break;
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    if (propsValue.requireReady === true) {
      throw new Error(
        'Document ' +
          documentId +
          ' is still pending. Resume Wait for document with receipt ' +
          receipt +
          '. Do not submit the upload again.'
      );
    }
    return { ...result, status: 'pending', fileId: null, versionId: null };
  },
});
