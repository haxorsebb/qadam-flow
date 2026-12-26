import {
    AuthenticationResponse,
    ErrorCode,
    FederatedIdentityProvider,
    PlatformId,
    QadamFlowError,
    UserIdentityProvider,
    UserStatus,
} from '@aiqadam/shared'
import { FastifyBaseLogger } from 'fastify'
import { platformService } from '../../platform/platform.service'
import { authenticationUtils } from '../authentication-utils'
import { userFederatedIdentityService } from '../federated-identity/user-federated-identity-service'
import { verifiedIdentityService } from '../verified-identity-service'
import { systemCredentials } from './system-credentials'
import { systemGroupLookup } from './system-group-lookup'
import { systemGroupService } from './system-group-service'

const SESSION_TTL_SECONDS = 3600

export const systemAuthnService = (log: FastifyBaseLogger) => ({
    async signIn({ platformId, username, password }: SignInParams): Promise<AuthenticationResponse> {
        if (process.env.AP_SYSTEM_AUTH_ENABLED !== 'true' || !username || !password) {
            throw invalidCredentials()
        }

        const account = await systemCredentials.resolveAccount(username)
        if (account === null || !(await systemCredentials.authenticatePam({ username: account.username, password }))) {
            throw invalidCredentials()
        }

        const groupProvider = systemGroupService(log)
        const [groups, marked] = await Promise.all([
            groupProvider.listUserGroups(account.username),
            groupProvider.listMarkedGroups(),
        ])
        if (groups === null) throw invalidCredentials()

        const ownerUsername = process.env.AP_SYSTEM_AUTH_OWNER_USERNAME ?? 'administrator'
        const isOwner = account.username === ownerUsername
        // Marker group discovery is authoritative for all non-owner eligibility.
        // A missing/broken marker must never grant access or revoke existing grants.
        const memberships = systemGroupLookup.matching({ marked: marked ?? [], gids: groups })
        if (!isOwner && memberships.length === 0) {
            throw invalidCredentials()
        }

        // Platform ownership is assigned during initial appliance provisioning.
        // A subsequent login must NEVER claim the existing owner through a name/email match.
        if (isOwner) {
            const linked = await userFederatedIdentityService(log).findBySubject({
                platformId, provider: FederatedIdentityProvider.SYSTEM, subject: account.username,
            })
            const platform = await platformService(log).getOneOrThrow(platformId)
            if (linked === null || linked.userId !== platform.ownerId) {
                throw invalidCredentials()
            }
        }

        // Qadam stores email as a mandatory, unique profile attribute. A local account
        // without email uses a non-deliverable address; identity linking is by SYSTEM subject.
        const email = `${account.username}@appliance.invalid`
        const user = await verifiedIdentityService(log).resolveOrCreate({
            platformId,
            verified: {
                provider: FederatedIdentityProvider.SYSTEM,
                identityProvider: UserIdentityProvider.SYSTEM,
                subject: account.username,
                username: account.username,
                email,
                firstName: account.displayName,
                lastName: '',
                groups: memberships.map(group => group.name),
            },
            jitProvisioning: !isOwner,
            linkExistingByEmail: false,
        })
        if (user.status !== UserStatus.ACTIVE) {
            throw new QadamFlowError({ code: ErrorCode.USER_IS_INACTIVE, params: { email } })
        }

        if (marked !== null) {
            // Do not issue a fresh session with potentially stale ADMIN/project
            // grants if revocation reconciliation failed.
            await groupProvider.reconcileUser({ platformId, userId: user.id, groups, marked })
        }

        log.info({ platformId, userId: user.id }, 'User signed in via system PAM')
        return authenticationUtils(log).getProjectAndToken({
            userId: user.id, platformId, projectId: null, expiresInSeconds: SESSION_TTL_SECONDS,
        })
    },
})

function invalidCredentials(): QadamFlowError {
    return new QadamFlowError({ code: ErrorCode.INVALID_CREDENTIALS, params: null })
}

type SignInParams = {
    platformId: PlatformId
    username: string
    password: string
}
