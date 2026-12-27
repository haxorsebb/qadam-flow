// @vitest-environment jsdom
import {
  FlowOperationType,
  FlowStatus,
  FlowTriggerType,
  FlowVersionState,
} from '@aiqadam/shared';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act } from 'react';
import { createRoot, Root } from 'react-dom/client';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { FlowErrorHandlerDialog } from '@/app/builder/flow-error-handler-dialog';

const { list } = vi.hoisted(() => ({ list: vi.fn() }));
vi.mock('@/features/flows/api/flows-api', () => ({ flowsApi: { list } }));
vi.mock('i18next', async (importOriginal) => ({
  ...(await importOriginal<typeof import('i18next')>()),
  t: (key: string, values?: { name: string }) =>
    key.replace('{name}', values?.name ?? ''),
}));

const state = {
  flow: { projectId: 'project', id: 'source' },
  flowVersion: { errorHandlerExternalId: null as string | null },
  queueHalted: false,
  applyOperation: vi.fn(),
};
vi.mock('@/app/builder/builder-hooks', () => ({
  useBuilderStateContext: (selector: (value: typeof state) => unknown) =>
    selector(state),
}));

function flow(id: string, triggerName = 'flowError') {
  return {
    id,
    projectId: 'project',
    externalId: 'ref-' + id,
    publishedVersionId: 'v1',
    status: FlowStatus.ENABLED,
    version: {
      id: 'v1',
      state: FlowVersionState.LOCKED,
      displayName: id,
      trigger: {
        type: FlowTriggerType.PIECE,
        settings: { qadamName: '@aiqadam/qadam-subflows', triggerName },
      },
    },
  };
}

let root: Root | undefined;
const onOpenChange = vi.fn();

beforeAll(() => {
  Object.assign(globalThis, {
    IS_REACT_ACT_ENVIRONMENT: true,
    ResizeObserver: class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  });
  Element.prototype.scrollIntoView = () => {};
  Element.prototype.hasPointerCapture = () => false;
  Element.prototype.releasePointerCapture = () => {};
});

async function mount(initial: string | null = null) {
  state.flowVersion.errorHandlerExternalId = initial;
  const container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  const mountDialog = () => {
    root?.render(
      <QueryClientProvider client={client}>
        <FlowErrorHandlerDialog open onOpenChange={onOpenChange} />
      </QueryClientProvider>,
    );
  };
  await act(mountDialog);
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

afterEach(async () => {
  await act(async () => root?.unmount());
  root = undefined;
  state.queueHalted = false;
  document.body.replaceChildren();
  vi.resetAllMocks();
});

const save = () =>
  [...document.querySelectorAll('button')].find(
    (item) => item.textContent === 'Save',
  )!;
const picker = () => document.querySelector('[role="combobox"]')!;
const options = () => [...document.querySelectorAll('[role="option"]')];
const option = (name: string) =>
  options().find((item) => item.textContent === name)!;

async function pressEnter(element: Element) {
  await act(async () => {
    element.dispatchEvent(
      new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }),
    );
  });
}

async function selectAndSave(name: string) {
  await pressEnter(option(name));
  await act(async () => {
    save().click();
  });
}

describe('Error workflow selection', () => {
  it('walks published pages, excludes other projects, self, drafts and ordinary subflows, and saves an external id', async () => {
    list
      .mockResolvedValueOnce({
        data: [
          flow('source'),
          flow('callable', 'callableFlow'),
          { ...flow('foreign'), projectId: 'elsewhere' },
          { ...flow('draft'), publishedVersionId: null },
          { ...flow('paused'), status: FlowStatus.DISABLED },
        ],
        next: 'next',
      })
      .mockResolvedValueOnce({ data: [flow('quarantine')], next: null });
    await mount();
    expect(list).toHaveBeenLastCalledWith(
      expect.objectContaining({
        projectId: 'project',
        cursor: 'next',
        versionState: FlowVersionState.LOCKED,
      }),
    );
    expect(picker()).toHaveAccessibleName('Flow');
    expect(save()).toBeDisabled();
    await pressEnter(picker());
    expect(options().map((item) => item.textContent)).toEqual([
      'None',
      'paused (inactive)',
      'quarantine',
    ]);
    expect(option('paused (inactive)')).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    await selectAndSave('quarantine');
    expect(state.applyOperation).toHaveBeenCalledWith(
      {
        type: FlowOperationType.UPDATE_ERROR_HANDLER,
        request: { errorHandlerExternalId: 'ref-quarantine' },
      },
      expect.any(Function),
      expect.any(Function),
    );
    expect(onOpenChange).not.toHaveBeenCalled();
    await act(async () => {
      state.applyOperation.mock.calls[0][1]();
    });
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it('can clear a deleted target without first choosing a replacement', async () => {
    list.mockResolvedValue({ data: [], next: null });
    await mount('deleted');
    expect(picker()).toHaveTextContent('Flow not found');
    await pressEnter(picker());
    await selectAndSave('None');
    expect(state.applyOperation.mock.calls[0][0]).toEqual({
      type: FlowOperationType.UPDATE_ERROR_HANDLER,
      request: { errorHandlerExternalId: null },
    });
  });

  it('blocks another edit if the builder halted after a failed save', async () => {
    list.mockResolvedValue({ data: [flow('quarantine')], next: null });
    state.queueHalted = true;
    await mount('ref-quarantine');
    expect(picker()).toHaveTextContent('quarantine');
    expect(picker()).toBeDisabled();
    expect(save()).toBeDisabled();
    expect(document.querySelector('[role="alert"]')).toHaveTextContent(
      'This change was not saved. Refresh the page to try again.',
    );
  });

  it('does not silently clear the current assignment on a failed lookup', async () => {
    list.mockRejectedValue(new Error('offline'));
    await mount('ref-previous');
    expect(document.querySelector('[role="alert"]')).toHaveTextContent(
      'Could not load error workflows.',
    );
    expect(save()).toBeDisabled();
    expect(state.applyOperation).not.toHaveBeenCalled();
  });
});
