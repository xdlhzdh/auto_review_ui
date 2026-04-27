'use client'

import React, { useState, useEffect, useCallback, useRef, memo } from 'react'
import { useRouter } from 'next/navigation'
import { ResponsivePie } from '@nivo/pie'
import { format, addMonths } from 'date-fns'
import { CalendarIcon, ChevronDownIcon, ExternalLink } from "lucide-react"
import { Pagination } from "@mui/material";

// UI Components
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Select, SelectItem } from '@heroui/react'
import { DateRangePicker, DateRange } from '@/components/ui/date-range-picker';
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { CustomPieChartLegend } from '@/components/ui/CustomPieChartLegend';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';

import {
    ReviewStats,
    ReviewFilters,
    StatusChartData,
    ReviewStatus,
    MetaInfoType,
    FilterDateRange
} from '@/lib/interfaces'
import { fetchMetaInfo, fetchReviewStats, convertStatsToChartData, convertProjectStatsToChartData } from '@/lib/db-data'
import { capitalizeFirstLetter, formatAuthorEmailForDisplay } from '@/lib/utils'
import { DashboardSkeletonLoader } from '@/components/SkeletonLoader'

// Helper function to calculate date range based on selection
function calculateDateRange(value: FilterDateRange): DateRange {
    const today = new Date();
    const from = new Date();

    switch (value) {
        case 'Recent Week':
            from.setDate(today.getDate() - 7);
            break;
        case 'Recent Month':
            from.setMonth(today.getMonth() - 1);
            break;
        case 'Recent Quarter':
            from.setMonth(today.getMonth() - 3);
            break;
        case 'Recent Half Year':
            from.setMonth(today.getMonth() - 6);
            break;
        case 'Recent Year':
            from.setFullYear(today.getFullYear() - 1);
            break;
        default:
            from.setMonth(today.getMonth() - 1);
    }

    return { from, to: today };
}

// Helper function to calculate one month ago date range for custom date picker
function calculateOneMonthAgoRange(): DateRange {
    const today = new Date();
    const oneMonthAgo = addMonths(today, -1);
    return { from: oneMonthAgo, to: today };
}

const DefaultDateRange: DateRange = calculateOneMonthAgoRange();

// Optimized ViewButton component
interface ViewButtonProps {
    project: string;
    commitId: string;
    onViewDetails: (project: string, commitId: string) => void;
}

const ViewButton = memo(({ project, commitId, onViewDetails }: ViewButtonProps) => {
    const handleClick = useCallback(() => {
        onViewDetails(project, commitId);
    }, [project, commitId, onViewDetails]);

    return (
        <button
            className="group pl-2 pr-1.5 py-1 rounded-lg border border-gray-300 dark:border-slate-600 text-gray-700 dark:text-gray-300 hover:bg-blue-100 dark:hover:bg-slate-700 hover:text-blue-600 dark:hover:text-blue-300 focus:outline-none focus:ring-2 focus:ring-blue-500 transition-colors duration-200 inline-flex items-center gap-1.5 -ml-1.5"
            title="View Details"
            onClick={handleClick}
        >
            <span className="text-sm font-medium">View</span>
            <ExternalLink className="w-4 h-4 group-hover:scale-110 transition-transform duration-150" />
        </button>
    );
});

ViewButton.displayName = 'ViewButton';

const Dashboard = () => {
    const router = useRouter()
    const [metaInfo, setMetaInfo] = useState<MetaInfoType | null>(null)
    const [filteredReviews, setFilteredReviews] = useState<ReviewStats[]>([])
    const [totalCount, setTotalCount] = useState(0);
    const [stats, setStats] = useState<{
        reviewStatus: Record<string, number>;
        confirmationStatus: Record<string, number>;
        projectBreakdown: Record<string, {
            reviewStatus: Record<string, number>;
            confirmationStatus: Record<string, number>;
        }>;
    } | null>(null);
    const [chartData, setChartData] = useState<{
        reviewStatusChartData: StatusChartData;
        confirmationStatusChartData: StatusChartData;
    }>({
        reviewStatusChartData: { labels: [], datasets: [] },
        confirmationStatusChartData: { labels: [], datasets: [] }
    })
    const [projectChartData, setProjectChartData] = useState<{
        [project: string]: {
            reviewStatusChartData: StatusChartData;
            confirmationStatusChartData: StatusChartData;
        }
    }>({})
    const [filters, setFilters] = useState<ReviewFilters | null>(null)
    const [selectedProject, setSelectedProject] = useState('All')
    const [selectedAuthor, setSelectedAuthor] = useState('All')
    const [selectedReviewStatus, setSelectedReviewStatus] = useState('All')
    const [selectedConfirmationStatus, setSelectedConfirmationStatus] = useState('All')
    const [activeProjectTab, setActiveProjectTab] = useState<string | null>('Overall')
    const [selectedDateRangeItem, setSelectedDateRangeItem] = useState('Recent Year')
    const [isCustomDateDialogOpen, setIsCustomDateDialogOpen] = useState(false)
    const [customDateRange, setCustomDateRange] = useState<DateRange | null>(null)
    const [currentPage, setCurrentPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const pageSize = 10;
    const [loading, setLoading] = useState(true);
    const [showLoading, setShowLoading] = useState(true);
    const [isLoadingExiting, setIsLoadingExiting] = useState(false);
    const [initDone, setInitDone] = useState(false);
    const dataRefreshingRef = useRef(true);

    // 在客户端检查缓存状态并设置 showLoading
    useEffect(() => {
        const hasCache = sessionStorage.getItem('dashboardDataState');
        if (hasCache) {
            setShowLoading(false);
        }
    }, []);

    // 判断const savedDataState = sessionStorage.getItem('dashboardDataState'); 如果存在, 提前把

    // Helper function to convert Chart.js data to Nivo Pie data format
    const convertToNivoData = (statusChartData: StatusChartData): Array<{ id: string; label: string; value: number; color: string }> => {
        if (!statusChartData || !statusChartData.labels || !statusChartData.datasets || statusChartData.datasets.length === 0) {
            return [];
        }
        const dataset = statusChartData.datasets[0];
        if (!dataset || !dataset.data || !dataset.backgroundColor) {
            return [];
        }

        return statusChartData.labels.map((label, index) => ({
            id: label,
            label: label,
            value: dataset.data[index] || 0,
            color: Array.isArray(dataset.backgroundColor) ? dataset.backgroundColor[index] || '#000000' : '#000000',
        }));
    };

    // Color classes for dots in SelectTrigger
    const reviewStatusColorDotClasses: Record<string, string> = {
        'Skipped': 'bg-slate-400',
        'Passed': 'bg-green-500',
        'Risky': 'bg-orange-500'
    };

    const confirmationStatusColorDotClasses: Record<string, string> = {
        'Not Confirmed': 'bg-slate-400',
        'Accepted Without Change Needed': 'bg-purple-500',
        'Accepted With Change Needed': 'bg-teal-500',
        'Rejected': 'bg-red-500'
    };

    // Nivo Pie Chart common properties
    const nivoPieChartBaseProps = {
        margin: { top: 10, right: 10, bottom: 10, left: 10 },
        innerRadius: 0.45,
        padAngle: 1,
        cornerRadius: 4,
        activeOuterRadiusOffset: 6,
        borderWidth: 1,
        borderColor: '#ffffff',
        enableArcLinkLabels: false,
        enableArcLabels: false,
        legends: [],
        motionConfig: 'gentle',
    };

    // Save filter state to session storage
    const saveFilterState = () => {
        const filterState = {
            selectedProject,
            selectedAuthor,
            selectedReviewStatus,
            selectedConfirmationStatus,
            selectedDateRangeItem,
            customDateRange,
            activeProjectTab,
            currentPage,
            timestamp: Date.now()
        };
        sessionStorage.setItem('dashboardFilterState', JSON.stringify(filterState));
        console.log('Filter state saved to session storage:', filterState);
    };

    // Load meta info and initialize filters
    useEffect(() => {
        const initializeDashboard = async () => {
            console.log('Starting dashboard initialization...');

            // Debug: Check what's in sessionStorage
            console.log('SessionStorage contents:');
            console.log('  dashboardFilterState:', !!sessionStorage.getItem('dashboardFilterState'));
            console.log('  dashboardDataState:', !!sessionStorage.getItem('dashboardDataState'));

            // 1. Load meta info
            const metaInfoData = await fetchMetaInfo();
            setMetaInfo(metaInfoData);
            console.log('Meta info loaded');

            // 2. Try to restore from session storage
            let filterRestored = false;
            const savedState = sessionStorage.getItem('dashboardFilterState');
            if (savedState) {
                try {
                    const filterState = JSON.parse(savedState);
                    // console.log('Found saved filter state:', filterState);

                    // Check if we're coming back from review page (within 30 minutes)
                    const isRecentNavigation = Date.now() - filterState.timestamp < 30 * 60 * 1000;

                    if (isRecentNavigation) {
                        // Restore all filter states
                        setSelectedProject(filterState.selectedProject);
                        setSelectedAuthor(filterState.selectedAuthor);
                        setSelectedReviewStatus(filterState.selectedReviewStatus);
                        setSelectedConfirmationStatus(filterState.selectedConfirmationStatus);
                        setSelectedDateRangeItem(filterState.selectedDateRangeItem);

                        // Fix: Convert date strings back to Date objects
                        const restoredCustomDateRange: DateRange | null = filterState.customDateRange ? {
                            from: new Date(filterState.customDateRange.from),
                            to: new Date(filterState.customDateRange.to)
                        } : null;
                        setCustomDateRange(restoredCustomDateRange);

                        setActiveProjectTab(filterState.activeProjectTab);
                        setCurrentPage(filterState.currentPage);

                        // 先尝试从缓存数据中获取日期范围
                        let dateRangeToUse: DateRange;
                        const cachedDataState = sessionStorage.getItem('dashboardDataState');
                        if (cachedDataState) {
                            try {
                                const dataState = JSON.parse(cachedDataState, (key, value) => {
                                    if (key === 'from' || key === 'to') {
                                        return new Date(value);
                                    }
                                    return value;
                                });

                                // 如果缓存数据有效且时间不超过10秒，使用缓存的日期范围
                                const isRecentData = Date.now() - dataState.timestamp < 10 * 1000;
                                if (isRecentData && dataState.filters?.dateRange) {
                                    dateRangeToUse = {
                                        from: new Date(dataState.filters.dateRange.from),
                                        to: new Date(dataState.filters.dateRange.to)
                                    };
                                } else {
                                    // 缓存过期，重新计算
                                    dateRangeToUse = restoredCustomDateRange ?? calculateDateRange(filterState.selectedDateRangeItem as FilterDateRange);
                                }
                            } catch (error) {
                                // 解析错误，重新计算
                                dateRangeToUse = restoredCustomDateRange ?? calculateDateRange(filterState.selectedDateRangeItem as FilterDateRange);
                            }
                        } else {
                            // 没有缓存数据，重新计算
                            dateRangeToUse = restoredCustomDateRange ?? calculateDateRange(filterState.selectedDateRangeItem as FilterDateRange);
                        }

                        // 关键修复：创建并设置filters对象
                        const restoredFilters: ReviewFilters = {
                            project: filterState.selectedProject,
                            author: filterState.selectedAuthor,
                            reviewStatus: filterState.selectedReviewStatus,
                            confirmationStatus: filterState.selectedConfirmationStatus,
                            dateRange: dateRangeToUse
                        };
                        setFilters(restoredFilters);

                        filterRestored = true;
                        console.log('Filter state restored successfully');

                        // 同时尝试恢复数据状态
                        const savedDataState = sessionStorage.getItem('dashboardDataState');
                        console.log('Checking for saved data state:', !!savedDataState);
                        if (savedDataState) {
                            try {
                                console.log('Parsing saved data state...');
                                const dataState = JSON.parse(savedDataState, (key, value) => {
                                    // Convert ISO date strings back to Date objects
                                    if (key === 'commitDate' && typeof value === 'string') {
                                        return new Date(value);
                                    }
                                    if (key === 'from' || key === 'to') {
                                        return new Date(value);
                                    }
                                    return value;
                                });

                                if (dataState.filters) {
                                    // console.log('Checking cached data for compatibility...');
                                    // console.log('Restored filters:', restoredFilters);
                                    // console.log('Saved filters:', dataState.filters);

                                    const savedFilters = dataState.filters;

                                    // 更安全的日期比较
                                    const dateFromMatch = (() => {
                                        if (!restoredFilters.dateRange?.from || !savedFilters.dateRange?.from) {
                                            return restoredFilters.dateRange?.from === savedFilters.dateRange?.from;
                                        }
                                        return restoredFilters.dateRange.from.getTime() === new Date(savedFilters.dateRange.from).getTime();
                                    })();

                                    const dateToMatch = (() => {
                                        if (!restoredFilters.dateRange?.to || !savedFilters.dateRange?.to) {
                                            return restoredFilters.dateRange?.to === savedFilters.dateRange?.to;
                                        }
                                        return restoredFilters.dateRange.to.getTime() === new Date(savedFilters.dateRange.to).getTime();
                                    })();

                                    const filtersMatch =
                                        restoredFilters.project === savedFilters.project &&
                                        restoredFilters.author === savedFilters.author &&
                                        restoredFilters.reviewStatus === savedFilters.reviewStatus &&
                                        restoredFilters.confirmationStatus === savedFilters.confirmationStatus &&
                                        dateFromMatch &&
                                        dateToMatch &&
                                        filterState.currentPage === dataState.currentPage;

                                    // console.log('Filters comparison:', {
                                    //     'restoredFilters.project': restoredFilters.project,
                                    //     'savedFilters.project': savedFilters.project,
                                    //     projectMatch: restoredFilters.project === savedFilters.project,

                                    //     'restoredFilters.author': restoredFilters.author,
                                    //     'savedFilters.author': savedFilters.author,
                                    //     authorMatch: restoredFilters.author === savedFilters.author,

                                    //     'restoredFilters.reviewStatus': restoredFilters.reviewStatus,
                                    //     'savedFilters.reviewStatus': savedFilters.reviewStatus,
                                    //     reviewStatusMatch: restoredFilters.reviewStatus === savedFilters.reviewStatus,

                                    //     'restoredFilters.confirmationStatus': restoredFilters.confirmationStatus,
                                    //     'savedFilters.confirmationStatus': savedFilters.confirmationStatus,
                                    //     confirmationStatusMatch: restoredFilters.confirmationStatus === savedFilters.confirmationStatus,

                                    //     'restoredFilters.dateRange.from': restoredFilters.dateRange?.from,
                                    //     'savedFilters.dateRange.from': savedFilters.dateRange?.from,
                                    //     'restoredFilters.dateRange.from.getTime()': restoredFilters.dateRange?.from?.getTime(),
                                    //     'new Date(savedFilters.dateRange.from).getTime()': savedFilters.dateRange?.from ? new Date(savedFilters.dateRange.from).getTime() : null,
                                    //     dateFromMatch: dateFromMatch,

                                    //     'restoredFilters.dateRange.to': restoredFilters.dateRange?.to,
                                    //     'savedFilters.dateRange.to': savedFilters.dateRange?.to,
                                    //     'restoredFilters.dateRange.to.getTime()': restoredFilters.dateRange?.to?.getTime(),
                                    //     'new Date(savedFilters.dateRange.to).getTime()': savedFilters.dateRange?.to ? new Date(savedFilters.dateRange.to).getTime() : null,
                                    //     dateToMatch: dateToMatch,

                                    //     'filterState.currentPage': filterState.currentPage,
                                    //     'dataState.currentPage': dataState.currentPage,
                                    //     pageMatch: filterState.currentPage === dataState.currentPage,

                                    //     overallMatch: filtersMatch
                                    // });

                                    if (filtersMatch) {
                                        console.log('Cache hit! Restoring data from session storage during initialization');
                                        setFilteredReviews(dataState.filteredReviews);
                                        setTotalCount(dataState.totalCount);
                                        setTotalPages(dataState.totalPages);
                                        setStats(dataState.stats);
                                        setChartData(dataState.chartData);
                                        if (dataState.projectChartData) {
                                            setProjectChartData(dataState.projectChartData);
                                        }
                                        console.log('Data restored from cache during initialization - success!');
                                        // 设置数据刷新状态为false，表示数据已从缓存恢复
                                        dataRefreshingRef.current = false;
                                        // 缓存命中时不显示loading动画
                                        console.log('Cache hit - skipping loading animation');
                                    } else {
                                        console.log('Filters do not match, will fetch new data');
                                        // 没有缓存或缓存不匹配时显示loading动画
                                        setShowLoading(true);
                                        console.log('No cache hit - showing loading animation');
                                    }
                                } else {
                                    console.log('Cached data is too old, clearing...');
                                    sessionStorage.removeItem('dashboardDataState');
                                    // 缓存过期时显示loading动画
                                    setShowLoading(true);
                                    console.log('Cache expired - showing loading animation');
                                }
                            } catch (error) {
                                console.error('Error parsing cached data during initialization:', error);
                                sessionStorage.removeItem('dashboardDataState');
                                // 缓存解析错误时显示loading动画
                                setShowLoading(true);
                                console.log('Cache parse error - showing loading animation');
                            }
                        } else {
                            // 没有缓存数据时显示loading动画
                            console.log('No cached data state - showing loading animation');
                            setShowLoading(true);
                        }
                    } else {
                        // Clear old state if not recent
                        sessionStorage.removeItem('dashboardFilterState');
                        sessionStorage.removeItem('dashboardDataState');
                        console.log('Cleared old session storage state');
                        // 清除旧状态时显示loading动画
                        setShowLoading(true);
                        console.log('Old state cleared - showing loading animation');
                    }
                } catch (error) {
                    console.error('Error parsing saved filter state:', error);
                    sessionStorage.removeItem('dashboardFilterState');
                    sessionStorage.removeItem('dashboardDataState');
                    // 解析错误时显示loading动画
                    setShowLoading(true);
                    console.log('Filter parse error - showing loading animation');
                }
            }

            // 3. Set default filters if not restored
            if (!filterRestored) {
                console.log('No saved filter state - showing loading animation');
                setShowLoading(true); // 首次访问或缓存过期时显示loading
                const oneYearRange = calculateDateRange(metaInfoData.defaultDateRange);
                const defaultFilters: ReviewFilters = {
                    project: 'All',
                    author: 'All',
                    reviewStatus: 'All' as 'All',
                    confirmationStatus: 'All' as 'All',
                    dateRange: {
                        from: oneYearRange.from!,
                        to: oneYearRange.to!
                    }
                };
                setFilters(defaultFilters);
                console.log('Set default filters:', defaultFilters);
            }

            // 4. Mark initialization as done (after filters are set)
            setInitDone(true);
            console.log('Dashboard initialization completed');
        };

        initializeDashboard();
    }, []);

    // Fetch review data when filters or page change
    useEffect(() => {
        console.log('Data fetch useEffect triggered:', {
            hasFilters: !!filters,
            initDone,
            dataRefreshing: dataRefreshingRef.current
        });

        if (!filters || !initDone || !dataRefreshingRef.current) {
            // 如果没有filters或初始化未完成，或者数据正在刷新，则不进行数据获取
            console.log('Skipping data fetch - filters:', !!filters, 'initDone:', initDone, 'dataRefreshing:', dataRefreshingRef.current);
            return;
        }

        // 检查filters是否完整
        if (!filters.project || !filters.author || !filters.reviewStatus || !filters.confirmationStatus || !filters.dateRange) {
            console.warn('Incomplete filters, skipping data fetch:', filters);
            return;
        }

        const fetchData = async () => {
            try {
                console.log('Requesting review stats...');
                const response = await fetchReviewStats({
                    project: filters.project!,
                    author: filters.author!,
                    reviewStatus: filters.reviewStatus!,
                    confirmationStatus: filters.confirmationStatus!,
                    dateFrom: filters.dateRange!.from!,
                    dateTo: filters.dateRange!.to!,
                    page: currentPage,
                    pageSize: pageSize
                });
                console.log('Review stats received successfully:', response);

                // 只有在数据获取成功后才更新状态
                setFilteredReviews(response.data);
                setTotalPages(response.totalPages);
                setTotalCount(response.count);
                setStats(response.stats);
                setChartData(convertStatsToChartData(response.stats));
                console.log('Review stats fetched successfully');

                // Save data to cache after successful fetch
                // const dataState = {
                //     filteredReviews: response.data,
                //     totalCount: response.count,
                //     totalPages: response.totalPages,
                //     stats: response.stats,
                //     chartData: convertStatsToChartData(response.stats),
                //     projectChartData,
                //     filters,
                //     currentPage,
                //     timestamp: Date.now()
                // };
                // sessionStorage.setItem('dashboardDataState', JSON.stringify(dataState, (key, value) => {
                //     if (value instanceof Date) {
                //         return value.toISOString();
                //     }
                //     return value;
                // }));
                // console.log('Data cached to session storage');
            } catch (error) {
                if (error instanceof Error) {
                    console.error('Error fetching review stats: ', error.message);
                } else {
                    console.error('Unexpected error fetching review stats:', error);
                }
            }
        };

        fetchData();
    }, [filters, currentPage, initDone]);

    useEffect(() => {
        if (stats) {
            const projectChartData = convertProjectStatsToChartData(stats.projectBreakdown);
            setProjectChartData(projectChartData);

            const currentTabs = Object.keys(projectChartData);
            if (currentTabs.length > 0) {
                if (!activeProjectTab || !currentTabs.includes(activeProjectTab)) {
                    setActiveProjectTab(currentTabs[0]);
                }
            } else {
                setActiveProjectTab(null);
            }
        }
    }, [stats, activeProjectTab]);

    // 修改加载状态相关的useEffect
    useEffect(() => {
        console.log('Loading state check - metaInfo:', !!metaInfo, 'stats:', !!stats);
        if (metaInfo && stats) {
            console.log('Setting loading to false - metaInfo and stats are ready');
            setLoading(false);
        }
    }, [metaInfo, stats]);

    // 专门处理showLoading动画定时器的useEffect
    useEffect(() => {
        console.log('showLoading timer useEffect triggered:', { showLoading, loading });

        let timer: NodeJS.Timeout | null = null;

        if (showLoading && !loading) {
            console.log('Starting 1.6-second timer for loading animation');
            setShowLoading(false);
        } else if (showLoading && loading) {
            console.log('showLoading is true but loading is still true, waiting for loading to be false');
        } else {
            console.log('showLoading is false, no timer needed');
        }

        return () => {
            if (timer) {
                console.log('Cleaning up timer');
                clearTimeout(timer);
            }
        };
    }, [showLoading, loading]);

    // 控制页面滚动 - 在加载时禁用滚动
    useEffect(() => {
        if (loading || showLoading) {
            // 禁用页面滚动，但保留滚动条占位
            document.body.style.overflow = 'hidden';
            document.documentElement.style.overflow = 'hidden';
            // 保持scrollbar-gutter，防止页面跳动
            document.body.style.scrollbarGutter = 'stable';
        } else {
            // 恢复页面滚动
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
            document.body.style.scrollbarGutter = '';
        }

        // 清理函数
        return () => {
            document.body.style.overflow = '';
            document.documentElement.style.overflow = '';
            document.body.style.scrollbarGutter = '';
        };
    }, [loading, showLoading]);

    // Save filter state whenever it changes
    useEffect(() => {
        if (initDone) {
            saveFilterState();
        }
    }, [selectedProject, selectedAuthor, selectedReviewStatus, selectedConfirmationStatus,
        selectedDateRangeItem, customDateRange, activeProjectTab, currentPage]);

    const refreshData = () => {
        sessionStorage.removeItem('dashboardDataState');
        dataRefreshingRef.current = true;
    };

    const handlePageChange = (page: number) => {
        setCurrentPage(page);
        refreshData();
    };

    // Filter handlers
    const handleProjectChange = (value: string) => {
        setSelectedProject(value)
        setFilters(prev => prev ? { ...prev, project: value } : prev)
        setCurrentPage(1);
        refreshData();
    }

    const handleAuthorChange = (value: string) => {
        setSelectedAuthor(value)
        setFilters(prev => prev ? { ...prev, author: value } : prev)
        setCurrentPage(1);
        refreshData();
    }

    const handleReviewStatusChange = (value: string) => {
        setSelectedReviewStatus(value)
        setFilters(prev => prev ? { ...prev, reviewStatus: value! as ReviewStatus | 'All' } : prev)
        setCurrentPage(1);
        refreshData();
    }

    const handleConfirmationStatusChange = (value: string) => {
        setSelectedConfirmationStatus(value)
        setFilters(prev => prev ? { ...prev, confirmationStatus: value } : prev)
        setCurrentPage(1);
        refreshData();
    }

    const handleDateRangeChange = (range: DateRange) => {
        setFilters(prev => prev ? {
            ...prev,
            dateRange: {
                from: range.from!,
                to: range.to!
            }
        } : prev)
        setCurrentPage(1);
        refreshData();
    }

    // Progress bar component for confirmation status
    const ConfirmationProgress = ({ confirmed, total }: { confirmed: number, total: number }) => {
        const percentage = total > 0 ? (confirmed / total) * 100 : 0;

        return (
            <div className="flex items-center space-x-2">
                <div className="text-sm font-medium min-w-[2.5rem] pl-1 text-gray-700 dark:text-gray-300">{confirmed} / {total}</div>
                <div className="w-28 h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                        className={`h-full rounded-full ${percentage === 100 ? 'bg-green-500' :
                            percentage > 50 ? 'bg-yellow-500' :
                                'bg-orange-500'
                            }`}
                        style={{ width: `${percentage}%` }}
                    />
                </div>
            </div>
        );
    };

    // Time range handlers
    const getDateRangeItemOptions = () => {
        return [
            { label: 'Recent Week', value: 'Recent Week' },
            { label: 'Recent Month', value: 'Recent Month' },
            { label: 'Recent Quarter', value: 'Recent Quarter' },
            { label: 'Recent Half Year', value: 'Recent Half Year' },
            { label: 'Recent Year', value: 'Recent Year' },
            { label: 'Custom Date', value: 'Custom Date' }
        ]
    }

    const handleDateRangeItemChangeUpdated = (value: string) => {
        if (value === 'Custom Date') {
            setIsCustomDateDialogOpen(true)
        } else {
            setSelectedDateRangeItem(value)
            setCustomDateRange(null)
            const dateRange = calculateDateRange(value as FilterDateRange)
            handleDateRangeChange(dateRange)
        }
    }

    const handleCustomDateRangeConfirm = (range: DateRange) => {
        setCustomDateRange(range)
        handleDateRangeChange(range)
        setSelectedDateRangeItem('Custom Date')
        setIsCustomDateDialogOpen(false)
    }

    const handleCustomDateRangeCancel = () => {
        setIsCustomDateDialogOpen(false)
        if (!customDateRange) {
            setSelectedDateRangeItem('Recent Year')
        }
    }

    const handleViewDetails = useCallback((project: string, commitId: string) => {
        if (!project || !commitId) {
            console.error('Missing project or commitId');
            alert('Missing project or commit ID');
            return;
        }

        // Save current filter state before navigation
        saveFilterState();

        // Save current data state to cache to prevent race conditions
        if (filteredReviews.length > 0 && stats && filters) {
            console.log('Before navigation - saving data state:', {
                filteredReviewsLength: filteredReviews.length,
                hasStats: !!stats,
                hasFilters: !!filters,
                currentPage,
                totalCount,
                totalPages
            });
            const dataState = {
                filteredReviews,
                totalCount,
                totalPages,
                stats,
                chartData,
                projectChartData,
                filters,
                currentPage,
                timestamp: Date.now()
            };
            sessionStorage.setItem('dashboardDataState', JSON.stringify(dataState, (key, value) => {
                if (value instanceof Date) {
                    return value.toISOString();
                }
                return value;
            }));
            console.log('Data state cached before navigation - stored to sessionStorage');
        } else {
            console.log('Not saving data state - missing required data:', {
                filteredReviewsLength: filteredReviews.length,
                hasStats: !!stats,
                hasFilters: !!filters
            });
        }

        const url = `/review?repo=${encodeURIComponent(project)}&commit=${encodeURIComponent(commitId)}`;
        // 使用 window.location.href 强制完整页面加载，避免 Next.js 客户端路由的问题
        window.location.href = url;
    }, [filteredReviews, stats, filters, totalCount, totalPages, chartData, projectChartData, currentPage, router])

    const handleDialogOpenChange = (open: boolean) => {
        setIsCustomDateDialogOpen(open)
    }

    // Empty State Component
    const EmptyState = ({
        icon,
        title,
        description,
        className = ""
    }: {
        icon?: React.ReactNode;
        title: string;
        description?: string;
        className?: string;
    }) => (
        <div className={`flex flex-col items-center justify-center py-12 px-6 text-center ${className}`}>
            <div className="w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gradient-to-br from-gray-50 to-gray-100 dark:from-slate-800 dark:to-slate-700 border border-gray-200 dark:border-slate-700 shadow-sm animate-pulse">
                {icon || (
                    <svg
                        className="w-8 h-8 text-gray-400 dark:text-gray-500"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                    >
                        <path
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            strokeWidth={1.5}
                            d="M20 6L9 17l-5-5"
                        />
                    </svg>
                )}
            </div>
            <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2 tracking-tight">
                {title}
            </h3>
            {description && (
                <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm leading-relaxed font-medium">
                    {description}
                </p>
            )}
        </div>
    )

    // Chart Empty State Component
    const ChartEmptyState = ({ className = "" }: { className?: string }) => (
        <div className={`flex flex-col items-center justify-center h-full ${className}`}>
            <div className="w-12 h-12 mb-3 flex items-center justify-center rounded-full bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-slate-800 dark:to-slate-700 border border-blue-200 dark:border-slate-600 shadow-sm">
                <svg
                    className="w-6 h-6 text-blue-500 dark:text-blue-400 animate-pulse"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                >
                    <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={1.5}
                        d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 00-2-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                </svg>
            </div>
            <p className="text-xs text-gray-500 dark:text-gray-400 font-semibold tracking-wide">
                No data available
            </p>
        </div>
    )

    // Project Chart Card Component
    const ProjectChartCard = ({
        project,
        reviewData,
        confirmationData,
        reviewCount
    }: {
        project: string;
        reviewData: StatusChartData;
        confirmationData: StatusChartData;
        reviewCount: number;
    }) => {
        const nivoReviewData = convertToNivoData(reviewData);
        let nivoConfirmationData = convertToNivoData(confirmationData);

        // 修复：当Review Status有数据但Confirmation Status没有数据时，设置默认的Confirmation Status数据
        const hasReviewData = nivoReviewData.length > 0 && nivoReviewData.some(item => item.value > 0);
        const hasConfirmationData = nivoConfirmationData.length > 0 && nivoConfirmationData.some(item => item.value > 0);

        // 如果Review Status有数据但Confirmation Status没有数据，创建默认的Confirmation Status数据
        if (hasReviewData && !hasConfirmationData) {
            // 创建一个特殊的"Not Confirmed"数据，给一个小值确保能显示
            nivoConfirmationData = [
                { id: 'Not Confirmed', label: 'Not Confirmed', value: 1, color: '#94a3b8' },
                { id: 'Accepted Without Change Needed', label: 'Accepted Without Change Needed', value: 0, color: '#a855f7' },
                { id: 'Accepted With Change Needed', label: 'Accepted With Change Needed', value: 0, color: '#14b8a6' },
                { id: 'Rejected', label: 'Rejected', value: 0, color: '#ef4444' }
            ];
        }

        const reviewColors = reviewData?.datasets?.[0]?.backgroundColor || [];
        const confirmationColors = confirmationData?.datasets?.[0]?.backgroundColor || [];

        return (
            <div className="space-y-1 md:space-y-1.5 lg:space-y-2">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 md:gap-4 lg:gap-6 xl:gap-8">
                    {/* Review Status Chart Cell */}
                    <div className="h-28 md:h-32 lg:h-36 xl:h-64 w-full flex flex-col">
                        <h3 className="text-xs font-bold md:text-sm lg:text-base mb-0.5 md:mb-0.5 lg:mb-1 xl:mb-2 text-center translate-x-[-45px] md:translate-x-[-55px] lg:translate-x-[-65px] xl:translate-x-[-75px] text-slate-700 dark:text-slate-300 tracking-tight">Review Status Distribution</h3>
                        <div className="flex items-center justify-center gap-8 md:gap-12 lg:gap-16 xl:gap-20 flex-1">
                            <div className="w-24 h-24 md:w-28 md:h-28 lg:w-32 lg:h-32 xl:w-48 xl:h-48">
                                {nivoReviewData.length > 0 ? (
                                    <ResponsivePie
                                        data={nivoReviewData}
                                        {...nivoPieChartBaseProps}
                                        colors={{ datum: 'data.color' }}
                                    />
                                ) : (
                                    <ChartEmptyState />
                                )}
                            </div>
                            {/* 只在有实际数据时显示图例 */}
                            {nivoReviewData.length > 0 && nivoReviewData.some(item => item.value > 0) && (
                                <div className="p-3 bg-white/90 dark:bg-slate-800/90 rounded-lg shadow-md text-xs">
                                    <CustomPieChartLegend
                                        labels={reviewData.labels}
                                        colors={reviewColors as string[]}
                                    />
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Confirmation Status Chart Cell */}
                    <div className="h-28 md:h-32 lg:h-36 xl:h-64 w-full flex flex-col">
                        <h3 className="text-xs font-bold md:text-sm lg:text-base mb-0.5 md:mb-0.5 lg:mb-1 xl:mb-2 text-center translate-x-[-75px] md:translate-x-[-95px] lg:translate-x-[-115px] xl:translate-x-[-135px] text-slate-700 dark:text-slate-300 tracking-tight">Confirmation Status Distribution</h3>
                        <div className="flex items-center justify-center gap-8 md:gap-12 lg:gap-16 xl:gap-20 flex-1">
                            <div className="w-24 h-24 md:w-28 md:h-28 lg:w-32 lg:h-32 xl:w-48 xl:h-48">
                                {nivoConfirmationData.length > 0 ? (
                                    <ResponsivePie
                                        data={nivoConfirmationData}
                                        {...nivoPieChartBaseProps}
                                        colors={{ datum: 'data.color' }}
                                        startAngle={2}
                                        padAngle={0.2}
                                        tooltip={({ datum }) => {
                                            // 如果是修复后的数据，强制显示0
                                            const isFixedData = hasReviewData && !hasConfirmationData;
                                            const displayValue = isFixedData && datum.id === 'Not Confirmed' ? 0 : datum.value;
                                            return (
                                                <div className="bg-white dark:bg-slate-800 px-3 py-2 rounded shadow-lg border whitespace-nowrap">
                                                    <div className="flex items-center gap-2">
                                                        <div
                                                            className="w-3 h-3 rounded-sm flex-shrink-0"
                                                            style={{ backgroundColor: datum.color }}
                                                        />
                                                        <span className="font-medium text-nowrap">{datum.label}: {displayValue}</span>
                                                    </div>
                                                </div>
                                            );
                                        }}
                                    />
                                ) : (
                                    <ChartEmptyState />
                                )}
                            </div>
                            {/* 显示图例 */}
                            {nivoConfirmationData.length > 0 && (
                                <div className="p-3 bg-white/90 dark:bg-slate-800/90 rounded-lg shadow-md text-xs">
                                    <div className="flex flex-col space-y-1.5">
                                        {(confirmationData.labels.length > 0 ? confirmationData.labels : ['Not Confirmed', 'Accepted Without Change Needed', 'Accepted With Change Needed', 'Rejected']).map((label, index) => {
                                            const colors = confirmationColors.length > 0 ? (confirmationColors as string[]) : ['#94a3b8', '#a855f7', '#14b8a6', '#ef4444'];
                                            // 特殊处理：如果是修复后的数据，显示真实值（0）；否则显示实际值
                                            const isFixedData = hasReviewData && !hasConfirmationData;
                                            const displayValue = isFixedData && label === 'Not Confirmed' ? 0 : (nivoConfirmationData[index]?.value || 0);

                                            return (
                                                <div
                                                    key={`${label}-${index}`}
                                                    className="flex items-center justify-between"
                                                    style={{ fontSize: '11px' }}
                                                >
                                                    <div className="flex items-center">
                                                        <span
                                                            className="inline-block mr-2.5 rounded-sm"
                                                            style={{
                                                                backgroundColor: colors[index],
                                                                width: '10px',
                                                                height: '10px',
                                                            }}
                                                        ></span>
                                                        <span className="text-gray-700 dark:text-gray-300 font-medium">{label}</span>
                                                    </div>
                                                    <span className="text-gray-500 dark:text-gray-400 font-medium ml-2">{displayValue}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        );
    };

    // 移除重复的内容，只保留加载指示器，其余内容放在外面
    return (
        <div style={{ position: 'relative', minHeight: '100vh' }}>
            {showLoading && (
                <DashboardSkeletonLoader />
            )}
            <div style={{
                visibility: loading ? 'hidden' : 'visible',
                pointerEvents: loading || showLoading ? 'none' : 'auto',
                position: 'relative'
            }}>
                <main className="w-full max-w-none px-4 sm:px-6 lg:px-8 xl:px-12 2xl:px-16 py-1 md:py-2 lg:py-3 xl:py-4 mx-auto">
                    <div className="max-w-[1920px] mx-auto space-y-1.5 md:space-y-2 lg:space-y-3 xl:space-y-4">
                        {/* 添加内联样式，覆盖鼠标悬停和选中状态的高亮效果 */}
                        <style jsx global>{`
                    /* 移除选项的勾选图标 */
                    [role="option"] svg,
                    [role="option"] [role="img"],
                    [data-radix-select-item] svg,
                    .select__option svg,
                    .select-item svg,
                    [data-state="checked"] svg {
                      display: none !important;
                    }
                    
                    /* 将鼠标悬停和选中效果都设置为灰色 */
                    [role="option"]:hover,
                    [data-radix-select-item]:hover,
                    [role="option"][data-highlighted],
                    [data-radix-select-item][data-highlighted] {
                      background-color: #f3f4f6 !important; /* 浅灰色 */
                      color: inherit !important;
                    }
                    
                    /* 为选中项应用统一的灰色背景 */
                    [role="option"][data-state="checked"],
                    [role="option"][aria-selected="true"],
                    [data-radix-select-item][data-state="checked"] {
                      background-color: #f3f4f6 !important; /* 浅灰色 */
                    }
                    
                    /* 深色模式下的悬停和选中项背景 */
                    .dark [role="option"]:hover,
                    .dark [data-radix-select-item]:hover,
                    .dark [role="option"][data-highlighted],
                    .dark [data-radix-select-item][data-highlighted],
                    .dark [role="option"][data-state="checked"],
                    .dark [role="option"][aria-selected="true"],
                    .dark [data-radix-select-item][data-state="checked"] {
                      background-color: #374151 !important; /* 深灰色 */
                    }

                    /* 桌面描述文字显示控制 - 只在真正的大屏桌面显示器上显示 */
                    .desktop-description {
                      display: none;
                    }
                    @media (min-width: 1600px) and (min-height: 900px) {
                      .desktop-description {
                        display: block;
                      }
                    }
                  `}</style>

                        <div className="mb-1.5 md:mb-2 lg:mb-3 xl:mb-4">
                            <h1 className="text-lg md:text-xl lg:text-2xl xl:text-3xl font-bold mb-0.5 md:mb-0.5 lg:mb-1 bg-gradient-to-r from-gray-900 via-gray-800 to-gray-700 dark:from-gray-100 dark:via-gray-200 dark:to-gray-300 bg-clip-text text-transparent tracking-tight">Code Review Dashboard</h1>
                            <p className="desktop-description text-gray-600 dark:text-gray-400 text-xs md:text-sm lg:text-base font-light leading-relaxed tracking-wide">
                                Track and analyze code commits reviewed by CompanyGPT. Monitor review outcomes, confirmation status, and team collaboration metrics in real-time.
                            </p>
                        </div>

                        {/* Filters Section */}
                        <Card className="mb-1.5 md:mb-2 lg:mb-3 xl:mb-4">
                            <CardContent className="pt-0.5 md:pt-0.5 lg:pt-1 xl:pt-2 grid gap-2 md:gap-3 lg:gap-4 xl:gap-6 md:grid-cols-2 lg:grid-cols-5" style={{ marginLeft: '0.1rem' }}>
                                {/* Project Filter */}
                                <div className="space-y-2">
                                    <label htmlFor="project" className="text-sm font-medium text-gray-700 dark:text-gray-300 tracking-wide">Project</label>
                                    <Select
                                        selectedKeys={selectedProject ? [selectedProject] : []}
                                        onSelectionChange={(keys) => {
                                            const keysArray = Array.from(keys);
                                            // 如果keys为空数组，说明用户点击了已选中的item，保持当前选择
                                            if (keysArray.length === 0) {
                                                return;
                                            }
                                            const value = keysArray[0] as string;
                                            handleProjectChange(value);
                                        }}
                                        isDisabled={!metaInfo}
                                        placeholder="Select project"
                                        className="max-w-xs"
                                        aria-label="Select project filter"
                                        classNames={{
                                            trigger: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600 data-[hover=true]:bg-white dark:data-[hover=true]:bg-slate-950 data-[open=true]:bg-white dark:data-[open=true]:bg-slate-950 data-[hover=true]:border-gray-300 dark:data-[hover=true]:border-slate-600 data-[focus=true]:border-gray-300 dark:data-[focus=true]:border-slate-600 text-base font-medium min-h-[44px]",
                                            listbox: "rounded-md bg-white dark:bg-slate-950 text-base",
                                            popoverContent: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600",
                                            listboxWrapper: "rounded-md",
                                            base: "rounded-md",
                                            value: "text-base font-medium",
                                            selectorIcon: "text-gray-600 dark:text-gray-400"
                                        }}
                                        selectorIcon={<ChevronDownIcon className="w-5 h-5 transition-transform duration-200" />}
                                    >
                                        {['All', ...(metaInfo?.projectList?.filter((project) => project !== 'All') || [])].map((project) => (
                                            <SelectItem key={project} textValue={project === 'All' ? 'All' : capitalizeFirstLetter(project)} className="rounded-md data-[hover=true]:rounded-md data-[selected=true]:rounded-md data-[focus=true]:rounded-md text-base font-medium min-h-[40px] flex items-center">
                                                {project === 'All' ? 'All' : capitalizeFirstLetter(project)}
                                            </SelectItem>
                                        ))}
                                    </Select>
                                </div>

                                {/* Author Filter */}
                                <div className="space-y-2">
                                    <label htmlFor="author" className="text-sm font-medium text-gray-700 dark:text-gray-300 tracking-wide">Author</label>
                                    <Select
                                        selectedKeys={selectedAuthor ? [selectedAuthor] : []}
                                        onSelectionChange={(keys) => {
                                            const keysArray = Array.from(keys);
                                            // 如果keys为空数组，说明用户点击了已选中的item，保持当前选择
                                            if (keysArray.length === 0) {
                                                return;
                                            }
                                            const value = keysArray[0] as string;
                                            handleAuthorChange(value);
                                        }}
                                        isDisabled={!metaInfo}
                                        placeholder="Select author"
                                        className="max-w-xs"
                                        aria-label="Select author filter"
                                        classNames={{
                                            trigger: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600 data-[hover=true]:bg-white dark:data-[hover=true]:bg-slate-950 data-[open=true]:bg-white dark:data-[open=true]:bg-slate-950 data-[hover=true]:border-gray-300 dark:data-[hover=true]:border-slate-600 data-[focus=true]:border-gray-300 dark:data-[focus=true]:border-slate-600 text-base font-medium min-h-[44px]",
                                            listbox: "rounded-md bg-white dark:bg-slate-950 text-base",
                                            popoverContent: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600",
                                            listboxWrapper: "rounded-md",
                                            base: "rounded-md",
                                            value: "text-base font-medium",
                                            selectorIcon: "text-gray-600 dark:text-gray-400"
                                        }}
                                        selectorIcon={<ChevronDownIcon className="w-5 h-5 transition-transform duration-200" />}
                                    >
                                        {['All', ...(metaInfo?.authorList?.filter((author) => author !== 'All') || [])].map((author) => (
                                            <SelectItem key={author} textValue={author === 'All' ? 'All' : formatAuthorEmailForDisplay(author)} className="rounded-md data-[hover=true]:rounded-md data-[selected=true]:rounded-md data-[focus=true]:rounded-md text-base font-medium min-h-[40px] flex items-center">
                                                {author === 'All' ? 'All' : formatAuthorEmailForDisplay(author)}
                                            </SelectItem>
                                        ))}
                                    </Select>
                                </div>

                                {/* Review Status Filter */}
                                <div className="space-y-2">
                                    <label htmlFor="review-status" className="text-sm font-medium text-gray-700 dark:text-gray-300 tracking-wide">Review Status</label>
                                    <Select
                                        selectedKeys={selectedReviewStatus ? [selectedReviewStatus] : []}
                                        onSelectionChange={(keys) => {
                                            const keysArray = Array.from(keys);
                                            // 如果keys为空数组，说明用户点击了已选中的item，保持当前选择
                                            if (keysArray.length === 0) {
                                                return;
                                            }
                                            const value = keysArray[0] as string;
                                            handleReviewStatusChange(value);
                                        }}
                                        isDisabled={!metaInfo}
                                        placeholder="Select review status"
                                        className="max-w-xs"
                                        aria-label="Select review status filter"
                                        classNames={{
                                            trigger: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600 data-[hover=true]:bg-white dark:data-[hover=true]:bg-slate-950 data-[open=true]:bg-white dark:data-[open=true]:bg-slate-950 data-[hover=true]:border-gray-300 dark:data-[hover=true]:border-slate-600 data-[focus=true]:border-gray-300 dark:data-[focus=true]:border-slate-600 text-base font-medium min-h-[44px]",
                                            listbox: "rounded-md bg-white dark:bg-slate-950 text-base",
                                            popoverContent: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600",
                                            listboxWrapper: "rounded-md",
                                            base: "rounded-md",
                                            value: "text-base font-medium",
                                            selectorIcon: "text-gray-600 dark:text-gray-400"
                                        }}
                                        selectorIcon={<ChevronDownIcon className="w-5 h-5 transition-transform duration-200" />}
                                        renderValue={(items) => {
                                            return items.map((item) => {
                                                const status = item.key as string;
                                                if (status === 'All') {
                                                    return (
                                                        <div key={item.key} className="flex items-center">
                                                            {status}
                                                        </div>
                                                    );
                                                }

                                                const colorClass = reviewStatusColorDotClasses[status] || 'bg-blue-500';

                                                return (
                                                    <div key={item.key} className="flex items-center">
                                                        <div className={`w-2 h-2 rounded-full ${colorClass} mr-2`} />
                                                        {status}
                                                    </div>
                                                );
                                            });
                                        }}
                                    >
                                        {['All', ...(metaInfo?.reviewStatusList?.filter((status) => (status as unknown as string) !== 'All') || [])].map((status) => {
                                            const isAll = status === 'All';

                                            return (
                                                <SelectItem key={status as string} textValue={status as string} className="rounded-md data-[hover=true]:rounded-md data-[selected=true]:rounded-md data-[focus=true]:rounded-md text-base font-medium min-h-[40px] flex items-center">
                                                    <div className="flex items-center">
                                                        <div className={`w-2 h-2 rounded-full ${isAll ? 'bg-blue-500' :
                                                            status === 'Skipped' ? 'bg-slate-400' :
                                                                status === 'Passed' ? 'bg-green-500' :
                                                                    status === 'Risky' ? 'bg-orange-500' : 'bg-blue-500'
                                                            } mr-2`} />
                                                        {status as string}
                                                    </div>
                                                </SelectItem>
                                            );
                                        })}
                                    </Select>
                                </div>

                                {/* Confirmation Status Filter */}
                                <div className="space-y-2">
                                    <label htmlFor="confirmation-status" className="text-sm font-medium text-gray-700 dark:text-gray-300 tracking-wide">Confirmation Status</label>
                                    <Select
                                        selectedKeys={selectedConfirmationStatus ? [selectedConfirmationStatus] : []}
                                        onSelectionChange={(keys) => {
                                            const keysArray = Array.from(keys);
                                            // 如果keys为空数组，说明用户点击了已选中的item，保持当前选择
                                            if (keysArray.length === 0) {
                                                return;
                                            }
                                            const value = keysArray[0] as string;
                                            handleConfirmationStatusChange(value);
                                        }}
                                        isDisabled={!metaInfo}
                                        placeholder="Select confirmation status"
                                        className="max-w-xs"
                                        aria-label="Select confirmation status filter"
                                        classNames={{
                                            trigger: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600 data-[hover=true]:bg-white dark:data-[hover=true]:bg-slate-950 data-[open=true]:bg-white dark:data-[open=true]:bg-slate-950 data-[hover=true]:border-gray-300 dark:data-[hover=true]:border-slate-600 data-[focus=true]:border-gray-300 dark:data-[focus=true]:border-slate-600 text-base font-medium min-h-[44px]",
                                            listbox: "rounded-md bg-white dark:bg-slate-950 text-base",
                                            popoverContent: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600",
                                            listboxWrapper: "rounded-md",
                                            base: "rounded-md",
                                            value: "text-base font-medium",
                                            selectorIcon: "text-gray-600 dark:text-gray-400"
                                        }}
                                        selectorIcon={<ChevronDownIcon className="w-5 h-5 transition-transform duration-200" />}
                                        renderValue={(items) => {
                                            return items.map((item) => {
                                                const status = item.key as string;
                                                if (status === 'All') {
                                                    return (
                                                        <div key={item.key} className="flex items-center">
                                                            {status}
                                                        </div>
                                                    );
                                                }

                                                const colorClass = confirmationStatusColorDotClasses[status] || 'bg-blue-500';

                                                return (
                                                    <div key={item.key} className="flex items-center">
                                                        <div className={`w-2 h-2 rounded-full ${colorClass} mr-2`} />
                                                        {status}
                                                    </div>
                                                );
                                            });
                                        }}
                                    >
                                        {['All', ...(metaInfo?.confirmationStatusList?.filter((status) => (status as unknown as string) !== 'All') || [])].map((status) => {
                                            const isAll = status === 'All';
                                            const colorClass = isAll ? 'bg-blue-500' : (confirmationStatusColorDotClasses[status as string] || 'bg-gray-400');

                                            return (
                                                <SelectItem key={status as string} textValue={status as string} className="rounded-md data-[hover=true]:rounded-md data-[selected=true]:rounded-md data-[focus=true]:rounded-md text-base font-medium min-h-[40px] flex items-center">
                                                    <div className="flex items-center">
                                                        <div className={`w-2 h-2 rounded-full ${colorClass} mr-2`} />
                                                        {status as string}
                                                    </div>
                                                </SelectItem>
                                            );
                                        })}
                                    </Select>
                                </div>

                                {/* Date Range Filter */}
                                <div className="space-y-2">
                                    <label className="text-sm font-medium text-gray-700 dark:text-gray-300 tracking-wide">Date Range</label>
                                    <Select
                                        selectedKeys={selectedDateRangeItem ? [selectedDateRangeItem] : []}
                                        onSelectionChange={(keys) => {
                                            const keysArray = Array.from(keys);
                                            // 如果keys为空数组，说明用户点击了已选中的item
                                            if (keysArray.length === 0) {
                                                // 对于Custom Date，即使再次点击也应该弹出对话框
                                                if (selectedDateRangeItem === 'Custom Date') {
                                                    setIsCustomDateDialogOpen(true);
                                                }
                                                return;
                                            }
                                            const value = keysArray[0] as string;
                                            handleDateRangeItemChangeUpdated(value);
                                        }}
                                        placeholder="Select time range"
                                        className="max-w-xs"
                                        aria-label="Select date range filter"
                                        classNames={{
                                            trigger: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600 data-[hover=true]:bg-white dark:data-[hover=true]:bg-slate-950 data-[open=true]:bg-white dark:data-[open=true]:bg-slate-950 data-[hover=true]:border-gray-300 dark:data-[hover=true]:border-slate-600 data-[focus=true]:border-gray-300 dark:data-[focus=true]:border-slate-600 text-base font-medium min-h-[44px]",
                                            listbox: "rounded-md bg-white dark:bg-slate-950 text-base",
                                            popoverContent: "rounded-md bg-white dark:bg-slate-950 border border-gray-300 dark:border-slate-600",
                                            listboxWrapper: "rounded-md",
                                            base: "rounded-md",
                                            value: "text-base font-medium",
                                            selectorIcon: "text-gray-600 dark:text-gray-400"
                                        }}
                                        selectorIcon={<ChevronDownIcon className="w-5 h-5 transition-transform duration-200" />}
                                        renderValue={(items) => {
                                            return items.map((item) => {
                                                const value = item.key as string;
                                                if (value === 'Custom Date' && customDateRange?.from && customDateRange?.to) {
                                                    return (
                                                        <div key={item.key} className="flex items-center">
                                                            <CalendarIcon className="mr-2 h-4 w-4" />
                                                            {`${format(customDateRange.from, "MMM dd, yyyy")} - ${format(customDateRange.to, "MMM dd, yyyy")}`}
                                                        </div>
                                                    );
                                                }
                                                return <span key={item.key}>{value}</span>;
                                            });
                                        }}
                                    >
                                        {getDateRangeItemOptions().map((option) => (
                                            <SelectItem key={option.value} textValue={option.label} className="rounded-md data-[hover=true]:rounded-md data-[selected=true]:rounded-md data-[focus=true]:rounded-md text-base font-medium min-h-[40px] flex items-center">
                                                {option.label}
                                            </SelectItem>
                                        ))}
                                    </Select>

                                    {/* Custom Date Range Dialog */}
                                    <Dialog
                                        open={isCustomDateDialogOpen}
                                        onOpenChange={handleDialogOpenChange}
                                    >
                                        <DialogContent className="sm:max-w-fit">
                                            <DialogHeader>
                                                <DialogTitle>Select Date Range</DialogTitle>
                                            </DialogHeader>
                                            <div className="py-4">
                                                <DateRangePicker
                                                    key={`${isCustomDateDialogOpen ? 'open' : 'closed'}`}
                                                    defaultDateRange={customDateRange || DefaultDateRange}
                                                    placeholder="Select start and end date"
                                                    inDialog={true}
                                                    onConfirm={handleCustomDateRangeConfirm}
                                                    onCancel={handleCustomDateRangeCancel}
                                                />
                                            </div>
                                        </DialogContent>
                                    </Dialog>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Project Breakdown Section */}
                        {Object.keys(projectChartData).length > 0 ? (
                            <Card className="mb-1.5 md:mb-2 lg:mb-3 xl:mb-4">
                                <CardHeader className="pt-4 pb-1">
                                    <CardTitle className="text-sm md:text-base lg:text-lg xl:text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Project Breakdown</CardTitle>
                                </CardHeader>
                                <CardContent className="pt-0.5 md:pt-0.5 lg:pt-1 xl:pt-2">
                                    {activeProjectTab && (() => {
                                        const chart = projectChartData[activeProjectTab];
                                        if (!chart) return null;
                                        const nivoReviewData = convertToNivoData(chart.reviewStatusChartData);
                                        const nivoConfirmationData = convertToNivoData(chart.confirmationStatusChartData);
                                        const hasData = (nivoReviewData.length > 0 && nivoReviewData.some(item => item.value > 0)) ||
                                            (nivoConfirmationData.length > 0 && nivoConfirmationData.some(item => item.value > 0));
                                        if (!hasData) {
                                            return (
                                                <EmptyState
                                                    icon={
                                                        <svg
                                                            className="w-8 h-8 text-indigo-500 dark:text-indigo-400"
                                                            fill="none"
                                                            viewBox="0 0 24 24"
                                                            stroke="currentColor"
                                                        >
                                                            <path
                                                                strokeLinecap="round"
                                                                strokeLinejoin="round"
                                                                strokeWidth={1.5}
                                                                d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                                                            />
                                                        </svg>
                                                    }
                                                    title="No Project Data Available"
                                                    description="No projects match your current filter criteria. Adjust your filters to see project breakdowns and analytics."
                                                    className="py-8"
                                                />
                                            );
                                        }
                                        return (
                                            <>
                                                <div className="flex border-b border-gray-300 dark:border-slate-700">
                                                    {Object.keys(projectChartData).map((project) => (
                                                        <button
                                                            key={project}
                                                            onClick={() => {
                                                                setActiveProjectTab(project)
                                                            }}
                                                            className={`
                                                                font-medium text-base text-center focus:outline-none transition-colors duration-150 ease-in-out mr-1 tracking-wide
                                                                ${activeProjectTab === project
                                                                    ? 'px-3 py-1 text-blue-600 dark:text-blue-400 bg-white dark:bg-slate-800 border-gray-300 dark:border-slate-700 border-b-white dark:border-b-slate-800 rounded-t-md relative -mb-px border-t border-l border-r z-10'
                                                                    : 'px-3 py-1 text-gray-900 dark:text-gray-100 border-b-2 border-transparent hover:text-blue-600 dark:hover:text-blue-400 hover:border-b-blue-500 dark:hover:border-b-blue-400'
                                                                }
                                                            `}
                                                        >
                                                            {capitalizeFirstLetter(project)}
                                                        </button>
                                                    ))}
                                                </div>
                                                <div className="bg-white dark:bg-slate-800 border-l border-r border-b border-gray-300 dark:border-slate-700 rounded-b-md p-6">
                                                    <ProjectChartCard
                                                        key={activeProjectTab}
                                                        project={activeProjectTab}
                                                        reviewData={chart.reviewStatusChartData}
                                                        confirmationData={chart.confirmationStatusChartData}
                                                        reviewCount={
                                                            activeProjectTab === "Overall"
                                                                ? totalCount
                                                                : stats?.projectBreakdown[activeProjectTab]?.reviewStatus ?
                                                                    Object.values(stats.projectBreakdown[activeProjectTab].reviewStatus).reduce((sum, count) => sum + count, 0) : 0
                                                        }
                                                    />
                                                </div>
                                            </>
                                        );
                                    })()}
                                    {Object.keys(projectChartData).length > 0 && !activeProjectTab && (
                                        <p className="text-center text-gray-500 dark:text-gray-400 font-medium tracking-wide">Select a project tab to view details.</p>
                                    )}
                                </CardContent>
                            </Card>
                        ) : (
                            <Card className="mb-1.5 md:mb-2 lg:mb-3 xl:mb-4">
                                <CardHeader className="pt-4 pb-1">
                                    <CardTitle className="text-sm md:text-base lg:text-lg xl:text-xl font-semibold">Project Breakdown</CardTitle>
                                </CardHeader>
                                <CardContent className="pt-0.5 md:pt-0.5 lg:pt-1 xl:pt-2">
                                    <EmptyState
                                        icon={
                                            <svg
                                                className="w-8 h-8 text-indigo-500 dark:text-indigo-400"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={1.5}
                                                    d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"
                                                />
                                            </svg>
                                        }
                                        title="No Project Data Available"
                                        description="No projects match your current filter criteria. Adjust your filters to see project breakdowns and analytics."
                                        className="py-8"
                                    />
                                </CardContent>
                            </Card>
                        )}

                        {/* Results Table */}
                        <Card>
                            <CardHeader className="pt-4 pb-1">
                                <CardTitle className="text-sm md:text-base lg:text-lg xl:text-xl font-semibold tracking-tight text-gray-900 dark:text-gray-100">Review Results ({filteredReviews.length > 0 ? totalCount : 0})</CardTitle>
                            </CardHeader>
                            <CardContent className="pt-0.5 md:pt-1 xl:pt-2">
                                {filteredReviews.length === 0 ? (
                                    <EmptyState
                                        icon={
                                            <svg
                                                className="w-8 h-8 text-blue-500 dark:text-blue-400"
                                                fill="none"
                                                viewBox="0 0 24 24"
                                                stroke="currentColor"
                                            >
                                                <path
                                                    strokeLinecap="round"
                                                    strokeLinejoin="round"
                                                    strokeWidth={1.5}
                                                    d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                                                />
                                            </svg>
                                        }
                                        title="No Review Data Found"
                                        description="No code reviews match your current filter criteria. Try adjusting your filters or check back later for new reviews."
                                        className="py-16"
                                    />
                                ) : (
                                    <div className="overflow-x-auto rounded-lg">
                                        <Table className="table-fixed border border-gray-300 dark:border-gray-600 rounded-lg">
                                            <TableHeader className="bg-gray-50 dark:bg-slate-900">
                                                <TableRow className="h-8 md:h-10 xl:h-12">
                                                    <TableHead className="w-12 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Project</TableHead>
                                                    <TableHead className="w-20 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Commit ID</TableHead>
                                                    <TableHead className="w-16 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Author</TableHead>
                                                    <TableHead className="w-64 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Brief Commit Message</TableHead>
                                                    <TableHead className="w-16 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Review Status</TableHead>
                                                    <TableHead className="w-20 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Confirmed / Reviewed</TableHead>
                                                    <TableHead className="w-20 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Commit Date Time</TableHead>
                                                    <TableHead className="w-8 px-2 xl:px-3 text-base font-medium text-gray-600 dark:text-gray-400 tracking-wide">Details</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {filteredReviews.map((review) => (
                                                    review ? (
                                                        <TableRow key={review.id} className="h-8 md:h-10 xl:h-12">
                                                            <TableCell className="px-2 xl:px-3 text-sm font-medium text-gray-800 dark:text-gray-200">{capitalizeFirstLetter(review.project) || 'N/A'}</TableCell>
                                                            <TableCell className="px-2 xl:px-3">
                                                                <span className="text-sm font-medium text-gray-800 dark:text-gray-200">{review.commitId ? review.commitId.substring(0, 18) : 'N/A'}</span>
                                                            </TableCell>
                                                            <TableCell className="px-2 xl:px-3 text-sm font-medium text-gray-800 dark:text-gray-200">{formatAuthorEmailForDisplay(review.author) || 'N/A'}</TableCell>
                                                            <TableCell className="px-2 xl:px-3">
                                                                <div className="max-w truncate text-sm font-medium text-gray-800 dark:text-gray-200" title={review.commitMessage}>
                                                                    {review.commitMessage || 'N/A'}
                                                                </div>
                                                            </TableCell>
                                                            <TableCell className="px-2 xl:px-3">
                                                                <Badge
                                                                    variant={
                                                                        review.reviewStatus === 'Passed' ? 'default' :
                                                                            review.reviewStatus === 'Risky' ? 'destructive' :
                                                                                'secondary'
                                                                    }
                                                                    className={`
                                                                        w-28 justify-center text-center
                                                                        ${review.reviewStatus === 'Passed' ? 'bg-green-500 hover:bg-green-600' :
                                                                            review.reviewStatus === 'Risky' ? 'bg-orange-500 hover:bg-orange-600' :
                                                                                'bg-slate-400 hover:bg-slate-500'
                                                                        }
                                                                    `}
                                                                >
                                                                    {review.reviewStatus || 'N/A'}
                                                                </Badge>
                                                            </TableCell>
                                                            <TableCell className="px-2 xl:px-3 font-sans">
                                                                <ConfirmationProgress
                                                                    confirmed={review.confirmedComments || 0}
                                                                    total={review.totalComments || 0}
                                                                />
                                                            </TableCell>
                                                            <TableCell className="px-2 xl:px-3">
                                                                <span className="text-sm font-medium font-sans whitespace-nowrap text-gray-700 dark:text-gray-300" style={{ paddingLeft: '0.08rem' }}>
                                                                    {review.commitDate ? (() => {
                                                                        const date = new Date(review.commitDate);
                                                                        const year = date.getFullYear();
                                                                        const month = String(date.getMonth() + 1).padStart(2, '0');
                                                                        const day = String(date.getDate()).padStart(2, '0');
                                                                        const hour = String(date.getHours()).padStart(2, '0');
                                                                        const minute = String(date.getMinutes()).padStart(2, '0');
                                                                        const second = String(date.getSeconds()).padStart(2, '0');
                                                                        return `${year}-${month}-${day}  ${hour}:${minute}:${second}`;
                                                                    })() : 'N/A'}
                                                                </span>
                                                            </TableCell>
                                                            <TableCell className="text-left align-middle px-2 xl:px-3">
                                                                <ViewButton
                                                                    project={review.project || ''}
                                                                    commitId={review.commitId || ''}
                                                                    onViewDetails={handleViewDetails}
                                                                />
                                                            </TableCell>
                                                        </TableRow>
                                                    ) : null
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </div>
                                )}
                                {/* 分页控件 */}
                                {filteredReviews.length > 0 && (
                                    <div className="flex justify-center mt-4">
                                        <Pagination
                                            count={totalPages}
                                            page={currentPage}
                                            onChange={(event, page) => handlePageChange(page)}
                                            shape="rounded"
                                            className="mui-pagination"
                                        />
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </main>
            </div>
        </div>
    )
}

export default function Page() {
    return <Dashboard />;
}
