import { FlowRun, FlowRunStatus } from '@aiqadam/shared'
import { EntitySchema } from 'typeorm'
import { ApIdSchema, BaseColumnSchemaPart } from '../../../database/database-common'

export type FailureEvent = {
    projectId: string
    runId: string
    flowId: string
    flowVersionId: string
    status: FlowRunStatus
    failedStep?: { name: string, displayName: string }
    error: { message: string }
    finishTime: string
}

export type FlowErrorDispatch = {
    // Reserved handler run id, also used as BullMQ's job id on every delivery attempt.
    id: string
    created: string
    updated: string
    sourceRunId: string
    generation: number
    projectId: string
    handlerExternalId: string
    event: FailureEvent
    state: 'PENDING' | 'READY' | 'DISPATCHED' | 'SKIPPED'
    diagnostic: string | null
    nextAttempt: Date | null
    attempts: number
}

export const FlowErrorDispatchEntity = new EntitySchema<FlowErrorDispatch & { source: FlowRun }>({
    name: 'flow_error_dispatch',
    columns: {
        ...BaseColumnSchemaPart,
        sourceRunId: ApIdSchema,
        generation: { type: Number },
        projectId: ApIdSchema,
        handlerExternalId: { type: String },
        event: { type: 'jsonb' },
        state: { type: String },
        diagnostic: { type: String, nullable: true },
        nextAttempt: { type: 'timestamp with time zone', nullable: true },
        attempts: { type: Number, default: 0 },
    },
    indices: [
        { name: 'idx_flow_error_occurrence', columns: ['sourceRunId', 'generation'], unique: true },
        { name: 'idx_flow_error_due', columns: ['nextAttempt'], where: '"nextAttempt" IS NOT NULL' },
    ],
    relations: {
        source: {
            type: 'many-to-one',
            target: 'flow_run',
            onDelete: 'CASCADE',
            joinColumn: { name: 'sourceRunId', foreignKeyConstraintName: 'fk_flow_error_source' },
        },
    },
})
