'use client'

import React from 'react'
import { motion } from 'framer-motion'
import { GitCommit, MessageCircle, FileText, Clock, CheckCircle } from 'lucide-react'

interface LoadingSpinnerProps {
    loadingStage: 'fetch' | 'diff' | 'processing' | 'complete'
    progress?: number
}

export function LoadingSpinner({ loadingStage, progress = 0 }: LoadingSpinnerProps) {
    const stageConfig = {
        fetch: {
            icon: FileText,
            title: 'Loading Diff Files',
            subtitle: 'Fetching code changes...',
            color: 'text-blue-600',
            bgColor: 'bg-blue-50',
            borderColor: 'border-blue-200'
        },
        diff: {
            icon: MessageCircle,
            title: 'Parsing Diff Files',
            subtitle: 'Processing GPT review comments...',
            color: 'text-indigo-600',
            bgColor: 'bg-indigo-50',
            borderColor: 'border-indigo-200'
        },
        processing: {
            icon: GitCommit,
            title: 'Processing Comments',
            subtitle: 'Analyzing and matching code locations...',
            color: 'text-purple-600',
            bgColor: 'bg-purple-50',
            borderColor: 'border-purple-200'
        },
        complete: {
            icon: CheckCircle,
            title: 'Almost Ready',
            subtitle: 'Finalizing page rendering...',
            color: 'text-blue-700',
            bgColor: 'bg-blue-50',
            borderColor: 'border-blue-300'
        }
    }

    const currentStage = stageConfig[loadingStage]
    const IconComponent = currentStage.icon

    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/90 backdrop-blur-sm z-50 flex items-center justify-center"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.9, y: 20 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.4, ease: "easeOut" }}
                className={`bg-white rounded-2xl shadow-2xl border-2 ${currentStage.borderColor} p-8 max-w-md w-full mx-4 relative overflow-hidden`}
                style={{
                    background: 'linear-gradient(145deg, #ffffff 0%, #f8fafc 100%)',
                    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.15), 0 0 0 1px rgba(59, 130, 246, 0.1)'
                }}
            >
                {/* 柔和背景渐变 */}
                <div className={`absolute inset-0 ${currentStage.bgColor} opacity-20`}></div>

                {/* 自然渐变装饰 - 替换突兀的顶部线条 */}
                <div className="absolute inset-0 rounded-2xl">
                    <div className="absolute top-0 left-1/4 right-1/4 h-0.5 bg-gradient-to-r from-transparent via-blue-400/40 to-transparent rounded-full"></div>
                    <div className="absolute bottom-0 left-1/3 right-1/3 h-0.5 bg-gradient-to-r from-transparent via-purple-400/30 to-transparent rounded-full"></div>
                </div>

                <div className="relative z-10 text-center">
                    {/* 旋转图标容器 */}
                    <div className="relative mb-6">
                        {/* 外圈装饰 */}
                        <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 8, repeat: Infinity, ease: "linear" }}
                            className={`absolute inset-0 w-20 h-20 mx-auto border-2 border-dashed ${currentStage.borderColor} rounded-full opacity-30`}
                        />

                        {/* 主图标 */}
                        <motion.div
                            animate={{ rotate: loadingStage === 'complete' ? 0 : 360 }}
                            transition={{
                                duration: loadingStage === 'complete' ? 0.5 : 2,
                                repeat: loadingStage === 'complete' ? 0 : Infinity,
                                ease: loadingStage === 'complete' ? "easeOut" : "linear"
                            }}
                            className={`inline-flex items-center justify-center w-20 h-20 rounded-full ${currentStage.bgColor} border-2 ${currentStage.borderColor} shadow-lg relative overflow-hidden`}
                        >
                            {/* 图标光泽效果 */}
                            <motion.div
                                animate={{
                                    background: [
                                        'linear-gradient(45deg, transparent 30%, rgba(255,255,255,0.5) 50%, transparent 70%)',
                                        'linear-gradient(45deg, transparent 30%, rgba(255,255,255,0.5) 50%, transparent 70%)'
                                    ],
                                    x: ['-100%', '100%']
                                }}
                                transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
                                className="absolute inset-0"
                            />
                            <IconComponent className={`w-10 h-10 ${currentStage.color} relative z-10`} />
                        </motion.div>
                    </div>

                    {/* 标题 */}
                    <motion.h2
                        key={loadingStage}
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.3 }}
                        className="text-xl font-bold text-gray-900 mb-2"
                    >
                        {currentStage.title}
                    </motion.h2>

                    {/* 副标题 */}
                    <motion.p
                        key={`${loadingStage}-subtitle`}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.3, delay: 0.1 }}
                        className="text-gray-600 mb-8 text-sm leading-relaxed"
                    >
                        {currentStage.subtitle}
                    </motion.p>

                    {/* 进度条容器 */}
                    <div className="w-full bg-gray-200 rounded-full h-3 mb-4 overflow-hidden">
                        <motion.div
                            initial={{ width: 0 }}
                            animate={{ width: `${progress}%` }}
                            transition={{ duration: 0.1, ease: "linear" }}
                            className={`h-3 rounded-full bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 relative overflow-hidden`}
                        >
                            {/* 进度条光泽效果 */}
                            <motion.div
                                animate={{ x: ['-100%', '100%'] }}
                                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                                className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent"
                            />
                        </motion.div>
                    </div>

                    {/* 进度百分比 */}
                    <motion.div
                        initial={{ scale: 0.9 }}
                        animate={{ scale: 1 }}
                        transition={{ duration: 0.1 }}
                        className="text-center mb-6"
                    >
                        <p className="text-sm text-gray-500 font-semibold">
                            {progress.toFixed(0)}% Complete
                        </p>
                    </motion.div>

                    {/* 脉冲动画的点 */}
                    <div className="flex justify-center space-x-3">
                        {[0, 1, 2].map((i) => (
                            <motion.div
                                key={i}
                                animate={{
                                    scale: [1, 1.4, 1],
                                    opacity: [0.5, 1, 0.5]
                                }}
                                transition={{
                                    duration: 1.8,
                                    repeat: Infinity,
                                    delay: i * 0.3,
                                    ease: "easeInOut"
                                }}
                                className={`w-2.5 h-2.5 ${currentStage.color.replace('text-', 'bg-')} rounded-full`}
                            />
                        ))}
                    </div>
                </div>
            </motion.div>
        </motion.div>
    )
}

// 简化版本的加载组件，用于快速加载场景
export function SimpleLoadingSpinner({ message = "Loading..." }: { message?: string }) {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-white/70 backdrop-blur-sm z-50 flex items-center justify-center"
        >
            <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ duration: 0.2 }}
                className="bg-white rounded-xl shadow-lg border border-gray-200 p-6 max-w-sm mx-4 relative overflow-hidden"
                style={{
                    background: 'linear-gradient(145deg, #ffffff 0%, #f8fafc 100%)',
                    boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(59, 130, 246, 0.05)'
                }}
            >
                {/* 柔和装饰效果 - 替换突兀的顶部线条 */}
                <div className="absolute top-2 left-1/4 right-1/4 h-0.5 bg-gradient-to-r from-transparent via-blue-400/30 to-transparent rounded-full"></div>

                <div className="flex items-center space-x-4">
                    <div className="relative">
                        {/* 外圈装饰 */}
                        <motion.div
                            animate={{ rotate: -360 }}
                            transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                            className="absolute inset-0 w-8 h-8 border border-dashed border-blue-300 rounded-full opacity-30"
                        />

                        {/* 主旋转器 */}
                        <motion.div
                            animate={{ rotate: 360 }}
                            transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                            className="w-8 h-8 border-2 border-gray-300 border-t-blue-600 rounded-full flex-shrink-0 relative"
                        >
                            {/* 内部光点 */}
                            <motion.div
                                animate={{
                                    scale: [1, 1.2, 1],
                                    opacity: [0.6, 1, 0.6]
                                }}
                                transition={{ duration: 1, repeat: Infinity }}
                                className="absolute top-0 right-0 w-1.5 h-1.5 bg-blue-600 rounded-full"
                            />
                        </motion.div>
                    </div>

                    <div className="flex flex-col">
                        <motion.span
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.3 }}
                            className="text-gray-700 font-medium text-sm"
                        >
                            {message}
                        </motion.span>
                        <motion.span
                            initial={{ opacity: 0, x: -10 }}
                            animate={{ opacity: 1, x: 0 }}
                            transition={{ duration: 0.3, delay: 0.1 }}
                            className="text-gray-500 text-xs mt-1"
                        >
                            Please wait...
                        </motion.span>
                    </div>
                </div>

                {/* 底部进度指示器 */}
                <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: '100%' }}
                    transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                    className="absolute bottom-0 left-0 h-0.5 bg-gradient-to-r from-blue-500 to-indigo-500 opacity-60"
                />
            </motion.div>
        </motion.div>
    )
}

// 内联加载组件，用于按钮内部或小区域
export function InlineLoadingSpinner({ size = "sm", className = "" }: { size?: "sm" | "md" | "lg", className?: string }) {
    const sizeClasses = {
        sm: { spinner: "w-4 h-4 border-2", dot: "w-1 h-1" },
        md: { spinner: "w-6 h-6 border-2", dot: "w-1.5 h-1.5" },
        lg: { spinner: "w-8 h-8 border-3", dot: "w-2 h-2" }
    }

    const currentSize = sizeClasses[size]

    return (
        <div className={`relative ${className}`}>
            {/* 主旋转器 */}
            <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
                className={`${currentSize.spinner} border-gray-300 border-t-blue-600 rounded-full relative`}
            >
                {/* 装饰光点 */}
                <motion.div
                    animate={{
                        scale: [1, 1.3, 1],
                        opacity: [0.7, 1, 0.7]
                    }}
                    transition={{ duration: 1, repeat: Infinity }}
                    className={`absolute top-0 right-0 ${currentSize.dot} bg-blue-600 rounded-full`}
                />
            </motion.div>

            {/* 外圈装饰（仅在md和lg尺寸显示） */}
            {size !== "sm" && (
                <motion.div
                    animate={{ rotate: -360 }}
                    transition={{ duration: 2, repeat: Infinity, ease: "linear" }}
                    className="absolute inset-0 border border-dashed border-blue-300 rounded-full opacity-40"
                />
            )}
        </div>
    )
}
