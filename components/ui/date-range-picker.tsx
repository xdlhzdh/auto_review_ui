"use client"

import * as React from "react"
import { CalendarIcon } from "lucide-react"
import { format } from "date-fns"
import { DateRange } from "react-day-picker"

import { cn } from "@/lib/utils"
import { Button } from "./button"
import { Calendar } from "./calendar"

interface DateRangePickerProps {
  onDateRangeChange?: (dateRange: DateRange) => void
  defaultDateRange?: DateRange
  value?: DateRange
  placeholder?: string
  inDialog?: boolean
  onConfirm?: (dateRange: DateRange) => void
  onCancel?: () => void
}

export type { DateRange };

export function DateRangePicker({
  onDateRangeChange,
  defaultDateRange,
  value,
  placeholder = "Pick a date range",
  inDialog = false,
  onConfirm,
  onCancel
}: DateRangePickerProps) {
  const [date, setDate] = React.useState<DateRange | undefined>(
    value || defaultDateRange || undefined
  )
  const [isOpen, setIsOpen] = React.useState(false)
  const [tempDate, setTempDate] = React.useState<DateRange | undefined>(
    value || defaultDateRange || undefined
  )

  // Support controlled mode
  React.useEffect(() => {
    if (value !== undefined) {
      setDate(value)
      setTempDate(value)
    }
  }, [value])

  // Update internal state when defaultDateRange changes
  React.useEffect(() => {
    if (defaultDateRange) {
      if (!value) {
        setDate(defaultDateRange)
      }
      // Always update tempDate in dialog mode
      if (inDialog) {
        setTempDate(defaultDateRange)
      } else if (!value) {
        setTempDate(defaultDateRange)
      }
    }
  }, [defaultDateRange, value, inDialog])

  const currentDate = value !== undefined ? value : date

  // If in dialog, render directly without popover
  if (inDialog) {
    // 计算要显示的月份
    const startMonth = tempDate?.from || new Date()
    let endMonth: Date

    if (tempDate?.to) {
      // 如果有结束日期，确保右边日历显示结束日期所在的月份
      endMonth = new Date(tempDate.to.getFullYear(), tempDate.to.getMonth(), 1)

      // 如果开始和结束在同一个月，右边显示下一个月
      if (startMonth.getFullYear() === endMonth.getFullYear() &&
        startMonth.getMonth() === endMonth.getMonth()) {
        endMonth = new Date(startMonth.getFullYear(), startMonth.getMonth() + 1, 1)
      }
    } else {
      // 如果没有结束日期，右边显示下一个月
      endMonth = new Date(startMonth.getFullYear(), startMonth.getMonth() + 1, 1)
    }

    return (
      <div className="space-y-4">
        <div className="text-sm text-muted-foreground">
          {tempDate?.from && tempDate?.to
            ? `Selected: ${format(tempDate.from, "MMM dd, yyyy")} - ${format(tempDate.to, "MMM dd, yyyy")}`
            : tempDate?.from
              ? `Start date: ${format(tempDate.from, "MMM dd, yyyy")} - Please select end date`
              : "Please select a date range"
          }
        </div>
        <div className="flex justify-center gap-4">
          <Calendar
            mode="range"
            defaultMonth={startMonth}
            selected={tempDate}
            onSelect={(range: DateRange | undefined) => {
              setTempDate(range)
            }}
            numberOfMonths={1}
            className="rounded-md border"
            showOutsideDays={true}
            fixedWeeks={true}
          />
          <Calendar
            mode="range"
            defaultMonth={endMonth}
            selected={tempDate}
            onSelect={(range: DateRange | undefined) => {
              setTempDate(range)
            }}
            numberOfMonths={1}
            className="rounded-md border"
            showOutsideDays={true}
            fixedWeeks={true}
          />
        </div>
        <div className="flex justify-end space-x-2 pt-4">
          <Button
            variant="outline"
            onClick={() => {
              setTempDate(currentDate) // Reset to original
              onCancel?.()
            }}
          >
            Cancel
          </Button>
          <Button
            onClick={() => {
              if (tempDate?.from && tempDate?.to) {
                if (value === undefined) {
                  setDate(tempDate)
                }
                onConfirm?.(tempDate)
              }
            }}
            disabled={!tempDate?.from || !tempDate?.to}
          >
            Confirm
          </Button>
        </div>
      </div>
    )
  }

  // Original popover implementation for non-dialog usage
  return (
    <div className="grid gap-2">
      <div className="relative">
        <Button
          id="date"
          variant={"outline"}
          className={cn(
            "w-full justify-start text-left font-normal",
            !currentDate?.from && "text-muted-foreground"
          )}
          onClick={() => setIsOpen(!isOpen)}
        >
          <CalendarIcon className="mr-2 h-4 w-4" />
          {currentDate?.from ? (
            currentDate.to ? (
              <>
                {format(currentDate.from, "MMM dd, yyyy")} -{" "}
                {format(currentDate.to, "MMM dd, yyyy")}
              </>
            ) : (
              format(currentDate.from, "MMM dd, yyyy")
            )
          ) : (
            <span>{placeholder}</span>
          )}
        </Button>

        {isOpen && (
          <div className="absolute top-full left-0 mt-2 z-50 rounded-md border bg-popover p-4 text-popover-foreground shadow-md">
            <Calendar
              initialFocus
              mode="range"
              defaultMonth={currentDate?.from}
              selected={currentDate}
              onSelect={(range: DateRange | undefined) => {
                if (range?.from && range?.to) {
                  // Only close when both dates are selected
                  if (value === undefined) {
                    setDate(range)
                  }
                  onDateRangeChange?.(range)
                  setIsOpen(false)
                } else if (range?.from && !range?.to) {
                  // Keep open when only start date is selected
                  if (value === undefined) {
                    setDate(range)
                  }
                  // Don't close the popover here
                } else if (!range) {
                  // Handle case when selection is cleared
                  if (value === undefined) {
                    setDate(undefined)
                  }
                }
              }}
              numberOfMonths={2}
              fixedWeeks
              showOutsideDays={true}
            />
          </div>
        )}
      </div>

      {/* Backdrop to close the calendar */}
      {isOpen && (
        <div
          className="fixed inset-0 z-40"
          onClick={() => setIsOpen(false)}
        />
      )}
    </div>
  )
}
