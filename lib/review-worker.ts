import { spawn } from 'child_process'
import { ReviewRequestQueue } from './review-queue'
import fs from 'fs'

// 全局设置输出立即刷新
process.env.PYTHONUNBUFFERED = '1'
process.env.NODE_UNBUFFERED = '1'

// 网络预热相关类型
interface NetworkWarmupResult {
    success: boolean
    duration: number
    error?: string
}

// 检测是否在容器环境中运行
function isRunningInDocker(): boolean {
    try {
        // 检查 /.dockerenv 文件是否存在
        if (fs.existsSync('/.dockerenv')) {
            return true;
        }

        // 检查 /proc/1/cgroup 是否包含 docker
        if (fs.existsSync('/proc/1/cgroup')) {
            const cgroup = fs.readFileSync('/proc/1/cgroup', 'utf8');
            if (cgroup.includes('docker') || cgroup.includes('container')) {
                return true;
            }
        }

        return false;
    } catch (error) {
        // 如果检查失败，默认认为不在容器中
        return false;
    }
}

// 网络预热函数 - 在进程启动时执行一次
async function performNetworkWarmup(): Promise<NetworkWarmupResult> {
    const startTime = Date.now()

    try {
        // 获取 Gerrit 凭据
        const gerritUser = process.env.GERRIT_USERNAME
        const gerritPass = process.env.GERRIT_PASSWORD

        if (!gerritUser || !gerritPass) {
            log.info('Gerrit credentials not set, skipping authenticated warmup')
            const sslResult = await new Promise<boolean>((resolve, reject) => {
                let stderrOutput = ''
                const sslProcess = spawn('curl', [
                    '-s', // silent模式
                    '-I', // 只获取header
                    '-L', // follow redirects
                    '-m', '3', // 3秒总超时
                    '--connect-timeout', '2', // 连接超时2秒
                    '-H', 'User-Agent: AutoReview-Warmup/1.0',
                    '--tcp-nodelay', // 禁用TCP Nagle算法
                    'https://gerrit.company.example.com/'
                ])

                const timeout = setTimeout(() => {
                    sslProcess.kill()
                    reject(new Error(`Warmup timeout after 15s (no credentials): ${stderrOutput || 'no error output'}`))
                }, 15000)

                sslProcess.stderr?.on('data', (data) => {
                    stderrOutput += data.toString()
                })

                sslProcess.on('error', (error) => {
                    clearTimeout(timeout)
                    reject(new Error(`Spawn error (no credentials): ${error.message}`))
                })

                sslProcess.on('close', (code) => {
                    clearTimeout(timeout)
                    if (code === 0) {
                        resolve(true)
                    } else {
                        reject(new Error(`Curl failed with code ${code} (no credentials): ${stderrOutput || 'no error output'}`))
                    }
                })
            })

            return { success: sslResult, duration: Date.now() - startTime }
        }

        // 使用完整的认证参数进行预热（与正式访问相同）
        log.info('Gerrit credentials found, performing authenticated warmup...')
        const sslResult = await new Promise<boolean>((resolve, reject) => {
            let stderrOutput = ''

            const sslProcess = spawn('curl', [
                '-s', // silent模式
                '-I', // 只获取header
                '-L', // follow redirects
                '-m', '3', // 3秒总超时
                '--connect-timeout', '2', // 连接超时2秒
                '-u', `${gerritUser}:${gerritPass}`,
                '-H', 'Content-Type: application/json',
                '-H', 'User-Agent: AutoReview-UI/1.0',
                '-H', 'Host: gerrit.company.example.com',
                '--tcp-nodelay', // 禁用TCP Nagle算法，减少延迟
                'https://gerrit.company.example.com/'
            ])

            const timeout = setTimeout(() => {
                sslProcess.kill()
                reject(new Error(`Warmup timeout after 15s (with credentials): ${stderrOutput || 'no error output'}`))
            }, 15000)

            sslProcess.stderr?.on('data', (data) => {
                stderrOutput += data.toString()
            })

            sslProcess.on('error', (error) => {
                clearTimeout(timeout)
                reject(new Error(`Spawn error (with credentials): ${error.message}`))
            })

            sslProcess.on('close', (code) => {
                clearTimeout(timeout)
                if (code === 0) {
                    resolve(true)
                } else {
                    reject(new Error(`Curl failed with code ${code} (with credentials): ${stderrOutput || 'no error output'}`))
                }
            })
        })


        return { success: sslResult, duration: Date.now() - startTime }

    } catch (error) {
        const errorMessage = error instanceof Error ? error.message : JSON.stringify(error)
        log.error('Network warmup error:', errorMessage)
        return {
            success: false,
            duration: Date.now() - startTime,
            error: errorMessage
        }
    }
}

// 使用全局变量避免开发环境模块重载时单例丢失
declare global {
    var __reviewWorker: ReviewWorker | undefined
}

const log = {
    info: (...messages: any[]) => {
        const message = `[REVIEW-WORKER] ${messages.join(' ')}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const message = `[REVIEW-WORKER] ERROR: ${messages.join(' ')}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    stdout: (message: string) => {
        const formattedMessage = `[REVIEW-STDOUT] ${message}\n`;
        process.stdout.write(formattedMessage, 'utf8', () => {
            process.stdout.uncork();
        });
    },
    stderr: (message: string) => {
        const formattedMessage = `[REVIEW-STDERR] ${message}\n`;
        process.stderr.write(formattedMessage, 'utf8', () => {
            process.stderr.uncork();
        });
    }
};

class ReviewWorker {
    private static instance: ReviewWorker | null = null
    private isProcessing = false
    private processingInterval: NodeJS.Timeout | null = null

    constructor() {
        if (ReviewWorker.instance || globalThis.__reviewWorker) {
            throw new Error('Use getInstance() instead of new ReviewWorker()')
        }

        log.info('Creating new ReviewWorker instance')
        this.initializeWorker()
        ReviewWorker.instance = this
        globalThis.__reviewWorker = this
    }

    static getInstance(): ReviewWorker {
        // 首先检查全局实例（避免开发环境模块重载）
        if (globalThis.__reviewWorker) {
            ReviewWorker.instance = globalThis.__reviewWorker
            return globalThis.__reviewWorker
        }

        if (!ReviewWorker.instance) {
            ReviewWorker.instance = new ReviewWorker()
        }
        return ReviewWorker.instance
    }

    // 初始化worker（包含网络预热）
    private async initializeWorker(): Promise<void> {
        try {
            // 在容器环境中进行网络预热
            if (isRunningInDocker()) {
                log.info('Container environment detected, performing network warmup...')

                // 最多重试2次
                let warmupResult: NetworkWarmupResult | null = null
                const maxRetries = 2

                for (let attempt = 0; attempt <= maxRetries; attempt++) {
                    if (attempt > 0) {
                        log.info(`Network warmup retry attempt ${attempt}/${maxRetries}...`)
                    }

                    warmupResult = await performNetworkWarmup()

                    if (warmupResult.success) {
                        log.info(`Network warmup completed successfully in ${warmupResult.duration}ms${attempt > 0 ? ` (after ${attempt} retry)` : ''}`)
                        break
                    } else {
                        log.info(`Network warmup attempt ${attempt + 1} failed in ${warmupResult.duration}ms: ${warmupResult.error || 'Unknown error'}`)

                        // 如果还有重试机会，等待一小段时间再重试
                        if (attempt < maxRetries) {
                            const waitTime = 1000 * (attempt + 1) // 1秒、2秒递增等待
                            log.info(`Waiting ${waitTime}ms before retry...`)
                            await new Promise(resolve => setTimeout(resolve, waitTime))
                        }
                    }
                }

                // 所有尝试后仍然失败
                if (warmupResult && !warmupResult.success) {
                    log.info(`Network warmup failed after ${maxRetries + 1} attempts (non-fatal)`)
                    log.info('Worker will continue to start - actual requests will establish connections as needed')
                }
            } else {
                log.info('Host environment detected, skipping network warmup')
            }
        } catch (error) {
            // 捕获任何未预期的错误,但不影响worker启动
            const errorMsg = error instanceof Error ? error.message : JSON.stringify(error)
            log.info(`Network warmup encountered unexpected error (non-fatal): ${errorMsg}`)
            log.info('Worker will continue to start - actual requests will establish connections as needed')
        } finally {
            // 无论预热是否成功，都启动worker
            this.startWorker()
        }
    }

    // 启动worker
    private startWorker(): void {
        if (this.processingInterval) {
            return
        }

        log.info('Starting review worker...')
        this.processingInterval = setInterval(() => {
            this.processNextRequest()
        }, 2000) // 每2秒检查一次，而不是5秒队列
    }

    // 停止worker
    stopWorker(): void {
        if (this.processingInterval) {
            clearInterval(this.processingInterval)
            this.processingInterval = null
            log.info('Review worker stopped')
        }
    }

    // 处理下一个请求
    private async processNextRequest(): Promise<void> {
        if (this.isProcessing) {
            return
        }

        const request = ReviewRequestQueue.getNextRequest()
        if (!request) {
            return
        }

        this.isProcessing = true
        log.info(`Processing review request: ${request.requestId} (status: ${request.status})`)

        try {
            // 先更新状态为ongoing，但不从队列中移除
            ReviewRequestQueue.updateRequestStatus(request.requestId, 'ongoing')

            // 调用review shell脚本
            await this.executeReviewScript(request)
        } catch (error) {
            log.error('Error processing review request:', error)
            // 发生错误时标记为失败
            ReviewRequestQueue.completeRequest(request.requestId, 1, `Worker error: ${error instanceof Error ? error.message : String(error)}`)
        } finally {
            this.isProcessing = false
        }
    }

    // 执行review脚本
    private async executeReviewScript(request: any): Promise<void> {
        return new Promise((resolve) => {
            // 构建脚本参数 - 传递project、commit、ref和email四个参数
            const scriptArgs = [
                request.project,
                request.commit,
                request.ref,
                request.email
            ]

            // review脚本位于auto_review_ui项目的scripts文件夹中
            const scriptPath = `${process.cwd()}/scripts/review.sh`

            log.info(`Executing review script: ${scriptPath} ${scriptArgs.join(' ')}`)

            // 声明超时timer变量
            let timeoutId: NodeJS.Timeout | null = null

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

            // 设置脚本执行的超时时间
            timeoutId = setTimeout(() => {
                if (!child.killed) {
                    log.info('Review script timeout, killing process')
                    child.kill('SIGTERM')
                    ReviewRequestQueue.completeRequest(request.requestId, 124, 'Script execution timeout') // 使用124作为超时错误码
                    resolve()
                }
            }, 20 * 60 * 1000) // 20分钟超时

            const child = spawn('bash', [scriptPath, ...scriptArgs], {
                stdio: ['ignore', 'pipe', 'pipe'],  // 修改：ignore stdin 而不是 pipe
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

            // const child = spawn("ssh", [
            //     "-v",                                // 开启调试
            //     "user@gerrit.company.example.com",     // 用户@主机
            //     "-p", "29418",                       // 指定端口
            //     "exit"                               // 登录后立刻退出
            // ], {
            //     env: { ...process.env },             // 继承完整环境，包含 SSH_AUTH_SOCK
            //     stdio: "inherit"                     // 直接继承输出，能看到 ssh 的日志
            // });

            // const child = spawn("git", [
            //     "-C",
            //     "../repos/dat",
            //     "fetch",
            //     "ssh://user@gerrit.company.example.com:29418/your-project",
            //     "refs/changes/85/9106285/15"
            // ], {
            //     env: { ...process.env, ...sshEnv, GIT_SSH_COMMAND: "ssh -vvv -o StrictHostKeyChecking=no" },   // 先只继承 process.env
            //     stdio: "inherit"           // 继承输出，看到真实错误
            // });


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
                // 清除超时timer，避免在进程结束后仍尝试kill
                if (timeoutId) {
                    clearTimeout(timeoutId)
                    timeoutId = null
                }

                log.info(`Review script finished with code: ${code}`)
                log.info(`STDOUT: ${stdout}`)
                if (stderr) {
                    log.error(`STDERR: ${stderr}`)
                }

                // 根据返回码确定状态和错误信息
                let error: string | undefined
                if (code === 0) {
                    // 成功，无错误信息
                    error = undefined
                } else if (code === 2) {
                    // Pending状态，可能需要重试
                    error = stderr ? `Pending: ${stderr}` : 'Review is pending, will retry later'
                } else {
                    // 失败状态
                    error = `Script failed with code ${code}: ${stderr}`
                }

                // 更新请求状态 - 传递返回码而不是布尔值
                ReviewRequestQueue.completeRequest(request.requestId, code || 0, error)

                resolve()
            })

            child.on('error', (error) => {
                // 清除超时timer，避免在错误时仍尝试kill
                if (timeoutId) {
                    clearTimeout(timeoutId)
                    timeoutId = null
                }

                log.error(`Failed to start review script: ${error.message}`);
                ReviewRequestQueue.completeRequest(request.requestId, 127, `Failed to start script: ${error.message}`) // 使用127作为启动失败错误码
                resolve()
            })
        })
    }

    // 获取worker状态
    getStatus(): { isProcessing: boolean; isRunning: boolean } {
        return {
            isProcessing: this.isProcessing,
            isRunning: this.processingInterval !== null
        }
    }
}

// 导出单例实例
export const reviewWorker = ReviewWorker.getInstance()

// 确保在进程退出时停止worker
process.on('SIGINT', () => {
    reviewWorker.stopWorker()
    process.exit(0)
})

process.on('SIGTERM', () => {
    reviewWorker.stopWorker()
    process.exit(0)
})