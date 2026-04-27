import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getUserEmailFromCookie } from '@/lib/cookieUtils';

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTH-STATE] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTH-STATE] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTH-STATE] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

const prisma = new PrismaClient();

export async function GET(request: NextRequest) {
    try {
        const userEmail = getUserEmailFromCookie(request);

        if (!userEmail) {
            return NextResponse.json({ error: 'No user session' }, { status: 401 });
        }

        const user = await prisma.user.findUnique({
            where: { email: userEmail },
            select: {
                name: true,
                email: true,
                isAuthenticated: true,
                accessToken: true,
                accessTokenExpiredOn: true,
                lastLoginAt: true
            },
        });

        if (!user) {
            return NextResponse.json({ error: 'User not found' }, { status: 404 });
        }

        const authState = {
            isAuthenticated: user.isAuthenticated,
            account: { name: user.name, email: user.email },
            accessToken: user.accessToken,
            expiresOn: user.accessTokenExpiredOn,
            lastLoginTime: user.lastLoginAt
        };

        return NextResponse.json(authState);
    } catch (error) {
        log.error('Failed to get auth state:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}

export async function DELETE(request: NextRequest) {
    try {
        const userEmail = getUserEmailFromCookie(request);

        if (!userEmail) {
            return NextResponse.json({ error: 'No user session' }, { status: 401 });
        }

        await prisma.user.update({
            where: { email: userEmail },
            data: {
                isAuthenticated: false
            },
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        log.error('Failed to clear auth state:', error);
        return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
    }
}