import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { tryCatch, tryCatchSync } from '@aiqadam/shared'

const execFileAsync = promisify(execFile)
const ACCOUNT_TIMEOUT_MS = 5000
// Allow for PAM failure delays and both authentication and account checks.
const PAM_TIMEOUT_MS = 15000

export const systemCredentials = {
    async resolveAccount(username: string): Promise<SystemAccount | null> {
        if (!username) return null
        const { data, error } = await tryCatch(() => execFileAsync('getent', ['--', 'passwd', username], {
            timeout: ACCOUNT_TIMEOUT_MS, killSignal: 'SIGKILL',
        }))
        if (error !== null) return null
        const record = data.stdout.replace(/\n$/, '')
        const fields = record.split(':')
        if (record.includes('\n') || fields.length !== 7 || !fields[0]) return null
        return { username: fields[0], displayName: fields[4].split(',')[0] || fields[0] }
    },

    async authenticatePam({ username, password }: { username: string, password: string }): Promise<boolean> {
        const { data: child, error } = tryCatchSync(() => spawn('pamtester', [
            process.env.AP_SYSTEM_AUTH_PAM_SERVICE ?? 'qadam',
            username, 'authenticate', 'acct_mgmt',
        ], { stdio: ['pipe', 'ignore', 'ignore'] }))
        if (error !== null) return false
        return new Promise<boolean>((resolve) => {
            let settled = false

            function finish(ok: boolean): void {
                if (settled) return
                settled = true
                clearTimeout(timer)
                resolve(ok)
            }

            const abort = (): void => {
                if (settled) return
                // Deny immediately, even if close is delayed or reports a late success.
                finish(false)
                child.kill('SIGKILL')
            }

            const timer = setTimeout(abort, PAM_TIMEOUT_MS)
            child.on('error', abort)
            child.on('close', code => finish(code === 0))
            child.stdin.on('error', abort)
            child.stdin.end(`${password}\n`)
        })
    },
}

type SystemAccount = { username: string, displayName: string }
