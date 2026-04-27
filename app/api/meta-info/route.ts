import { NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[META-INFO] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[META-INFO] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[META-INFO] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

export async function GET() {
    // 每次请求都创建新的 Prisma 客户端
    const prisma = new PrismaClient({
        log: ['error'],
        datasources: {
            db: {
                url: process.env.DATABASE_URL,
            },
        },
    });

    try {
        // 确保 Prisma 客户端已连接
        await prisma.$connect();

        // Use Promise.all for parallel queries to improve performance
        const [projectResults, authorResults, reviewStatusResults] = await Promise.all([
            prisma.review.findMany({
                select: {
                    repoName: true
                },
                distinct: [
                    'repoName'
                ],
                orderBy: {
                    repoName: 'asc'
                }
            }),
            prisma.review.findMany({
                select: {
                    authorEmail: true
                },
                distinct: [
                    'authorEmail'
                ],
                orderBy: {
                    authorEmail: 'asc'
                }
            }),
            prisma.review.findMany({
                select: {
                    reviewStatus: true
                },
                distinct: [
                    'reviewStatus'
                ],
                orderBy: {
                    reviewStatus: 'asc'
                }
            })
        ]);

        // Extract the actual values from the objects
        const projectList = projectResults.map(item => item.repoName);
        const authorList = authorResults.map(item => item.authorEmail);
        const reviewStatusList = reviewStatusResults.map(item => item.reviewStatus);

        const confirmationStatusList = [
            "Not Confirmed",
            "Accepted Without Change Needed",
            "Accepted With Change Needed",
            "Rejected"
        ];

        const defaultDateRange = "Recent Year";

        const metaInfo = {
            projectList,
            authorList,
            reviewStatusList,
            confirmationStatusList,
            defaultDateRange
        };

        return NextResponse.json(metaInfo, {
            status: 200,
            headers: {
                'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60'
            }
        });
    } catch (error) {
        log.error('Failed to fetch meta info:', error);
        return NextResponse.json({
            error: 'Failed to fetch meta info'
        }, {
            status: 500
        });
    } finally {
        // 确保断开连接，释放资源
        await prisma.$disconnect();
    }
}
