import { createAction } from '@aiqadam/qadams-framework';
import { AuthenticationType, httpClient, HttpMethod } from '@aiqadam/qadams-common';

export const getFailedExecution = createAction({
  name: 'getFailedExecution',
  displayName: 'Get Failed Execution',
  description: 'Read the original trigger and step data for this Flow Error event. Check status before using steps. STALE or MISSING requires manual review.',
  props: {},
  async test() {
    return { status: 'MISSING', steps: {} };
  },
  async run({ server, run }) {
    const result = await httpClient.sendRequest({
      method: HttpMethod.GET,
      url: `${server.apiUrl}v1/engine/failed-execution`,
      headers: { 'x-qadam-handler-run-id': run.id },
      authentication: { type: AuthenticationType.BEARER_TOKEN, token: server.token },
    });
    return result.body;
  },
});
