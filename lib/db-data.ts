'use client'

import { getErrorProps } from '@/components/ErrorPage';
import { MetaInfoType, ReviewStats } from './interfaces' // Ensure interfaces are correctly imported

export const fetchReviewStats = async (filters: {
    project: string;
    author: string;
    reviewStatus: string;
    confirmationStatus: string;
    dateFrom: Date;
    dateTo: Date;
    page: number;
    pageSize: number;
}, signal?: AbortSignal): Promise<{
    data: ReviewStats[],
    totalPages: number,
    count: number,
    stats: {
        reviewStatus: Record<string, number>;
        confirmationStatus: Record<string, number>;
        projectBreakdown: Record<string, {
            reviewStatus: Record<string, number>;
            confirmationStatus: Record<string, number>;
        }>;
    }
}> => {
    try {
        // Build query parameters
        const params = new URLSearchParams()
        params.append('project', filters.project)
        params.append('author', filters.author)
        params.append('reviewStatus', filters.reviewStatus)
        params.append('confirmationStatus', filters.confirmationStatus)
        if (filters.dateFrom) {
            try {
                // Ensure dateFrom is a Date object and is valid
                const dateFrom = filters.dateFrom instanceof Date ? filters.dateFrom : new Date(filters.dateFrom)
                if (!isNaN(dateFrom.getTime())) {
                    params.append('dateFrom', dateFrom.toISOString())
                } else {
                    throw new Error(`Invalid dateFrom value: ${filters.dateFrom}`);
                }
            } catch (error) {
                throw new Error(`Invalid dateFrom value: ${filters.dateFrom}`);
            }
        }
        if (filters.dateTo) {
            try {
                const dateTo = filters.dateTo instanceof Date ? filters.dateTo : new Date(filters.dateTo)
                if (!isNaN(dateTo.getTime())) {
                    params.append('dateTo', dateTo.toISOString())
                } else {
                    throw new Error(`Invalid dateTo value: ${filters.dateTo}`);
                }
            } catch (error) {
                throw new Error(`Invalid dateTo value: ${filters.dateTo}`);
            }
        }
        if (filters.page) {
            params.append('page', filters.page.toString());
        }
        if (filters.pageSize) {
            params.append('pageSize', filters.pageSize.toString());
        }

        const url = `/api/review-stats${params.toString() ? `?${params.toString()}` : ''}`
        const response = await fetch(url, {
            signal,
            headers: {
                'Cache-Control': 'no-cache',
                'Pragma': 'no-cache'
            }
        })

        // 检查是否被取消
        if (signal?.aborted) {
            throw new Error('Request was cancelled');
        }

        if (!response.ok) {
            const error = await getErrorProps(response)
            throw new Error(`Failed to fetch review status: ${error}`)
        }
        const result = await response.json()
        const reviewStats = (result.data ?? []).map((review: ReviewStats) => ({
            id: review.id,
            project: review.project,
            commitId: review.commitId,
            commitMessage: review.commitMessage,
            author: review.author,
            reviewStatus: review.reviewStatus,
            confirmationStatus: review.confirmationStatus,
            commitDate: new Date(review.commitDate),
            confirmedComments: review.confirmedComments || 0,
            totalComments: review.totalComments || 0
        }))

        return {
            data: reviewStats,
            totalPages: result.totalPages || 1,
            count: result.count || 0,
            stats: result.stats
        };
    } catch (error) {
        // 如果是取消错误，直接抛出
        if (error instanceof Error && error.name === 'AbortError') {
            throw error;
        }
        console.error('Error fetching review status:', (error as Error).message)
        return {
            data: [],
            totalPages: 1,
            count: 0,
            stats: {
                reviewStatus: {},
                confirmationStatus: {},
                projectBreakdown: {}
            }
        };
    }
}

export const fetchMetaInfo = async (): Promise<MetaInfoType> => {
    try {
        const response = await fetch('/api/meta-info')
        if (!response.ok) {
            let error = await getErrorProps(response);
            throw new Error(`Failed to fetch meta info: ${error}`)
        }
        const result = await response.json()
        return result as MetaInfoType
    } catch (error) {
        console.error('Error fetching meta info:', error)
        return {
            projectList: [],
            authorList: [],
            reviewStatusList: [],
            confirmationStatusList: [],
            defaultDateRange: 'Recent Year'
        }
    }
}

// Helper functions to extract unique values for filters from the fetched data
export const getProjectsFromData = (data: ReviewStats[]): string[] => {
    if (!data) return ['All']
    const projects = new Set(data.map(item => item.project))
    return ['All', ...Array.from(projects).sort()]
}

export const getAuthorsFromData = (data: ReviewStats[]): string[] => {
    if (!data) return ['All']
    const authors = new Set(data.map(item => item.author))
    return ['All', ...Array.from(authors).sort()]
}

export const getReviewStatusesFromData = (data: ReviewStats[]): string[] => {
    // Assuming ReviewStatusEnum values are the source of truth for possible statuses
    // This function might need adjustment if statuses are purely dynamic from data
    return ['All', 'Skipped', 'Passed', 'Risky']
}

export const getConfirmationStatusesFromData = (data: ReviewStats[]): string[] => {
    // These are derived statuses, ensure they match derivation logic
    // This function might need adjustment if statuses are purely dynamic from data
    return ['All', 'Not Confirmed', 'Accepted Without Change Needed', 'Accepted With Change Needed', 'Rejected']
}

// New function to convert API stats to chart data format
export const convertStatsToChartData = (stats: {
    reviewStatus: Record<string, number>;
    confirmationStatus: Record<string, number>;
    projectBreakdown: Record<string, {
        reviewStatus: Record<string, number>;
        confirmationStatus: Record<string, number>;
    }>;
}) => {
    // Convert review status stats to chart data
    const reviewStatusChartData = {
        labels: ['Skipped', 'Passed', 'Risky'],
        datasets: [{
            label: 'Review Status',
            data: [
                stats.reviewStatus['Skipped'] || 0,
                stats.reviewStatus['Passed'] || 0,
                stats.reviewStatus['Risky'] || 0
            ],
            backgroundColor: [
                '#94a3b8', // slate-400 for Skipped
                '#22c55e', // green-500 for Passed
                '#f97316'  // orange-500 for Risky
            ]
        }]
    };

    // Convert confirmation status stats to chart data
    const confirmationStatusChartData = {
        labels: [
            'Not Confirmed',
            'Accepted Without Change Needed',
            'Accepted With Change Needed',
            'Rejected'
        ],
        datasets: [
            {
                label: 'Confirmation Status',
                data: [
                    stats.confirmationStatus['Not Confirmed'] || 0,
                    stats.confirmationStatus['Accepted Without Change Needed'] || 0,
                    stats.confirmationStatus['Accepted With Change Needed'] || 0,
                    stats.confirmationStatus['Rejected'] || 0
                ],
                backgroundColor: [
                    '#94a3b8', // slate-400 for Not Confirmed
                    '#a855f7', // purple-500 for Accepted Without Change Needed
                    '#14b8a6', // teal-500 for Accepted With Change Needed
                    '#ef4444'  // red-500 for Rejected
                ],
                borderColor: [
                    '#94a3b8',
                    '#a855f7',
                    '#14b8a6',
                    '#ef4444'
                ],
                borderWidth: 1
            }
        ]
    };

    return {
        reviewStatusChartData,
        confirmationStatusChartData
    };
};

// New function to convert project breakdown stats to chart data
export const convertProjectStatsToChartData = (projectBreakdown: Record<string, {
    reviewStatus: Record<string, number>;
    confirmationStatus: Record<string, number>;
}>) => {
    const projectChartData: {
        [project: string]: {
            reviewStatusChartData: any;
            confirmationStatusChartData: any;
        }
    } = {};

    // Add "Overall" data first
    const overallReviewStatus = {
        labels: ['Skipped', 'Passed', 'Risky'],
        datasets: [{
            label: 'Review Status',
            data: [0, 0, 0],
            backgroundColor: [
                '#94a3b8', // slate-400 for Skipped
                '#22c55e', // green-500 for Passed
                '#f97316'  // orange-500 for Risky
            ]
        }]
    };

    const overallConfirmationStatus = {
        labels: [
            'Not Confirmed',
            'Accepted Without Change Needed',
            'Accepted With Change Needed',
            'Rejected'
        ],
        datasets: [
            {
                label: 'Confirmation Status',
                data: [0, 0, 0, 0],
                backgroundColor: [
                    '#94a3b8', // slate-400 for Not Confirmed
                    '#a855f7', // purple-500 for Accepted Without Change Needed
                    '#14b8a6', // teal-500 for Accepted With Change Needed
                    '#ef4444'  // red-500 for Rejected
                ],
                borderColor: [
                    '#94a3b8',
                    '#a855f7',
                    '#14b8a6',
                    '#ef4444'
                ],
                borderWidth: 1
            }
        ]
    };

    // Calculate overall stats
    Object.values(projectBreakdown).forEach(projectStats => {
        overallReviewStatus.datasets[0].data[0] += projectStats.reviewStatus['Skipped'] || 0;
        overallReviewStatus.datasets[0].data[1] += projectStats.reviewStatus['Passed'] || 0;
        overallReviewStatus.datasets[0].data[2] += projectStats.reviewStatus['Risky'] || 0;

        overallConfirmationStatus.datasets[0].data[0] += projectStats.confirmationStatus['Not Confirmed'] || 0;
        overallConfirmationStatus.datasets[0].data[1] += projectStats.confirmationStatus['Accepted Without Change Needed'] || 0;
        overallConfirmationStatus.datasets[0].data[2] += projectStats.confirmationStatus['Accepted With Change Needed'] || 0;
        overallConfirmationStatus.datasets[0].data[3] += projectStats.confirmationStatus['Rejected'] || 0;
    });

    projectChartData["Overall"] = {
        reviewStatusChartData: overallReviewStatus,
        confirmationStatusChartData: overallConfirmationStatus
    };

    // Add individual project data
    Object.entries(projectBreakdown).forEach(([project, stats]) => {
        const projectReviewStatus = {
            labels: ['Skipped', 'Passed', 'Risky'],
            datasets: [{
                label: 'Review Status',
                data: [
                    stats.reviewStatus['Skipped'] || 0,
                    stats.reviewStatus['Passed'] || 0,
                    stats.reviewStatus['Risky'] || 0
                ],
                backgroundColor: [
                    '#94a3b8', // slate-400 for Skipped
                    '#22c55e', // green-500 for Passed
                    '#f97316'  // orange-500 for Risky
                ]
            }]
        };

        const projectConfirmationStatus = {
            labels: [
                'Not Confirmed',
                'Accepted Without Change Needed',
                'Accepted With Change Needed',
                'Rejected'
            ],
            datasets: [
                {
                    label: 'Confirmation Status',
                    data: [
                        stats.confirmationStatus['Not Confirmed'] || 0,
                        stats.confirmationStatus['Accepted Without Change Needed'] || 0,
                        stats.confirmationStatus['Accepted With Change Needed'] || 0,
                        stats.confirmationStatus['Rejected'] || 0
                    ],
                    backgroundColor: [
                        '#94a3b8', // slate-400 for Not Confirmed
                        '#a855f7', // purple-500 for Accepted Without Change Needed
                        '#14b8a6', // teal-500 for Accepted With Change Needed
                        '#ef4444'  // red-500 for Rejected
                    ],
                    borderColor: [
                        '#94a3b8',
                        '#a855f7',
                        '#14b8a6',
                        '#ef4444'
                    ],
                    borderWidth: 1
                }
            ]
        };

        projectChartData[project] = {
            reviewStatusChartData: projectReviewStatus,
            confirmationStatusChartData: projectConfirmationStatus
        };
    });

    return projectChartData;
};