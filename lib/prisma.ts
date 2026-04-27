import { PrismaClient } from '@prisma/client'

const globalForPrisma = globalThis as unknown as {
    prisma: PrismaClient | undefined
}

// 创建新的 Prisma 客户端实例，确保每次都是新连接
const createPrismaClient = () => {
    return new PrismaClient({
        log: ['error'],
        datasources: {
            db: {
                url: process.env.DATABASE_URL,
            },
        },
    })
}

// 在开发环境中使用全局单例，生产环境中创建新实例
export const prisma = globalForPrisma.prisma ?? createPrismaClient()

// 开发环境中保存到全局对象
if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma

// 导出一个确保连接的函数
export async function ensurePrismaConnection() {
    try {
        await prisma.$connect()
        // 测试连接是否真正工作
        await prisma.$queryRaw`SELECT 1`
        return prisma
    } catch (error) {
        console.error('Prisma connection failed, creating new client:', error)
        // 如果连接失败，创建新的客户端
        const newClient = createPrismaClient()
        await newClient.$connect()
        await newClient.$queryRaw`SELECT 1`
        return newClient
    }
}
