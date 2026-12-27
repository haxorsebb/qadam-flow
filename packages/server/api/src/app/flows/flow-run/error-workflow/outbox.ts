import { apId, FlowRun, FlowRunStatus, FlowVersionState, isFlowErrorTrigger, isNil } from '@aiqadam/shared'
import { EntityManager } from 'typeorm'
import { repoFactory } from '../../../core/db/repo-factory'
import { transaction } from '../../../core/db/transaction'
import { FlowVersionEntity } from '../../flow-version/flow-version-entity'
import { FlowRunEntity } from '../flow-run-entity'
import { FlowErrorDispatchEntity } from './dispatch-entity'
import { failureEvent, isFailure } from './failure'

export const dispatchRepo = repoFactory(FlowErrorDispatchEntity)

// The metadata worker can insert a complete run in one flush or update an earlier row.
// In either case commit a failure and its delivery intent together, before consuming Redis.
export async function persistRunResult<T extends FlowRun | null>(
    status: FlowRunStatus | undefined,
    persist: (manager?: EntityManager) => Promise<T>,
): Promise<T> {
    if (!isFailure(status)) {
        return persist()
    }
    return transaction(async manager => {
        const run = await persist(manager)
        if (!isNil(run)) {
            await recordFailure(manager, run)
        }
        return run
    })
}

async function recordFailure(manager: EntityManager, run: FlowRun): Promise<void> {
    const event = failureEvent(run)
    if (isNil(event)) {
        return
    }
    const version = await manager.getRepository(FlowVersionEntity).findOne({
        where: { id: run.flowVersionId, flowId: run.flowId, state: FlowVersionState.LOCKED },
        select: { errorHandlerExternalId: true, trigger: true },
    })
    if (isNil(version?.errorHandlerExternalId) || isFlowErrorTrigger(version.trigger)) {
        return
    }
    const { retryGeneration } = await manager.getRepository(FlowRunEntity).findOneOrFail({
        where: { id: run.id, projectId: run.projectId },
        select: { id: true, retryGeneration: true },
    })
    await dispatchRepo(manager).createQueryBuilder().insert().values({
        id: apId(),
        sourceRunId: run.id,
        generation: retryGeneration,
        projectId: run.projectId,
        handlerExternalId: version.errorHandlerExternalId,
        event,
        state: 'PENDING',
        nextAttempt: new Date(),
    }).orUpdate(['event', 'nextAttempt'], ['sourceRunId', 'generation'], {
        // Old delayed jobs can report a transient INTERNAL_ERROR. Only while
        // still pending can the actual terminal outcome replace that report.
        overwriteCondition: {
            where: 'flow_error_dispatch.state = \'PENDING\' AND flow_error_dispatch.event->>\'status\' = \'INTERNAL_ERROR\'',
        },
    }).execute()
}
