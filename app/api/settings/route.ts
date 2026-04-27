import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getUserEmailFromCookie } from '@/lib/cookieUtils';
import { AVAILABLE_LLM_MODELS, DEFAULT_LLM_MODEL, isValidLLMModel } from '@/lib/llmConfig';

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[SETTINGS] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            process.stdout.uncork();
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[SETTINGS] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork();
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[SETTINGS] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork();
        });
    }
};

const prisma = new PrismaClient();

/**
 * GET /api/settings - 获取用户设置
 */
export async function GET(request: NextRequest) {
    try {
        const userEmail = getUserEmailFromCookie(request);

        if (!userEmail) {
            log.warn('No user session found');
            return NextResponse.json({ error: 'No user session' }, { status: 401 });
        }

        log.info(`Fetching settings for user: ${userEmail}`);

        // 查找或创建用户设置
        let settings = await prisma.settings.findUnique({
            where: { email: userEmail },
            select: {
                id: true,
                email: true,
                preferredGPTSource: true,
                preferredLLMMode: true
            }
        });

        // 如果用户没有设置记录，创建一个默认的
        if (!settings) {
            log.info(`Creating default settings for user: ${userEmail}`);
            settings = await prisma.settings.create({
                data: {
                    email: userEmail,
                    preferredGPTSource: 'Company GPT',
                    preferredLLMMode: DEFAULT_LLM_MODEL
                },
                select: {
                    id: true,
                    email: true,
                    preferredGPTSource: true,
                    preferredLLMMode: true
                }
            });
        }

        log.info(`Successfully fetched settings for user: ${userEmail}`);
        return NextResponse.json(settings);

    } catch (error) {
        log.error('Error fetching settings:', error);
        return NextResponse.json(
            { error: 'Failed to fetch settings', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}

/**
 * PUT /api/settings - 更新用户设置
 */
export async function PUT(request: NextRequest) {
    try {
        const userEmail = getUserEmailFromCookie(request);

        if (!userEmail) {
            log.warn('No user session found');
            return NextResponse.json({ error: 'No user session' }, { status: 401 });
        }

        const body = await request.json();
        const { preferredGPTSource, preferredLLMMode } = body;

        // 验证输入
        if (!preferredGPTSource || !preferredLLMMode) {
            log.warn(`Invalid input from user ${userEmail}:`, body);
            return NextResponse.json(
                { error: 'preferredGPTSource and preferredLLMMode are required' },
                { status: 400 }
            );
        }

        // 验证有效值
        const validGPTSources = ['Company GPT', 'GitHub Copilot'];
        const validLLMModes = AVAILABLE_LLM_MODELS;

        if (!validGPTSources.includes(preferredGPTSource)) {
            log.warn(`Invalid GPT source from user ${userEmail}: ${preferredGPTSource}`);
            return NextResponse.json(
                { error: `Invalid preferredGPTSource. Must be one of: ${validGPTSources.join(', ')}` },
                { status: 400 }
            );
        }

        if (!isValidLLMModel(preferredLLMMode)) {
            log.warn(`Invalid LLM mode from user ${userEmail}: ${preferredLLMMode}`);
            return NextResponse.json(
                { error: `Invalid preferredLLMMode. Must be one of: ${validLLMModes.join(', ')}` },
                { status: 400 }
            );
        }

        log.info(`Updating settings for user: ${userEmail}`, { preferredGPTSource, preferredLLMMode });

        // 使用 upsert 更新或创建设置
        const settings = await prisma.settings.upsert({
            where: { email: userEmail },
            update: {
                preferredGPTSource,
                preferredLLMMode
            },
            create: {
                email: userEmail,
                preferredGPTSource,
                preferredLLMMode
            },
            select: {
                id: true,
                email: true,
                preferredGPTSource: true,
                preferredLLMMode: true
            }
        });

        log.info(`Successfully updated settings for user: ${userEmail}`);
        return NextResponse.json(settings);

    } catch (error) {
        log.error('Error updating settings:', error);
        return NextResponse.json(
            { error: 'Failed to update settings', details: error instanceof Error ? error.message : String(error) },
            { status: 500 }
        );
    }
}
