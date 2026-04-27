import { NextRequest, NextResponse } from 'next/server'
import { ReviewRequestQueue } from '@/lib/review-queue'
import { reviewWorker } from '@/lib/review-worker'

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[MANUAL-REVIEW-STATUS] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[MANUAL-REVIEW-STATUS] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[MANUAL-REVIEW-STATUS] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url)
        const requestId = searchParams.get('requestId')

        if (requestId) {
            // 查询特定请求的状态
            const specificRequest = ReviewRequestQueue.findRequest(requestId)

            if (!specificRequest) {
                return NextResponse.json(
                    { error: 'Request not found' },
                    { status: 404 }
                )
            }

            return NextResponse.json({
                success: true,
                request: {
                    requestId: specificRequest.requestId,
                    changeId: specificRequest.changeId,
                    project: specificRequest.project,
                    changeNum: specificRequest.changeNum,
                    commit: specificRequest.commit,
                    name: specificRequest.name,
                    status: specificRequest.status,
                    createdAt: specificRequest.createdAt,
                    updatedAt: specificRequest.updatedAt,
                    error: specificRequest.error
                }
            })
        }

        // 获取所有请求状态（最新25个）
        const allRequests = ReviewRequestQueue.getAllRequests()
        const queueStats = ReviewRequestQueue.getQueueStats()
        const workerStatus = reviewWorker.getStatus()

        const requestsWithDetails = allRequests.map(req => ({
            requestId: req.requestId,
            changeId: req.changeId,
            project: req.project,
            changeNum: req.changeNum,
            commit: req.commit,
            name: req.name,
            status: req.status,
            createdAt: req.createdAt,
            updatedAt: req.updatedAt,
            error: req.error
        }))

        return NextResponse.json({
            success: true,
            requests: requestsWithDetails,
            stats: queueStats,
            worker: workerStatus,
            timestamp: new Date().toISOString()
        })

    } catch (error) {
        log.error('Error in review status API:', error)
        return NextResponse.json(
            { error: 'Internal server error' },
            { status: 500 }
        )
    }
}