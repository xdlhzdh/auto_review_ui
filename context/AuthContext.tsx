import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { shouldForceLogin } from '@/lib/utils';

interface Account {
    name?: string;
    email?: string;
}

export interface AuthState {
    isAuthenticated: boolean;
    account: Account | null;
    accessToken: string | null;
    expiresOn: Date | null;
    lastLoginTime: Date | null;
}

interface AuthContextType extends AuthState {
    login: () => Promise<void>;
    logout: () => Promise<void>;
    checkAuth: () => Promise<boolean>;
    setAuthState: React.Dispatch<React.SetStateAction<AuthState>>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
    const [authState, setAuthState] = useState<AuthState>({
        isAuthenticated: false,
        account: null,
        accessToken: null,
        expiresOn: null,
        lastLoginTime: null,
    });

    useEffect(() => {
        // Fetch auth state from API - 只在这里调用一次
        const fetchAuthState = async () => {
            try {
                const response = await fetch('/api/auth/state');
                if (response.ok) {
                    const authState = await response.json();
                    console.log('AuthProvider: Loaded auth state from API:', { isAuthenticated: authState.isAuthenticated, name: authState.account?.name, lastLoginAt: authState.lastLoginTime });
                    setAuthState({
                        ...authState,
                        expiresOn: authState.expiresOn ? new Date(authState.expiresOn) : null,
                        lastLoginTime: authState.lastLoginTime ? new Date(authState.lastLoginTime) : null,
                    });
                } else {
                    console.log('AuthProvider: No auth state found in API');
                }
            } catch (error) {
                console.error('AuthProvider: Failed to fetch auth state:', error);
            }
        };

        fetchAuthState();
    }, []);

    const login = async () => {
        console.log('AuthProvider: Starting OAuth2 login...');
        try {
            // Redirect to our API route for OAuth2 flow
            console.log('AuthProvider: Redirecting to /api/auth/callback');
            window.location.href = '/api/auth/callback';
        } catch (error) {
            console.error('AuthProvider: Login failed:', error);
            throw new Error('Login failed: ' + (error as Error).message);
        }
    };

    const logout = async () => {
        try {
            await fetch('/api/auth/state', { method: 'DELETE' });
            setAuthState({
                isAuthenticated: false,
                account: null,
                accessToken: null,
                expiresOn: null,
                lastLoginTime: null
            });
            console.log('AuthProvider: Logout successful');
        } catch (error) {
            console.error('AuthProvider: Logout failed:', error);
            throw new Error('Logout failed: ' + (error as Error).message);
        }
    };

    const checkAuth = async (): Promise<boolean> => {
        console.log('AuthProvider: Checking authentication status...');
        // 基本检查：是否已认证且有有效的 token
        if (!authState.isAuthenticated || !authState.accessToken || !authState.expiresOn || !authState.lastLoginTime) {
            console.log('AuthProvider: Basic auth check failed - not authenticated or missing valid access token');
            return false;
        }

        // 检查 lastLoginTime 是否超过 60 天
        if (shouldForceLogin(authState.lastLoginTime)) {
            console.log('AuthProvider: Last login was over 60 days ago, need re-login');
            return false;
        }

        // // 检查 token 是否过期
        // const now = new Date();
        // const expiresOn = new Date(authState.expiresOn);
        // const timeUntilExpiry = expiresOn.getTime() - now.getTime();

        // // 如果 token 还有超过 25 分钟的有效期，直接返回 true
        // if (timeUntilExpiry > 25 * 60 * 1000) {
        //     console.log('AuthProvider: Token is still valid');
        //     return true;
        // }

        // // 如果 token 即将过期或已过期，尝试刷新
        // console.log('AuthProvider: Token expired or expiring soon, attempting refresh...');
        // try {
        //     const response = await fetch('/api/auth/refresh', {
        //         method: 'GET',
        //         credentials: 'include', // 确保发送 cookies
        //     });

        //     if (response.redirected) {
        //         // 如果被重定向，跳转到新 URL
        //         window.location.href = response.url;
        //         return false; // 或者直接返回，不执行后续代码
        //     }

        //     if (response.ok) {
        //         const newAuthState = await response.json();
        //         console.log('AuthProvider: Token refreshed successfully:', { isAuthenticated: newAuthState.isAuthenticated });
        //         setAuthState({
        //             ...newAuthState,
        //             expiresOn: newAuthState.expiresOn ? new Date(newAuthState.expiresOn) : null,
        //             lastLoginTime: newAuthState.lastLoginTime ? new Date(newAuthState.lastLoginTime) : null,
        //         });
        //         return true;
        //     } else {
        //         console.log('AuthProvider: Token refresh failed');
        //         return false;
        //     }
        // } catch (error) {
        //     console.error('AuthProvider: Error during auth check:', error);
        //     return false;
        // }
        return true; // 既然无法实现OBO流程, 忽略刷新token
    };

    const value: AuthContextType = {
        ...authState,
        login,
        logout,
        checkAuth,
        setAuthState
    };

    return (
        <AuthContext.Provider value={value}>
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (context === undefined) {
        throw new Error('useAuth must be used within an AuthProvider');
    }
    return context;
}