import { FlowRunStatus } from '@aiqadam/shared'
import { EngineConstants } from '../../src/lib/handler/context/engine-constants'
import { FlowExecutorContext } from '../../src/lib/handler/context/flow-execution-context'
import { qadamExecutor } from '../../src/lib/handler/qadam-executor'
import { buildQadamAction, generateMockEngineConstants } from './test-helper'

describe('Flow Error handler context', () => {
    it.each(['inline child', 'agent tool'])('does not share the parent journal with an %s', async (caller) => {
        const constants = caller === 'inline child'
            ? generateMockEngineConstants({ isInlineChild: true })
            : EngineConstants.fromAgentToolCall({ parent: generateMockEngineConstants(), insideConcurrentIteration: false })

        const result = await qadamExecutor.handle({
            action: buildQadamAction({
                name: 'read_journal',
                qadamName: '@aiqadam/qadam-subflows',
                actionName: 'getFailedExecution',
                input: {},
            }),
            executionState: FlowExecutorContext.empty(),
            constants,
        })
        expect(result.verdict.status).toBe(FlowRunStatus.FAILED)
        expect(result.steps.read_journal.errorMessage).toContain('must run directly in a Flow Error workflow')
    })
})
