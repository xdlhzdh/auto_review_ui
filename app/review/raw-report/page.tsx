'use client';

import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { useReviewContext } from '@/context/ReviewContext';
import { ErrorPage, ErrorProps, getErrorProps } from '@/components/ErrorPage';

export default function RawReportPage() {
    const searchParams = useSearchParams();
    const repo = searchParams.get('repo');
    const commit = searchParams.get('commit');
    const { rawReportData } = useReviewContext();

    if (!repo || !commit) {
        return <ErrorPage errorCode={404} errorMessage="Missing repository or commit parameter" />
    }

    const [report, setReport] = useState<string | null>(null);
    const [error, setError] = useState<ErrorProps | null>(null);

    // 如果使用router组件的push方法跳转到其它页面或者跳转回当前页面, 当前组件不会被卸载, 也不会重新渲染. 但是如果依赖变化, 会重新渲染.
    // 如果是通过window.location.href实现的跳转, 会重新加载页面, 组件会重新渲染. 这种情况下, 理论上不需要添加repo和commit的依赖, 只需要添加rawReportData的依赖即可.
    // 为了未来可能支持router.push(), 这里还是添加repo和commit的依赖.
    useEffect(() => {
        // 如果从context中有数据，直接使用
        if (rawReportData) {
            setReport(rawReportData);
            return;
        }

        const loadReportData = async () => {
            try {
                const response = await fetch(`/api/diff-info?repo=${repo}&commit=${commit}`);
                if (!response.ok) {
                    const errorProps = await getErrorProps(response);
                    setError(errorProps);
                    return;
                }

                const responseData = await response.json();
                setReport(responseData.reviewReport || '');
            } catch (err) {
                console.error('Failed to load report:', err);
                setError({ errorCode: '500', errorMessage: 'Failed to load report' });
            }
        };

        loadReportData();
    }, [repo, commit, rawReportData]);

    if (error) return <ErrorPage errorCode={error.errorCode} errorMessage={error.errorMessage} />;

    return (
        <div
            className="raw-report-container"
            dangerouslySetInnerHTML={report ? { __html: report } : undefined}
        />
    );
}
