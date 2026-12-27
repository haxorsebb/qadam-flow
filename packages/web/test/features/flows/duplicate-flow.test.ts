import {
  EmptyTrigger,
  FlowOperationType,
  FlowTriggerType,
} from '@aiqadam/shared';
import { describe, expect, it, vi } from 'vitest';

import { flowsApi } from '@/features/flows/api/flows-api';

const { post } = vi.hoisted(() => ({ post: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { post } }));
vi.mock('@/components/ui/sonner', () => ({ UNSAVED_CHANGES_TOAST: {} }));

const flow = { projectId: 'local', folderId: 'folder' };
const version = {
  id: 'selected',
  displayName: 'Invoices',
  trigger: {
    type: FlowTriggerType.EMPTY,
    name: 'trigger',
    displayName: 'Trigger',
    settings: {},
    valid: false,
    lastUpdatedDate: '2026-01-01T00:00:00Z',
  } satisfies EmptyTrigger,
  schemaVersion: '32',
  notes: [],
  localeSource: 'de',
};

describe('Duplicate flow', () => {
  it.each(['handler', null])(
    'copies the selected version with handler %s',
    async (errorHandlerExternalId) => {
      post
        .mockReset()
        .mockResolvedValueOnce({ id: 'copy' })
        .mockResolvedValueOnce({ id: 'copy' });
      await flowsApi.duplicate({
        flow,
        version: { ...version, errorHandlerExternalId },
      });
      expect(post).toHaveBeenNthCalledWith(1, '/v1/flows', {
        ...flow,
        displayName: 'Invoices - Copy',
      });
      expect(post).toHaveBeenNthCalledWith(2, '/v1/flows/copy', {
        type: FlowOperationType.IMPORT_FLOW,
        copyErrorHandlerFromVersionId: errorHandlerExternalId
          ? version.id
          : undefined,
        request: {
          displayName: 'Invoices - Copy',
          trigger: version.trigger,
          schemaVersion: '32',
          notes: [],
          localeSource: 'de',
        },
      });
    }
  );
});
