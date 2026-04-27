import { NextResponse } from 'next/server';
import { ReviewStatus, ConfirmationStatus } from '@/lib/interfaces';
import { PrismaClient } from '@prisma/client';

// log对象定义
const log = {
    info: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[REVIEW-STATS] ${formatted}\n`;
        process.stdout.write(message, 'utf8', () => {
            // 回调确保写入完成
            process.stdout.uncork(); // 强制刷新缓冲区
        });
    },
    error: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[REVIEW-STATS] ERROR: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    },
    warn: (...messages: any[]) => {
        const formatted = messages.map(msg => typeof msg === 'object' ? JSON.stringify(msg) : String(msg)).join(' ');
        const message = `[REVIEW-STATS] WARN: ${formatted}\n`;
        process.stderr.write(message, 'utf8', () => {
            process.stderr.uncork(); // 强制刷新缓冲区
        });
    }
};

// 查询超时包装函数
async function withTimeout<T>(promise: Promise<T>, timeoutMs: number = 30000): Promise<T> {
    const timeoutPromise = new Promise<never>((resolve, reject) =>
        setTimeout(() => reject(new Error('Query timeout')), timeoutMs)
    );
    return Promise.race([promise, timeoutPromise]);
}

// 重试机制
async function withRetry<T>(
    operation: () => Promise<T>,
    maxRetries: number = 2,
    delay: number = 1000
): Promise<T> {
    let lastError: Error = new Error('Unknown error');

    for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
            return await operation();
        } catch (error) {
            lastError = error as Error;
            log.warn(`Query attempt ${attempt + 1} failed:`, error);

            if (attempt < maxRetries) {
                await new Promise(resolve => setTimeout(resolve, delay * Math.pow(2, attempt)));
            }
        }
    }

    throw new Error(lastError.message || 'Operation failed after retries');
}

export async function GET(request: Request) {
    // 每次请求都创建新的 Prisma 客户端，避免连接问题
    const prisma = new PrismaClient({
        log: ['error'],
        datasources: {
            db: {
                url: process.env.DATABASE_URL,
            },
        },
    });

    try {
        // 确保连接
        await prisma.$connect();

        const { searchParams } = new URL(request.url);

        // Parse query parameters for filtering
        const project = searchParams.get('project');
        const author = searchParams.get('author');
        const reviewStatus = searchParams.get('reviewStatus');
        const confirmationStatus = searchParams.get('confirmationStatus');
        const dateFrom = searchParams.get('dateFrom');
        const dateTo = searchParams.get('dateTo');
        const page = parseInt(searchParams.get('page') || '1', 10);
        const pageSize = parseInt(searchParams.get('pageSize') || '10', 10);

        if (!project || !author || !reviewStatus || !confirmationStatus) {
            return NextResponse.json({
                success: false,
                error: `Missing required query parameters, project: ${project}, author: ${author}, reviewStatus: ${reviewStatus}, confirmationStatus: ${confirmationStatus}`,
                data: []
            }, { status: 400 });
        }

        // Build the where clause for reviews
        var reviewWhere: any = {};
        if (project && project !== 'All') {
            reviewWhere.repoName = project;
        }
        if (author && author !== 'All') {
            reviewWhere.authorEmail = author;
        }
        if (dateFrom || dateTo) {
            reviewWhere.commitDate = {};
            if (dateFrom) {
                reviewWhere.commitDate.gte = new Date(dateFrom);
            }
            if (dateTo) {
                reviewWhere.commitDate.lte = new Date(dateTo);
            }
        }

        // 检查是否是无效Filter组合
        const isInvalidSkippedFilter = (reviewStatus === 'Skipped' || reviewStatus === 'Passed') && confirmationStatus !== 'All'

        // 如果是无效的过滤组合，直接返回空数据
        if (isInvalidSkippedFilter) {
            log.warn('Invalid filter combination detected');
            return NextResponse.json({
                success: true,
                data: [],
                count: 0,
                page,
                totalPages: 1,
                stats: {
                    reviewStatus: {},
                    confirmationStatus: {},
                    projectBreakdown: {}
                }
            });
        }

        // 处理review status过滤
        if (reviewStatus !== 'All') {
            reviewWhere.reviewStatus = reviewStatus
        }

        // 添加confirmation status过滤条件到数据库查询
        if (confirmationStatus !== 'All') {
            switch (confirmationStatus) {
                case 'Rejected':
                    reviewWhere.reviewFeedbacks = {
                        some: {
                            feedback: 'reject'
                        }
                    };
                    break;
                case 'Accepted With Change Needed':
                    reviewWhere.reviewFeedbacks = {
                        some: {
                            feedback: 'accept-with-correction-needed'
                        }
                    };
                    break;
                case 'Accepted Without Change Needed':
                    reviewWhere.reviewFeedbacks = {
                        some: {
                            feedback: 'accept-without-correction-needed'
                        }
                    };
                    break;
                case 'Not Confirmed':
                    // 对于Not Confirmed，只查询Risky状态且有评论的记录，后续在应用层过滤
                    reviewWhere.reviewStatus = 'Risky';
                    reviewWhere.OR = [
                        { validCommentsNum: { gt: 0 } },
                        { totalCommentsNum: { gt: 0 } }
                    ];
                    break;
            }
        }

        /*************************************获取统计数据 *************************************/
        // 获取所有符合条件的reviews用于统计计算
        const reviewsForStatsPromise = withTimeout(
            withRetry(() => prisma.review.findMany({
                where: reviewWhere,
                select: {
                    id: true,
                    repoName: true,
                    reviewStatus: true,
                    reviewFeedbacks: {
                        select: { feedback: true }
                    },
                    totalCommentsNum: true,
                    validCommentsNum: true
                }
            }))
        );

        /*************************************获取分页数据 *************************************/
        // 先获取所有符合条件的review IDs（用于分页）
        let allReviewIdsPromise: Promise<any[]>;

        if (reviewStatus === 'All') {
            const countPromises = withTimeout(
                withRetry(() => Promise.all([
                    prisma.review.count({
                        where: {
                            ...reviewWhere,
                            reviewStatus: 'Skipped'
                        }
                    }),
                    prisma.review.count({
                        where: {
                            ...reviewWhere,
                            reviewStatus: 'Passed'
                        }
                    }),
                    prisma.review.count({
                        where: reviewWhere
                    })
                ]))
            );

            allReviewIdsPromise = countPromises.then(([skippedCount, passedAccount, totalCount]: [number, number, number]) => {
                if ((passedAccount === totalCount || skippedCount === totalCount) && confirmationStatus !== 'All') {
                    log.info('Invalid filter combination detected: all reviews are passed or skipped, but confirmationStatus is not All');
                    return [];
                }

                const updatedWhere = {
                    ...reviewWhere,
                    reviewStatus: {
                        not: 'Skipped'
                    }
                };

                // 对于Not Confirmed状态，需要获取reviewFeedbacks数据用于后续过滤
                const selectFields = confirmationStatus === 'Not Confirmed' ? {
                    id: true,
                    reviewFeedbacks: { select: { feedback: true } },
                    validCommentsNum: true,
                    totalCommentsNum: true
                } : { id: true };

                return withTimeout(
                    withRetry(() => prisma.review.findMany({
                        where: updatedWhere,
                        select: selectFields,
                        orderBy: { commitDate: 'desc' }
                    }))
                );
            });
        } else {
            // 对于Not Confirmed状态，需要获取reviewFeedbacks数据用于后续过滤
            const selectFields = confirmationStatus === 'Not Confirmed' ? {
                id: true,
                reviewFeedbacks: { select: { feedback: true } },
                validCommentsNum: true,
                totalCommentsNum: true
            } : { id: true };

            allReviewIdsPromise = withTimeout(
                withRetry(() => prisma.review.findMany({
                    where: reviewWhere,
                    select: selectFields,
                    orderBy: { commitDate: 'desc' }
                }))
            );
        }

        // 并行执行统计和分页查询
        const [reviewsForStatsRaw, allReviewIdsRaw] = await Promise.all([
            reviewsForStatsPromise,
            allReviewIdsPromise
        ]);

        // 如果是Not Confirmed状态，需要在应用层进一步过滤
        let reviewsForStats = reviewsForStatsRaw;
        let allReviewIds = allReviewIdsRaw;

        if (confirmationStatus === 'Not Confirmed') {
            const filterNotConfirmed = (reviews: any[]) => {
                return reviews.filter((r: any) => {
                    const feedbacks = r.reviewFeedbacks ?? [];
                    const totalCommentsNum = r.validCommentsNum ?? r.totalCommentsNum ?? 0;
                    const confirmedCommentsNum = feedbacks.filter((f: any) => f.feedback && f.feedback.trim().length > 0).length;

                    // 只保留有未确认评论的记录
                    return totalCommentsNum > confirmedCommentsNum;
                });
            };

            reviewsForStats = filterNotConfirmed(reviewsForStatsRaw as any[]);
            allReviewIds = filterNotConfirmed(allReviewIdsRaw as any[]);
        }

        // 如果是无效组合，直接返回
        if (allReviewIds.length === 0 && reviewStatus === 'All' && confirmationStatus !== 'All') {
            return NextResponse.json({
                success: true,
                data: [],
                count: 0,
                page,
                totalPages: 1,
                stats: {
                    reviewStatus: {},
                    confirmationStatus: {},
                    projectBreakdown: {}
                }
            });
        }

        // 计算统计数据
        const reviewStatusCount: Record<string, number> = {};
        const confirmationStatusCount: Record<string, number> = {};
        const projectBreakdown: Record<string, any> = {};

        // 从Review表统计review status和confirmation status
        (reviewsForStats as any[]).forEach((r: any) => {
            const status = r.reviewStatus;
            const feedbacks = r.reviewFeedbacks ?? [];
            const totalCommentsNum = r.validCommentsNum ?? r.totalCommentsNum;
            const resolvedCommentsNum = feedbacks.filter((f: any) => f.feedback && f.feedback.trim().length > 0).length;

            reviewStatusCount[status] = (reviewStatusCount[status] || 0) + 1;
            // log.info('status:', status, '| feedbacks:', feedbacks);

            // 直接统计confirmation status - 不计算最终状态
            const rejectNum = feedbacks.filter((f: any) => f.feedback === 'reject').length;
            const acceptWithCorrectionNum = feedbacks.filter((f: any) => f.feedback === 'accept-with-correction-needed').length;
            const acceptWithoutCorrectionNum = feedbacks.filter((f: any) => f.feedback === 'accept-without-correction-needed').length;
            const notConfirmedNum = (status === 'Skipped' || status === 'Passed') ? 0 : (totalCommentsNum - resolvedCommentsNum);
            // log.info('rejectNum:', rejectNum, '| acceptWithCorrectionNum:', acceptWithCorrectionNum, '| acceptWithoutCorrectionNum:', acceptWithoutCorrectionNum, '| notConfirmedNum:', notConfirmedNum);

            // 直接统计confirmationStatus - 每个符合条件的状态都计数

            confirmationStatusCount['Rejected'] = (confirmationStatusCount['Rejected'] || 0) + rejectNum;
            confirmationStatusCount['Accepted With Change Needed'] = (confirmationStatusCount['Accepted With Change Needed'] || 0) + acceptWithCorrectionNum;
            confirmationStatusCount['Accepted Without Change Needed'] = (confirmationStatusCount['Accepted Without Change Needed'] || 0) + acceptWithoutCorrectionNum;
            confirmationStatusCount['Not Confirmed'] = (confirmationStatusCount['Not Confirmed'] || 0) + notConfirmedNum;


            // 统计项目分布
            const project = r.repoName;
            if (!projectBreakdown[project]) {
                projectBreakdown[project] = {
                    reviewStatus: {},
                    confirmationStatus: {}
                };
            }
            projectBreakdown[project].reviewStatus[status] = (projectBreakdown[project].reviewStatus[status] || 0) + 1;
            projectBreakdown[project].confirmationStatus['Rejected'] = (projectBreakdown[project].confirmationStatus['Rejected'] || 0) + rejectNum;
            projectBreakdown[project].confirmationStatus['Accepted With Change Needed'] = (projectBreakdown[project].confirmationStatus['Accepted With Change Needed'] || 0) + acceptWithCorrectionNum;
            projectBreakdown[project].confirmationStatus['Accepted Without Change Needed'] = (projectBreakdown[project].confirmationStatus['Accepted Without Change Needed'] || 0) + acceptWithoutCorrectionNum;
            projectBreakdown[project].confirmationStatus['Not Confirmed'] = (projectBreakdown[project].confirmationStatus['Not Confirmed'] || 0) + notConfirmedNum;
        });

        // 计算分页
        const totalCount = allReviewIds.length;
        const totalPages = Math.ceil(totalCount / pageSize);
        const skip = (page - 1) * pageSize;
        const take = pageSize;
        log.info(`Total reviews: ${totalCount}, Total pages: ${totalPages}, Current page: ${page}, Page size: ${pageSize}`);

        // 获取当前页的review IDs
        const currentPageIds = allReviewIds.slice(skip, skip + take).map(r => r.id);
        log.info(`Current page (${page}) IDs:`, currentPageIds);

        if (currentPageIds.length === 0) {
            return NextResponse.json({
                success: true,
                data: [],
                count: 0,
                page,
                totalPages: 1,
                stats: {
                    reviewStatus: reviewStatusCount,
                    confirmationStatus: confirmationStatusCount,
                    projectBreakdown: projectBreakdown
                }
            });
        }

        // 获取当前页的详细数据
        const pagedReviews = await withTimeout(
            withRetry(() => prisma.review.findMany({
                where: {
                    id: { in: currentPageIds }
                },
                select: {
                    id: true,
                    repoName: true,
                    commitId: true,
                    authorEmail: true,
                    commitMessage: true,
                    commitDate: true,
                    reviewStatus: true,
                    totalCommentsNum: true,
                    validCommentsNum: true,
                    reviewFeedbacks: {
                        select: { feedback: true }
                    }
                } as any,
                orderBy: { commitDate: 'desc' }
            }))
        );

        // 转换数据
        const transformedReviews = (pagedReviews as any[]).map((r: any) => {
            const totalComments = r.validCommentsNum ?? r.totalCommentsNum;
            const status = r.reviewStatus || 'Skipped';
            const feedbacks = r.reviewFeedbacks || [];

            return {
                id: r.id,
                project: r.repoName,
                commitId: r.commitId,
                author: r.authorEmail,
                commitMessage: r.commitMessage,
                commitDate: r.commitDate,
                reviewStatus: (status as ReviewStatus),
                confirmedComments: feedbacks.filter((f: any) => f.feedback && f.feedback.trim().length > 0).length,
                totalComments: totalComments
            };
        });


        return NextResponse.json({
            success: true,
            data: transformedReviews,
            count: totalCount,
            page,
            totalPages,
            stats: {
                reviewStatus: reviewStatusCount,
                confirmationStatus: confirmationStatusCount,
                projectBreakdown: projectBreakdown
            }
        });

    } catch (error) {
        log.error('Error fetching reviews:', error);
        return NextResponse.json(
            {
                success: false,
                error: 'Failed to fetch reviews',
                data: []
            },
            { status: 500 }
        );
    } finally {
        // 确保断开连接，释放资源
        await prisma.$disconnect();
    }
}
