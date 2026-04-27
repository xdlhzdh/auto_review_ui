'use client'

import React from 'react'
import { motion } from 'framer-motion'

/**
 * SkeletonLoader - 代码差异页面的骨架屏组件
 * 
 * 作用：
 * 1. 在真实内容加载前显示页面结构的占位符
 * 2. 模拟代码差异对比页面的布局（左右分栏显示原始代码vs新代码）
 * 3. 提供平滑的加载体验，避免页面突然出现内容
 * 
 * 适用场景：
 * - Git diff页面加载时
 * - 代码审查页面初始化
 * - 文件对比功能准备阶段
 * 
 * 设计特点：
 * - 使用Framer Motion实现脉冲动画效果
 * - 模拟真实的代码行结构（行号 + 代码内容）
 * - 左右分栏布局模仿实际的diff显示
 * - 随机宽度模拟不同长度的代码行
 */
export function SkeletonLoader() {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gray-50 z-50 overflow-y-auto"
        >
            {/* 顶部标题栏 */}
            <div className="bg-white border-b border-gray-200 p-4 shadow-sm">
                <div className="max-w-7xl mx-auto">
                    <div className="h-6 bg-gray-200 rounded w-64 animate-pulse"></div>
                    <div className="h-4 bg-gray-200 rounded w-96 mt-2 animate-pulse"></div>
                </div>
            </div>

            <div className="space-y-6 p-6 max-w-7xl mx-auto">
                {/* 第一个文件的差异对比骨架 */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4 }}
                    className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm"
                >
                    {/* 文件头部信息骨架 - 模拟文件名和路径 */}
                    <div className="bg-gray-50 p-4 border-b border-gray-200">
                        <motion.div
                            className="h-4 bg-gray-200 rounded w-1/4 mb-2"
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ duration: 2, repeat: Infinity }}
                        />
                        <motion.div
                            className="h-3 bg-gray-200 rounded w-1/6"
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ duration: 2, repeat: Infinity, delay: 0.3 }}
                        />
                    </div>                {/* 差异内容骨架 - 左右分栏模拟代码对比 */}
                    <div className="grid grid-cols-2 gap-px bg-gray-200">
                        {/* 左侧（原始代码）骨架 */}
                        <div className="bg-white p-4 space-y-2">
                            {[...Array(10)].map((_, i) => (
                                <motion.div
                                    key={`left-${i}`}
                                    initial={{ opacity: 0.5 }}
                                    animate={{ opacity: [0.5, 1, 0.5] }}
                                    transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.1 }}
                                    className="flex items-center space-x-3"
                                >
                                    {/* 模拟行号 */}
                                    <div className="w-8 h-4 bg-gray-200 rounded text-center text-xs"></div>
                                    {/* 模拟代码内容，随机宽度增加真实感 */}
                                    <div className="h-4 bg-gray-200 rounded flex-1" style={{ width: `${60 + Math.random() * 30}%` }}></div>
                                </motion.div>
                            ))}
                        </div>

                        {/* 右侧（新代码）骨架 */}
                        <div className="bg-white p-4 space-y-2">
                            {[...Array(10)].map((_, i) => (
                                <motion.div
                                    key={`right-${i}`}
                                    initial={{ opacity: 0.5 }}
                                    animate={{ opacity: [0.5, 1, 0.5] }}
                                    transition={{ duration: 1.5, repeat: Infinity, delay: (i + 5) * 0.1 }}
                                    className="flex items-center space-x-3"
                                >
                                    {/* 模拟行号 */}
                                    <div className="w-8 h-4 bg-gray-200 rounded text-center text-xs"></div>
                                    {/* 模拟代码内容，随机宽度增加真实感 */}
                                    <div className="h-4 bg-gray-200 rounded flex-1" style={{ width: `${60 + Math.random() * 30}%` }}></div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </motion.div>

                {/* 第二个文件的差异对比骨架 - 模拟多文件场景 */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.2 }}
                    className="bg-white rounded-lg border border-gray-200 overflow-hidden shadow-sm"
                >
                    {/* 文件头部信息骨架 */}
                    <div className="bg-gray-50 p-4 border-b border-gray-200">
                        <motion.div
                            className="h-4 bg-gray-200 rounded w-1/3 mb-2"
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ duration: 2, repeat: Infinity, delay: 0.5 }}
                        />
                        <motion.div
                            className="h-3 bg-gray-200 rounded w-1/5"
                            animate={{ opacity: [0.5, 1, 0.5] }}
                            transition={{ duration: 2, repeat: Infinity, delay: 0.8 }}
                        />
                    </div>

                    {/* 差异内容骨架 - 较短的代码块模拟不同文件大小 */}
                    <div className="grid grid-cols-2 gap-px bg-gray-200">
                        <div className="bg-white p-4 space-y-2">
                            {[...Array(6)].map((_, i) => (
                                <motion.div
                                    key={`left2-${i}`}
                                    initial={{ opacity: 0.5 }}
                                    animate={{ opacity: [0.5, 1, 0.5] }}
                                    transition={{ duration: 1.5, repeat: Infinity, delay: i * 0.15 }}
                                    className="flex items-center space-x-3"
                                >
                                    <div className="w-8 h-4 bg-gray-200 rounded"></div>
                                    <div className="h-4 bg-gray-200 rounded flex-1" style={{ width: `${50 + Math.random() * 40}%` }}></div>
                                </motion.div>
                            ))}
                        </div>

                        <div className="bg-white p-4 space-y-2">
                            {[...Array(6)].map((_, i) => (
                                <motion.div
                                    key={`right2-${i}`}
                                    initial={{ opacity: 0.5 }}
                                    animate={{ opacity: [0.5, 1, 0.5] }}
                                    transition={{ duration: 1.5, repeat: Infinity, delay: (i + 3) * 0.15 }}
                                    className="flex items-center space-x-3"
                                >
                                    <div className="w-8 h-4 bg-gray-200 rounded"></div>
                                    <div className="h-4 bg-gray-200 rounded flex-1" style={{ width: `${50 + Math.random() * 40}%` }}></div>
                                </motion.div>
                            ))}
                        </div>
                    </div>
                </motion.div>

                {/* 加载状态指示器 - 告知用户正在加载中 */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.6 }}
                    className="flex justify-center items-center space-x-2 py-8"
                >
                    {[0, 1, 2].map((i) => (
                        <motion.div
                            key={i}
                            animate={{
                                scale: [1, 1.3, 1],
                                opacity: [0.6, 1, 0.6]
                            }}
                            transition={{
                                duration: 1.5,
                                repeat: Infinity,
                                delay: i * 0.2
                            }}
                            className="w-3 h-3 bg-blue-500 rounded-full shadow-lg"
                        />
                    ))}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ delay: 1 }}
                        className="ml-4 text-blue-600 font-medium text-sm"
                    >
                        Loading code differences...
                    </motion.div>
                </motion.div>
            </div>
        </motion.div>
    )
}

/**
 * DashboardSkeletonLoader - Dashboard页面的骨架屏组件
 * 
 * 作用：
 * 1. 在真实Dashboard内容加载前显示页面结构的占位符
 * 2. 模拟Dashboard页面的布局（过滤器、统计卡片、图表、表格）
 * 3. 提供平滑的加载体验，替代company logo的loading动画
 * 
 * 适用场景：
 * - Dashboard页面初始化加载
 * - 数据获取和图表渲染阶段
 * - 替代原有的company logo loading方式
 * 
 * 设计特点：
 * - 使用Framer Motion实现渐进式加载动画
 * - 模拟真实的Dashboard组件布局
 * - 包含过滤器、图表、表格等元素的骨架
 * - 符合现代UI设计的loading体验
 */
export function DashboardSkeletonLoader() {
    return (
        <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-gradient-to-br from-gray-50 to-blue-50 z-50 overflow-y-auto"
        >
            {/* 顶部过滤器区域骨架 */}
            <div className="bg-white/80 backdrop-blur-sm border-b border-gray-200 p-6 shadow-sm">
                <div className="max-w-7xl mx-auto space-y-4">
                    {/* 标题骨架 */}
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-gradient-to-r from-blue-200 to-indigo-200 rounded-xl animate-pulse"></div>
                            <div>
                                <div className="h-6 bg-gray-200 rounded w-48 animate-pulse"></div>
                                <div className="h-4 bg-gray-200 rounded w-32 mt-1 animate-pulse"></div>
                            </div>
                        </div>
                        <div className="w-24 h-8 bg-blue-200 rounded-lg animate-pulse"></div>
                    </div>

                    {/* 过滤器骨架 */}
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
                        {[...Array(5)].map((_, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.1 }}
                                className="space-y-2"
                            >
                                <div className="h-4 bg-gray-200 rounded w-20 animate-pulse"></div>
                                <div className="h-10 bg-gray-200 rounded-lg animate-pulse"></div>
                            </motion.div>
                        ))}
                    </div>
                </div>
            </div>

            <div className="p-6 max-w-7xl mx-auto space-y-8">
                {/* 统计卡片骨架 */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                    {[...Array(4)].map((_, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            transition={{ delay: 0.2 + i * 0.1 }}
                            className="bg-white rounded-lg border border-gray-200 p-6 shadow-sm"
                        >
                            <div className="flex items-center justify-between mb-4">
                                <div className="w-12 h-12 bg-gradient-to-r from-blue-100 to-indigo-100 rounded-lg animate-pulse"></div>
                                <div className="w-6 h-6 bg-gray-200 rounded animate-pulse"></div>
                            </div>
                            <div className="h-8 bg-gray-200 rounded w-16 animate-pulse mb-2"></div>
                            <div className="h-4 bg-gray-200 rounded w-24 animate-pulse"></div>
                        </motion.div>
                    ))}
                </div>

                {/* 图表区域骨架 */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* 饼图骨架 */}
                    {[...Array(2)].map((_, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: 0.6 + i * 0.2 }}
                            className="bg-white rounded-lg border border-gray-200 p-6 shadow-sm"
                        >
                            <div className="h-6 bg-gray-200 rounded w-40 animate-pulse mb-6"></div>
                            <div className="flex items-center justify-center">
                                <div className="w-48 h-48 bg-gradient-to-r from-gray-100 to-gray-200 rounded-full animate-pulse relative">
                                    <div className="absolute inset-6 bg-white rounded-full"></div>
                                </div>
                            </div>
                            <div className="mt-6 space-y-2">
                                {[...Array(3)].map((_, j) => (
                                    <div key={j} className="flex items-center gap-3">
                                        <div className="w-3 h-3 bg-blue-200 rounded-full animate-pulse"></div>
                                        <div className="h-4 bg-gray-200 rounded flex-1 animate-pulse"></div>
                                        <div className="h-4 bg-gray-200 rounded w-8 animate-pulse"></div>
                                    </div>
                                ))}
                            </div>
                        </motion.div>
                    ))}
                </div>

                {/* 项目标签页骨架 */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1 }}
                    className="bg-white rounded-lg border border-gray-200 shadow-sm"
                >
                    <div className="p-6 border-b border-gray-200">
                        <div className="h-6 bg-gray-200 rounded w-32 animate-pulse mb-4"></div>
                        <div className="flex gap-4">
                            {[...Array(4)].map((_, i) => (
                                <div key={i} className="h-8 bg-gray-200 rounded w-20 animate-pulse"></div>
                            ))}
                        </div>
                    </div>
                    <div className="p-6">
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {[...Array(2)].map((_, i) => (
                                <div key={i} className="space-y-4">
                                    <div className="h-5 bg-gray-200 rounded w-32 animate-pulse"></div>
                                    <div className="w-32 h-32 bg-gradient-to-r from-gray-100 to-gray-200 rounded-full animate-pulse mx-auto"></div>
                                </div>
                            ))}
                        </div>
                    </div>
                </motion.div>

                {/* 表格骨架 */}
                <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 1.2 }}
                    className="bg-white rounded-lg border border-gray-200 shadow-sm overflow-hidden"
                >
                    <div className="p-6 border-b border-gray-200">
                        <div className="flex items-center justify-between">
                            <div className="h-6 bg-gray-200 rounded w-32 animate-pulse"></div>
                            <div className="h-8 bg-gray-200 rounded w-24 animate-pulse"></div>
                        </div>
                    </div>

                    {/* 表格头部 */}
                    <div className="grid grid-cols-6 gap-4 p-4 bg-gray-50 border-b border-gray-200">
                        {[...Array(6)].map((_, i) => (
                            <div key={i} className="h-4 bg-gray-200 rounded animate-pulse"></div>
                        ))}
                    </div>

                    {/* 表格行 */}
                    {[...Array(8)].map((_, i) => (
                        <motion.div
                            key={i}
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ delay: 1.4 + i * 0.05 }}
                            className="grid grid-cols-6 gap-4 p-4 border-b border-gray-100"
                        >
                            {[...Array(6)].map((_, j) => (
                                <div key={j} className="h-4 bg-gray-200 rounded animate-pulse"></div>
                            ))}
                        </motion.div>
                    ))}
                </motion.div>

                {/* 分页骨架 */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 1.6 }}
                    className="flex items-center justify-center pt-6"
                >
                    <div className="flex gap-2">
                        {[...Array(5)].map((_, i) => (
                            <div key={i} className="w-8 h-8 bg-gray-200 rounded animate-pulse"></div>
                        ))}
                    </div>
                </motion.div>

                {/* 加载提示 */}
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    transition={{ delay: 2 }}
                    className="text-center py-8"
                >
                    <div className="flex items-center justify-center gap-3">
                        <div className="w-6 h-6 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
                        <span className="text-blue-600 font-medium">Loading dashboard data...</span>
                    </div>
                </motion.div>
            </div>
        </motion.div>
    )
}
