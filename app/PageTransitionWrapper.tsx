"use client";
import { motion, AnimatePresence } from "framer-motion";
import React from "react";

function CompanyLoading() {
    return (
        <div className="company-loading">
            <img src="/company-logo.png" alt="Company Logo" className="company-logo" />
        </div>
    );
}

export default function PageTransitionWrapper({ children }: { children: React.ReactNode }) {
    return (
        <AnimatePresence mode="wait">
            <motion.div
                key={typeof window !== "undefined" ? window.location.pathname : ''}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                // implemented in globals.css
                // transition={{ duration: 2, ease: [0.25, 0.46, 0.45, 0.94] }}
                className="company-page-transition"
            >
                {/* 解决服务器端渲染(SSR) useSearchParams() 出错的问题 */}
                <React.Suspense fallback={<div></div>}>
                    {children}
                </React.Suspense>
            </motion.div>
        </AnimatePresence>
    );
} 