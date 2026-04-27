'use client'

import { ArrowRight, CheckCircle2, GitCommit, MessageCircle, FileText, Check } from 'lucide-react'
import { motion } from 'framer-motion'
import { useRouter } from 'next/navigation'
import { useMemo, useCallback } from 'react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import { useReviewContext } from '@/context/ReviewContext'

interface ReviewHeaderProps {
    projectName: string
    versionId: string
    totalComments: number
    resolvedComments: number
    reviewReport?: string
    onNavigateToNextCommentAction: () => void
}

export function ReviewHeader({
    projectName,
    versionId,
    totalComments,
    resolvedComments,
    reviewReport,
    onNavigateToNextCommentAction,
}: ReviewHeaderProps) {
    const router = useRouter()
    const { setRawReportData } = useReviewContext()

    // 缓存计算结果
    const unresolvedComments = useMemo(() => totalComments - resolvedComments, [totalComments, resolvedComments])

    // 缓存点击处理函数
    const handleFullReportClick = useCallback(() => {
        const searchParams = new URLSearchParams(window.location.search);
        const repo = searchParams.get('repo');
        // 通过Context存储reviewReport数据
        setRawReportData(reviewReport!);
        // 使用 window.location.href 强制完整页面加载，避免 Next.js 客户端路由的问题
        window.location.href = `/review/raw-report?repo=${repo}&commit=${versionId}`;
    }, [setRawReportData, reviewReport, versionId])

    // 缓存Full Review Report按钮
    const fullReviewButton = useMemo(() => {
        if (!reviewReport) return null;

        return (
            <>
                <Button
                    variant="outline"
                    className="mr-2 bg-white text-black hover:bg-gray-100 transition-all text-sm font-medium px-4 py-2 rounded-md border border-gray-200 shadow-sm min-w-[160px] justify-center"
                    onClick={handleFullReportClick}
                >
                    <FileText className="h-4 w-4 text-black" />
                    <span>Full Review Report</span>
                </Button>
                <Separator orientation="vertical" className="h-8 bg-gray-200" />
            </>
        );
    }, [reviewReport, handleFullReportClick])

    // 缓存项目信息部分
    const projectInfo = useMemo(() => (
        <div className="flex items-center gap-6">
            <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-tight bg-gradient-to-r from-gray-900 to-gray-600 bg-clip-text text-transparent">{projectName}</h1>
                <div className="flex items-center gap-2 text-muted-foreground">
                    <GitCommit className="h-4 w-4" />
                    <span className="text-sm">Version: {versionId}</span>
                </div>
            </div>
        </div>
    ), [projectName, versionId])

    // 缓存统计信息部分
    const statisticsSection = useMemo(() => (
        <>
            <div className="flex items-center gap-2">
                <MessageCircle className="h-5 w-5 text-blue-500" />
                <div className="flex items-baseline gap-1">
                    <span className="text-xl font-bold">{totalComments}</span>
                    <span className="text-sm text-muted-foreground">Comments</span>
                </div>
            </div>
            <Separator orientation="vertical" className="h-8 bg-gray-200" />
            <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-green-500" />
                <div className="flex items-baseline gap-1">
                    <span className="text-xl font-bold">{resolvedComments}</span>
                    <span className="text-sm text-muted-foreground">Resolved</span>
                </div>
            </div>
            <Separator orientation="vertical" className="h-8 bg-gray-200" />
        </>
    ), [totalComments, resolvedComments])

    // 缓存导航按钮
    const navigationButton = useMemo(() => (
        <Button
            onClick={onNavigateToNextCommentAction}
            className="bg-white text-black hover:bg-gray-100 transition-all text-sm font-medium px-3 py-2 rounded-md border border-gray-200 shadow-sm w-[190px] flex items-center justify-between"
            variant="outline"
        >
            <div className="flex items-center flex-shrink-0">
                <ArrowRight className="mr-2 h-4 w-4 text-black" />
                {/* Fixed-width text container to prevent layout shift */}
                <span className="w-[85px] text-left">Next {unresolvedComments > 0 ? 'Unresolved' : 'Resolved'}</span>
            </div>
            {/* Reduced width container to minimize right spacing */}
            <div className="w-8 flex justify-center items-center ml-1">{unresolvedComments > 0
                ? (
                    <Badge variant="secondary" className="bg-gray-100 text-black min-w-[24px] h-6 flex items-center justify-center">{unresolvedComments}</Badge>
                )
                : (
                    <motion.div
                        initial={{ scale: 0.5, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 500, damping: 15 }}
                        className="flex items-center justify-center"
                    >
                        {/* 方案1: 使用 CheckCircle2 - 清晰简洁 */}
                        {/* <CheckCircle2
                                className="w-6 h-6 text-green-500"
                                fill="currentColor"
                            /> */}

                        {/* 方案2: 使用 Award - 更有成就感 */}
                        {/* <Award
                                className="w-6 h-6 text-yellow-500"
                                fill="currentColor"
                            /> */}

                        {/* 方案3: 使用 Crown - 王者风范 */}
                        {/* <Crown
                                className="w-6 h-6 text-yellow-500"
                                fill="currentColor"
                            /> */}

                        {/* 方案4: 使用 Sparkles - 闪亮效果 */}
                        {/* <Sparkles
                                className="w-6 h-6 text-purple-500"
                                fill="currentColor"
                            /> */}

                        {/* 方案5: 使用简单的 Check */}
                        <Check
                            className="w-6 h-6 text-green-500"
                            strokeWidth={3}
                        />
                    </motion.div>
                )}
            </div>
        </Button>
    ), [onNavigateToNextCommentAction, unresolvedComments])
    return (
        // sticky可以让Card固定，比fixed好用，因为fixed会导致Card跟随滚动条的出现导致最右边发生变化
        <div className="sticky top-0 z-50 w-full">
            <div className="absolute inset-0 bg-white" style={{ boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}></div>
            <Card className="relative bg-white border-b border-gray-200 pr-2 mb-4 w-full z-10">
                <CardContent className="p-4">
                    <div className="flex items-center justify-between">
                        {projectInfo}
                        {/* Fixed-width container for right side to prevent layout shifts */}
                        <div className="flex items-center gap-4 min-w-[580px] justify-end">
                            <div className="flex items-center gap-6">
                                {fullReviewButton}
                                {statisticsSection}
                                {navigationButton}
                            </div>
                        </div>
                    </div>
                </CardContent>
            </Card>
        </div>
    )
}
