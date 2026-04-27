import cron from "node-cron"
import { spawn } from "child_process"
import fs from "fs"
import { PrismaClient } from '@prisma/client';
import { getMsalInstance } from '@/lib/msalCacheManager';
import { AccountInfo } from "@azure/msal-node";

const prisma = new PrismaClient();

// 全局设置输出立即刷新
process.env.PYTHONUNBUFFERED = '1'
process.env.NODE_UNBUFFERED = '1'

const log = {
    info: (...messages: any[]) => {
        const timestamp = new Date().toISOString()
        const message = `[${timestamp}] [CRON-JOB] ${messages.join(' ')}\n`
        process.stdout.write(message, 'utf8', () => {
            process.stdout.uncork() // 强制刷新缓冲区
        })
    },
    error: (...messages: any[]) => {
        const timestamp = new Date().toISOString()
        const message = `[${timestamp}] [CRON-JOB] ERROR: ${messages.join(' ')}\n`
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork() // 强制刷新缓冲区
        })
    },
    warn: (...messages: any[]) => {
        const timestamp = new Date().toISOString()
        const message = `[${timestamp}] [CRON-JOB] WARN: ${messages.join(' ')}\n`
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork() // 强制刷新缓冲区
        })
    },
    stdout: (message: string) => {
        const timestamp = new Date().toISOString()
        const formattedMessage = `[${timestamp}] [CRON-STDOUT] ${message}`
        process.stdout.write(formattedMessage, 'utf8', () => {
            process.stdout.uncork()
        })
    },
    stderr: (message: string) => {
        const timestamp = new Date().toISOString()
        const formattedMessage = `[${timestamp}] [CRON-STDERR] ${message}`
        process.stderr.write(formattedMessage, 'utf8', () => {
            process.stderr.uncork()
        })
    }
}

async function refreshAllUserTokens() {
    log.info("Starting token refresh for all authenticated users");
    const users = await prisma.user.findMany({ where: { isAuthenticated: true } });
    const pca = getMsalInstance();
    const cache = pca.getTokenCache();
    const accounts = await cache.getAllAccounts();

    for (const user of users) {
        const account = accounts.find((acc: AccountInfo) => acc.username === user.email);
        if (account) {
            try {
                const tokenResponse = await pca.acquireTokenSilent({
                    account: account,
                    scopes: [`${process.env.CLIENT_SCOPE}`]
                });
                await prisma.user.update({
                    where: { email: user.email },
                    data: {
                        accessToken: tokenResponse.accessToken,
                        accessTokenExpiredOn: tokenResponse.expiresOn,
                    },
                });
                log.info(`Refreshed token for user: ${user.email}`);
            } catch (error) {
                log.error(`Failed to refresh token for user: ${user.email}`, error);
            }
        } else {
            log.warn(`No cached account found for user: ${user.email}. Skipping token refresh.`);
        }
    }
    log.info("Token refresh process completed.");
}

// 执行shell脚本
async function executeScript(): Promise<void> {
    return new Promise((resolve) => {
        const scriptPath = "/workspace/run_review_service.sh"

        log.info(`Executing script: ${scriptPath}`)

        // Load SSH Agent environment variables from file if exists
        let sshEnv: Record<string, string> = {}
        try {
            if (fs.existsSync('/tmp/ssh-agent-env')) {
                const sshAgentEnv = fs.readFileSync('/tmp/ssh-agent-env', 'utf8')
                const lines = sshAgentEnv.split('\n')
                for (const line of lines) {
                    if (line.startsWith('export ')) {
                        const [key, value] = line.replace('export ', '').split('=')
                        if (key && value) {
                            sshEnv[key] = value
                        }
                    }
                }
                log.info(`Loaded SSH environment: ${Object.keys(sshEnv).join(', ')}`)
            }
        } catch (error) {
            log.info(`Could not load SSH environment: ${(error as Error).message}`)
        }

        const child = spawn('bash', [scriptPath], {
            stdio: ['ignore', 'pipe', 'pipe'],
            env: {
                ...process.env,
                ...sshEnv,
                // 强制禁用缓冲，立即输出
                NODE_OPTIONS: '--max-old-space-size=4096',
                // 强制yarn和tsx使用非缓冲输出
                FORCE_COLOR: '0',
                // 禁用yarn的进度条等可能干扰输出的功能
                CI: 'true',
                // 添加环境变量，让脚本知道它在 Node.js 环境中运行
                NODEJS_SPAWN_ENV: 'true',
                // 强制禁用输出缓冲
                PYTHONUNBUFFERED: '1',
                NODE_UNBUFFERED: '1',
                // 设置所有输出立即刷新
                TERM: 'dumb'
            }
        })

        let stdout = ''
        let stderr = ''

        child.stdout?.on('data', (data) => {
            const output = data.toString()
            stdout += output
            // 实时输出到控制台，这样Docker logs可以看到
            log.stdout(`${output}`)
        })

        child.stderr?.on('data', (data) => {
            const output = data.toString()
            stderr += output
            // 实时输出到控制台，这样Docker logs可以看到
            log.stderr(`${output}`)
        })

        child.on('close', (code) => {
            log.info(`Script finished with code: ${code}`)
            log.info(`STDOUT: ${stdout}`)
            if (stderr) {
                log.error(`STDERR: ${stderr}`)
            }
            resolve()
        })

        child.on('error', (error) => {
            log.error(`Failed to start script: ${error.message}`)
            resolve()
        })

        // 设置脚本执行的超时时间
        setTimeout(() => {
            if (!child.killed) {
                log.info('Auto review script timeout, killing process')
                child.kill('SIGTERM')
                resolve()
            }
        }, 119 * 60 * 1000) // 119分钟超时
    })
}

cron.schedule("0 8,10,12,14,16,18,20 * * *", async () => {
    log.info("Running cron job at 8, 10, 12, 14, 16, 18, 20 o'clock")
    await executeScript()
}, { timezone: "Asia/Shanghai" })

// 每周日刷新所有用户的 token
cron.schedule("0 0 * * 0", async () => {
    log.info("Starting weekly token refresh for all authenticated users")
    try {
        await refreshAllUserTokens()
        log.info("Weekly token refresh completed")
    } catch (error) {
        log.error("Weekly token refresh failed:", error)
    }
}, { timezone: "Asia/Shanghai" })

log.info("Cron service started successfully")
log.info("Scheduled tasks: Every day at 8, 10, 12, 14, 16, 18, 20 o'clock and weekly token refresh on Sunday")

// 保持进程运行
process.on('SIGTERM', () => {
    log.info('Received SIGTERM signal, shutting down cron service gracefully')
    process.exit(0)
})

process.on('SIGINT', () => {
    log.info('Received SIGINT signal, shutting down cron service gracefully')
    process.exit(0)
})