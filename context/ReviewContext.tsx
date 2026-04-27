'use client'

import React, { createContext, useContext, useState, ReactNode } from 'react'

interface ReviewContextType {
  rawReportData: string | null
  setRawReportData: (data: string | null) => void
}

const ReviewContext = createContext<ReviewContextType | undefined>(undefined)

export function ReviewProvider({ children }: { children: ReactNode }) {
  const [rawReportData, setRawReportData] = useState<string | null>(null)

  return (
    <ReviewContext.Provider value={{ rawReportData, setRawReportData }}>
      {children}
    </ReviewContext.Provider>
  )
}

export function useReviewContext() {
  const context = useContext(ReviewContext)
  if (context === undefined) {
    throw new Error('useReviewContext must be used within a ReviewProvider')
  }
  return context
}
