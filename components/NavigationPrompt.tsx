"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { X, Home, Keyboard } from "lucide-react"
import { cn } from "@/lib/utils"
import routes from "@/routes.json";

export function NavigationPrompt() {
  const [isVisible, setIsVisible] = useState(false)
  const [animationState, setAnimationState] = useState<
    "hidden" | "sliding" | "visible" | "fading"
  >("hidden")
  const pathname = usePathname()
  const isShowingPromptRef = useRef(false)

  useEffect(() => {
    const promptKey = `navigation-prompt-shown-${pathname}`
    const hasShownPrompt = sessionStorage.getItem(promptKey)
    console.log('promptKey:', promptKey, 'hasShownPrompt:', hasShownPrompt)

    if (pathname !== "/" && pathname !== "/welcome" && !hasShownPrompt && !isShowingPromptRef.current && routes.includes(pathname)) {
      // 立即设置 sessionStorage，防止重复显示
      sessionStorage.setItem(promptKey, "true")
      isShowingPromptRef.current = true
      setIsVisible(true)
      setTimeout(() => setAnimationState("sliding"), 50)
      setTimeout(() => setAnimationState("visible"), 400)

      const timer = setTimeout(() => {
        handleClose()
      }, 2000)

      return () => clearTimeout(timer)
    } else if (pathname === "/") {
      setIsVisible(false)
      setAnimationState("hidden")
    }
  }, [pathname])

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "h") {
        e.preventDefault()
        window.location.href = "/"
      }
    }

    document.addEventListener("keydown", handleKeyDown)
    return () => document.removeEventListener("keydown", handleKeyDown)
  }, [])

  const handleClose = useCallback(() => {
    setAnimationState("fading")
    setTimeout(() => {
      setIsVisible(false)
      setAnimationState("hidden")
      isShowingPromptRef.current = false
    }, 400) // 减少到400ms，更快更流畅
  }, [pathname])

  const handleGoHome = () => {
    window.location.href = "/"
  }

  if (!isVisible) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-[100] pointer-events-none" >
      <div
        className={
          cn(
            "mx-auto mt-4 max-w-md pointer-events-auto",
            "transform transition-all",
            // 根据动画状态设置不同的持续时间和缓动
            animationState === "fading" ? "duration-400 ease-in" : "duration-700 ease-out",
            {
              hidden: "-translate-y-full opacity-0 scale-95",
              sliding: "-translate-y-2 opacity-80 scale-98",
              visible: "translate-y-0 opacity-100 scale-100",
              fading: "-translate-y-8 opacity-0 scale-85", // 优化退出动画，更明显的位移和缩放
            }[animationState],
          )
        }
      >
        <div className="relative" >
          <div
            className={
              cn(
                "absolute inset-0 bg-gradient-to-r from-blue-600/25 via-purple-500/25 to-emerald-500/25 rounded-xl blur-md transition-all duration-400",
                animationState === "fading" && "opacity-0 blur-2xl",
              )
            }
          />
          < div
            className={
              cn(
                "absolute inset-0 bg-gradient-to-br from-blue-700/15 via-purple-600/15 to-emerald-600/15 rounded-xl transition-all duration-400",
                animationState === "fading" && "opacity-0",
              )
            }
          />

          < div
            className={
              cn(
                "absolute -inset-1 bg-gradient-to-r from-blue-500 via-purple-500 to-emerald-500 rounded-xl opacity-15 blur-lg transition-all duration-400",
                animationState === "fading" && "opacity-0",
              )}
          />

          < div
            className={
              cn(
                "relative bg-card/95 backdrop-blur-xl border border-border/50 rounded-xl shadow-2xl p-4 transition-all duration-400",
                animationState === "fading" && "bg-card/25 shadow-sm border-border/15",
              )}
          >
            <div
              className={
                cn(
                  "flex items-center justify-between gap-4 transition-all duration-400",
                  animationState === "fading" && "opacity-25",
                )
              }
            >
              <div className="flex items-center gap-3" >
                <div className="flex-shrink-0 w-8 h-8 bg-gradient-to-br from-blue-600 to-purple-600 rounded-full flex items-center justify-center shadow-lg" >
                  <Home className="w-4 h-4 text-white" />
                </div>
                < div className="min-w-0 flex-1" >
                  <p className="text-sm font-semibold text-foreground leading-tight" > Quick Navigation </p>
                  < div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5" >
                    <Keyboard className="w-3 h-3 flex-shrink-0" />
                    <span className="leading-tight" > Press Ctrl + H or click to go home </span>
                  </div>
                </div>
              </div>

              < div className="flex items-center gap-2 flex-shrink-0" >
                <Button
                  size="sm"
                  onClick={handleGoHome}
                  className="bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 text-white border-0 shadow-lg hover:shadow-xl transition-all duration-200 hover:scale-105 px-3 py-1.5 text-xs font-medium"
                >
                  Go Home
                </Button>
                < Button
                  size="sm"
                  variant="ghost"
                  onClick={handleClose}
                  className="text-muted-foreground hover:text-foreground hover:scale-110 transition-transform p-1.5"
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
