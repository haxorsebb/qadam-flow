import {
    apId, FileCompression, FileType, Flow, FlowOperationType, FlowRetryStrategy, FlowRun, FlowRunStatus,
    FlowStatus, FlowTriggerType, FlowVersionState, Permission, RunEnvironment,
} from '@aiqadam/shared'
import { FastifyInstance, LightMyRequestResponse } from 'fastify'
import { accessTokenManager } from '../../../../../src/app/authentication/lib/access-token-manager'
import { distributedStore } from '../../../../../src/app/database/redis-connections'
import { FlowErrorDispatch } from '../../../../../src/app/flows/flow-run/error-workflow/dispatch-entity'
import { dispatchDueFailures } from '../../../../../src/app/flows/flow-run/error-workflow/dispatcher'
import { failureEvent } from '../../../../../src/app/flows/flow-run/error-workflow/failure'
import * as runService from '../../../../../src/app/flows/flow-run/flow-run-service'
import { runsMetadataQueue } from '../../../../../src/app/flows/flow-run/flow-runs-queue'
import { redisMetadataKey, RunsMetadataUpsertData } from '../../../../../src/app/workers/job'
import { jobQueue } from '../../../../../src/app/workers/job-queue/job-queue'
import { db } from '../../../../helpers/db'
import { createMockFile, createMockFlow, createMockFlowRun, createMockFlowVersion, createMockProjectRole } from '../../../../helpers/mocks'
import { createMemberContext, createTestContext, TestContext } from '../../../../helpers/test-context'
import { setupTestEnvironment, teardownTestEnvironment } from '../../../../helpers/test-setup'

let app: FastifyInstance
let ctx: TestContext

beforeAll(async () => {
    app = await setupTestEnvironment()
})

afterAll(teardownTestEnvironment)

beforeEach(async () => {
    ctx = await createTestContext(app)
})

const document = { claimedPath: '/data/ingress/processing/fixture.pdf', metadata: { type: 'invoice', reference: 'TEST-001' } }
const failedStep = { name: 'step_1', displayName: 'Code', message: 'secret stack' }

type Published = Flow & { flowVersionId: string }

async function published(handler?: string, projectId = ctx.project.id): Promise<Published> {
    const flow = createMockFlow({ projectId, status: FlowStatus.ENABLED })
    await db.save('flow', flow)
    const version = createMockFlowVersion({
        flowId: flow.id, state: FlowVersionState.LOCKED, valid: true,
        trigger: {
            name: 'trigger', type: FlowTriggerType.PIECE, displayName: 'Start', valid: true, lastUpdatedDate: new Date().toISOString(),
            settings: {
                qadamName: handler ? '@aiqadam/qadam-webhook' : '@aiqadam/qadam-subflows',
                triggerName: handler ? 'catch_webhook' : 'flowError',
                input: handler ? { authType: 'none' } : {}, propertySettings: {}, qadamVersion: handler ? '0.1.38' : '0.4.17',
            },
        },
    })
    await db.save('flow_version', { ...version, errorHandlerExternalId: handler ?? null })
    await db.update('flow', flow.id, { publishedVersionId: version.id })
    return { ...flow, flowVersionId: version.id }
}

async function execution(source: Published, parentRunId?: string): Promise<FlowRun> {
    const projectId = ctx.project.id
    const steps = {
        trigger: { type: 'PIECE_TRIGGER', status: 'SUCCEEDED', input: {}, output: { body: { probe: 'failure-context-002' } } },
        step_2: { type: 'CODE', status: 'SUCCEEDED', input: { value: 42 }, output: { document } },
        step_1: { type: 'CODE', status: 'FAILED', input: {}, errorMessage: failedStep.message },
    }
    const file = createMockFile({
        projectId, platformId: ctx.platform.id, type: FileType.FLOW_RUN_LOG, compression: FileCompression.NONE,
        data: Buffer.from(JSON.stringify({ executionState: { steps } })),
    })
    await db.save('file', file)
    return createMockFlowRun({
        projectId, flowId: source.id, flowVersionId: source.flowVersionId, status: FlowRunStatus.FAILED,
        environment: RunEnvironment.PRODUCTION, logsFileId: file.id, parentRunId, finishTime: new Date().toISOString(),
    })
}

async function fail(run: FlowRun, generation = 0): Promise<FlowErrorDispatch> {
    const { id, projectId, flowId, flowVersionId, environment, logsFileId, parentRunId, created } = run
    await runsMetadataQueue(app.log).add({
        id, projectId, flowId, flowVersionId, environment, logsFileId, parentRunId, created, failedStep,
        status: FlowRunStatus.FAILED, finishTime: run.finishTime, tags: [], failParentOnFailure: false,
    })
    const key = { sourceRunId: id, generation }
    await vi.waitFor(async () => {
        await dispatchDueFailures(app.log)
        const row = await db.findOneBy<FlowErrorDispatch>('flow_error_dispatch', key)
        expect(row?.state).toMatch(/^(DISPATCHED|SKIPPED)$/)
    }, { timeout: 8000, interval: 100 })
    return db.findOneByOrFail<FlowErrorDispatch>('flow_error_dispatch', key)
}

async function consumed(runId: string): Promise<void> {
    await vi.waitFor(async () => {
        const pending = await distributedStore.hgetJson<RunsMetadataUpsertData>(redisMetadataKey(runId))
        expect(pending?.status).toBeUndefined()
    }, { timeout: 5000 })
}

async function readContext(jobId: string, projectId = ctx.project.id, suffix = '', currentRun = jobId): Promise<LightMyRequestResponse> {
    const token = await accessTokenManager(app.log).generateEngineToken({ jobId, projectId, platformId: ctx.platform.id })
    return app.inject({ method: 'GET', url: '/api/v1/engine/failed-execution' + suffix, headers: { authorization: 'Bearer ' + token, 'x-qadam-handler-run-id': currentRun } })
}

describe('Per-flow error workflows', () => {
    it('dispatches once after persistence, binds the log to that handler and detects a same-id retry', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const run = await execution(source)
        const dispatch = await fail(run)
        expect(dispatch.event).toMatchObject({ runId: run.id, failedStep: { name: 'step_1' } })
        expect(JSON.stringify(dispatch.event)).not.toContain('secret')
        const child = await db.findOneByOrFail<FlowRun>('flow_run', { id: dispatch.id })
        expect(child).toMatchObject({ parentRunId: run.id, failParentOnFailure: false, flowVersionId: handler.flowVersionId, status: 'QUEUED' })
        const job = await jobQueue(app.log).getSharedQueue().getJob(child.id)
        expect(job?.data).toMatchObject({ runId: child.id, executeTrigger: false, executionType: 'BEGIN' })
        const read = await readContext(child.id)
        expect(read.statusCode, read.body).toBe(200)
        expect(read.json()).toMatchObject({
            status: 'AVAILABLE',
            steps: {
                trigger: { output: { body: { probe: 'failure-context-002' } } },
                step_2: { input: { value: 42 }, output: { document } },
                step_1: { status: 'FAILED' },
            },
        })
        expect(read.body).not.toContain('secret')
        expect((await readContext(run.id)).statusCode).toBe(403)
        expect((await readContext(child.id, run.projectId, '', apId())).statusCode).toBe(403)
        expect((await readContext(child.id, apId())).statusCode).toBe(403)
        expect((await readContext(child.id, run.projectId, '?runId=' + run.id)).statusCode).toBe(400)
        expect((await ctx.get('/v1/engine/failed-execution')).statusCode).toBeGreaterThanOrEqual(400)
        await fail(run)
        await consumed(run.id)
        await vi.waitFor(async () => {
            const row = await db.findOneByOrFail<FlowRun>('flow_run', { id: run.id })
            expect(row.status).toBe(FlowRunStatus.FAILED)
        })
        expect(await db.find('flow_run', { parentRunId: run.id })).toHaveLength(1)
        const retry = await ctx.post('/v1/flow-runs/' + run.id + '/retry', { strategy: FlowRetryStrategy.FROM_FAILED_STEP, projectId: run.projectId })
        expect(retry.statusCode, retry.body).toBe(200)
        expect((await readContext(child.id)).json()).toEqual({ status: 'STALE', steps: {} })
        // Redis replay after a crash between the original database commit and acknowledgement.
        await runsMetadataQueue(app.log).add({
            id: run.id, projectId: run.projectId, status: FlowRunStatus.FAILED, finishTime: run.finishTime, failedStep,
        })
        await consumed(run.id)
        expect(await db.findOneBy('flow_run', { id: run.id })).toMatchObject({ status: 'QUEUED' })
        expect(await db.find('flow_error_dispatch', { sourceRunId: run.id })).toHaveLength(1)
        const another = await fail({ ...run, finishTime: new Date().toISOString() }, 1)
        expect(another.id).not.toBe(child.id)
        expect((await readContext(child.id)).json()).toEqual({ status: 'STALE', steps: {} })
    })

    it('keeps failures independent, reuses handlers and rejects descendants', async () => {
        const handler = await published()
        const first = await published(handler.externalId)
        const second = await published(handler.externalId)
        const source = await execution(first)
        await db.save('flow_run', { ...source, status: FlowRunStatus.RUNNING })
        const dispatched = await fail(source)
        const other = await fail(await execution(second))
        expect(other.state).toBe('DISPATCHED')
        expect(other.id).not.toBe(dispatched.id)
        const descendant = await fail(await execution(second, dispatched.id))
        expect(descendant).toMatchObject({ state: 'SKIPPED', diagnostic: 'HANDLER_DESCENDANT' })
        await db.update('flow_run', source.id, { logsFileId: null })
        expect((await readContext(dispatched.id)).json()).toEqual({ status: 'MISSING', steps: {} })
        await runsMetadataQueue(app.log).add({ id: dispatched.id, projectId: source.projectId, status: FlowRunStatus.FAILED, finishTime: new Date().toISOString() })
        await vi.waitFor(async () => {
            expect(await db.findOneBy('flow_run', { id: dispatched.id })).toMatchObject({ status: 'FAILED' })
        })
        expect(await db.find('flow_error_dispatch', { sourceRunId: dispatched.id })).toHaveLength(0)
        expect(await db.findOneBy('flow_run', { id: source.id })).toMatchObject({ status: 'FAILED' })
        expect((await readContext(dispatched.id)).statusCode).toBe(403)
    })

    it('rejects direct ingress and allows removal after a handler is disabled', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const ingress = await app.inject({ method: 'POST', url: '/api/v1/webhooks/' + handler.id, body: {} })
        expect(ingress.statusCode).toBeGreaterThanOrEqual(400)
        await db.update('flow', handler.id, { status: FlowStatus.DISABLED })
        expect(await fail(await execution(source))).toMatchObject({ state: 'SKIPPED', diagnostic: 'HANDLER_UNAVAILABLE' })
        const clear = await ctx.post('/v1/flows/' + source.id, { type: FlowOperationType.UPDATE_ERROR_HANDLER, request: { errorHandlerExternalId: null } })
        expect(clear.statusCode, clear.body).toBe(200)
        expect(clear.json().version.errorHandlerExternalId).toBeNull()
        expect(await db.findOneBy('flow_version', { id: source.flowVersionId })).toMatchObject({ errorHandlerExternalId: handler.externalId })
    })

    it('allows only a published local Flow Error target and requires run read access', async () => {
        const handler = await published()
        const foreign = await published(undefined, (await createTestContext(app)).project.id)
        const source = await published(handler.externalId)
        const set = (actor: TestContext, id: string): Promise<LightMyRequestResponse> => actor.post('/v1/flows/' + source.id, { type: FlowOperationType.UPDATE_ERROR_HANDLER, request: { errorHandlerExternalId: id } })
        await db.save('project_role', createMockProjectRole({
            name: 'Writer', platformId: ctx.platform.id, permissions: [Permission.READ_FLOW, Permission.WRITE_FLOW, Permission.UPDATE_FLOW_STATUS],
        }))
        const member = await createMemberContext(app, ctx, { projectRole: 'Writer' })
        await db.update('flow_version', source.flowVersionId, { errorHandlerExternalId: null })
        const edit = await member.post('/v1/flows/' + source.id, { type: FlowOperationType.CHANGE_NAME, request: { displayName: 'Renamed' } })
        expect(edit.statusCode, edit.body).toBe(200)
        expect((await set(member, handler.externalId)).statusCode).toBe(403)
        expect((await set(ctx, foreign.externalId)).statusCode).toBe(409)
        expect((await set(ctx, source.externalId)).statusCode).toBe(409)
        expect((await set(ctx, handler.externalId)).statusCode).toBe(200)
    })

    it('duplicates the selected local assignment, even while disabled, and clears it on a plain import', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const copy = await ctx.post('/v1/flows', { projectId: ctx.project.id, displayName: 'Copy' })
        expect(copy.statusCode, copy.body).toBe(201)
        const url = '/v1/flows/' + copy.json().id
        const version = (await ctx.get('/v1/flows/' + source.id)).json().version
        const request = { ...version, displayName: 'Copy', errorHandlerExternalId: apId() }
        const duplicate = (): Promise<LightMyRequestResponse> => ctx.post(url, {
            type: FlowOperationType.IMPORT_FLOW, copyErrorHandlerFromVersionId: source.flowVersionId, request,
        })
        const result = await duplicate()
        expect(result.statusCode, result.body).toBe(200)
        expect(result.json().version.errorHandlerExternalId).toBe(handler.externalId)
        await db.update('flow', handler.id, { status: FlowStatus.DISABLED })
        const disabled = await duplicate()
        expect(disabled.statusCode, disabled.body).toBe(200)
        expect((await ctx.get(url)).json().version.errorHandlerExternalId).toBe(handler.externalId)
        const publish = await ctx.post(url, { type: FlowOperationType.LOCK_AND_PUBLISH, request: { status: FlowStatus.DISABLED } })
        expect(publish.statusCode, publish.body).toBe(409)
        await db.update('flow', handler.id, { status: FlowStatus.ENABLED })
        const publishedCopy = await ctx.post(url, { type: FlowOperationType.LOCK_AND_PUBLISH, request: { status: FlowStatus.DISABLED } })
        expect(publishedCopy.statusCode, publishedCopy.body).toBe(200)
        expect(publishedCopy.json().version.errorHandlerExternalId).toBe(handler.externalId)
        const imported = await ctx.post(url, { type: FlowOperationType.IMPORT_FLOW, request })
        expect(imported.statusCode, imported.body).toBe(200)
        expect(imported.json().version.errorHandlerExternalId).toBeNull()
    })

    it('rejects foreign source versions and unauthorized handler copies', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const foreign = await published(handler.externalId, (await createTestContext(app)).project.id)
        const copy = await ctx.post('/v1/flows', { projectId: ctx.project.id, displayName: 'Copy' })
        expect(copy.statusCode, copy.body).toBe(201)
        const url = '/v1/flows/' + copy.json().id
        const request = (await ctx.get('/v1/flows/' + source.id)).json().version
        const duplicate = ({ actor, versionId }: { actor: TestContext, versionId: string }): Promise<LightMyRequestResponse> => actor.post(url, {
            type: FlowOperationType.IMPORT_FLOW, copyErrorHandlerFromVersionId: versionId, request,
        })
        expect((await duplicate({ actor: ctx, versionId: foreign.flowVersionId })).statusCode).toBe(404)
        const recursive = await ctx.post(url, {
            type: FlowOperationType.IMPORT_FLOW, copyErrorHandlerFromVersionId: source.flowVersionId,
            request: (await ctx.get('/v1/flows/' + handler.id)).json().version,
        })
        expect(recursive.statusCode, recursive.body).toBe(409)
        await db.save('project_role', createMockProjectRole({
            name: 'CopyWriter', platformId: ctx.platform.id, permissions: [Permission.READ_FLOW, Permission.WRITE_FLOW, Permission.UPDATE_FLOW_STATUS],
        }))
        const member = await createMemberContext(app, ctx, { projectRole: 'CopyWriter' })
        expect((await duplicate({ actor: member, versionId: source.flowVersionId })).statusCode).toBe(403)
        expect((await ctx.get(url)).json().version.errorHandlerExternalId).toBeNull()
    })

    it('replaces an intermediate internal error when a delayed automatic retry finally fails', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const run = await execution(source)
        await db.save('flow_run', { ...run, status: FlowRunStatus.RUNNING })
        const queue = jobQueue(app.log).getSharedQueue()
        const delayed = await queue.add(run.id, {}, { jobId: run.id, delay: 60000 })
        await runsMetadataQueue(app.log).add({
            id: run.id, projectId: run.projectId, status: FlowRunStatus.INTERNAL_ERROR, finishTime: run.finishTime,
        })
        await consumed(run.id)
        await dispatchDueFailures(app.log)
        expect(await db.findOneBy('flow_error_dispatch', { sourceRunId: run.id })).toMatchObject({ state: 'PENDING' })
        const final = await fail({ ...run, finishTime: new Date().toISOString() })
        expect(final.event.status).toBe(FlowRunStatus.FAILED)
        expect(await db.find('flow_run', { parentRunId: run.id })).toHaveLength(1)
        await delayed.remove()
    })

    it('recovers a lost acknowledgement but cancels an unsent job if the target is disabled', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const accepted = await fail(await execution(source))
        const unsent = await fail(await execution(source))
        const queue = jobQueue(app.log).getSharedQueue()
        const job = await queue.getJob(unsent.id)
        await job?.remove()
        await queue.removeDeduplicationKey('failure-' + unsent.id)
        await db.update('flow', handler.id, { status: FlowStatus.DISABLED })
        for (const { id } of [accepted, unsent]) {
            await db.update('flow_error_dispatch', id, { state: 'READY', nextAttempt: new Date() })
        }
        await dispatchDueFailures(app.log)
        expect(await db.findOneBy('flow_error_dispatch', { id: accepted.id })).toMatchObject({ state: 'DISPATCHED' })
        expect(await db.findOneBy('flow_error_dispatch', { id: unsent.id })).toMatchObject({ state: 'SKIPPED', diagnostic: 'HANDLER_UNAVAILABLE' })
        expect(await db.findOneBy('flow_run', { id: unsent.id })).toMatchObject({ status: 'CANCELED' })
        expect(await queue.getJob(unsent.id)).toBeUndefined()
    })

    it('commits a republished handler version before enqueueing an unsent job', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const unsent = await fail(await execution(source))
        const queue = jobQueue(app.log).getSharedQueue()
        await (await queue.getJob(unsent.id))?.remove()
        await queue.removeDeduplicationKey('failure-' + unsent.id)
        const version = await db.findOneByOrFail<Record<string, unknown>>('flow_version', { id: handler.flowVersionId })
        const id = apId()
        await db.save('flow_version', { ...version, id })
        await db.update('flow', handler.id, { publishedVersionId: id })
        await db.update('flow_error_dispatch', unsent.id, { state: 'READY', nextAttempt: new Date() })
        await dispatchDueFailures(app.log)
        expect(await db.findOneBy('flow_run', { id: unsent.id })).toMatchObject({ flowVersionId: id })
        await dispatchDueFailures(app.log)
        expect((await queue.getJob(unsent.id))?.data.flowVersionId).toBe(id)
    })

    it('returns no bytes if the source is retried during the log read', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const run = await execution(source)
        const dispatch = await fail(run)
        const read = runService.readLogsFile
        const spy = vi.spyOn(runService, 'readLogsFile').mockImplementationOnce(async (...args) => {
            const file = await read(...args)
            const retry = await ctx.post('/v1/flow-runs/' + run.id + '/retry', { strategy: FlowRetryStrategy.FROM_FAILED_STEP, projectId: run.projectId })
            expect(retry.statusCode).toBe(200)
            return file
        })
        try {
            expect((await readContext(dispatch.id)).json()).toEqual({ status: 'STALE', steps: {} })
            expect(spy).toHaveBeenCalled()
        }
        finally {
            spy.mockRestore()
        }
    })

    it('reapplies output redaction to a retained pause checkpoint and enforces retention', async () => {
        const handler = await published()
        const source = await published(handler.externalId)
        const run = await execution(source)
        const version = await db.findOneByOrFail<{ trigger: object }>('flow_version', { id: source.flowVersionId })
        await db.update('flow_version', source.flowVersionId, { trigger: { ...version.trigger, logOutput: false } })
        const dispatch = await fail(run)
        const read = await readContext(dispatch.id)
        expect(read.json().steps.trigger.output).toBe('**REDACTED**')
        expect(read.body).not.toContain('failure-context-002')
        await db.update('flow_run', run.id, { created: '2020-01-01T00:00:00.000Z' })
        expect((await readContext(dispatch.id)).json()).toEqual({ status: 'MISSING', steps: {} })
    })

    it('filters nonterminal outcomes, cancellations, test runs and incomplete metadata', () => {
        const run = createMockFlowRun({ environment: RunEnvironment.PRODUCTION, status: FlowRunStatus.FAILED })
        for (const status of Object.values(FlowRunStatus)) {
            const expected = ['FAILED', 'TIMEOUT', 'INTERNAL_ERROR', 'MEMORY_LIMIT_EXCEEDED', 'LOG_SIZE_EXCEEDED', 'QUOTA_EXCEEDED'].includes(status)
            expect(failureEvent({ ...run, status }) !== null).toBe(expected)
        }
        expect(failureEvent({ ...run, environment: RunEnvironment.TESTING })).toBeNull()
        expect(failureEvent({ ...run, stepNameToTest: 'step_1' })).toBeNull()
        expect(failureEvent({ ...run, finishTime: undefined })).toBeNull()
    })
})
