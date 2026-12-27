import { createTrigger, TriggerStrategy } from '@aiqadam/qadams-framework';

export const flowError = createTrigger({
  name: 'flowError',
  displayName: 'Flow Error',
  description: 'Runs when a published flow using this error workflow fails. Add Get Failed Execution to read its retained data.',
  type: TriggerStrategy.MANUAL,
  requireAuth: false,
  props: {},
  sampleData: {
    projectId: 'example-project',
    flowId: 'example-flow',
    flowVersionId: 'example-version',
    runId: 'example-run',
    status: 'FAILED',
    finishTime: '2026-01-01T00:00:00.000Z',
    failedStep: { name: 'step_1', displayName: 'Code' },
    error: { message: 'The workflow failed.' },
  },
  async onEnable() {},
  async onDisable() {},
  // The trusted dispatcher supplies the trigger output directly. There is no listener.
  async run() {
    return [];
  },
});
