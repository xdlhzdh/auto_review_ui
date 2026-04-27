'use client'

import React, { useState } from 'react'
import { motion } from 'framer-motion'
import { LoadingSpinner, SimpleLoadingSpinner, InlineLoadingSpinner } from '@/components/LoadingSpinner'
import { SkeletonLoader, DashboardSkeletonLoader } from '@/components/SkeletonLoader'

export default function LoadingPreviewPage() {
    const [showMainLoading, setShowMainLoading] = useState(false)
    const [showSimpleLoading, setShowSimpleLoading] = useState(false)
    const [showSkeletonLoading, setShowSkeletonLoading] = useState(false)
    const [showDashboardLoading, setShowDashboardLoading] = useState(false)
    const [currentStage, setCurrentStage] = useState<'fetch' | 'diff' | 'processing' | 'complete'>('diff')
    const [progress, setProgress] = useState(0)

    const simulateMainLoading = () => {
        setShowMainLoading(true)
        setCurrentStage('fetch')
        setProgress(0)

        const stages = [
            { stage: 'fetch' as const, progress: 25, delay: 1000 },
            { stage: 'diff' as const, progress: 50, delay: 1500 },
            { stage: 'processing' as const, progress: 75, delay: 1500 },
            { stage: 'complete' as const, progress: 100, delay: 1000 }
        ]

        let currentIndex = 0
        const runNextStage = () => {
            if (currentIndex < stages.length) {
                const { stage, progress: newProgress, delay } = stages[currentIndex]
                setCurrentStage(stage)
                setProgress(newProgress)
                currentIndex++

                setTimeout(() => {
                    if (currentIndex < stages.length) {
                        runNextStage()
                    } else {
                        setTimeout(() => setShowMainLoading(false), 500)
                    }
                }, delay)
            }
        }

        runNextStage()
    }

    const simulateSimpleLoading = () => {
        setShowSimpleLoading(true)
        setTimeout(() => setShowSimpleLoading(false), 2000)
    }

    const simulateSkeletonLoading = () => {
        setShowSkeletonLoading(true)
        setTimeout(() => setShowSkeletonLoading(false), 3000)
    }

    const simulateDashboardLoading = () => {
        setShowDashboardLoading(true)
        setTimeout(() => setShowDashboardLoading(false), 4000)
    }

    return (
        <div className="min-h-screen bg-gradient-to-br from-gray-50 to-blue-50 p-8">
            <div className="max-w-6xl mx-auto space-y-8">
                <div className="text-center py-8">
                    <motion.h1
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="text-4xl font-bold bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent mb-4"
                    >
                        Loading Components Showcase
                    </motion.h1>
                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6, delay: 0.2 }}
                        className="text-lg text-gray-600 max-w-2xl mx-auto"
                    >
                        Beautiful, modern loading components designed for the code review system.
                        Experience smooth animations, skeleton screens, and Company's signature blue design language.
                    </motion.p>
                    <motion.div
                        initial={{ opacity: 0, scale: 0.8 }}
                        animate={{ opacity: 1, scale: 1 }}
                        transition={{ duration: 0.6, delay: 0.4 }}
                        className="mt-6 inline-flex items-center gap-2 bg-white px-4 py-2 rounded-full shadow-md text-sm text-gray-600"
                    >
                        <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                        Ready for production use
                    </motion.div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-shadow">
                        <h3 className="text-lg font-semibold mb-2 text-gray-900">Main Loading Spinner</h3>
                        <p className="text-gray-600 mb-4 text-sm">Multi-stage loading with progress tracking and smooth animations</p>
                        <button
                            onClick={simulateMainLoading}
                            disabled={showMainLoading}
                            className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-4 py-3 rounded-lg hover:from-blue-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium"
                        >
                            {showMainLoading ? 'Loading...' : 'Simulate Main Loading'}
                        </button>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-shadow">
                        <h3 className="text-lg font-semibold mb-2 text-gray-900">Simple Loading Spinner</h3>
                        <p className="text-gray-600 mb-4 text-sm">Quick loading for form submissions and simple operations</p>
                        <button
                            onClick={simulateSimpleLoading}
                            disabled={showSimpleLoading}
                            className="w-full bg-gradient-to-r from-gray-600 to-gray-700 text-white px-4 py-3 rounded-lg hover:from-gray-700 hover:to-gray-800 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium"
                        >
                            {showSimpleLoading ? 'Loading...' : 'Simulate Simple Loading'}
                        </button>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-shadow">
                        <h3 className="text-lg font-semibold mb-2 text-gray-900">Dashboard Skeleton Loader</h3>
                        <p className="text-gray-600 mb-4 text-sm">Modern skeleton loading for dashboard pages, replacing company logo loading</p>
                        <button
                            onClick={simulateDashboardLoading}
                            disabled={showDashboardLoading}
                            className="w-full bg-gradient-to-r from-purple-600 to-violet-600 text-white px-4 py-3 rounded-lg hover:from-purple-700 hover:to-violet-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium"
                        >
                            {showDashboardLoading ? 'Loading...' : 'Simulate Dashboard Loading'}
                        </button>
                    </div>

                    <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg hover:shadow-xl transition-shadow">
                        <h3 className="text-lg font-semibold mb-2 text-gray-900">Code Diff Skeleton Loader</h3>
                        <p className="text-gray-600 mb-4 text-sm">Skeleton loading for code difference comparison pages</p>
                        <button
                            onClick={simulateSkeletonLoading}
                            disabled={showSkeletonLoading}
                            className="w-full bg-gradient-to-r from-green-600 to-emerald-600 text-white px-4 py-3 rounded-lg hover:from-green-700 hover:to-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all duration-200 font-medium"
                        >
                            {showSkeletonLoading ? 'Loading...' : 'Simulate Code Diff Loading'}
                        </button>
                    </div>
                </div>

                {/* Inline Loading Components Demo */}
                <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900">Inline Loading Spinners</h3>
                    <p className="text-gray-600 mb-6 text-sm">Compact spinners for buttons and small UI elements</p>

                    <div className="space-y-6">
                        {/* Size Variations */}
                        <div>
                            <h4 className="font-medium text-gray-800 mb-3">Size Variations</h4>
                            <div className="flex items-center gap-8 flex-wrap">
                                <div className="flex items-center gap-3">
                                    <span className="text-sm text-gray-600 w-12">Small:</span>
                                    <InlineLoadingSpinner size="sm" />
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-sm text-gray-600 w-12">Medium:</span>
                                    <InlineLoadingSpinner size="md" />
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="text-sm text-gray-600 w-12">Large:</span>
                                    <InlineLoadingSpinner size="lg" />
                                </div>
                            </div>
                        </div>

                        {/* Button Examples */}
                        <div>
                            <h4 className="font-medium text-gray-800 mb-3">Button Integration Examples</h4>
                            <div className="flex gap-4 flex-wrap">
                                <button className="flex items-center gap-2 bg-blue-100 text-blue-700 px-4 py-2 rounded-lg text-sm font-medium cursor-not-allowed">
                                    <InlineLoadingSpinner size="sm" />
                                    Processing...
                                </button>
                                <button className="flex items-center gap-2 bg-green-100 text-green-700 px-4 py-2 rounded-lg text-sm font-medium cursor-not-allowed">
                                    <InlineLoadingSpinner size="sm" />
                                    Saving Changes
                                </button>
                                <button className="flex items-center gap-2 bg-purple-100 text-purple-700 px-4 py-2 rounded-lg text-sm font-medium cursor-not-allowed">
                                    <InlineLoadingSpinner size="sm" />
                                    Uploading
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

                {/* SkeletonLoader Demo */}
                <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900">Dashboard & Code Diff Loading Systems</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
                        <div className="p-4 bg-purple-50 rounded-lg border-l-4 border-purple-400">
                            <h4 className="font-medium text-purple-900 mb-2">Dashboard Skeleton Loader</h4>
                            <p className="text-purple-800 text-sm mb-3">
                                Modern skeleton screen that replaces the company logo loading animation for dashboard pages.
                            </p>
                            <p className="text-purple-700 text-xs">
                                Shows structure of filters, charts, statistics cards, and data tables with smooth animations.
                            </p>
                        </div>

                        <div className="p-4 bg-blue-50 rounded-lg border-l-4 border-blue-400">
                            <h4 className="font-medium text-blue-900 mb-2">Code Diff Skeleton Loader</h4>
                            <p className="text-blue-800 text-sm mb-3">
                                Simulates the structure of a code difference comparison page before actual content loads.
                            </p>
                            <p className="text-blue-700 text-xs">
                                Shows side-by-side layout with mock file headers, line numbers, and code content placeholders.
                            </p>
                        </div>
                    </div>

                    <div className="flex gap-4">
                        <button
                            onClick={simulateDashboardLoading}
                            disabled={showDashboardLoading}
                            className="bg-gradient-to-r from-purple-600 to-violet-600 text-white px-6 py-3 rounded-lg font-medium hover:from-purple-700 hover:to-violet-700 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {showDashboardLoading ? 'Loading Dashboard...' : 'Show Dashboard Loader (4s)'}
                        </button>

                        <button
                            onClick={simulateSkeletonLoading}
                            disabled={showSkeletonLoading}
                            className="bg-gradient-to-r from-blue-600 to-indigo-600 text-white px-6 py-3 rounded-lg font-medium hover:from-blue-700 hover:to-indigo-700 transition-all duration-200 shadow-lg hover:shadow-xl disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {showSkeletonLoading ? 'Loading Code Diff...' : 'Show Code Diff Loader (3s)'}
                        </button>
                    </div>

                    <div className="mt-6 space-y-4">
                        <div>
                            <h4 className="font-medium text-gray-800 mb-3">Features</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                                <ul className="space-y-2 text-gray-600">
                                    <li className="flex items-start gap-2">
                                        <span className="text-blue-500 mt-1">•</span>
                                        Simulates code diff layout
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-blue-500 mt-1">•</span>
                                        Left/right column structure
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-blue-500 mt-1">•</span>
                                        Mock file headers and paths
                                    </li>
                                </ul>
                                <ul className="space-y-2 text-gray-600">
                                    <li className="flex items-start gap-2">
                                        <span className="text-blue-500 mt-1">•</span>
                                        Animated line-by-line loading
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-blue-500 mt-1">•</span>
                                        Random width variations
                                    </li>
                                    <li className="flex items-start gap-2">
                                        <span className="text-blue-500 mt-1">•</span>
                                        Multiple file sections
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>
                </div>

                <div className="bg-white rounded-lg border border-gray-200 p-6 shadow-lg">
                    <h3 className="text-lg font-semibold mb-4 text-gray-900">Enhanced Features</h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 text-sm">
                        <div>
                            <h4 className="font-semibold text-gray-900 mb-3">Main Loading Spinner:</h4>
                            <ul className="space-y-2 text-gray-600">
                                <li className="flex items-start gap-2">
                                    <span className="text-blue-500 mt-1">•</span>
                                    4-stage loading process
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-blue-500 mt-1">•</span>
                                    Dynamic progress tracking
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-blue-500 mt-1">•</span>
                                    Stage-specific icons and colors
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-blue-500 mt-1">•</span>
                                    Smooth animations with Framer Motion
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-blue-500 mt-1">•</span>
                                    Company blue color theme
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-blue-500 mt-1">•</span>
                                    Enhanced visual effects
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold text-gray-900 mb-3">Simple Loading Spinner:</h4>
                            <ul className="space-y-2 text-gray-600">
                                <li className="flex items-start gap-2">
                                    <span className="text-indigo-500 mt-1">•</span>
                                    Lightweight and fast
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-indigo-500 mt-1">•</span>
                                    Customizable message
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-indigo-500 mt-1">•</span>
                                    Backdrop blur effect
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-indigo-500 mt-1">•</span>
                                    Perfect for form submissions
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-indigo-500 mt-1">•</span>
                                    Progress indicator bar
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-indigo-500 mt-1">•</span>
                                    Elegant animation details
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold text-gray-900 mb-3">Inline Loading Spinner:</h4>
                            <ul className="space-y-2 text-gray-600">
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Three size options
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Button integration ready
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Decorative light effects
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Customizable styling
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Minimal performance impact
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Responsive design
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold text-gray-900 mb-3">Dashboard Skeleton Loader:</h4>
                            <ul className="space-y-2 text-gray-600">
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Replaces company logo loading
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Dashboard structure simulation
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Filter, chart, and table skeletons
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Progressive loading animations
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Modern UI loading experience
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-purple-500 mt-1">•</span>
                                    Responsive layout design
                                </li>
                            </ul>
                        </div>
                        <div>
                            <h4 className="font-semibold text-gray-900 mb-3">Code Diff Skeleton Loader:</h4>
                            <ul className="space-y-2 text-gray-600">
                                <li className="flex items-start gap-2">
                                    <span className="text-green-500 mt-1">•</span>
                                    Code diff structure simulation
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-green-500 mt-1">•</span>
                                    Side-by-side layout
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-green-500 mt-1">•</span>
                                    Animated line-by-line loading
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-green-500 mt-1">•</span>
                                    Multiple file sections
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-green-500 mt-1">•</span>
                                    Content-aware placeholders
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-green-500 mt-1">•</span>
                                    Realistic code simulation
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>

            {/* Loading Components */}
            {showMainLoading && (
                <LoadingSpinner
                    loadingStage={currentStage}
                    progress={progress}
                />
            )}

            {showSimpleLoading && (
                <SimpleLoadingSpinner message="Submitting feedback..." />
            )}

            {showSkeletonLoading && (
                <SkeletonLoader />
            )}

            {showDashboardLoading && (
                <DashboardSkeletonLoader />
            )}
        </div>
    )
}
