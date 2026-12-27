import { ExecutionType, FlowRun, FlowRunDispatchMode, FlowRunStatus, isNil, RunEnvironment, StreamStepProgress } from '@aiqadam/shared'
import { FastifyBaseLogger, FastifyInstance } from 'fastify'
import { EntityManager, LessThanOrEqual } from 'typeorm'
import { transaction } from '../../../core/db/transaction'
import { distributedStore } from '../../../database/redis-connections'
import { projectService } from '../../../project/project-service'
import { redisMetadataKey, RunsMetadataUpsertData } from '../../../workers/job'
import { jobQueue } from '../../../workers/job-queue/job-queue'
import { FlowRunEntity } from '../flow-run-entity'
import { addToQueue } from '../flow-run-service'
import { flowRunSideEffects } from '../flow-run-side-effects'
import { resolveHandler } from './configuration'
import { FlowErrorDispatch } from './dispatch-entity'
import { dispatchRepo } from './outbox'

const POLL_MS = 2000
const BATCH_SIZE = 25

// Only the next poll is scheduled. Shutdown waits for a drain already in progress.
export function startFlowErrorDispatcher(app: FastifyInstance): void {
    let stopping = false
    let current: Promise<void> | undefined
    const poll = async (): Promise<void> => {
        try {
            await dispatchDueFailures(app.log)
        }
        catch (error) {
            app.log.error({ error }, 'Could not poll flow error dispatches')
        }
        finally {
            if (!stopping) {
                timer = schedule()
            }
        }
    }
    const schedule = (): NodeJS.Timeout => setTimeout(() => {
        current = poll()
    }, POLL_MS).unref()
    let timer = schedule()
    app.addHook('onClose', async () => {
        stopping = true
        clearTimeout(timer)
        await current
    })
}

export async function dispatchDueFailures(log: FastifyBaseLogger): Promise<void> {
    const due = await dispatchRepo().find({
        select: { id: true },
        where: { nextAttempt: LessThanOrEqual(new Date()) },
        order: { nextAttempt: 'ASC' },
        take: BATCH_SIZE,
    })
    for (const { id } of due) {
        try {
            // Commit the reserved child before enqueue. The worker's engine token can
            // therefore resolve its own association even before the enqueue returns.
            const prepared = await transaction(async manager => {
                const dispatch = await lockDue(manager, id)
                if (isNil(dispatch)) {
                    return false
                }
                if (dispatch.state === 'READY') {
                    return true
                }
                return prepare(manager, dispatch, log)
            })
            if (!prepared) {
                continue
            }
            const started = await transaction(async manager => {
                const dispatch = await lockDue(manager, id)
                if (dispatch?.state !== 'READY') {
                    return null
                }
                return enqueue(manager, dispatch, log)
            })
            if (!isNil(started)) {
                await flowRunSideEffects(log).onStart(started)
            }
        }
        catch (error) {
            log.error({ dispatchId: id, error }, 'Flow error dispatch failed')
            // Never reopen a completed dispatch (including a failing onStart hook).
            await dispatchRepo().createQueryBuilder().update().set({
                attempts: () => 'attempts + 1',
                diagnostic: 'DISPATCH_RETRY',
                nextAttempt: () => 'now() + interval \'2 seconds\' * power(2, least(attempts, 8))',
            }).where('id = :id AND "nextAttempt" IS NOT NULL', { id }).execute()
        }
    }
}

async function lockDue(manager: EntityManager, id: string): Promise<FlowErrorDispatch | null> {
    return dispatchRepo(manager).findOne({
        where: { id, nextAttempt: LessThanOrEqual(new Date()) },
        lock: { mode: 'pessimistic_write', onLocked: 'skip_locked' },
    })
}

async function skip(manager: EntityManager, dispatch: FlowErrorDispatch, log: FastifyBaseLogger, diagnostic: string): Promise<false> {
    await dispatchRepo(manager).update(dispatch.id, { state: 'SKIPPED', nextAttempt: null, diagnostic })
    log.warn({ dispatchId: dispatch.id, sourceRunId: dispatch.sourceRunId, diagnostic }, 'Flow error handler skipped')
    return false
}

async function prepare(manager: EntityManager, dispatch: FlowErrorDispatch, log: FastifyBaseLogger): Promise<boolean> {
    const { id, sourceRunId, projectId, event, handlerExternalId } = dispatch
    const runs = manager.getRepository(FlowRunEntity)
    const source = await runs.findOne({
        where: { id: sourceRunId, projectId },
        select: { id: true, retryGeneration: true, status: true, parentRunId: true, inheritedRunLocale: true },
    })
    if (isNil(source)) {
        return skip(manager, dispatch, log, 'SOURCE_MISSING')
    }

    // #584 suppresses the intermediate reports of quick retries. Older delayed jobs
    // can still report INTERNAL_ERROR before BullMQ marks the failure final.
    if (event.status === FlowRunStatus.INTERNAL_ERROR && source.retryGeneration === dispatch.generation) {
        const job = await jobQueue(log).getSharedQueue().getJob(sourceRunId)
        const pending = await distributedStore.hgetJson<RunsMetadataUpsertData>(redisMetadataKey(sourceRunId))
        if ((!isNil(job) && isNil(job.finishedOn)) || !isNil(pending?.status)) {
            await dispatchRepo(manager).update(id, { nextAttempt: new Date(Date.now() + POLL_MS) })
            return false
        }
        if (source.status !== event.status) {
            return skip(manager, dispatch, log, 'RECOVERED')
        }
    }
    if (!isNil(source.parentRunId) && await hasHandlerAncestor(manager, source.parentRunId, projectId)) {
        return skip(manager, dispatch, log, 'HANDLER_DESCENDANT')
    }
    const target = await resolveHandler(projectId, handlerExternalId, manager)
    if (isNil(target) || target.flowId === event.flowId) {
        return skip(manager, dispatch, log, 'HANDLER_UNAVAILABLE')
    }
    await runs.insert({
        id,
        projectId,
        flowId: target.flowId,
        flowVersionId: target.id,
        parentRunId: sourceRunId,
        failParentOnFailure: false,
        inheritedRunLocale: source.inheritedRunLocale,
        dispatchMode: FlowRunDispatchMode.enum.QUEUE,
        status: FlowRunStatus.QUEUED,
        environment: RunEnvironment.PRODUCTION,
        tags: [],
    })
    await dispatchRepo(manager).update(id, { state: 'READY', diagnostic: null })
    return true
}

// UNION (not UNION ALL) also terminates if old records have cyclic parent references.
async function hasHandlerAncestor(manager: EntityManager, parent: string, projectId: string): Promise<boolean> {
    const rows: unknown[] = await manager.query(`
        WITH RECURSIVE ancestors AS (
            SELECT id, "parentRunId" FROM flow_run WHERE id = $1 AND "projectId" = $2
            UNION
            SELECT r.id, r."parentRunId" FROM flow_run r
              JOIN ancestors a ON r.id = a."parentRunId" WHERE r."projectId" = $2
        )
        SELECT 1 FROM ancestors JOIN flow_error_dispatch d USING (id)
        WHERE d."projectId" = $2 LIMIT 1
    `, [parent, projectId])
    return rows.length > 0
}

async function enqueue(manager: EntityManager, dispatch: FlowErrorDispatch, log: FastifyBaseLogger): Promise<FlowRun | null> {
    const { id, projectId, event } = dispatch
    const child = await manager.getRepository(FlowRunEntity).findOneBy({ id, projectId })
    if (isNil(child)) {
        await skip(manager, dispatch, log, 'HANDLER_DELETED')
        return null
    }
    const queue = jobQueue(log).getSharedQueue()
    // Reconcile an accepted BEGIN after lost acknowledgement before revalidation.
    // Waitpoint resumes reuse the job id and must never be resubmitted as BEGIN.
    const unsent = child.status === FlowRunStatus.QUEUED
        && await queue.getDeduplicationJobId('failure-' + id) !== id && isNil(await queue.getJob(id))
    if (unsent) {
        const target = await resolveHandler(projectId, dispatch.handlerExternalId, manager)
        if (isNil(target) || target.flowId !== child.flowId) {
            await manager.getRepository(FlowRunEntity).update({ id, projectId, status: FlowRunStatus.QUEUED }, {
                status: FlowRunStatus.CANCELED, finishTime: new Date().toISOString(),
            })
            await skip(manager, dispatch, log, 'HANDLER_UNAVAILABLE')
            return null
        }
        if (child.flowVersionId !== target.id) {
            await manager.getRepository(FlowRunEntity).update({ id, projectId }, { flowVersionId: target.id })
            // Commit the refreshed version before sending it. If Redis accepts a job
            // and its acknowledgement is lost, the run must still name that version.
            return null
        }
        await addToQueue({
            errorDispatch: true,
            flowRun: child,
            platformId: await projectService(log).getPlatformId(projectId),
            executionType: ExecutionType.BEGIN,
            payload: event,
            executeTrigger: false,
            streamStepProgress: StreamStepProgress.NONE,
            workerHandlerId: undefined,
            httpRequestId: undefined,
            inheritedRunLocale: child.inheritedRunLocale ?? undefined,
        }, log)
    }
    await dispatchRepo(manager).update(id, { state: 'DISPATCHED', nextAttempt: null, diagnostic: null })
    return unsent ? child : null
}
