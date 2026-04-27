import { NextRequest, NextResponse } from 'next/server';
import { PrismaClient } from '@prisma/client';
import { getOrigin, shouldForceLogin } from '@/lib/utils';
import { getMsalInstance } from '@/lib/msalCacheManager';
import { getUserEmailFromCookie, sanitizeEmailForCookie } from '@/lib/cookieUtils';

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTH-CALLBACK] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTH-CALLBACK] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTH-CALLBACK] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

const prisma = new PrismaClient();
const pca = getMsalInstance();

export async function GET(request: NextRequest) {
    const origin = getOrigin(request);
    log.info('Auth callback GET request, origin:', origin);

    const { searchParams } = new URL(request.url);
    const code = searchParams.get('code');
    const error = searchParams.get('error');
    log.info('Auth callback params:', { code: code ? 'present' : 'missing', error });

    if (error) {
        log.error('OAuth2 error:', error);
        return NextResponse.redirect(new URL('/?error=auth_failed', origin));
    }

    let promptValue: 'login' | 'select_account' = 'login'; // 默认强制登录

    if (!code) {
        // 检查用户是否已存在并计算是否需要强制登录
        const userEmail = getUserEmailFromCookie(request);
        if (userEmail) {
            try {
                const user = await prisma.user.findUnique({ where: { email: userEmail } });
                if (!shouldForceLogin(user)) {
                    promptValue = 'select_account';
                } else {
                    log.info('User last login was over 60 days ago, forcing login prompt');
                }
            } catch (dbError) {
                log.warn('Failed to check user last login:', dbError);
                throw new Error('DB error: ' + dbError);
            }
        } else {
            log.info('No user email in cookie, forcing login prompt');
        }

        // No code, redirecting to Azure AD
        log.info('No code, redirecting to Azure AD with prompt:', promptValue);
        try {
            const authUrl = await pca.getAuthCodeUrl({
                scopes: [`${process.env.CLIENT_SCOPE}`],
                redirectUri: `${origin}/api/auth/callback`,
                prompt: promptValue // 动态设置 prompt
            });
            log.info('Generated auth URL:', authUrl);
            return NextResponse.redirect(authUrl);
        } catch (err) {
            log.error('Failed to get auth URL:', err);
            return NextResponse.redirect(new URL('/?error=auth_url_failed', origin));
        }
    }

    try {
        log.info('Exchanging code for tokens');

        let tokenResponse;
        try {
            tokenResponse = await pca.acquireTokenByCode({
                code,
                scopes: [`${process.env.CLIENT_SCOPE}`, 'offline_access'],  // 请求 refresh token
                redirectUri: `${origin}/api/auth/callback`,
            });
            log.info('Token exchange successful, tokenResponse keys:', Object.keys(tokenResponse));
        } catch (err) {
            log.error('Token exchange failed:', err);
            return NextResponse.redirect(new URL('/?error=token_exchange_failed', origin));
        }

        // Extract user info from ID token
        const idTokenClaims = tokenResponse.idTokenClaims as any;
        const userInfo = {
            name: idTokenClaims.name || idTokenClaims.preferred_username,
            email: idTokenClaims.preferred_username || idTokenClaims.upn,
        };

        log.info('Token expires on:', new Date(tokenResponse.expiresOn!));

        // Create auth state
        const authState = {
            isAuthenticated: true,
            account: userInfo,
            accessToken: tokenResponse.accessToken,
            expiresOn: tokenResponse.expiresOn,
        };

        log.info('Auth state created:', {
            isAuthenticated: authState.isAuthenticated,
            name: authState.account.name,
            email: authState.account.email,
        });

        // Update database
        const existingUser = await prisma.user.findUnique({ where: { email: userInfo.email } });
        const currentTime = new Date();
        const updateData: any = {
            isAuthenticated: true,
            accessToken: tokenResponse.accessToken,
            accessTokenExpiredOn: tokenResponse.expiresOn,
        };

        // 如果现有用户的 lastLoginAt 超过 60 天，则更新为当前时间，否则不变
        if (shouldForceLogin(existingUser)) {
            updateData.lastLoginAt = currentTime;
        }

        await prisma.user.upsert({
            where: { email: userInfo.email },
            update: updateData,
            create: {
                name: userInfo.name,
                email: userInfo.email,
                isAuthenticated: true,
                accessToken: tokenResponse.accessToken,
                accessTokenExpiredOn: tokenResponse.expiresOn,
                lastLoginAt: currentTime
            },
        });

        // Encode auth data and redirect to home page
        const authData = btoa(JSON.stringify(authState));
        const redirectUrl = new URL('/', origin);
        redirectUrl.searchParams.set('auth', authData);

        // Set httpOnly cookie with user email
        const response = NextResponse.redirect(redirectUrl);
        response.cookies.set('user_email', sanitizeEmailForCookie(userInfo.email), {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'lax',
            maxAge: 60 * 60 * 24 * 365 * 100, // 100 years
        });

        log.info('Redirecting to home page with auth data and cookie set');
        return response;
    } catch (error) {
        log.error('Updating DB auth state failed:', error);
        throw new Error('DB error: ' + error);
    } finally {
        await prisma.$disconnect();
    }
}
