import { FlowTriggerType, FlowsContext } from '@aiqadam/qadams-framework'
import { AuthenticationType, httpClient, HttpMethod } from '@aiqadam/qadams-common'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { getFailedExecution } from '../src/lib/actions/get-failed-execution'
import { listFlowsWithSubflowTrigger } from '../src/lib/common'
import { flowError } from '../src/lib/triggers/flow-error'

afterEach(() => {
    vi.restoreAllMocks()
})

describe('Flow Error', () => {
    it('never appears as an ordinary Call Flow target', async () => {
        const data = ['callableFlow', flowError.name].map(triggerName => ({
            version: { trigger: { type: FlowTriggerType.PIECE, settings: { qadamName: '@aiqadam/qadam-subflows', triggerName } } },
        }))
        const flowsContext = { list: async () => ({ data }) } as unknown as FlowsContext
        expect(await listFlowsWithSubflowTrigger({ flowsContext })).toEqual([data[0]])
    })

    it('only sends the engine credentials and the actual handler identity to the internal endpoint', async () => {
        const body = { status: 'STALE', steps: {} }
        const request = vi.spyOn(httpClient, 'sendRequest').mockResolvedValue({ body, status: 200, headers: {} })
        const context = {
            server: { apiUrl: 'https://internal.invalid/api/', token: 'test-token' },
            run: { id: 'handler' },
            propsValue: { runId: 'untrusted' },
        } as unknown as Parameters<typeof getFailedExecution.run>[0]
        expect(await getFailedExecution.run(context)).toEqual(body)
        expect(request).toHaveBeenCalledWith({
            method: HttpMethod.GET,
            url: 'https://internal.invalid/api/v1/engine/failed-execution',
            headers: { 'x-qadam-handler-run-id': 'handler' },
            authentication: { type: AuthenticationType.BEARER_TOKEN, token: 'test-token' },
        })
    })
})
