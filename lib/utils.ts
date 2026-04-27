import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import _ from 'lodash'
import { NextRequest } from 'next/server'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

// Helper function to convert project names to PascalCase for display
// Examples: "usermanagement" -> "UserManagement", "dat" -> "Dat"
export function capitalizeFirstLetter(str: string): string {
  if (!str) return str;
  // Use lodash startCase to handle word boundaries, then remove spaces and convert to PascalCase
  const words = _.startCase(str).split(' ');
  return words.map(word => _.capitalize(word)).join('');
}

export function formatAuthorEmailForDisplay(email: string): string {
  if (!email) {
    return email;
  }
  let username = email;
  if (email.includes('@')) {
    username = email.split('@')[0];
  }
  return _.startCase(username.replace(/\./g, ' '));
}

export function getOrigin(request: NextRequest): string {
  if (process.env.NODE_ENV === 'production') {
    const host = request.headers.get('host');
    const protocol = request.headers.get('x-forwarded-proto') || (request.headers.get('x-forwarded-ssl') === 'on' ? 'https' : 'http');
    return `${protocol}://${host}`;
  } else {
    return request.nextUrl.origin;
  }
}

// 辅助函数：计算距离上次登录的天数
export function calculateDaysSinceLastLogin(lastLoginAt: Date | null): number | null {
  if (!lastLoginAt) return null;
  return (new Date().getTime() - lastLoginAt.getTime()) / (1000 * 60 * 60 * 24);
}

// 辅助函数：判断是否需要强制登录（支持 user 对象或 lastLoginTime）
export function shouldForceLogin(input: ({ lastLoginAt: Date | null } | null) | (Date | null)): boolean {
  // let lastLoginAt: Date | null = null;

  // if (typeof input === 'object' && input !== null && 'lastLoginAt' in input) {
  //   // 输入是 user 对象
  //   lastLoginAt = input.lastLoginAt;
  // } else if (input instanceof Date || input === null) {
  //   // 输入是 Date | null
  //   lastLoginAt = input;
  // }

  // if (!lastLoginAt) return true; // 无登录记录，强制登录
  // const days = calculateDaysSinceLastLogin(lastLoginAt);
  // return days === null || days > 60;
  return false; // 临时返回 false，避免频繁重定向
}

export function shouldRefreshAccessToken(expiry: Date | null): boolean {
  if (!expiry) return true; // 无过期时间，需刷新
  const now = new Date();
  const timeDiff = expiry.getTime() - now.getTime();
  return timeDiff < 5 * 60 * 1000; // 小于5分钟则需刷新
}
