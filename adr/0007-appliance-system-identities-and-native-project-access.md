---
status: accepted
date: 2026-12-26
deciders: ["haxorsebb"]
issue: "haxorsebb/n8n-appliance#132"
supersedes: null
superseded-by: null
---

# 0007. Use appliance identities for sign-in and native Qadam roles for access

## Decision

Offer an opt-in `SYSTEM` provider for the appliance. The host verifies passwords and
account eligibility through PAM and supplies canonical usernames and groups through NSS.
Qadam links the verified username to a native principal and maintains platform roles and
TEAM memberships from selected host groups. The API alone receives access to the
host's SSSD responder sockets. An explicit bootstrap command binds the first platform
owner on an empty installation.

## Rationale

For the Automaton fork, SYSTEM is the standard way to sign in with appliance
accounts. An operator can move from local accounts to an LDAP or Active Directory
backend without changing Qadam's sign-in code, provided the host preserves canonical
usernames, GIDs and the PAM exchange that Qadam supports. This lets applications
share directory configuration and account policy. It also removes the need to
configure LDAP separately in Qadam on the appliance.

The host supplies group membership. Qadam interprets it in the context of each
project, so a person can administer one team and view another while retaining the
same identity and authorship when access changes.

This choice covers the current password and account checks. A provider that needs
additional prompts or device authorization requires a compatible PAM conversation
and user interface. Shared accounts alone do not provide browser single sign-on
across applications.

## Context

[Appliance issue #132](https://github.com/haxorsebb/n8n-appliance/issues/132) requires existing appliance accounts to work in
Qadam's own sign-in form. Removing a person from a department must withdraw that
department's access without deleting workflows, changing authorship or forcing a
second password reset procedure. A user can have a different role in each department.

The prototype in [PR #2](https://github.com/haxorsebb/qadam-flow/pull/2) separates
[credential checks](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/app/authentication/system/system-credentials.ts#L10-L52)
from [identity provisioning](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/app/authentication/verified-identity-service.ts#L31-L61)
and [grant reconciliation](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/app/authentication/managed-group-grant-service.ts#L25-L120).
These source links refer to `27983f7b`.

## Options considered

### Option A — Host verification with native Qadam authorization (chosen)

Use the platform, provider and canonical username as the identity key. A matching
email cannot link a SYSTEM login to a local or LDAP account. [Owner bootstrap](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/scripts/bootstrap-system-owner.ts#L16-L89)
runs after migrations, checks the canonical name and serializes creation in a database
transaction. Later owner sign-ins require that same linked subject and owner ID.
Other eligible users receive a native account on first successful sign-in.

The marker account's **supplementary** GIDs select the groups that grant access.
[Matching by GID](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/app/authentication/system/system-group-lookup.ts#L6-L29)
excludes the marker's own primary group and preserves group names containing spaces.
A user's primary group can still match. Each marked GID identifies one TEAM project.
New memberships start as Viewer. The marked administrator group also grants platform
ADMIN independently of the project role.

### Option B — Configure LDAP separately in every application

This duplicates directory policy and leaves local appliance accounts without a login
path. Keep Qadam's LDAP provider for deployments that configure it directly. It shares
the grant writer while retaining its own mapping and role-edit rules.

### Option C — Trust a proxy-supplied username

This makes every path to the API depend on the proxy protecting the identity header.
A username alone establishes neither PAM account eligibility nor current project
membership. The native sign-in path can check both.

## Consequences

- The appliance must protect the responder sockets and maintain stable account names
  and GIDs. Reusing an old username or GID can associate a different person or group
  with existing data. Review the stored links before reassigning either identifier.
- [Sign-in](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/app/authentication/system/system-authn-service.ts#L19-L92) checks current
  eligibility. [Scheduled reconciliation](https://github.com/haxorsebb/qadam-flow/blob/27983f7bd8f0069a5e7c58b925c183215fc03626/packages/server/api/src/app/authentication/system/system-reconcile-service.ts#L12-L49)
  can withdraw grants without a fresh login. An unavailable marker suspends the pass.
  A failed user lookup skips that user. A successful lookup showing no eligible groups
  revokes SYSTEM grants. Cached or unavailable results can delay revocation.
- A project role override belongs to the current membership. Removal deletes that
  grant. Rejoining starts at Viewer. Ending a temporary platform promotion restores
  the prior manual role. Removing a membership leaves the project and its
  workflows intact. Session and integration token lifetimes are independent.
- Operators must provision the owner before exposing sign-in. Existing installations
  need an explicit migration plan before enabling SYSTEM. Bootstrap refuses populated
  identity tables and cannot convert an existing owner.

## Evidence

On the isolated physical appliance, the operator changed Linux memberships for
`forgejotest`, refreshed SSSD caches and checked Qadam through its UI and PostgreSQL.
On 23–24 November 2026, [restoring eligibility preserved the user ID](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7088228084),
[rejoining restored Viewer](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118677417) and
[removing ADMIN preserved unrelated TEAM access](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118745194).
The [existing session lost API access to the revoked project](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118809700).
These observations cover the earlier prototype. The later
[GID correction](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7995017521) and
[helper deadlines](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-8081119615) have separate test evidence.

## Follow-ups

Track the integrated image build, owner and group checks, and published webhook
regression in [#132](https://github.com/haxorsebb/n8n-appliance/issues/132). Include SSSD interruption and recovery in appliance
hardening. Check the effect of deleting an account before its grants have been
reconciled, since an unresolvable name can also indicate a lookup failure.
