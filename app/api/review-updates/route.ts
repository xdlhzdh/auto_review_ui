import { NextRequest } from 'next/server'
import { setBroadcastFunction } from '@/lib/review-queue'
import { addConnection, removeConnection, broadcastUpdate } from '@/lib/sse-broadcast'

// 指定运行时为 nodejs 以确保 SSE 正常工作
export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[REVIEW-UPDATES] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[REVIEW-UPDATES] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[REVIEW-UPDATES] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

// 初始化时设置广播函数
setBroadcastFunction(broadcastUpdate)

export async function GET(request: NextRequest) {
    log.info('SSE connection requested')

    // 创建一个可读流用于SSE
    const stream = new ReadableStream({
        start(controller) {
            log.info('SSE stream started')
            let isClosed = false

            // 添加到连接集合
            addConnection(controller)

            // 发送初始连接确认
            const welcomeMessage = `data: ${JSON.stringify({
                type: 'connected',
                message: 'SSE connection established',
                timestamp: new Date().toISOString()
            })}\n\n`

            log.info('Sending welcome message')
            try {
                controller.enqueue(new TextEncoder().encode(welcomeMessage))
            } catch (error) {
                log.error('Error sending welcome message:', error)
                isClosed = true
            }

            // 定期发送心跳包，保持连接活跃
            const heartbeat = setInterval(() => {
                if (isClosed) {
                    clearInterval(heartbeat)
                    return
                }

                try {
                    const heartbeatMessage = `data: ${JSON.stringify({
                        type: 'heartbeat',
                        timestamp: new Date().toISOString()
                    })}\n\n`
                    log.info('Sending heartbeat')
                    controller.enqueue(new TextEncoder().encode(heartbeatMessage))
                } catch (error) {
                    log.error('Error sending heartbeat:', error)
                    isClosed = true
                    clearInterval(heartbeat)
                    removeConnection(controller)
                }
            }, 30000) // 每30秒发送一次心跳

            // 清理函数
            const cleanup = () => {
                log.info('Cleaning up SSE connection')
                isClosed = true
                clearInterval(heartbeat)
                removeConnection(controller)
            }

            // 监听请求取消
            request.signal.addEventListener('abort', cleanup)
        },

        cancel() {
            log.info('SSE connection cancelled')
            // 连接取消时的清理
            removeConnection(this as any)
        }
    })

    log.info('Returning SSE response')
    // 返回SSE响应
    return new Response(stream, {
        headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            'Connection': 'keep-alive',
            'Access-Control-Allow-Origin': '*',
            'Access-Control-Allow-Headers': 'Cache-Control',
        },
    })
}


