import { NextRequest } from 'next/server';

/**
 * 从cookies中安全地获取用户邮箱
 * 处理可能存在的引号和空格问题
 * @param request - NextRequest对象
 * @returns 清理后的邮箱地址，如果不存在则返回null
 */
export function getUserEmailFromCookie(request: NextRequest): string | null {
    const rawEmail = request.cookies.get('user_email')?.value;

    if (!rawEmail) {
        return null;
    }

    // 去掉前后空格和可能的引号（单引号或双引号）
    const cleanedEmail = rawEmail.trim().replace(/^["']|["']$/g, '');

    // 验证清理后的邮箱是否有效（基本格式检查）
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
        return null;
    }

    return cleanedEmail;
}

/**
 * 清理邮箱字符串，去掉可能的引号和空格
 * @param email - 原始邮箱字符串
 * @returns 清理后的邮箱地址
 */
export function cleanEmailString(email: string): string {
    return email.trim().replace(/^["']|["']$/g, '');
}

/**
 * 安全地设置邮箱到Cookie header中
 * 确保邮箱没有引号等特殊字符
 * @param email - 邮箱地址
 * @returns 清理后的适合放入Cookie的邮箱字符串
 */
export function sanitizeEmailForCookie(email: string): string {
    const cleaned = cleanEmailString(email);
    // 进一步确保邮箱适合放在Cookie中（移除可能导致问题的字符）
    return cleaned.replace(/[;,\s]/g, '');
}