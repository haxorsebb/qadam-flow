import {
    DefaultProjectRole, PlatformId, PlatformRole,
    ProjectMemberManagedBy, ProjectType, UserId,
} from '@aiqadam/shared'
import { FastifyBaseLogger } from 'fastify'
import { IsNull } from 'typeorm'
import { distributedLock } from '../../database/redis-connections'
import { platformService } from '../../platform/platform.service'
import { projectRepo } from '../../project/project-repo'
import { projectService } from '../../project/project-service'
import { managedGroupGrantService } from '../managed-group-grant-service'
import { MarkedGroup, systemGroupLookup } from './system-group-lookup'

export const systemGroupService = (log: FastifyBaseLogger) => ({
    async listMarkedGroups(): Promise<MarkedGroup[] | null> {
        const marker = process.env.AP_SYSTEM_AUTH_GROUP_MARKER ?? 'qadam-group-marker'
        try {
            return await systemGroupLookup.markedGroups(marker)
        }
        catch (error) {
            log.error({ err: error, marker }, 'Cannot resolve SYSTEM marker group memberships')
            return null
        }
    },

    async listUserGroups(username: string): Promise<ReadonlySet<number> | null> {
        try {
            return await systemGroupLookup.userGids(username)
        }
        catch {
            return null
        }
    },

    // This is the SYSTEM provider's group policy. The actual Qadam role and
    // membership writes are shared with LDAP by managedGroupGrantService.
    async reconcileUser({ platformId, userId, groups, marked, projects }: ReconcileUserParams): Promise<void> {
        const memberships = systemGroupLookup.matching({ marked, gids: groups })
        const mappedProjects = projects ?? await this.ensureMarkedTeamProjects({ platformId, marked })
        const projectRoles = new Map<string, DefaultProjectRole>()
        for (const group of memberships) {
            const project = mappedProjects.get(group.gid)
            if (project) projectRoles.set(project, DefaultProjectRole.VIEWER)
        }
        const adminGroup = process.env.AP_SYSTEM_AUTH_ADMIN_GROUP ?? 'qadam-admins'
        const platformRole = memberships.some(group => group.name === adminGroup)
            ? PlatformRole.ADMIN : null
        await managedGroupGrantService(log).apply({
            platformId, userId, managedBy: ProjectMemberManagedBy.SYSTEM, platformRole, projectRoles,
        })
    },

    async ensureMarkedTeamProjects({ platformId, marked }: EnsureParams): Promise<Map<number, string>> {
        return distributedLock(log).runExclusive({
            key: `system-marked-projects:${platformId}`,
            timeoutInSeconds: 30,
            fn: async () => {
                const owner = (await platformService(log).getOneOrThrow(platformId)).ownerId
                const projects = new Map<number, string>()
                for (const group of marked) {
                    const externalId = externalIdFor(group)
                    const linked = await projectRepo().findOneBy({ platformId, externalId, type: ProjectType.TEAM })
                    let projectId: string | undefined = linked?.id
                    if (!projectId) {
                        // Fresh appliances start without TEAM projects, but adopting a
                        // pre-created same-name TEAM is explicitly supported.
                        const named = await projectRepo().findOneBy({
                            platformId, displayName: group.name, type: ProjectType.TEAM,
                        })
                        if (named) {
                            if (named.externalId && named.externalId !== externalId) {
                                log.error({ platformId, group: group.name, projectId: named.id },
                                    'TEAM name already belongs to another external group; refusing reassociation')
                                continue
                            }
                            if (!named.externalId) {
                                await projectRepo().update({ id: named.id, externalId: IsNull() }, { externalId })
                            }
                            const associated = await projectRepo().findOneBy({
                                platformId, externalId, type: ProjectType.TEAM,
                            })
                            projectId = associated?.id
                        }
                    }
                    if (!projectId) {
                        const created = await projectService(log).create({
                            platformId,
                            ownerId: owner,
                            displayName: group.name,
                            type: ProjectType.TEAM,
                            externalId,
                            callPostCreateHooks: false,
                        })
                        projectId = created.id
                    }
                    projects.set(group.gid, projectId)
                }
                return projects
            },
        })
    },
})

// GIDs remain stable when a Unix group or a TEAM display name changes.
const externalIdFor = (group: MarkedGroup): string => `system-group:gid:${group.gid}`

type EnsureParams = { platformId: PlatformId, marked: MarkedGroup[] }
type ReconcileUserParams = EnsureParams & { userId: UserId, groups: ReadonlySet<number>, projects?: Map<number, string> }
