import { EventEmitter } from 'node:events'
import { afterEach, beforeEach, describe, expect, it, Mock, vi } from 'vitest'
import { systemCredentials } from '../../../../src/app/authentication/system/system-credentials'

const { execute, spawn } = vi.hoisted(() => ({ execute: vi.fn(), spawn: vi.fn() }))
vi.mock('node:child_process', async () => {
    const { promisify } = await import('node:util')
    return { execFile: Object.assign(vi.fn(), { [promisify.custom]: execute }), spawn }
})

describe('SYSTEM account lookup', () => {
    beforeEach(() => {
        execute.mockReset()
    })

    it('bounds getent, treats the key as data and returns the canonical identity', async () => {
        execute.mockResolvedValueOnce({ stdout: 'member:x:10:20:Office User,Room 2:/home/member:/bin/sh\n' })
        expect(await systemCredentials.resolveAccount('-alias')).toEqual({ username: 'member', displayName: 'Office User' })
        expect(execute).toHaveBeenCalledWith('getent', ['--', 'passwd', '-alias'], { timeout: 5000, killSignal: 'SIGKILL' })
    })

    it('uses the canonical username when the display name is empty', async () => {
        execute.mockResolvedValueOnce({ stdout: 'member:x:10:20::/home/member:/bin/sh\n' })
        expect(await systemCredentials.resolveAccount('member')).toEqual({ username: 'member', displayName: 'member' })
    })

    it('fails closed on an NSS timeout', async () => {
        execute.mockRejectedValueOnce(new Error('getent timed out'))
        expect(await systemCredentials.resolveAccount('member')).toBeNull()
    })

    it.each(['', 'partial', 'one:x:1:1::/:/bin/sh\ntwo:x:2:2::/:/bin/sh\n'])('rejects invalid records %j', async stdout => {
        execute.mockResolvedValueOnce({ stdout })
        expect(await systemCredentials.resolveAccount('member')).toBeNull()
    })
})

describe('SYSTEM PAM checks', () => {
    const credentials = { username: 'member', password: 'test-password' }

    beforeEach(() => {
        vi.useFakeTimers()
        vi.stubEnv('AP_SYSTEM_AUTH_PAM_SERVICE', 'test-service')
        spawn.mockReset()
    })

    afterEach(() => {
        vi.useRealTimers()
        vi.unstubAllEnvs()
    })

    it('requires both PAM checks, sends the password only on stdin and clears the deadline', async () => {
        const child = mockPam()
        const result = systemCredentials.authenticatePam(credentials)
        expect(spawn).toHaveBeenCalledWith('pamtester', ['test-service', 'member', 'authenticate', 'acct_mgmt'], {
            stdio: ['pipe', 'ignore', 'ignore'],
        })
        expect(child.stdin.end).toHaveBeenCalledWith('test-password\n')
        child.emit('close', 0)
        expect(await result).toBe(true)
        expect(vi.getTimerCount()).toBe(0)
        expect(child.kill).not.toHaveBeenCalled()
    })

    it('kills a stalled helper and denies access without waiting for close', async () => {
        const child = mockPam()
        const result = systemCredentials.authenticatePam(credentials)
        vi.advanceTimersByTime(14999)
        expect(child.kill).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)
        expect(child.kill).toHaveBeenCalledWith('SIGKILL')
        expect(await result).toBe(false)
        child.emit('close', 0)
        expect(child.kill).toHaveBeenCalledTimes(1)
    })

    it.each([1, null])('denies access on non-successful close %s', async code => {
        const child = mockPam()
        const result = systemCredentials.authenticatePam(credentials)
        child.emit('close', code)
        expect(await result).toBe(false)
        expect(vi.getTimerCount()).toBe(0)
    })

    it.each(['process', 'stdin'])('fails closed on a %s error even if close reports success', async source => {
        const child = mockPam()
        const result = systemCredentials.authenticatePam(credentials)
        const emitter = source === 'stdin' ? child.stdin : child
        emitter.emit('error', new Error('helper failure'))
        child.emit('close', 0)
        expect(await result).toBe(false)
        expect(child.kill).toHaveBeenCalledWith('SIGKILL')
        expect(vi.getTimerCount()).toBe(0)
    })

    it('denies access if spawn throws synchronously', async () => {
        spawn.mockImplementationOnce(() => {
            throw new Error('spawn failed')
        })
        expect(await systemCredentials.authenticatePam(credentials)).toBe(false)
        expect(vi.getTimerCount()).toBe(0)
    })
})

function mockPam(): MockPam {
    const child = Object.assign(new EventEmitter(), {
        kill: vi.fn(),
        stdin: Object.assign(new EventEmitter(), { end: vi.fn() }),
    })
    spawn.mockReturnValueOnce(child)
    return child
}

type MockPam = EventEmitter & { kill: Mock, stdin: EventEmitter & { end: Mock } }
