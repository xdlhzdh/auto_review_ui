export interface ReviewRequest {
    requestId: string
    project: string
    changeId: string
    commit: string
    ref: string
    changeNum: string
    name: string
    email: string
    status: 'queued' | 'ongoing' | 'success' | 'failed' | 'pending'
    createdAt: Date
    updatedAt: Date
    error?: string
}

export interface QueuedRequest {
    project: string
    changeId: string
    commit: string
    ref: string
    changeNum: string
    name: string
    email: string
}

// SSE广播函数类型
type BroadcastFunction = (data: any) => void

// SSE广播函数引用
let broadcastUpdate: BroadcastFunction | null = null

// 设置SSE广播函数
export function setBroadcastFunction(fn: BroadcastFunction) {
    broadcastUpdate = fn
}

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const message = `[REVIEW-QUEUE] ${messages.join(' ')}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const message = `[REVIEW-QUEUE] ERROR: ${messages.join(' ')}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

// 使用全局变量避免开发环境模块重载时单例丢失
declare global {
    var __reviewQueueManager: ReviewRequestQueueManager | undefined
}

class ReviewRequestQueueManager {
    private static instance: ReviewRequestQueueManager | null = null
    private pendingQueue: ReviewRequest[] = []
    private processedQueue: ReviewRequest[] = []
    private readonly maxQueueSize = 25
    private broadcastSSE: BroadcastFunction | null = null
    private requestIdCounter = 1

    constructor() {
        if (ReviewRequestQueueManager.instance || globalThis.__reviewQueueManager) {
            throw new Error('Use getInstance() instead of new ReviewRequestQueueManager()')
        }

        log.info(`ReviewRequestQueueManager instance created at ${new Date().toISOString()}`)
        ReviewRequestQueueManager.instance = this
        globalThis.__reviewQueueManager = this
    }

    static getInstance(): ReviewRequestQueueManager {
        // 首先检查全局实例（避免开发环境模块重载）
        if (globalThis.__reviewQueueManager) {
            ReviewRequestQueueManager.instance = globalThis.__reviewQueueManager
            return globalThis.__reviewQueueManager
        }

        if (!ReviewRequestQueueManager.instance) {
            ReviewRequestQueueManager.instance = new ReviewRequestQueueManager()
        }
        return ReviewRequestQueueManager.instance
    }

    // 发送SSE更新
    private sendSSEUpdate(type: string, data: any) {
        if (broadcastUpdate) {
            broadcastUpdate({
                type,
                timestamp: new Date().toISOString(),
                ...data
            })
        }
    }

    // 生成唯一的请求ID
    private generateRequestId(): string {
        return `req_${Date.now()}_${this.requestIdCounter++}`
    }

    // 添加请求到队列
    addRequest(request: QueuedRequest): string {
        if (this.pendingQueue.length >= this.maxQueueSize) {
            throw new Error('Queue is full')
        }

        const requestId = this.generateRequestId()
        const reviewRequest: ReviewRequest = {
            requestId,
            ...request,
            status: 'queued',
            createdAt: new Date(),
            updatedAt: new Date()
        }

        this.pendingQueue.push(reviewRequest)
        log.info(`Added request ${requestId} to queue, total pending: ${this.pendingQueue.length}, total processed: ${this.processedQueue.length}`)

        // 发送SSE更新
        this.sendSSEUpdate('new_request', {
            requestId,
            status: 'queued'
        })

        return requestId
    }

    removeRequest(requestId: string): boolean {
        const index = this.pendingQueue.findIndex(req => req.requestId === requestId)
        if (index !== -1) {
            this.pendingQueue.splice(index, 1)
            return true
        }
        return false
    }

    // 获取队列长度
    getQueueLength(): number {
        return this.pendingQueue.length
    }

    // 获取下一个待处理的请求
    getNextRequest(): ReviewRequest | null {
        // 检查是否有pending状态的请求
        const now = new Date()
        const pendingRequests = this.pendingQueue.filter(req => req.status === 'pending')

        if (pendingRequests.length > 0) {
            // 如果有pending请求，检查是否有可以重试的（时间间隔>=30秒）
            const retryablePendingRequest = pendingRequests.find(req => {
                const timeSinceUpdate = now.getTime() - req.updatedAt.getTime()
                return timeSinceUpdate >= 30 * 1000 // 30秒间隔
            })

            if (retryablePendingRequest) {
                // 有可以重试的pending请求，返回它
                return retryablePendingRequest
            } else {
                // 有pending请求但都还没到重试时间，继续等待，不处理queued请求
                return null
            }
        }

        // 没有pending请求时，才处理queued状态的请求
        const queuedRequest = this.pendingQueue.find(req => req.status === 'queued')
        return queuedRequest || null
    }

    // 更新请求状态（不移动队列位置）
    updateRequestStatus(requestId: string, status: 'queued' | 'ongoing' | 'success' | 'failed' | 'pending'): boolean {
        // 在待处理队列中查找
        const pendingRequest = this.pendingQueue.find(req => req.requestId === requestId)
        if (pendingRequest) {
            pendingRequest.status = status
            pendingRequest.updatedAt = new Date()

            // 发送SSE更新
            this.sendSSEUpdate('status_update', {
                requestId,
                status
            })

            return true
        }

        // 在已处理队列中查找
        const processedRequest = this.processedQueue.find(req => req.requestId === requestId)
        if (processedRequest) {
            processedRequest.status = status
            processedRequest.updatedAt = new Date()

            // 发送SSE更新
            this.sendSSEUpdate('status_update', {
                requestId,
                status
            })

            return true
        }

        return false
    }

    // 完成请求处理
    completeRequest(requestId: string, resultCode: number, error?: string): void {
        log.info(`Completing request ${requestId} with code ${resultCode}`)

        // 根据返回码确定状态
        let status: 'success' | 'failed' | 'pending'
        if (resultCode === 0) {
            status = 'success'
        } else if (resultCode === 2) {
            status = 'pending'
        } else {
            status = 'failed'
        }

        log.info(`Request ${requestId} status determined as: ${status}`)

        // 从待处理队列中查找请求
        const request = this.pendingQueue.find(req => req.requestId === requestId)

        if (!request) {
            log.error(`Request ${requestId} not found in pending queue`)
            return
        }

        // 更新请求状态和时间
        request.status = status
        request.updatedAt = new Date()
        if (error) {
            request.error = error
        }

        // 如果是 success 或 failed，移动到已处理队列
        if (status === 'success' || status === 'failed') {
            // 从待处理队列中移除
            const requestIndex = this.pendingQueue.findIndex(req => req.requestId === requestId)
            if (requestIndex !== -1) {
                this.pendingQueue.splice(requestIndex, 1)
            }

            // 添加到已处理队列的开头
            this.processedQueue.unshift(request)

            // 保持已处理队列最大长度为25
            if (this.processedQueue.length > this.maxQueueSize) {
                this.processedQueue = this.processedQueue.slice(0, this.maxQueueSize)
            }
        }
        // 如果是 pending，保持在待处理队列中，状态会变为 'pending'，下次继续处理

        // 发送SSE更新
        this.sendSSEUpdate('request_completed', {
            requestId,
            status: request.status,
            error: request.error
        })
    }

    // 获取所有请求状态（最新25个）
    getAllRequests(): ReviewRequest[] {
        const allRequests = [...this.pendingQueue, ...this.processedQueue]
        // 按创建时间倒序排序，返回最新的25个
        return allRequests
            .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
            .slice(0, this.maxQueueSize)
    }

    // 根据请求ID查找请求
    findRequest(requestId: string): ReviewRequest | null {
        const pendingRequest = this.pendingQueue.find(req => req.requestId === requestId)
        if (pendingRequest) return pendingRequest

        const processedRequest = this.processedQueue.find(req => req.requestId === requestId)
        if (processedRequest) return processedRequest

        return null
    }

    // 获取队列统计信息
    getQueueStats() {
        const queuedCount = this.pendingQueue.filter(req => req.status === 'queued').length
        const ongoingCount = this.pendingQueue.filter(req => req.status === 'ongoing').length
        const pendingCount = this.pendingQueue.filter(req => req.status === 'pending').length
        const successCount = this.processedQueue.filter(req => req.status === 'success').length
        const failedCount = this.processedQueue.filter(req => req.status === 'failed').length

        log.info(`Queue stats - Pending queue size: ${this.pendingQueue.length}, Processed queue size: ${this.processedQueue.length}`)
        log.info(`Stats breakdown - Queued: ${queuedCount}, Ongoing: ${ongoingCount}, Pending: ${pendingCount}, Success: ${successCount}, Failed: ${failedCount}`)

        return {
            queued: queuedCount,
            ongoing: ongoingCount,
            pending: pendingCount,
            success: successCount,
            failed: failedCount,
            total: this.pendingQueue.length + this.processedQueue.length
        }
    }
}

// 导出单例实例
export const ReviewRequestQueue = ReviewRequestQueueManager.getInstance()