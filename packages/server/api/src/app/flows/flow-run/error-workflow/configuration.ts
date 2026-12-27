import { ErrorCode, FlowOperationStatus, FlowStatus, FlowVersion, FlowVersionState, isFlowErrorTrigger, isNil, Permission, QadamFlowError } from '@aiqadam/shared'
import { FastifyBaseLogger } from 'fastify'
import { EntityManager } from 'typeorm'
import { repoFactory } from '../../../core/db/repo-factory'
import { canAccessProjectPermission, projectService, throwNoProjectAccess } from '../../../project/project-service'
import { flowRepo } from '../../flow/flow.repo'
import { FlowVersionEntity } from '../../flow-version/flow-version-entity'

type VersionParams = {
    projectId: string
    version: FlowVersion
    entityManager?: EntityManager
}

export async function assertErrorWorkflowAccess({ log, version, userId, projectId, settingHandler, copyingHandler }: VersionParams & {
    log: FastifyBaseLogger
    userId: string | null
    settingHandler?: boolean
    copyingHandler?: boolean
}): Promise<void> {
    // A service principal has already passed platform-level authorization. Human authors
    // must be allowed to read run data both when configuring a source and editing a handler.
    if (isNil(userId) || (!settingHandler && !copyingHandler && isNil(version.errorHandlerExternalId) && !isFlowErrorTrigger(version.trigger))) {
        return
    }
    const access = await projectService(log).resolveUserProjectAccessOrThrow({ userId, projectId })
    const required = [Permission.WRITE_FLOW, Permission.READ_RUN]
    if (copyingHandler) {
        required.push(Permission.READ_FLOW)
    }
    if (!required.every(permission => canAccessProjectPermission({ access, permission }))) {
        throwNoProjectAccess()
    }
}

export async function resolveHandler(projectId: string, externalId: string, entityManager?: EntityManager): Promise<FlowVersion | null> {
    const target = await flowRepo(entityManager).findOneBy({
        externalId,
        projectId,
        status: FlowStatus.ENABLED,
        operationStatus: FlowOperationStatus.NONE,
    })
    if (isNil(target?.publishedVersionId)) {
        return null
    }
    const version = await repoFactory(FlowVersionEntity)(entityManager).findOneBy({
        id: target.publishedVersionId,
        flowId: target.id,
        state: FlowVersionState.LOCKED,
    })
    return !isNil(version) && isFlowErrorTrigger(version.trigger) ? version : null
}

export async function validateErrorWorkflow({ version, projectId, entityManager }: VersionParams): Promise<void> {
    if (isNil(version.errorHandlerExternalId)) {
        return
    }
    const target = await resolveHandler(projectId, version.errorHandlerExternalId, entityManager)
    if (isFlowErrorTrigger(version.trigger) || isNil(target) || target.flowId === version.flowId) {
        throw new QadamFlowError({
            code: ErrorCode.VALIDATION,
            params: { message: 'Choose a different enabled, published Flow Error workflow in this project.' },
        })
    }
}
