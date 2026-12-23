import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)

export const systemGroupLookup = {
    async markedGroups(marker: string): Promise<MarkedGroup[]> {
        const [primary, memberships] = await Promise.all([
            run({ command: 'id', args: ['-g', '--', marker] }),
            userGids(marker),
        ])
        // Only the marker's supplementary groups confer access. A user's
        // primary group can still be one of those groups.
        if (!memberships.delete(parseGid(primary.trim()))) {
            throw new Error('Inconsistent SYSTEM marker primary GID')
        }
        // Without keys, getent would enumerate the entire group database.
        if (memberships.size === 0) {
            return []
        }
        const output = await run({ command: 'getent', args: ['group', ...Array.from(memberships, String)] })
        return resolveGroups({ output, memberships })
    },

    userGids,

    matching({ marked, gids }: { marked: MarkedGroup[], gids: ReadonlySet<number> }): MarkedGroup[] {
        return marked.filter(group => gids.has(group.gid))
    },
}

async function run({ command, args }: { command: 'id' | 'getent', args: string[] }): Promise<string> {
    const { stdout } = await execFileAsync(command, args, { timeout: 5000, killSignal: 'SIGKILL' })
    return stdout
}

async function userGids(username: string): Promise<Set<number>> {
    const output = await run({ command: 'id', args: ['-G', '--', username] })
    return new Set(output.trim().split(/\s+/).map(parseGid))
}

function parseGid(value: string): number {
    const gid = Number(value)
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(gid) || gid >= 0xffffffff) {
        throw new Error('Invalid SYSTEM group ID')
    }
    return gid
}

function resolveGroups({ output, memberships }: { output: string, memberships: ReadonlySet<number> }): MarkedGroup[] {
    const records = output.replace(/\n$/, '').split('\n')
    const seen = new Set<number>()
    const names = new Set<string>()
    const groups = records.map(record => {
        const fields = record.split(':')
        const name = fields[0]
        if (fields.length !== 4 || !name.trim()) {
            throw new Error('Invalid SYSTEM group record')
        }
        const gid = parseGid(fields[2])
        if (!memberships.has(gid) || seen.has(gid) || names.has(name)) {
            throw new Error('Inconsistent SYSTEM group records')
        }
        seen.add(gid)
        names.add(name)
        return { gid, name }
    })
    if (seen.size !== memberships.size) {
        throw new Error('Incomplete SYSTEM group lookup')
    }
    return groups
}

export type MarkedGroup = { gid: number, name: string }
