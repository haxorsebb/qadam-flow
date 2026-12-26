# SYSTEM authentication on a physical test appliance

Use this procedure only for the isolated `qadam132` Compose project. Keep its database,
queue, cache, secrets and volumes separate from the appliance runtime. The integrated
appliance starts through `n8n-appliance-runtime.service` and provisions the owner
during setup. Follow the [appliance runbook](https://github.com/haxorsebb/n8n-appliance/blob/deaa68f7e354bbdc2b1686d5b30336824a44e617/docs/runbooks/qadam-runtime.md)
for that deployment.

## Before enabling SYSTEM

- Start with an empty Qadam database. Enabling SYSTEM changes the login form and
  rejects the normal password sign-in and sign-up requests. It does not convert an
  existing local or LDAP owner. Do not enable it on a populated platform as a
  migration shortcut.
- Use the same tested Debian 13 image for APP and WORKER. The tags in
  [compose.yaml](compose.yaml) identify an earlier POC. Select the candidate image
  for both services and verify the revision before testing. With the local pull
  policy, the image must already be present.
- Combine [compose.yaml](compose.yaml) with [appliance.compose.yaml](appliance.compose.yaml).
  Supply the isolated project's protected `.env` and `redis-users.acl`. Keep the HTTP
  listener on loopback. Only APP receives the read-only SSSD socket directory.
  A tmpfs masks `/var/lib/sss/pipes/private`. Keep host password files, SSSD
  configuration, keytabs and other applications' secrets out of both containers.
- Before marking a group, check for a TEAM project with the same name. Qadam can
  adopt an unlinked project and grant members access to **existing content**.
  Resolve any name collision before granting access.

### APP settings

| Variable | Value or default | Purpose |
| --- | --- | --- |
| `AP_SYSTEM_AUTH_ENABLED` | Set to `true` | Enable the SYSTEM form, sign-in and reconciliation |
| `AP_SYSTEM_AUTH_OWNER_USERNAME` | `administrator` | Canonical account for the one-time bootstrap |
| `AP_SYSTEM_AUTH_PAM_SERVICE` | `qadam` | PAM authentication and account checks |
| `AP_SYSTEM_AUTH_GROUP_MARKER` | `qadam-group-marker` | Non-login account whose supplementary groups grant access |
| `AP_SYSTEM_AUTH_ADMIN_GROUP` | `qadam-admins` | Marked group that additionally grants platform ADMIN |

The application reads these `AP_SYSTEM_AUTH_*` names directly. The legacy
`AP_SYSTEM_AUTH_USER_GROUP` setting in the POC override does not select eligible
groups. Configure membership on the marker account instead.

## Provision the first owner

On the **physical test appliance**, run the following from the isolated Compose
directory with APP running and its migrations complete. Check the names and GIDs
before bootstrapping.

```sh
docker compose --env-file .env -f compose.yaml -f appliance.compose.yaml \
  exec -T app sh -ec 'getent passwd administrator && id qadam-group-marker'
```

With the appliance defaults, the marker has primary GID 20052 and supplementary
GIDs 20050 (`qadam-users`) and 20051 (`qadam-admins`). Verify that the configured
owner resolves to the exact canonical name. Run the following once in the same
directory.

```sh
docker compose --env-file .env -f compose.yaml -f appliance.compose.yaml \
  exec -T app node packages/server/api/dist/src/scripts/bootstrap-system-owner.js
```

Bootstrap requires `AP_CONTAINER_TYPE=APP` and SYSTEM enabled. It serializes
attempts with a PostgreSQL advisory lock and creates the owner identity, platform,
personal project and SYSTEM link in one transaction. It neither runs migrations
nor takes a password or issues a session. A second attempt must refuse initialized
data. Investigate any owner mismatch. Never delete accounts to force a retry.

Sign in through the native form. APP resolves the username via NSS and requires both
PAM authentication and account validation. The owner must already be linked to
the platform owner ID. The owner is exempt from the marked-group requirement.
Other eligible users receive a Qadam identity on first login. The SYSTEM subject
is the canonical username. Never recycle an account name or group GID without
reviewing its links to existing Qadam data.

## How permissions change

Qadam compares numeric GIDs. It excludes the marker's primary GID, even if the group
name differs from the marker name. An ordinary user's primary GID can match a
marked group. Each TEAM is linked by `system-group:gid:<GID>`. Renaming a group
preserves the link. A TEAM already bound to another external group is skipped on
a name conflict. The platform ADMIN check uses the **group name**. If the
administrator group is renamed, update `AP_SYSTEM_AUTH_ADMIN_GROUP` on APP
at the same time or the next sync can withdraw the promotion.

| Change | Result after successful synchronization |
| --- | --- |
| Join a marked group | Receive Viewer on its TEAM unless an existing membership governs access. |
| Administrator changes a SYSTEM member to Editor | The override survives synchronization while that membership exists. |
| Leave the group | Lose its SYSTEM membership, including the override. The TEAM and workflows remain. |
| Rejoin | A new SYSTEM membership starts at Viewer. |
| Join the marked administrator group | Receive platform ADMIN independently of the TEAM role. |
| Leave the administrator group | A temporary promotion ends and the saved manual role returns. Other eligible TEAM memberships remain. |

SYSTEM reconciliation leaves MANUAL and LDAP memberships alone. LDAP uses its own
directory mappings. The project member API rejects edits and removals of LDAP-managed
memberships. Change those assignments in the directory or its mapping configuration.

## Diagnose denied access or delayed revocation

Reconciliation runs at successful SYSTEM sign-in and on a one-minute schedule.
SSSD caches and job delays can extend that interval. Compare `id` for the user and
marker on the host and inside APP. Check the primary GID separately with `id -g`.
Keep the user resolvable until the group removal has been reconciled.

- Each NSS helper has a five-second timeout. PAM has 15 seconds for both checks
  together. A failed account lookup, failed PAM check or unavailable user group
  list denies new sign-in.
- If the marker lookup fails, non-owner sign-in is denied and the scheduled job
  preserves existing grants. If one user's group lookup fails, the job skips that
  user. A successful lookup with no matching groups revokes SYSTEM-managed grants.
  An empty set of marker supplementary groups can therefore affect every user.
- SYSTEM sign-in issues a one-hour session. Check an existing session against the
  affected project's API after reconciliation. A denied project request proves
  loss of project access. Session invalidation and independent integration tokens
  require separate checks.

## Qualification record

The isolated physical POC passed the following tests on 23–24 November 2026.

- [Login denial, restoration and reuse of the original user ID](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7088228084)
- [Removal of a manually adjusted SYSTEM membership](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118609547) and [Viewer on rejoin](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118677417)
- [Platform promotion](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118705875) and [demotion with other TEAM access preserved](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118745194)
- [Server-side denial for an existing browser session](https://github.com/haxorsebb/n8n-appliance/issues/132#issuecomment-7118809700)

The later numeric group matching and timeout fixes still need an integrated image
check. Record the deployed revision. Verify owner and ordinary sign-in, wrong
password and locked-account denial, and that the marker primary GID grants no
access. Check revocation and restoration, then run the published webhook regression.
Track deliberate SSSD interruption and recovery separately under appliance hardening.
