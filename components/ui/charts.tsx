"use client"

import React from 'react'
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
  ArcElement,
  ChartData,
  ChartOptions
} from 'chart.js'
import { Bar, Pie } from 'react-chartjs-2'

ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  ArcElement,
  Title,
  Tooltip,
  Legend
)

interface BarChartProps {
  data: ChartData<'bar'>
  options?: ChartOptions<'bar'>
}

export function BarChart({ data, options }: BarChartProps) {
  const defaultOptions: ChartOptions<'bar'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'top' as const,
      },
      title: {
        display: true,
        text: 'Review Status Distribution',
      },
    },
  }

  return (
    <div className="h-64 w-full">
      <Bar options={options || defaultOptions} data={data} />
    </div>
  )
}

interface PieChartProps {
  data: ChartData<'pie'>
  options?: ChartOptions<'pie'>
}

export function PieChart({ data, options }: PieChartProps) {
  const defaultOptions: ChartOptions<'pie'> = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: 'right' as const,
      },
      title: {
        display: true,
        text: 'Status Distribution',
      },
    },
  }

  return (
    <div className="h-64 w-full">
      <Pie options={options || defaultOptions} data={data} />
    </div>
  )
}
