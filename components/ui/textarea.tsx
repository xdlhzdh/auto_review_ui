import * as React from 'react'

import { cn } from '@/lib/utils'

interface TextareaProps extends React.ComponentProps<'textarea'> {
  showCornerEffects?: boolean
}

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  TextareaProps
>(({ className, showCornerEffects = false, ...props }, ref) => {
  const [isFocused, setIsFocused] = React.useState(false)

  return (
    <div className="relative">
      <textarea
        className={cn(
          'flex w-full rounded-md border border-input bg-transparent px-3 pt-1 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 leading-relaxed',
          className
        )}
        style={{
          height: showCornerEffects ? '100px' : '60px',
          paddingBottom: showCornerEffects ? '24px' : '8px',
          fontSize: '14px',
          lineHeight: '1.6',
          ...props.style
        }}
        ref={ref}
        onFocus={(e) => {
          setIsFocused(true)
          props.onFocus?.(e)
        }}
        onBlur={(e) => {
          setIsFocused(false)
          props.onBlur?.(e)
        }}
        {...props}
      />
      {showCornerEffects && (
        <>
          {/* 左下角小三角形 - 在圆角内部 */}
          <div
            className={cn(
              'absolute bottom-1 left-1 w-1.5 h-1.5 transition-colors duration-200 pointer-events-none',
              isFocused ? 'bg-black' : 'bg-gray-400'
            )}
            style={{
              clipPath: 'polygon(0 0, 0 100%, 100% 100%)',
            }}
          />
          {/* 右下角小三角形 - 在圆角内部 */}
          <div
            className={cn(
              'absolute bottom-1 right-1 w-1.5 h-1.5 transition-colors duration-200 pointer-events-none',
              isFocused ? 'bg-black' : 'bg-gray-400'
            )}
            style={{
              clipPath: 'polygon(0 100%, 100% 0, 100% 100%)',
            }}
          />
          {/* 右下角斜线装饰 - 三条平行斜线 */}
          {/* <div className="absolute bottom-0 right-0 w-6 h-6 pointer-events-none">
            <svg
              width="24"
              height="24"
              viewBox="0 0 24 24"
              fill="none"
              className="w-full h-full"
            >
              <g stroke="#9ca3af" strokeWidth="0.8">
                <line x1="10" y1="24" x2="24" y2="10" />
                <line x1="14" y1="24" x2="24" y2="14" />
                <line x1="18" y1="24" x2="24" y2="18" />
              </g>
            </svg>
          </div> */}
        </>
      )}
    </div>
  )
})
Textarea.displayName = 'Textarea'

export { Textarea }
