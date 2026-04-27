"use client"

import React from 'react'
import { StatusLegendItem } from '@/lib/interfaces'

interface StatusLegendProps {
  title: string
  items: StatusLegendItem[]
  className?: string
}

export function StatusLegend({ title, items, className = '' }: StatusLegendProps) {
  return (
    <div className={`bg-white dark:bg-gray-800 rounded-lg p-4 border shadow-sm ${className}`}>
      <h4 className="text-sm font-semibold text-gray-900 dark:text-gray-100 mb-3">
        {title}
      </h4>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="flex items-center space-x-3">
            <div 
              className="w-4 h-4 rounded-sm border border-gray-200 dark:border-gray-600"
              style={{ backgroundColor: item.color }}
            />
            <div className="flex-1">
              <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
                {item.label}
              </span>
              <span className="text-xs text-gray-500 dark:text-gray-400 ml-2">
                ({item.description})
              </span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
