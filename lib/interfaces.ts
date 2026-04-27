'use client'

import { DateRange } from "react-day-picker";

export type ReviewStatus = 'Skipped' | 'Passed' | 'Risky'; // Updated to new statuses

export type ConfirmationStatus =
  | 'Not Confirmed'
  | 'Accepted Without Change Needed'
  | 'Accepted With Change Needed'
  | 'Rejected';

export type FilterDateRange = 'Recent Week' | 'Recent Month' | 'Recent Quarter' | 'Recent Half Year' | 'Recent Year' | 'Custom Date';

export interface MetaInfoType {
  projectList: string[]
  authorList: string[]
  reviewStatusList: ReviewStatus[]
  confirmationStatusList: ConfirmationStatus[]
  defaultDateRange: FilterDateRange
}

export interface ReviewStats {
  id: string
  project: string
  commitId: string
  commitMessage: string
  author: string
  reviewStatus: ReviewStatus
  confirmationStatus: ConfirmationStatus
  commitDate: Date
  confirmedComments: number
  totalComments: number
}

export interface StatusChartData {
  labels: string[]
  datasets: {
    label: string
    data: number[]
    backgroundColor: string[]
    borderColor?: string[]
    borderWidth?: number
  }[]
}

export interface StatusLegendItem {
  label: string
  color: string
  description: string
}

export interface StatusLegendConfig {
  reviewStatusLegend: StatusLegendItem[]
  confirmationStatusLegend: StatusLegendItem[]
}

export interface ReviewFilters {
  project: string | null
  author: string | null
  reviewStatus: ReviewStatus | 'All' | null // Updated to use the new ReviewStatus type
  confirmationStatus: string | null
  dateRange: DateRange | null
}
