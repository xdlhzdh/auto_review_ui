import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[COPILOT-AUTH-STATUS] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            process.stdout.uncork();
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[COPILOT-AUTH-STATUS] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork();
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[COPILOT-AUTH-STATUS] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork();
        });
    }
};

const prisma = new PrismaClient();

/**
 * GET /api/copilot-auth-status?email=user@example.com
 * 根据 email 查询 CopilotUser 数据
 */
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const email = searchParams.get('email');

        if (!email) {
            return NextResponse.json({ error: 'Email is required' }, { status: 400 });
        }

        log.info('Fetching CopilotUser data for email:', email);

        const copilotUser = await prisma.copilotUser.findUnique({
            where: { email },
            select: {
                email: true,
                githubToken: true,
                copilotToken: true,
                expiresAt: true,
                refreshIn: true,
            },
        });

        if (!copilotUser) {
            log.warn('CopilotUser not found for email:', email);
            return NextResponse.json({ error: 'CopilotUser not found' }, { status: 404 });
        }

        log.info('CopilotUser found with email:', email);

        return NextResponse.json({
            success: true,
            data: {
                email: copilotUser.email,
                githubToken: copilotUser.githubToken,
                copilotToken: copilotUser.copilotToken,
                expiresAt: copilotUser.expiresAt.toString(),
                refreshIn: copilotUser.refreshIn.toString(),
            },
        });
    } catch (error) {
        log.error('Error fetching CopilotUser:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}

/**
 * POST /api/copilot-auth-status
 * 创建或更新 CopilotUser 数据
 * Body: { email, githubToken, copilotToken, expiresAt, refreshIn }
 */
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { email, githubToken, copilotToken, expiresAt, refreshIn } = body;

        if (!email || !githubToken || !copilotToken || expiresAt === undefined || refreshIn === undefined) {
            return NextResponse.json(
                { error: 'Missing required fields: email, githubToken, copilotToken, expiresAt, refreshIn' },
                { status: 400 }
            );
        }

        log.info('Upserting CopilotUser data for email:', email);

        // 使用 upsert 创建或更新
        const copilotUser = await prisma.copilotUser.upsert({
            where: { email },
            update: {
                githubToken,
                copilotToken,
                expiresAt: BigInt(expiresAt),
                refreshIn: BigInt(refreshIn),
            },
            create: {
                email,
                githubToken,
                copilotToken,
                expiresAt: BigInt(expiresAt),
                refreshIn: BigInt(refreshIn),
            },
        });

        log.info('CopilotUser upserted successfully:', { email: copilotUser.email, id: copilotUser.id });

        return NextResponse.json({
            success: true,
            data: {
                id: copilotUser.id,
                email: copilotUser.email,
                githubToken: copilotUser.githubToken,
                copilotToken: copilotUser.copilotToken,
                expiresAt: copilotUser.expiresAt.toString(),
                refreshIn: copilotUser.refreshIn.toString(),
            },
        });
    } catch (error) {
        log.error('Error upserting CopilotUser:', error);
        return NextResponse.json(
            { error: 'Internal server error', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}

/**
 * DELETE /api/copilot-auth-status?email=user@example.com
 * 删除 CopilotUser 数据
 */
export async function DELETE(request: NextRequest) {
    try {
        const { searchParams } = new URL(request.url);
        const email = searchParams.get('email');

        if (!email) {
            return NextResponse.json({ error: 'Email is required' }, { status: 400 });
        }

        log.info('Deleting CopilotUser data for email:', email);

        await prisma.copilotUser.delete({
            where: { email },
        });

        log.info('CopilotUser deleted successfully:', email);

        return NextResponse.json({
            success: true,
            message: 'CopilotUser deleted successfully',
        });
    } catch (error) {
        log.error('Error deleting CopilotUser:', error);

        if (error instanceof Error && error.message.includes('Record to delete does not exist')) {
            return NextResponse.json({ error: 'CopilotUser not found' }, { status: 404 });
        }

        return NextResponse.json(
            { error: 'Internal server error', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}
