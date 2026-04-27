import { NextRequest, NextResponse } from 'next/server'
import { ReviewRequestQueue } from '@/lib/review-queue'
import { reviewWorker } from '@/lib/review-worker'  // 导入worker以确保它启动
import { spawn } from 'child_process'

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[MANUAL-REVIEW] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[MANUAL-REVIEW] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[MANUAL-REVIEW] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};


// 类型定义
interface CurlResult {
    code: number
    stdout: string
    stderr: string
}

interface GerritChangeInfo {
    project: string
    change_id: string
    status: string
    mergeable: boolean
    branch: string
    owner: {
        name: string
    }
    labels: {
        Verified?: {
            all?: Array<{
                value: number
                username?: string
            }>
        }
    }
    messages: Array<{ _revision_number?: number }>
    revisions: Record<string, {
        _number: number
        ref: string
    }>
}

// DNS解析辅助函数
async function resolveGerritIP(): Promise<string | null> {
    try {
        const dnsProcess = spawn('getent', ['hosts', 'gerrit.company.example.com'], {
            timeout: 5000
        })

        let dnsResult = ''
        dnsProcess.stdout?.on('data', (data) => {
            dnsResult += data.toString()
        })

        return new Promise<string | null>((resolve) => {
            const timeout = setTimeout(() => {
                dnsProcess.kill()
                resolve(null)
            }, 5000)

            dnsProcess.on('close', (code) => {
                clearTimeout(timeout)
                if (code === 0 && dnsResult.trim()) {
                    const parts = dnsResult.trim().split(/\s+/)
                    const ip = parts[0] // 第一部分是IP地址
                    log.info(`Resolved gerrit.company.example.com to IP: ${ip}`)
                    resolve(ip)
                } else {
                    log.info('DNS resolution failed, will use hostname')
                    resolve(null)
                }
            })
        })
    } catch (error) {
        log.error('DNS resolution error, will use hostname:', error)
        return null
    }
}

// curl执行辅助函数
async function executeCurlRequest(
    gerritUser: string,
    gerritPass: string,
    gerritUrl: string,
    resolvedIP: string | null,
    proxyUrl?: string
): Promise<CurlResult> {
    // 构建基础curl参数
    const curlArgs = [
        '-s', // 静默模式
        '-L', // follow redirects
        '-m', '3', // 3秒总超时
        '--connect-timeout', '2', // 连接超时2秒
        '-u', `${gerritUser}:${gerritPass}`,
        '-H', 'Content-Type: application/json',
        '-H', 'User-Agent: AutoReview-UI/1.0',
        '-H', 'Host: gerrit.company.example.com',
        '--tcp-nodelay', // 禁用TCP Nagle算法，减少延迟
        gerritUrl
    ]

    // 如果有代理，添加代理参数
    if (proxyUrl) {
        curlArgs.splice(-1, 0, '--proxy', proxyUrl)
    }

    // 如果有解析的IP且不是代理请求，使用--resolve参数（代理时DNS由代理处理）
    if (resolvedIP && !proxyUrl) {
        log.info(`Using resolved IP ${resolvedIP} for direct request`)
        curlArgs.splice(-1, 0, '--resolve', `gerrit.company.example.com:443:${resolvedIP}`)
    } else if (proxyUrl) {
        log.info('Using proxy - DNS resolution handled by proxy server')
    } else {
        log.info('Using hostname resolution (no pre-resolved IP)')
    }

    // 隐藏密码的日志
    const logArgs = curlArgs.map(arg =>
        arg.includes(':') && curlArgs[curlArgs.indexOf(arg) - 1] === '-u' ? '[HIDDEN]' : arg
    )
    const requestType = proxyUrl ? 'proxy' : 'direct'
    log.info(`Executing ${requestType} curl command:`, ['curl', ...logArgs].join(' '))

    // 执行curl命令
    const startTime = Date.now()
    const curlProcess = spawn('curl', curlArgs)

    let responseData = ''
    let errorData = ''

    curlProcess.stdout?.on('data', (data: any) => {
        responseData += data.toString()
    })

    curlProcess.stderr?.on('data', (data: any) => {
        errorData += data.toString()
    })

    return new Promise<CurlResult>((resolve) => {
        curlProcess.on('close', (code: number | null) => {
            const duration = Date.now() - startTime
            const requestType = proxyUrl ? 'proxy' : 'direct'
            log.info(`${requestType} curl finished with exit code: ${code || 0}, duration: ${duration}ms`)

            // 详细的调试输出
            if (errorData) {
                log.info(`${requestType} curl verbose output:`, errorData)

                // 分析超时发生的具体阶段
                if (code === 28) {
                    if (errorData.includes('Connection timed out')) {
                        log.info('TIMEOUT ANALYSIS: TCP connection timeout')
                    } else if (errorData.includes('SSL')) {
                        log.info('TIMEOUT ANALYSIS: SSL/TLS handshake timeout')
                    } else if (errorData.includes('Resolving')) {
                        log.info('TIMEOUT ANALYSIS: DNS resolution timeout (unexpected!)')
                    } else {
                        log.info('TIMEOUT ANALYSIS: General operation timeout')
                    }
                }
            }

            resolve({ code: code || 0, stdout: responseData, stderr: errorData })
        })
    })
}

// curl错误处理辅助函数
function handleCurlError(result: CurlResult) {
    let errorMessage = 'Network request failed'
    let diagnosticInfo = ''

    switch (result.code) {
        case 6:
            errorMessage = 'Could not resolve host'
            diagnosticInfo = 'DNS resolution failed for gerrit.company.example.com'
            break
        case 7:
            errorMessage = 'Failed to connect to server'
            diagnosticInfo = 'TCP connection failed - server may be unreachable'
            break
        case 28:
            errorMessage = 'Connection timeout'
            diagnosticInfo = 'Request timed out (likely DNS resolution or SSL handshake delay)'
            break
        case 35:
            errorMessage = 'SSL/TLS handshake failed'
            diagnosticInfo = 'SSL certificate or handshake issue'
            break
        case 56:
            errorMessage = 'Proxy connection failed'
            diagnosticInfo = 'Unable to connect through configured proxy'
            break
        default:
            errorMessage = `Network error (exit code: ${result.code})`
            diagnosticInfo = 'Unknown network error'
    }

    log.error(`Final curl error - ${errorMessage}: ${diagnosticInfo}`)
    log.error('Full stderr output:', result.stderr)

    return NextResponse.json(
        {
            error: 'Network connectivity issue',
            details: errorMessage,
            diagnostics: result.stderr
        },
        { status: 503 }
    )
}

// GET method to retrieve queue status and requests
export async function GET() {
    try {
        const requests = ReviewRequestQueue.getAllRequests()
        const stats = ReviewRequestQueue.getQueueStats()

        return NextResponse.json({
            success: true,
            requests,
            stats
        })
    } catch (error) {
        log.error('Error getting queue status:', error)
        return NextResponse.json(
            { error: 'Failed to get queue status' },
            { status: 500 }
        )
    }
}

interface ParsedGerritInfo {
    project: string
    changeId: string
    commit: string | null
    ref: string | null
    status: string
    mergeable: boolean
    verified: number | null
    name: string
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json()
        const { project, changeNum, patchset, email } = body

        if (!email || typeof email !== 'string' || email.trim() === '') {
            return NextResponse.json(
                { error: 'Not authorized' },
                { status: 400 }
            )
        }

        if (!project || !changeNum) {
            return NextResponse.json(
                { error: 'Missing required parameters: project and changeNum' },
                { status: 400 }
            )
        }

        if (patchset && (isNaN(Number(patchset)) || Number(patchset) <= 0)) {
            return NextResponse.json(
                { error: 'Invalid patchset number' },
                { status: 400 }
            )
        }

        log.info(`Validating change ${changeNum} patchset ${patchset} in project ${project}`)

        // 检查环境变量
        const gerritUser = process.env.GERRIT_USERNAME
        const gerritPass = process.env.GERRIT_PASSWORD

        if (!gerritUser || !gerritPass) {
            return NextResponse.json(
                { error: 'Gerrit credentials not configured' },
                { status: 500 }
            )
        }

        // 构建 Gerrit API URL
        const gerritUrl = `https://gerrit.company.example.com/gerrit/a/changes/${changeNum}/detail?o=CURRENT_REVISION&o=MESSAGES&o=LABELS&o=DETAILED_ACCOUNTS`

        log.info(`Making request to: ${gerritUrl}`)

        let changeInfo: GerritChangeInfo

        // 预先解析DNS获取IP地址，避免curl DNS解析延迟
        log.info('Pre-resolving Gerrit IP address...')
        const resolvedIP = await resolveGerritIP()

        // 使用 curl 调用 Gerrit API
        const proxyUrl = process.env.https_proxy || process.env.HTTPS_PROXY ||
            process.env.http_proxy || process.env.HTTP_PROXY

        try {

            log.info(`Using curl with proxy: ${proxyUrl}`)

            let finalResult: CurlResult = { code: -1, stdout: '', stderr: '' }
            let attemptCount = 0
            const maxAttempts = 2

            // 优先尝试直接连接
            log.info('Attempting direct connection first...')
            while (attemptCount < maxAttempts) {
                attemptCount++
                log.info(`Direct attempt ${attemptCount}/${maxAttempts}`)

                finalResult = await executeCurlRequest(gerritUser, gerritPass, gerritUrl, resolvedIP)

                if (finalResult.code === 0) {
                    log.info(`Direct connection succeeded on attempt ${attemptCount}`)
                    break
                } else if (finalResult.code === 28 && attemptCount < maxAttempts) {
                    log.info(`Direct attempt ${attemptCount} timed out, retrying...`)
                    continue
                } else {
                    log.info(`Direct attempt ${attemptCount} failed with code ${finalResult.code}`)
                    break
                }
            }

            // 如果直接连接失败且配置了代理，尝试代理连接
            if (finalResult.code !== 0 && proxyUrl) {
                log.info('Direct connection failed, trying proxy connection...')
                attemptCount = 0

                while (attemptCount < maxAttempts) {
                    attemptCount++
                    log.info(`Proxy attempt ${attemptCount}/${maxAttempts}`)

                    finalResult = await executeCurlRequest(gerritUser, gerritPass, gerritUrl, resolvedIP, proxyUrl)

                    if (finalResult.code === 0) {
                        log.info(`Proxy connection succeeded on attempt ${attemptCount}`)
                        break
                    } else if (finalResult.code === 28 && attemptCount < maxAttempts) {
                        log.info(`Proxy attempt ${attemptCount} timed out, retrying...`)
                        continue
                    } else {
                        log.info(`Proxy attempt ${attemptCount} failed with code ${finalResult.code}`)
                        break
                    }
                }
            }

            if (finalResult.stderr) {
                log.info('Final curl stderr output:\n', finalResult.stderr)
            }

            // 检查请求是否成功
            if (finalResult.code !== 0) {
                return handleCurlError(finalResult)
            }

            // 使用最终结果的数据
            const responseText = finalResult.stdout.trim()

            // 检查响应数据是否为空
            if (!responseText) {
                log.error('Empty response from Gerrit API')
                return NextResponse.json(
                    { error: 'Empty response from server' },
                    { status: 502 }
                )
            }

            log.info('Raw Gerrit API response received:', responseText.substring(0, 200) + (responseText.length > 200 ? '...' : ''))

            // 检查是否收到认证错误
            if (responseText === 'Unauthorized') {
                log.error('Gerrit API authentication failed')
                return NextResponse.json(
                    {
                        error: 'Gerrit authentication failed',
                        details: 'The provided credentials are invalid or insufficient'
                    },
                    { status: 401 }
                )
            }

            // 移除 Gerrit API 响应的第一行 (")]}'" 防护字符)
            const jsonText = responseText.replace(/^\)\]\}'\n/, '')

            log.info('Gerrit API response received, parsing JSON...')

            try {
                changeInfo = JSON.parse(jsonText)
            } catch (parseError) {
                log.error('JSON parsing failed:', parseError)
                log.error('Response text was:', responseText)
                return NextResponse.json(
                    {
                        error: 'Invalid response format from Gerrit API',
                        details: `Expected JSON but received: ${responseText.substring(0, 100)}...`
                    },
                    { status: 502 }
                )
            }

        } catch (error) {
            log.error('Curl execution error:', error)
            return NextResponse.json(
                { error: `Failed to execute curl: ${error instanceof Error ? error.message : 'Unknown error'}` },
                { status: 503 }
            )
        }

        // 解析数据，模拟 jq 命令的逻辑
        const parsedInfo: ParsedGerritInfo = {
            project: changeInfo.project,
            changeId: changeInfo.change_id,
            status: changeInfo.status,
            mergeable: changeInfo.mergeable ?? false,
            name: changeInfo.owner?.name,
            verified: null,
            commit: null,
            ref: null,
        }

        // 检查是否有作者名称
        if (!parsedInfo.name) {
            return NextResponse.json(
                { error: 'Author name not found in change info' },
                { status: 500 }
            )
        }

        // 计算 verified 值 - 查找 ca_zuul_oam 用户的验证值
        const verifiedRecord = changeInfo.labels?.Verified?.all?.find(item =>
            item.username === 'ca_zuul_oam'
        )

        if (verifiedRecord) {
            parsedInfo.verified = verifiedRecord.value
        } else {
            // 如果没有找到 ca_zuul_oam 的 Verified 记录，默认为 0
            parsedInfo.verified = 0
        }

        log.info('Parsed verified: ', parsedInfo.verified)

        // 找到最新的 revision
        const messageRevNumbers = changeInfo.messages
            ?.map(msg => msg._revision_number)
            .filter(num => num !== undefined) ?? []

        const revisionNumbers = Object.values(changeInfo.revisions ?? {})
            .map(rev => rev._number)

        const maxRevNumber = messageRevNumbers.length > 0
            ? Math.max(...messageRevNumbers)
            : (revisionNumbers.length > 0 ? Math.max(...revisionNumbers) : null)

        if (!maxRevNumber || isNaN(maxRevNumber) || maxRevNumber <= 0) {
            return NextResponse.json(
                {
                    error: 'No revisions found for change',
                    details: 'The change has no associated revisions in Gerrit',
                    gerritInfo: parsedInfo
                },
                { status: 500 }
            )
        }

        log.info('Determined latest revision number:', maxRevNumber)

        if (patchset && Number(patchset) !== maxRevNumber) {
            return NextResponse.json(
                {
                    error: 'Patchset mismatch the latest revision',
                    details: `Requested patchset ${patchset} differs from latest ${maxRevNumber}`,
                    gerritInfo: parsedInfo
                },
                { status: 400 }
            )
        }

        // 找到对应的 revision
        if (changeInfo.revisions) {
            const revisionEntry = Object.entries(changeInfo.revisions)
                .find(([_, rev]) => rev._number === maxRevNumber)
            if (revisionEntry && revisionEntry.length >= 2) {
                parsedInfo.commit = revisionEntry[0]
                parsedInfo.ref = revisionEntry[1]?.ref
            }
        }

        // 如果 commit 或 ref 为空，返回错误
        if (!parsedInfo.commit || !parsedInfo.ref) {
            return NextResponse.json(
                {
                    error: 'Failed to determine latest commit or ref',
                    details: `Could not find commit or ref for the latest revision number ${maxRevNumber}`,
                    gerritInfo: parsedInfo
                },
                { status: 500 }
            )
        }

        // 校验输入的 project 和 API 返回的 project 是否一致
        if (project !== parsedInfo.project) {
            return NextResponse.json(
                {
                    error: 'Project mismatch',
                    details: `Input project "${project}" does not match Gerrit project "${parsedInfo.project}"`,
                    gerritInfo: parsedInfo
                },
                { status: 400 }
            )
        }

        // 校验状态：Status == "NEW" && Mergeable == true
        if (parsedInfo.status !== 'NEW') {
            return NextResponse.json(
                {
                    error: 'Invalid change status',
                    details: `Change status is "${parsedInfo.status}", expected "NEW"`,
                    gerritInfo: parsedInfo
                },
                { status: 400 }
            )
        }

        // 检查是否为分支提交
        const targetBranch = changeInfo.branch
        if (!targetBranch) {
            return NextResponse.json(
                {
                    error: 'Missing branch information',
                    details: 'Unable to determine target branch for this change',
                    gerritInfo: parsedInfo
                },
                { status: 500 }
            )
        }

        // 如果目标分支不是 master 或 main，认为是分支提交
        if (targetBranch !== 'master' && targetBranch !== 'main') {
            log.info(`Change ${changeNum} targets branch: ${targetBranch}`)
            return NextResponse.json(
                {
                    error: 'Branch commits not supported',
                    details: `This change targets branch "${targetBranch}". Only commits to master/main branches are supported for review.`,
                    targetBranch: targetBranch,
                    gerritInfo: parsedInfo
                },
                { status: 400 }
            )
        }

        log.info(`Change ${changeNum} targets acceptable branch: ${targetBranch}`)

        if (!parsedInfo.mergeable) {
            // 使用 Gerrit 的 /mergeable API 获取详细的合并状态
            try {
                log.info('Change is not mergeable, checking detailed merge status via /mergeable API...')

                const mergeableUrl = `https://gerrit.company.example.com/gerrit/a/changes/${changeNum}/revisions/current/mergeable`
                log.info(`Getting mergeable status from: ${mergeableUrl}`)

                let mergeableResult: CurlResult = { code: -1, stdout: '', stderr: '' }

                // 尝试直接连接获取 mergeable 状态
                mergeableResult = await executeCurlRequest(gerritUser, gerritPass, mergeableUrl, resolvedIP)

                // 如果直接连接失败且有代理，尝试代理连接
                if (mergeableResult.code !== 0 && proxyUrl) {
                    log.info('Direct connection failed for mergeable API, trying proxy...')
                    mergeableResult = await executeCurlRequest(gerritUser, gerritPass, mergeableUrl, resolvedIP, proxyUrl)
                }

                if (mergeableResult.code !== 0) {
                    log.warn('Failed to get mergeable status, falling back to generic error')
                    return NextResponse.json(
                        {
                            error: 'Change is not mergeable',
                            details: 'The change cannot be merged in its current state (unable to get detailed merge status)',
                            gerritInfo: parsedInfo
                        },
                        { status: 400 }
                    )
                }

                const mergeableText = mergeableResult.stdout.trim().replace(/^\)\]\}'\n/, '')
                let mergeableInfo: any = {}

                try {
                    mergeableInfo = JSON.parse(mergeableText)
                } catch (parseError) {
                    log.error('Failed to parse mergeable API response:', parseError)
                    return NextResponse.json(
                        {
                            error: 'Change is not mergeable',
                            details: 'The change cannot be merged in its current state (failed to parse merge status)',
                            gerritInfo: parsedInfo
                        },
                        { status: 400 }
                    )
                }

                log.info('Mergeable API response:', mergeableInfo)

                // 分析 mergeable API 的返回结果
                const isMergeable = mergeableInfo.mergeable === true
                const hasConflicts = mergeableInfo.conflicts && mergeableInfo.conflicts.length > 0
                const mergeableInto = mergeableInfo.mergeable_into || []

                if (!isMergeable) {
                    if (hasConflicts) {
                        // 有具体的冲突文件
                        const conflictFiles = mergeableInfo.conflicts || []
                        return NextResponse.json(
                            {
                                error: 'Change has merge conflicts',
                                details: `The change has conflicts in ${conflictFiles.length} file(s) that cannot be automatically resolved.`,
                                conflictType: 'merge_conflict',
                                conflictFiles: conflictFiles,
                                gerritInfo: parsedInfo
                            },
                            { status: 400 }
                        )
                    } else if (mergeableInto.length === 0) {
                        // 无法合并到任何分支，通常表示需要 rebase - 视为可接受状态
                        log.info('Change needs rebase but will be accepted for review')
                        // 继续处理，不返回错误
                    } else {
                        // 其他类型的不可合并状态
                        return NextResponse.json(
                            {
                                error: 'Change is not mergeable',
                                details: 'The change cannot be merged due to unknown reasons.',
                                conflictType: 'unknown',
                                mergeableInfo: mergeableInfo,
                                gerritInfo: parsedInfo
                            },
                            { status: 400 }
                        )
                    }
                }

            } catch (mergeableError) {
                log.error('Error getting mergeable status:', mergeableError)
                return NextResponse.json(
                    {
                        error: 'Change is not mergeable',
                        details: 'The change cannot be merged in its current state (mergeable check failed)',
                        gerritInfo: parsedInfo
                    },
                    { status: 400 }
                )
            }
        }

        // if (parsedInfo.verified === null || Number.isNaN(parsedInfo.verified) || parsedInfo.verified < 1) {
        //     return NextResponse.json(
        //         {
        //             error: 'No verification +1',
        //             details: `Change verification is "${parsedInfo.verified}", expected at least 1`,
        //             gerritInfo: parsedInfo
        //         },
        //         { status: 400 }
        //     )
        // }

        if (!parsedInfo.name || parsedInfo.name.trim() === '') {
            return NextResponse.json(
                {
                    error: 'Author name is empty',
                    details: 'Could not retrieve a valid author name from the change info',
                    gerritInfo: parsedInfo
                },
                { status: 500 }
            )
        }

        // 检查数据库中是否已经存在该 review（根据 repoName 和 commitId）
        try {
            // 从 project 路径中提取 repoName（取最后一个分隔符后的部分并转小写）
            const repoName = parsedInfo.project.split('/').pop()?.toLowerCase()

            if (!repoName) {
                log.error(`Failed to extract repo name from project: ${parsedInfo.project}`)
                return NextResponse.json(
                    { error: 'Invalid project format' },
                    { status: 500 }
                )
            }

            log.info(`Checking if review already exists for repo: ${repoName} (from project: ${parsedInfo.project}), commit: ${parsedInfo.commit}`)

            // const existingReview = await prisma.review.findUnique({
            //     where: {
            //         review_unique_constraint: {
            //             repoName: repoName,
            //             commitId: parsedInfo.commit!
            //         }
            //     },
            //     select: {
            //         id: true,
            //         reviewStatus: true
            //     }
            // })

            // if (existingReview) {
            //     log.info(`Review already exists with ID: ${existingReview.id}, status: ${existingReview.reviewStatus}`)
            //     return NextResponse.json(
            //         {
            //             error: 'Review already exists',
            //             details: `This commit has already been reviewed (Status: ${existingReview.reviewStatus})`,
            //             existingReviewId: existingReview.id
            //         },
            //         { status: 409 }
            //     )
            // }
        } catch (dbError) {
            log.error('Database check failed:', dbError)
            return NextResponse.json(
                {
                    error: 'Database check failed',
                    details: 'Unable to verify if review already exists',
                    dbError: dbError instanceof Error ? dbError.message : 'Unknown database error'
                },
                { status: 500 }
            )
        }

        // 检查队列是否已满
        if (ReviewRequestQueue.getQueueLength() >= 25) {
            return NextResponse.json(
                {
                    error: 'Review queue is full',
                    details: 'Maximum queue size (25) reached. Please try again later.',
                    queueLength: ReviewRequestQueue.getQueueLength()
                },
                { status: 429 }
            )
        }

        // 如果change num和project相同, commit不同, 而且队列中的状态是queued, 则删除队列中的请求, push新的请求
        const similarQueuedRequest = ReviewRequestQueue.getAllRequests().find(req =>
            req.project === parsedInfo.project &&
            req.changeNum === changeNum.toString() &&
            req.commit !== parsedInfo.commit &&
            req.status === 'queued'
        )

        if (similarQueuedRequest) {
            log.info(`Removing similar queued request ${similarQueuedRequest.requestId} for change ${changeNum}`)
            ReviewRequestQueue.removeRequest(similarQueuedRequest.requestId)
        }

        log.info(`Adding request for change ${changeNum} to the review queue`)

        // 添加到队列
        const requestId = ReviewRequestQueue.addRequest({
            project: parsedInfo.project,
            changeId: parsedInfo.changeId,
            commit: parsedInfo.commit!,  // 已校验非空
            ref: parsedInfo.ref!,  // 已校验非空
            changeNum: changeNum.toString(),
            name: parsedInfo.name,
            email: email
        })

        // 所有校验通过，返回成功
        return NextResponse.json(
            {
                success: true,
                message: 'Change validation passed and added to review queue',
                requestId,
                gerritInfo: parsedInfo,
                queuePosition: ReviewRequestQueue.getQueueLength()
            },
            { status: 200 }
        )

    } catch (error) {
        log.error('Error in manual-review API:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}
