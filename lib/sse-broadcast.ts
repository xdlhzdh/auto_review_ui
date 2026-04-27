// SSE广播功能模块
// 存储所有活跃的SSE连接
const connections = new Set<ReadableStreamDefaultController>()

// 向所有连接的客户端发送更新
export function broadcastUpdate(data: any) {
    const message = `data: ${JSON.stringify(data)}\n\n`

    connections.forEach(controller => {
        try {
            controller.enqueue(new TextEncoder().encode(message))
        } catch (error) {
            // 如果发送失败，移除这个连接
            connections.delete(controller)
        }
    })
}

// 添加连接
export function addConnection(controller: ReadableStreamDefaultController) {
    connections.add(controller)
}

// 移除连接
export function removeConnection(controller: ReadableStreamDefaultController) {
    connections.delete(controller)
}

// 导出连接数量，用于调试
export function getConnectionCount() {
    return connections.size
}