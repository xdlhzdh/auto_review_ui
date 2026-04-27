import { ConfidentialClientApplication, ICachePlugin } from '@azure/msal-node';
import { PrismaClient } from '@prisma/client';

// 使用全局变量来避免在开发环境的热重载中丢失单例
declare global {
    var __msalInstance: ConfidentialClientApplication | undefined;
}

const prisma = new PrismaClient();

const CACHE_KEY = "msal-cache";

// 简单的日志记录器
const log = {
    info: (message: string) => console.log(`[MsalCacheManager] ${message}`),
    error: (message: string, error?: any) => console.error(`[MsalCacheManager] ERROR: ${message}`, error),
};

// 缓存插件实现
const cachePlugin: ICachePlugin = {
    async beforeCacheAccess(cacheContext) {
        try {
            const cacheData = await prisma.cache.findUnique({
                where: { key: CACHE_KEY },
            });
            if (cacheData) {
                cacheContext.tokenCache.deserialize(cacheData.value);
                log.info("Cache successfully loaded from database.");
            } else {
                log.info("No cache found in database. A new one will be created if needed.");
            }
        } catch (error) {
            log.error("Failed to load cache from database.", error);
        }
    },
    async afterCacheAccess(cacheContext) {
        if (cacheContext.cacheHasChanged) {
            try {
                const serializedCache = cacheContext.tokenCache.serialize();
                await prisma.cache.upsert({
                    where: { key: CACHE_KEY },
                    update: { value: serializedCache },
                    create: { key: CACHE_KEY, value: serializedCache },
                });
                log.info("Cache successfully saved to database.");
            } catch (error) {
                log.error("Failed to save cache to database.", error);
            }
        }
    },
};

const msalConfig = {
    auth: {
        clientId: process.env.NEXT_PUBLIC_AZURE_CLIENT_ID!,
        clientSecret: process.env.AZURE_CLIENT_SECRET!,
        authority: `https://login.microsoftonline.com/${process.env.NEXT_PUBLIC_AZURE_TENANT_ID}`,
    },
    cache: {
        cachePlugin,
    },
};

export function getMsalInstance(): ConfidentialClientApplication {
    if (globalThis.__msalInstance) {
        return globalThis.__msalInstance;
    }

    log.info("Creating new ConfidentialClientApplication instance.");
    const newInstance = new ConfidentialClientApplication(msalConfig);
    globalThis.__msalInstance = newInstance;

    return newInstance;
}
