import { FlowRun, FlowRunStatus, isNil, RunEnvironment } from '@aiqadam/shared'
import type { FailureEvent } from './dispatch-entity'

// Never forward arbitrary exception text, stacks, input, headers or internal diagnostics.
// Step names are the version's identifiers, not the position or a unique display label.
const reasons: Partial<Record<FlowRunStatus, string>> = {
    [FlowRunStatus.FAILED]: 'The workflow failed.',
    [FlowRunStatus.TIMEOUT]: 'The execution timed out.',
    [FlowRunStatus.MEMORY_LIMIT_EXCEEDED]: 'The execution exceeded its memory limit.',
    [FlowRunStatus.LOG_SIZE_EXCEEDED]: 'The execution exceeded its log size limit.',
    [FlowRunStatus.QUOTA_EXCEEDED]: 'The execution exceeded its quota.',
    [FlowRunStatus.INTERNAL_ERROR]: 'An internal error stopped execution.',
}

export function isFailure(status?: FlowRunStatus): boolean {
    return !isNil(status) && Object.hasOwn(reasons, status)
}

export function failureEvent(run: FlowRun): FailureEvent | null {
    if (run.environment !== RunEnvironment.PRODUCTION || !isNil(run.stepNameToTest) || isNil(run.finishTime)) {
        return null
    }
    const message = reasons[run.status]
    if (isNil(message)) {
        return null
    }
    return {
        projectId: run.projectId,
        runId: run.id,
        flowId: run.flowId,
        flowVersionId: run.flowVersionId,
        finishTime: new Date(run.finishTime).toISOString(),
        status: run.status,
        failedStep: isNil(run.failedStep) ? undefined : {
            name: run.failedStep.name,
            displayName: run.failedStep.displayName,
        },
        error: { message },
    }
}
