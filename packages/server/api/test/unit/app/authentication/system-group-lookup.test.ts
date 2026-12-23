import { beforeEach, describe, expect, it, vi } from 'vitest'
import { systemGroupLookup } from '../../../../src/app/authentication/system/system-group-lookup'

const execute = vi.hoisted(() => vi.fn())
vi.mock('node:child_process', async () => {
    const { promisify } = await import('node:util')
    return { execFile: Object.assign(vi.fn(), { [promisify.custom]: execute }) }
})

describe('SYSTEM group authorization', () => {
    beforeEach(() => {
        execute.mockReset()
    })

    it('excludes the primary GID even when its name differs and resolves multiword names by GID', async () => {
        // The primary group is employees, not marker. NSS can reorder records.
        execute.mockResolvedValueOnce({ stdout: '100\n' })
            .mockResolvedValueOnce({ stdout: '20050 100 20051\n' })
            .mockResolvedValueOnce({ stdout: 'qadam-admins:x:20051:marker\nOffice Users:x:20050:marker\n' })
        const marked = await systemGroupLookup.markedGroups('marker')
        expect(execute).toHaveBeenCalledWith('id', ['-g', '--', 'marker'], expect.anything())
        expect(execute).toHaveBeenCalledWith('getent', ['group', '20050', '20051'], expect.anything())
        expect(marked).toEqual([{ gid: 20051, name: 'qadam-admins' }, { gid: 20050, name: 'Office Users' }])
        expect(systemGroupLookup.matching({ marked, gids: new Set([100]) })).toEqual([])
        expect(systemGroupLookup.matching({ marked, gids: new Set([20050]) })).toEqual([{ gid: 20050, name: 'Office Users' }])
    })

    it('retains the primary GID of an ordinary user and never splits group names', async () => {
        execute.mockResolvedValueOnce({ stdout: '20050 20052\n' })
        expect(await systemGroupLookup.userGids('member')).toEqual(new Set([20050, 20052]))
        expect(execute).toHaveBeenCalledWith('id', ['-G', '--', 'member'], expect.anything())
    })

    it('returns an empty allowlist without enumerating NSS when only the primary group remains', async () => {
        execute.mockResolvedValueOnce({ stdout: '20052\n' }).mockResolvedValueOnce({ stdout: '20052\n' })
        expect(await systemGroupLookup.markedGroups('marker')).toEqual([])
        expect(execute).toHaveBeenCalledTimes(2)
    })

    it.each(['', '20052 -1', '20052 3.5', '20052 4294967295', '20050'])('rejects invalid or inconsistent marker GIDs %j', async output => {
        execute.mockResolvedValueOnce({ stdout: '20052\n' }).mockResolvedValueOnce({ stdout: output })
        await expect(systemGroupLookup.markedGroups('marker')).rejects.toThrow()
    })

    it.each([
        'users:x:50:marker\n',
        'users:x:50:marker\nadmins:x:50:marker\n',
        'users:x:50:marker\nadmins:x:52:marker\n',
        'users:x:50:marker\nusers:x:51:marker\n',
        'users:x:50:marker\nmalformed\n',
    ])('rejects incomplete or ambiguous group data %j', async output => {
        execute.mockResolvedValueOnce({ stdout: '52\n' })
            .mockResolvedValueOnce({ stdout: '52 50 51\n' })
            .mockResolvedValueOnce({ stdout: output })
        await expect(systemGroupLookup.markedGroups('marker')).rejects.toThrow()
    })

    it('propagates NSS failures so callers can distinguish outages from revocation', async () => {
        execute.mockResolvedValueOnce({ stdout: '52\n' })
            .mockResolvedValueOnce({ stdout: '52 50\n' })
            .mockRejectedValueOnce(new Error('NSS timeout'))
        await expect(systemGroupLookup.markedGroups('marker')).rejects.toThrow('NSS timeout')
        execute.mockRejectedValueOnce(new Error('NSS timeout'))
        await expect(systemGroupLookup.userGids('member')).rejects.toThrow('NSS timeout')
    })
})
