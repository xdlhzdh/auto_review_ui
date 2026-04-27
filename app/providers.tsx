"use client";

import { HeroUIProvider } from "@heroui/react";
import { ReviewProvider } from "@/context/ReviewContext";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "@/components/ui/toaster";

export function Providers({ children }: { children: React.ReactNode }) {
    return (
        <HeroUIProvider>
            <AuthProvider>
                <ReviewProvider>
                    {children}
                    <Toaster />
                </ReviewProvider>
            </AuthProvider>
        </HeroUIProvider>
    );
}
