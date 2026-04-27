'use client'

import { ReviewStats } from './interfaces'

export const mockReviewData: ReviewStats[] = [
  {
    id: '1',
    project: 'dat',
    commitId: 'ad794b84',
    commitMessage: 'Add user authentication system with JWT tokens',
    author: 'John Doe',
    reviewStatus: 'Passed',
    confirmationStatus: 'Accepted Without Change Needed',
    confirmedComments: 5,
    totalComments: 5,
    commitDate: new Date('2025-05-20T10:30:15')
  },
  {
    id: '2',
    project: 'usermanagement',
    commitId: 'bc123f45',
    commitMessage: 'Fix database connection timeout issues',
    author: 'Jane Smith',
    reviewStatus: 'Risky',
    confirmationStatus: 'Not Confirmed',
    confirmedComments: 2,
    totalComments: 4,
    commitDate: new Date('2025-05-25T14:20:30')
  },
  {
    id: '3',
    project: 'dat',
    commitId: 'e567890d',
    commitMessage: 'Refactor API endpoints for better performance',
    author: 'Mike Johnson',
    reviewStatus: 'Skipped',
    confirmationStatus: 'Not Confirmed',
    confirmedComments: 0,
    totalComments: 3,
    commitDate: new Date('2025-05-30T09:15:45')
  },
  {
    id: '4',
    project: 'usermanagement',
    commitId: 'f891011d',
    commitMessage: 'Implement password reset functionality',
    author: 'Sarah Lee',
    reviewStatus: 'Passed',
    confirmationStatus: 'Rejected',
    confirmedComments: 1,
    totalComments: 6,
    commitDate: new Date('2025-06-01T16:45:22')
  },
  {
    id: '5',
    project: 'dat',
    commitId: '12131415',
    commitMessage: 'Update dependencies to latest versions',
    author: 'John Doe',
    reviewStatus: 'Passed',
    confirmationStatus: 'Accepted With Change Needed',
    confirmedComments: 4,
    totalComments: 4,
    commitDate: new Date('2025-06-02T11:30:18')
  },
  {
    id: '6',
    project: 'usermanagement',
    commitId: '16171819',
    commitMessage: 'Add comprehensive unit tests for user service',
    author: 'Mike Johnson',
    reviewStatus: 'Risky',
    confirmationStatus: 'Not Confirmed',
    confirmedComments: 3,
    totalComments: 7,
    commitDate: new Date('2025-06-08T23:05:18')
  }
]

export const getProjects = (): string[] => {
  const projects = new Set(mockReviewData.map(item => item.project))
  return ['All', ...Array.from(projects)]
}

export const getAuthors = (): string[] => {
  const authors = new Set(mockReviewData.map(item => item.author))
  return ['All', ...Array.from(authors)]
}

export const getReviewStatuses = (): string[] => {
  return ['All', 'Skipped', 'Passed', 'Risky'] // Updated statuses
}

export const getConfirmationStatuses = (): string[] => {
  return ['All', 'Not Confirmed', 'Accepted Without Change Needed', 'Accepted With Change Needed', 'Rejected'] // Updated statuses
}

export const getStatusChartData = (data: ReviewStats[]) => {
  // Filter out undefined values and count review statuses
  const validData = data.filter(item => item && item.reviewStatus && item.confirmationStatus)

  const reviewStatusCounts = validData.reduce((acc, item) => {
    const status = item.reviewStatus
    if (status) {
      acc[status] = (acc[status] || 0) + 1
    }
    return acc
  }, {} as Record<string, number>)

  const reviewStatusChartData = {
    labels: ['Skipped', 'Passed', 'Risky'], // Updated labels
    datasets: [{
      label: 'Review Status',
      data: [
        reviewStatusCounts['Skipped'] || 0,
        reviewStatusCounts['Passed'] || 0,
        reviewStatusCounts['Risky'] || 0
      ],
      backgroundColor: [
        '#94a3b8', // MODIFIED: 统一使用与Confirmation Status相同的灰色 (slate-400)
        '#22c55e', // green for Passed
        '#f97316'  // orange for Risky
      ]
    }]
  };

  // Count confirmation statuses - filter out undefined values
  const confirmationStatusCounts = validData.reduce((acc, item) => {
    const status = item.confirmationStatus
    if (status) {
      acc[status] = (acc[status] || 0) + 1
    }
    return acc
  }, {} as Record<string, number>)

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
          confirmationStatusCounts['Not Confirmed'] || 0,
          confirmationStatusCounts['Accepted Without Change Needed'] || 0,
          confirmationStatusCounts['Accepted With Change Needed'] || 0,
          confirmationStatusCounts['Rejected'] || 0
        ],
        backgroundColor: [
          '#94a3b8', // slate-400 for Not Confirmed - 这里是不同的灰色
          '#a855f7',
          '#14b8a6',
          '#ef4444'
        ],
        borderColor: [
          '#94a3b8', // slate-400
          '#a855f7',
          '#14b8a6',
          '#ef4444'
        ],
        borderWidth: 1
      }
    ]
  }

  return {
    reviewStatusChartData,
    confirmationStatusChartData
  }
}

// 颜色解释条配置
export const getStatusLegendConfig = () => {
  return {
    reviewStatusLegend: [
      { label: 'Skipped', color: '#94a3b8', description: '已跳过' }, // MODIFIED: 统一使用slate-400
      { label: 'Passed', color: '#22c55e', description: '已通过' },
      { label: 'Risky', color: '#f97316', description: '有风险' }
    ],
    confirmationStatusLegend: [
      { label: 'Not Confirmed', color: '#94a3b8', description: '未确认' }, // MODIFIED: Slate Gray (slate-400)
      { label: 'Accepted Without Change Needed', color: '#a855f7', description: '已接受（无需更改）' }, // Purple (purple-500)
      { label: 'Accepted With Change Needed', color: '#14b8a6', description: '已接受（需要更改）' },
      { label: 'Rejected', color: '#ef4444', description: '已拒绝' } // MODIFIED: Red (red-500)
    ]
  }
}

// 将 Skipped 的颜色从当前值改为与 Not Confirmed 相同的 #94a3b8 (slate-400)
const reviewStatusColors = {
  'Skipped': '#94a3b8', // 修改为与 Not Confirmed 一致的 slate-400 颜色
  'Passed': '#22c55e', // green-500
  'Risky': '#f97316', // orange-500
};

const confirmationStatusColors = {
  'Not Confirmed': '#94a3b8', // slate-400
  'Accepted Without Change Needed': '#a855f7', // purple-500
  'Accepted With Change Needed': '#14b8a6', // teal-500
  'Rejected': '#ef4444', // red-500
};
