import { ErrorCode, ExecutionType, FlowActionType, FlowRunStatus, isNil, logRedaction, QadamFlowError, REDACTED_VALUE, RunEnvironment, StepLogPolicy, StepOutput } from '@aiqadam/shared'
import { FastifyBaseLogger } from 'fastify'
import { In } from 'typeorm'
import { repoFactory } from '../../../core/db/repo-factory'
import { system } from '../../../helper/system/system'
import { AppSystemProp } from '../../../helper/system/system-props'
import { jobQueue } from '../../../workers/job-queue/job-queue'
import { FlowVersionEntity } from '../../flow-version/flow-version-entity'
import { FlowRunEntity } from '../flow-run-entity'
import { isOutsideRetentionWindow, readLogsFile } from '../flow-run-service'
import { FlowErrorDispatch } from './dispatch-entity'
import { dispatchRepo } from './outbox'

const runs = repoFactory(FlowRunEntity)

type SourceCheck = { status: 'AVAILABLE', fileId: string } | { status: 'MISSING' | 'STALE' }
type FailedExecution = { status: SourceCheck['status'], steps: Record<string, unknown> }

// The engine principal is minted for a job, not for the run mentioned in its payload.
// In particular, a normal subflow passing a forged runId or parentRunId has no grant.
export async function getFailedExecution(log: FastifyBaseLogger, projectId: string, handlerId: string, currentRun: string | string[] | undefined): Promise<FailedExecution> {
    const dispatch = await dispatchRepo().findOneBy({
        id: handlerId, projectId, state: In(['READY', 'DISPATCHED']),
    })
    if (currentRun !== handlerId || isNil(dispatch) || !await activeHandler(log, dispatch)) {
        throw new QadamFlowError({ code: ErrorCode.AUTHORIZATION, params: { message: 'A running Flow Error handler is required.' } })
    }

    const before = await checkSource(dispatch)
    if (before.status !== 'AVAILABLE') {
        return { status: before.status, steps: {} }
    }
    const file = await readLogsFile(log, before.fileId, projectId)
    // A FROM_FAILED_STEP retry may replace the bytes in the same file while it is being read.
    const after = await checkSource(dispatch)
    if (after.status !== 'AVAILABLE') {
        return { status: after.status, steps: {} }
    }
    if (before.fileId !== after.fileId) {
        return { status: 'STALE', steps: {} }
    }
    const steps = file?.executionState?.steps
    if (isNil(steps) || Object.keys(steps).length === 0) {
        return { status: 'MISSING', steps: {} }
    }
    // A worker-side timeout may leave the last pause checkpoint in storage. Its
    // outputs are readable for RESUME, so apply the executed version's log policy again.
    const version = await repoFactory(FlowVersionEntity)().findOne({
        where: { id: dispatch.event.flowVersionId, flowId: dispatch.event.flowId },
        select: { trigger: true },
    })
    if (isNil(version)) {
        return { status: 'MISSING', steps: {} }
    }
    const stepLogPolicy = logRedaction.buildStepLogPolicy(version)
    const redacted = logRedaction.redactStepsForLog({ steps, stepLogPolicy })
    return { status: 'AVAILABLE', steps: retainedSteps(redacted, stepLogPolicy) }
}

async function activeHandler(log: FastifyBaseLogger, dispatch: FlowErrorDispatch): Promise<boolean> {
    const handler = await runs().findOne({
        where: {
            id: dispatch.id, projectId: dispatch.projectId, environment: RunEnvironment.PRODUCTION,
            parentRunId: dispatch.sourceRunId,
        },
        select: { id: true, status: true },
    })
    if (handler?.status !== FlowRunStatus.PAUSED) {
        return handler?.status === FlowRunStatus.QUEUED || handler?.status === FlowRunStatus.RUNNING
    }
    // A resumed step may run before the metadata worker has flushed RUNNING.
    const job = await jobQueue(log).getSharedQueue().getJob(handler.id)
    return job?.data.executionType === ExecutionType.RESUME && job.data.projectId === dispatch.projectId && await job.isActive()
}

async function checkSource(dispatch: FlowErrorDispatch): Promise<SourceCheck> {
    const { event, projectId, sourceRunId } = dispatch
    const source = await runs().findOne({
        where: { id: sourceRunId, projectId, environment: RunEnvironment.PRODUCTION },
        select: {
            id: true, retryGeneration: true, flowVersionId: true, flowId: true,
            status: true, finishTime: true, logsFileId: true, created: true,
        },
    })
    if (isNil(source) || isOutsideRetentionWindow(source.created, system.getNumberOrThrow(AppSystemProp.EXECUTION_DATA_RETENTION_DAYS))) {
        return { status: 'MISSING' } as const
    }
    if (source.retryGeneration !== dispatch.generation || source.status !== event.status
        || source.flowId !== event.flowId || source.flowVersionId !== event.flowVersionId
        || isNil(source.finishTime) || new Date(source.finishTime).toISOString() !== event.finishTime) {
        return { status: 'STALE' } as const
    }
    return isNil(source.logsFileId) ? { status: 'MISSING' } as const : { status: 'AVAILABLE', fileId: source.logsFileId } as const
}

// Read only the retained journal. Never return the raw exception, code, flow settings,
// worker diagnostics or a retry payload. Keep redaction markers as written by the engine.
function retainedSteps(steps: Record<string, StepOutput>, policy: Map<string, StepLogPolicy>): Record<string, unknown> {
    return Object.fromEntries(Object.entries(steps).map(([name, step]) => {
        let output: unknown = step.output
        if (step.type === FlowActionType.LOOP_ON_ITEMS && Array.isArray(step.output?.iterations)) {
            const { item, index, iterations, collected, iterationStatus } = step.output
            output = { item, index, collected, iterationStatus, iterations: iterations.map(iteration => retainedSteps(iteration, policy)) }
        }
        const input = policy.get(name)?.logInput === false ? REDACTED_VALUE : step.input
        return [name, { type: step.type, status: step.status, input, output, outputType: step.outputType }]
    }))
}
