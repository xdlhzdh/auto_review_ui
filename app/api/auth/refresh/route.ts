import { NextRequest, NextResponse } from 'next/server';
import { InteractionRequiredAuthError, AccountInfo } from '@azure/msal-node';
import { PrismaClient } from '@prisma/client';
import { shouldRefreshAccessToken } from '@/lib/utils';
import { AuthState } from '@/context/AuthContext';
import { getMsalInstance } from '@/lib/msalCacheManager';
import { getUserEmailFromCookie } from '@/lib/cookieUtils';

import fs from 'fs';
import path from 'path';
import os from 'os';

// 创建一个临时日志文件
const logFile = path.join(os.tmpdir(), `API_refresh_${Date.now()}.log`);

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTO-REVIEW-TS] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            process.stdout.uncork();
        });
        fs.appendFileSync(logFile, message);
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTO-REVIEW-TS] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork();
        });
        fs.appendFileSync(logFile, message);
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[AUTO-REVIEW-TS] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork();
        });
        fs.appendFileSync(logFile, message);
    }
};

const pca = getMsalInstance();

/**
 * 辅助函数：处理 MSAL token 获取过程中的错误
 * @param error - 捕获到的错误对象
 * @param userEmail - 当前用户的邮箱
 * @param prisma - PrismaClient 实例
 * @param request - NextRequest 对象
 * @param context - 调用上下文 ('silent' 或 'obo')
 * @returns NextResponse 对象，用于重定向
 */
async function handleTokenError(
    error: any,
    userEmail: string,
    prisma: PrismaClient,
    request: NextRequest,
    context: 'silent' | 'obo'
): Promise<NextResponse> {
    // 内部函数，用于清除用户的认证状态
    const clearUserState = async (reason: string) => {
        log.info(`Clearing user state due to: ${reason}`);
        try {
            await prisma.user.update({
                where: { email: userEmail },
                data: {
                    isAuthenticated: false,
                    accessToken: null,
                    accessTokenExpiredOn: null,
                    delegatedAccessToken: null,
                    delegatedAccessTokenExpiredOn: null,
                    delegatedIdToken: null
                },
            });
            log.info('Successfully cleared user authentication state.');
        } catch (dbError) {
            log.error('Failed to clear user authentication state:', dbError);
        }
    };

    if (error instanceof InteractionRequiredAuthError) {
        const { errorCode = '', errorMessage = '' } = error;
        log.info(`${context} flow requires interaction. Code: ${errorCode}, Msg: ${errorMessage}`);

        const isRefreshTokenError =
            errorCode === 'invalid_grant' ||
            errorCode === 'expired_token' ||
            errorMessage.includes('AADSTS70008') || // Expired or revoked grant
            errorMessage.includes('AADSTS700082') || // Expired refresh token
            errorMessage.includes('AADSTS50076') || // Due to a configuration change or revocation
            errorMessage.includes('AADSTS54005');   // OAuth2 Authorization code was already redeemed

        if (isRefreshTokenError) {
            await clearUserState('Expired or invalid refresh token');
            return NextResponse.redirect(new URL('/?error=refresh_token_expired', request.url));
        } else {
            log.info('Interaction required for other reasons (e.g., MFA, conditional access).');
            const errorParam = context === 'obo' ? 'obo_interaction_required' : 'interaction_required';
            return NextResponse.redirect(new URL(`/?error=${errorParam}`, request.url));
        }
    } else {
        const { errorCode = '', errorNo } = error;
        if (errorCode === 'invalid_grant' && errorNo === 50013) {
            const reason = `Token signature validation failed (AADSTS50013) during ${context} flow.`;
            log.error(reason);
            await clearUserState(reason);
            const errorParam = context === 'obo' ? 'obo_access_token_invalid' : 'access_token_invalid';
            return NextResponse.redirect(new URL(`/?error=${errorParam}`, request.url));
        } else {
            log.error(`Unexpected error during ${context} token acquisition:`, error);
            const errorParam = context === 'obo' ? 'obo_token_acquisition_failed' : 'token_acquisition_failed';
            return NextResponse.redirect(new URL(`/?error=${errorParam}`, request.url));
        }
    }
}

export async function GET(request: NextRequest) {
    const prisma = new PrismaClient();
    try {
        const userEmail = getUserEmailFromCookie(request);

        if (!userEmail) {
            log.info('No valid user email in cookie, redirecting to login');
            return NextResponse.redirect(new URL('/?error=no_user', request.url));
        }

        log.info('Refreshing token for user:', userEmail);

        const user = await prisma.user.findUnique({ where: { email: userEmail } });

        if (!user || !user.isAuthenticated || !user.accessToken || !user.accessTokenExpiredOn || !user.lastLoginAt) {
            log.info('User not found or not authenticated, redirecting to login');
            log.info('User details:', JSON.stringify(user, null, 2));
            return NextResponse.redirect(new URL('/?error=user_not_authenticated', request.url));
        }

        let authState: AuthState = {
            isAuthenticated: true,
            account: {
                name: user.name,
                email: user.email,
            },
            accessToken: user.accessToken,
            expiresOn: user.accessTokenExpiredOn,
            lastLoginTime: user.lastLoginAt
        };

        let currentAccessToken = user.accessToken;
        if (shouldRefreshAccessToken(user.accessTokenExpiredOn)) {
            log.info('Attempting silent token refresh for user:', userEmail);

            const cache = pca.getTokenCache();
            const accounts = await cache.getAllAccounts();
            const account = accounts.find((acc: AccountInfo) => acc.username === userEmail);

            if (!account) {
                log.info('No account found in cache, redirecting to login');
                return NextResponse.redirect(new URL('/?error=no_account', request.url));
            }

            let tokenResponse;
            try {
                tokenResponse = await pca.acquireTokenSilent({
                    account: account,
                    scopes: [`${process.env.CLIENT_SCOPE}`]
                });
            } catch (silentError: any) {
                return handleTokenError(silentError, userEmail, prisma, request, 'silent');
            }

            currentAccessToken = tokenResponse.accessToken;

            log.info('Silent token refresh successful');

            try {
                // Update database with new token
                await prisma.user.update({
                    where: { email: userEmail },
                    data: {
                        accessToken: currentAccessToken,
                        accessTokenExpiredOn: tokenResponse.expiresOn,
                    },
                });
            } catch (dbError) {
                log.error('Failed to update user token in database:', dbError);
                return NextResponse.redirect(new URL('/?error=db_update_failed', request.url));
            }

            authState.accessToken = currentAccessToken;
            authState.expiresOn = tokenResponse.expiresOn;
        }

        // // OBO flow to get token for Company GPT API
        // if (shouldRefreshAccessToken(user.delegatedAccessTokenExpiredOn)) {
        //     const oboRequest = {
        //         oboAssertion: currentAccessToken,
        //         scopes: [`${process.env.DELEGATED_SCOPE}`]
        //     };
        //     log.info('DELEGATED_SCOPE:', process.env.DELEGATED_SCOPE);

        //     let oboResponse;
        //     try {
        //         oboResponse = await pca.acquireTokenOnBehalfOf(oboRequest);
        //         if (!oboResponse) {
        //             throw new Error('OBO token acquisition failed: No response');
        //         }
        //         log.info('OBO token acquisition successful for Company GPT API');
        //     } catch (oboError: any) {
        //         return handleTokenError(oboError, userEmail, prisma, request, 'obo');
        //     }

        //     try {
        //         await prisma.user.update({
        //             where: { email: userEmail },
        //             data: {
        //                 delegatedAccessToken: oboResponse.accessToken,
        //                 delegatedAccessTokenExpiredOn: oboResponse.expiresOn,
        //                 delegatedIdToken: oboResponse.idToken
        //             },
        //         });
        //     } catch (dbError) {
        //         log.error('Failed to update delegated token in database:', dbError);
        //         return NextResponse.redirect(new URL('/?error=db_update_failed', request.url));
        //     }
        // }

        return NextResponse.json(authState);
    } finally {
        prisma.$disconnect();
    }
}