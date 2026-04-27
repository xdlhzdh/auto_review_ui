"use client"

import { useState, useCallback, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { Code2, History, GitBranch, BarChart3, User, ChevronDown, ChevronUp, Play, Settings, LogOut, UserCircle2 } from "lucide-react"
import { useAuth } from "@/context/AuthContext";
import { useRouter } from 'next/navigation'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { AVAILABLE_LLM_MODELS, DEFAULT_LLM_MODEL, type LLMModel } from "@/lib/llmConfig"

type ReviewStatus = "queued" | "ongoing" | "success" | "failed" | "pending"

interface HistoryRecord {
  requestId: string
  changeId: string
  project: string
  changeNum: string
  commit: string
  name: string
  status: ReviewStatus
  createdAt: string
  updatedAt: string
  error?: string
}

const getStatusVariant = (status: ReviewStatus): string => {
  const variants = {
    success: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/20 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800",
    failed: "bg-red-100 text-red-800 dark:bg-red-900/20 dark:text-red-400 border-red-200 dark:border-red-800",
    queued: "bg-amber-100 text-amber-800 dark:bg-amber-900/20 dark:text-amber-400 border-amber-200 dark:border-amber-800",
    ongoing: "bg-blue-100 text-blue-800 dark:bg-blue-900/20 dark:text-blue-400 border-blue-200 dark:border-blue-800",
    pending: "bg-orange-100 text-orange-800 dark:bg-orange-900/20 dark:text-orange-400 border-orange-200 dark:border-orange-800",
  }
  return variants[status] || variants.queued
}

// 格式化Commit ID（前8个字符）
const formatCommitId = (commit: string): string => {
  return commit ? commit.substring(0, 8) : 'N/A'
}

// 格式化项目名称（只显示最后一部分，首字母大写）
const formatProjectName = (project: string): string => {
  const parts = project.split('/')
  const lastPart = parts[parts.length - 1]
  return lastPart.charAt(0).toUpperCase() + lastPart.slice(1).toLowerCase()
}

// 生成Review Link
const generateReviewLink = (project: string, commit: string): string => {
  const repo = project.split('/').pop()!.toLowerCase();
  return `/review?repo=${repo}&commit=${commit}`;
}

// Empty State Component - from dashboard
const EmptyState = ({
  icon,
  title,
  description,
  className = ""
}: {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  className?: string;
}) => (
  <div className={`flex flex-col items-center justify-center py-12 px-6 text-center ${className}`}>
    <div className="w-16 h-16 mb-4 flex items-center justify-center rounded-full bg-gradient-to-br from-gray-50 to-gray-100 dark:from-slate-800 dark:to-slate-700 border border-gray-200 dark:border-slate-700 shadow-sm animate-pulse">
      {icon || (
        <svg
          className="w-8 h-8 text-gray-400 dark:text-gray-500"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={1.5}
            d="M20 6L9 17l-5-5"
          />
        </svg>
      )}
    </div>
    <h3 className="text-lg font-bold text-gray-900 dark:text-gray-100 mb-2 tracking-tight">
      {title}
    </h3>
    {description && (
      <p className="text-sm text-gray-500 dark:text-gray-400 max-w-sm leading-relaxed font-medium">
        {description}
      </p>
    )}
  </div>
)

function AppHeader() {
  const router = useRouter()
  const { login, logout, isAuthenticated, account } = useAuth()
  const { toast } = useToast()
  const [isSettingsOpen, setIsSettingsOpen] = useState(false)
  const [selectedModel, setSelectedModel] = useState<'Company GPT' | 'GitHub Copilot'>('Company GPT')
  const [selectedCopilotModel, setSelectedCopilotModel] = useState<LLMModel>(DEFAULT_LLM_MODEL)
  const [originalSettings, setOriginalSettings] = useState<{ model: 'Company GPT' | 'GitHub Copilot', copilotModel: LLMModel } | null>(null)
  const [isSaving, setIsSaving] = useState(false)

  const handleDashboardClick = () => {
    router.push('/dashboard')
  }

  const handleLoginClick = async () => {
    try {
      await login()
    } catch (error) {
      console.error('Login failed:', error)
    }
  }

  const handleLogoutClick = async () => {
    try {
      console.log('Logging out...')
      await logout()
      console.log('Logout completed, current auth state should be cleared')
    } catch (error) {
      console.error('Logout failed:', error)
    }
  }

  // 从数据库加载设置
  const loadSettings = async () => {
    try {
      const response = await fetch('/api/settings')
      if (response.ok) {
        const settings = await response.json()
        console.log('Loaded settings:', settings)

        // 直接使用数据库中的原始字符串
        setSelectedModel(settings.preferredGPTSource)
        setSelectedCopilotModel(settings.preferredLLMMode)

        // 保存原始设置用于比较
        setOriginalSettings({
          model: settings.preferredGPTSource,
          copilotModel: settings.preferredLLMMode
        })
      }
    } catch (error) {
      console.error('Failed to load settings:', error)
      toast({
        title: "Failed to Load Settings",
        description: "Could not load your preferences",
        duration: 3000,
      })
    }
  }

  // 启动 Copilot 认证流程
  const startCopilotAuth = async () => {
    try {
      // Stage1: 获取 device code (通过后端 API)
      const stage1Response = await fetch('/api/copilot-auth/stage1', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ email: account?.email })
      })

      if (!stage1Response.ok) {
        throw new Error('Failed to initiate Copilot authentication')
      }

      const stage1ResponseJson = await stage1Response.json()
      const stage1Data = stage1ResponseJson.data
      console.log('Copilot auth stage-1 response:', stage1Data)

      // 显示认证信息
      toast({
        title: "GitHub Copilot Authentication",
        description: (
          <div className="space-y-2">
            <p>To authenticate, visit:</p>
            <a
              href={stage1Data.verification_uri}
              target="_blank"
              rel="noopener noreferrer"
              className="text-blue-500 hover:underline font-mono"
            >
              {stage1Data.verification_uri}
            </a>
            <div className="mt-2 flex items-center gap-2">
              <p>Enter code:</p>
              <span className="font-mono font-bold">{stage1Data.user_code}</span>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(stage1Data.user_code)
                }}
                className="inline-flex items-center gap-1 px-2 py-1 text-xs bg-blue-500 hover:bg-blue-600 text-white rounded transition-colors"
              >
                <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z" />
                </svg>
                Copy
              </button>
            </div>
            <p className="mt-2 text-sm text-gray-500">Waiting for authorization...</p>
          </div>
        ),
        duration: stage1Data.expires_in * 1000,
      })

      // Stage2: 前端轮询等待 GitHub 授权完成
      console.log('Starting stage-2 polling, waiting for GitHub authorization...')

      // 总超时时间：expires_in + 1 分钟缓冲
      const totalTimeoutSeconds = stage1Data.expires_in + 60
      const startTime = Date.now()
      const pollInterval = stage1Data.interval * 1000 // 轮询间隔（毫秒）
      const maxPollTime = totalTimeoutSeconds * 1000 // 最大轮询时间（毫秒）

      console.log(`Polling configuration: interval=${pollInterval / 1000}s, max_time=${totalTimeoutSeconds}s`)

      try {
        // 轮询函数
        while (true) {
          const elapsed = Date.now() - startTime

          // 检查是否超时
          if (elapsed > maxPollTime) {
            console.error('Stage-2 authentication timeout after', elapsed / 1000, 'seconds')
            toast({
              title: "Authentication Timeout",
              description: "GitHub Copilot authentication timed out",
              duration: 3000,
            })
            return false
          }

          // 调用 stage2 API（每次调用都有独立的短超时）
          const controller = new AbortController()
          const fetchTimeout = setTimeout(() => controller.abort(), 60000) // 单次请求 60 秒超时

          try {
            const stage2Response = await fetch('/api/copilot-auth/stage2', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                email: account?.email,
                device_code: stage1Data.device_code,
                interval: stage1Data.interval,
                expires_in: stage1Data.expires_in,
                poll_mode: false // 前端轮询模式
              }),
              signal: controller.signal
            })

            clearTimeout(fetchTimeout)

            // 明确检查 200 状态码（认证成功）
            if (stage2Response.status === 200) {
              console.log('Stage-2 authentication completed successfully!')
              toast({
                title: "Authentication Successful",
                description: "GitHub Copilot has been authenticated successfully!",
                duration: 3000,
              })
              return true
            }

            // 检查错误类型
            const errorData = await stage2Response.json().catch(() => ({}))

            // 如果是授权待处理（authorization_pending 或 202），继续轮询
            if (errorData.error === 'authorization_pending' || stage2Response.status === 202) {
              console.log('Authorization pending, continuing to poll...')
              await new Promise(resolve => setTimeout(resolve, pollInterval))
              continue
            }

            // 其他错误，停止轮询
            console.error('Stage-2 authentication failed:', errorData)
            toast({
              title: "Authentication Failed",
              description: errorData.error || "Failed to complete Copilot authentication",
              duration: 3000,
            })
            return false

          } catch (fetchError) {
            clearTimeout(fetchTimeout)

            // 如果是 AbortError（单次请求超时），继续轮询
            if (fetchError instanceof Error && fetchError.name === 'AbortError') {
              console.warn('Single fetch timeout, retrying...')
              await new Promise(resolve => setTimeout(resolve, pollInterval))
              continue
            }

            // 其他网络错误
            throw fetchError
          }
        }

      } catch (error) {
        console.error('Stage-2 authentication error:', error)
        toast({
          title: "Authentication Failed",
          description: "Failed to complete Copilot authentication",
          duration: 3000,
        })
        return false
      }

    } catch (error) {
      console.error('Copilot auth failed:', error)
      toast({
        title: "Authentication Failed",
        description: error instanceof Error ? error.message : "Failed to start Copilot authentication",
        duration: 3000,
      })
      return false
    }
  }

  // 保存设置
  const handleSaveSettings = async () => {
    if (!originalSettings) return

    // 检查是否有改变
    const hasChanges =
      selectedModel !== originalSettings.model ||
      selectedCopilotModel !== originalSettings.copilotModel

    if (!hasChanges) {
      console.log('No changes detected, closing dialog')
      setIsSettingsOpen(false)
      return
    }

    setIsSaving(true)

    try {
      // 检查是否从 Company GPT 切换到 GitHub Copilot
      const switchedToCopilot =
        originalSettings.model === 'Company GPT' &&
        selectedModel === 'GitHub Copilot'

      // 如果切换到 Copilot,需要先认证
      if (switchedToCopilot) {
        console.log('Switching to Copilot, starting authentication...')
        const authSuccess = await startCopilotAuth()

        if (!authSuccess) {
          console.log('Copilot authentication failed or timed out')
          setIsSaving(false)
          setIsSettingsOpen(false)
          return
        }
      }

      // 直接使用完整的原始字符串保存到数据库
      const response = await fetch('/api/settings', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          preferredGPTSource: selectedModel,
          preferredLLMMode: selectedCopilotModel
        })
      })

      if (!response.ok) {
        throw new Error('Failed to save settings')
      }

      console.log('Settings saved successfully')
      toast({
        title: "Settings Saved",
        description: "Your preferences have been updated successfully",
        duration: 3000,
      })

      // 更新原始设置
      setOriginalSettings({ model: selectedModel, copilotModel: selectedCopilotModel })
      setIsSettingsOpen(false)
    } catch (error) {
      console.error('Failed to save settings:', error)
      toast({
        title: "Failed to Save Settings",
        description: error instanceof Error ? error.message : "Could not save your preferences",
        duration: 3000,
      })
    } finally {
      setIsSaving(false)
    }
  }

  // 打开设置对话框时加载设置
  const handleSettingsClick = async () => {
    setIsSettingsOpen(true)
    await loadSettings()
  }

  return (
    <header className="border-b bg-white/90 backdrop-blur-sm dark:bg-slate-900/90 dark:border-slate-800 sticky top-0 z-50">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-blue-500 text-white shadow-lg relative overflow-hidden">
              {/* favicon.svg inspired icon */}
              <div className="w-8 h-8 relative">
                {/* Document background */}
                <div className="w-6 h-5 bg-white rounded-sm absolute top-1 left-1"></div>
                {/* Document lines */}
                <div className="w-4 h-0.5 bg-blue-500 rounded"></div>
                <div className="w-3 h-0.5 bg-blue-500 rounded"></div>
                <div className="w-3.5 h-0.5 bg-blue-500 rounded"></div>
                {/* Check mark */}
                <div className="w-3 h-3 bg-emerald-500 rounded-full absolute bottom-0 right-0 flex items-center justify-center">
                  <svg className="w-2 h-2 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
              </div>
            </div>
            <div>
              <h1 className="text-xl font-bold text-gray-900 dark:text-white tracking-tight">CompanyGPT Code Review</h1>
              <p className="text-sm text-gray-600 dark:text-gray-400 font-medium">Code Review Reimagined</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={handleDashboardClick}
              className="gap-2 bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm border-blue-200 dark:border-slate-700 hover:bg-blue-50 dark:hover:bg-slate-700 hover:text-blue-600 transition-all duration-200"
            >
              <BarChart3 className="w-4 h-4" />
              Dashboard
            </Button>
            {isAuthenticated ? (
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    size="sm"
                    className="gap-2 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-white shadow-lg hover:shadow-xl transition-all duration-200 relative"
                  >
                    <UserCircle2 className="w-4 h-4" />
                    <span className="text-sm font-medium">{account?.name?.split(' ')[0] || 'Account'}</span>
                    {/* 在已登录按钮的右上角实现一个闪烁的小圆点, 可选 */}
                    {/* <div className="absolute -top-1 -right-1 w-3 h-3 bg-green-400 rounded-full border-2 border-white dark:border-slate-900 animate-pulse"></div> */}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56 bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800">
                  <DropdownMenuLabel className="text-gray-700 dark:text-gray-300">
                    <div className="flex flex-col space-y-1">
                      <p className="text-sm font-medium">{account?.name || 'User'}</p>
                      <p className="text-xs text-gray-500 dark:text-gray-400">{account?.email}</p>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator className="bg-gray-200 dark:bg-slate-800" />
                  <DropdownMenuItem
                    onClick={handleSettingsClick}
                    className="cursor-pointer hover:bg-gray-100 dark:hover:bg-slate-800"
                  >
                    <Settings className="w-4 h-4 mr-2" />
                    <span>Settings</span>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={handleLogoutClick}
                    className="cursor-pointer text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/20"
                  >
                    <LogOut className="w-4 h-4 mr-2" />
                    <span>Logout</span>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            ) : (
              <Button
                size="sm"
                onClick={handleLoginClick}
                className="gap-2 bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white shadow-lg hover:shadow-xl transition-all duration-200"
              >
                <User className="w-4 h-4" />
                Login
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Settings Dialog */}
      <Dialog open={isSettingsOpen} onOpenChange={setIsSettingsOpen}>
        <DialogContent className="sm:max-w-[500px] bg-white dark:bg-slate-900 border-gray-200 dark:border-slate-800">
          <DialogHeader>
            <DialogTitle className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
              <Settings className="w-6 h-6 text-blue-500" />
              Settings
            </DialogTitle>
            <DialogDescription className="text-gray-600 dark:text-gray-400">
              Configure your code review preferences
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-4">
            {/* Model Selection */}
            <div className="space-y-4">
              <Label className="text-base font-semibold text-gray-900 dark:text-white">
                Model Selection
              </Label>

              <RadioGroup value={selectedModel} onValueChange={(value: any) => setSelectedModel(value)}>
                <div className="flex items-center space-x-3 p-3 rounded-lg border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                  <RadioGroupItem value="Company GPT" id="company-gpt" />
                  <Label
                    htmlFor="company-gpt"
                    className="flex-1 cursor-pointer font-medium text-gray-700 dark:text-gray-300"
                  >
                    Company GPT
                  </Label>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center space-x-3 p-3 rounded-lg border border-gray-200 dark:border-slate-700 hover:bg-gray-50 dark:hover:bg-slate-800/50 transition-colors">
                    <RadioGroupItem value="GitHub Copilot" id="copilot" />
                    <Label
                      htmlFor="copilot"
                      className="flex-1 cursor-pointer font-medium text-gray-700 dark:text-gray-300"
                    >
                      GitHub Copilot
                    </Label>
                  </div>

                  {/* Copilot Sub-options */}
                  {selectedModel === 'GitHub Copilot' && (
                    <div className="ml-8 space-y-2 mt-2">
                      <RadioGroup
                        value={selectedCopilotModel}
                        onValueChange={(value: any) => setSelectedCopilotModel(value)}
                      >
                        {AVAILABLE_LLM_MODELS.map((model) => (
                          <div
                            key={model}
                            className="flex items-center space-x-3 p-3 rounded-lg border border-blue-200 dark:border-blue-800 bg-blue-50/50 dark:bg-blue-900/10 hover:bg-blue-50 dark:hover:bg-blue-900/20 transition-colors"
                          >
                            <RadioGroupItem value={model} id={model.toLowerCase().replace(/\s+/g, '-')} />
                            <Label
                              htmlFor={model.toLowerCase().replace(/\s+/g, '-')}
                              className="flex-1 cursor-pointer text-sm font-medium text-gray-700 dark:text-gray-300"
                            >
                              {model}
                            </Label>
                          </div>
                        ))}
                      </RadioGroup>
                    </div>
                  )}
                </div>
              </RadioGroup>
            </div>

            {/* Save Button */}
            <div className="flex justify-end gap-3 pt-4 border-t border-gray-200 dark:border-slate-800">
              <Button
                variant="outline"
                onClick={() => setIsSettingsOpen(false)}
                disabled={isSaving}
                className="bg-white dark:bg-slate-800 hover:bg-gray-100 dark:hover:bg-slate-700"
              >
                Cancel
              </Button>
              <Button
                onClick={handleSaveSettings}
                disabled={isSaving}
                className="bg-gradient-to-r from-blue-500 to-blue-600 hover:from-blue-600 hover:to-blue-700 text-white disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isSaving ? (
                  <div className="flex items-center gap-2">
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                    Saving...
                  </div>
                ) : (
                  'Save Changes'
                )}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </header>
  )
}

function ReviewConfigurationCard({
  gerritUrl,
  setGerritUrl,
  onTriggerSuccess,
}: {
  gerritUrl: string
  setGerritUrl: (value: string) => void
  onTriggerSuccess?: () => void
}) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const { toast } = useToast()
  const { checkAuth, login, account } = useAuth();

  const handleSubmit = useCallback(async () => {
    if (!gerritUrl) {
      toast({
        title: "URL Required",
        description: "Please enter a valid Gerrit URL",
        duration: 3000,
      })
      return
    }

    if (!isValidGerritUrl(gerritUrl)) {
      toast({
        title: "Invalid URL Format",
        description: `Please enter a valid Company Gerrit URL format: ${gerritUrl}`,
        duration: 3000,
      })
      return
    }

    setIsSubmitting(true)
    try {
      console.log('Submitting review for:', { gerritUrl })
      // 从 Gerrit URL 中提取 project 和 changeNum
      // 支持两种常见形式：
      // 1) https://gerrit.company.example.com/gerrit/c/<project>/+/<changeNum>
      // 2) https://gerrit.company.example.com/gerrit/c/<project>/+/<changeNum>/<patchset>
      // 可选尾随斜杠
      const gerritUrlPattern = /^https:\/\/gerrit\.company\.example\.com\/gerrit\/c\/(.+?)\/\+\/(\d+)(?:\/(\d+))?\/?$/;
      const match = gerritUrl.match(gerritUrlPattern);

      if (!match) {
        toast({
          title: "Invalid URL Format",
          description: "Unable to extract project and change number from URL",
          duration: 3000,
        });
        return;
      }

      if (!await checkAuth()) {
        return login();
      }

      const project = match[1];
      const changeNum = match[2];
      const patchset = match[3] || null;
      const email = account?.email;

      console.log(`Extracted project: ${project} | changeNum: ${changeNum} | patchset: ${patchset} | email: ${email}`);

      // 调用后端 API
      const response = await fetch('/api/manual-review', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          project,
          changeNum,
          patchset,
          email
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to trigger review');
      }

      const result = await response.json();
      console.log('Review triggered successfully:', result);

      // 成功提示
      toast({
        title: "Review Triggered Successfully",
        description: "Code review process has been initiated",
        duration: 3000,
      })

      // 触发快速刷新
      onTriggerSuccess?.()
    } catch (error) {
      console.error('Submission failed:', error)
      toast({
        title: "Submission Failed",
        description: (error as Error).message,
        duration: 3000,
      })
    } finally {
      setIsSubmitting(false)
    }
  }, [gerritUrl, toast, onTriggerSuccess])

  const isValidGerritUrl = (url: string): boolean => {
    // 验证支持可选 patchset 的 URL
    const gerritUrlPattern = /^https:\/\/gerrit\.company\.example\.com\/gerrit\/c\/(.+?)\/\+\/(\d+)(?:\/(\d+))?\/?$/;
    return gerritUrlPattern.test(url);
  };

  return (
    <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm dark:bg-slate-900/80 w-full lg:w-2/5 flex flex-col h-[420px] hover:shadow-2xl transition-all duration-300">
      <CardHeader className="pb-4 space-y-2">
        <div className="flex items-center gap-3">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-blue-100 to-blue-200 dark:from-blue-900/30 dark:to-blue-800/30 shadow-sm">
            <GitBranch className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="flex-1">
            <CardTitle className="text-xl font-bold tracking-tight">Review Configuration</CardTitle>
            <CardDescription className="text-base font-medium mt-1">
              Enter Gerrit URL to initiate code review process
            </CardDescription>
          </div>
        </div>
        <Separator className="bg-gradient-to-r from-transparent via-gray-200 dark:via-slate-700 to-transparent" />
      </CardHeader>
      <CardContent className="space-y-6 flex-1 flex flex-col">
        <div className="space-y-3">
          <Label htmlFor="gerritUrl" className="text-sm font-semibold text-gray-700 dark:text-gray-300">
            Gerrit URL
          </Label>
          <input
            id="gerritUrl"
            type="url"
            placeholder="e.g: https://gerrit.example.com/c/project/+/123456"
            value={gerritUrl}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
              const value = e.target.value;
              setGerritUrl(value);
            }}
            className="w-full h-12 px-3 bg-white/90 dark:bg-slate-800/90 border border-gray-200 dark:border-slate-700 rounded-lg hover:bg-white dark:hover:bg-slate-800 transition-colors duration-200 shadow-sm text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
          />
        </div>

        <div className="flex-1"></div>

        <button
          className="w-full h-14 text-base font-semibold cursor-pointer bg-gradient-to-r from-blue-500 to-blue-600 hover:bg-gradient-to-r hover:from-blue-600 hover:to-blue-700 hover:scale-[1.02] hover:shadow-xl text-white shadow-lg transition-all duration-200 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:scale-100 disabled:hover:shadow-lg border-0 rounded-md flex items-center justify-center"
          onClick={handleSubmit}
          disabled={isSubmitting || !gerritUrl}
        >
          {isSubmitting ? (
            <div className="flex items-center gap-2">
              <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
              Processing...
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Play className="w-5 h-5" />
              Trigger Code Review
            </div>
          )}
        </button>
      </CardContent>
    </Card>
  )
}

function HistoryTable({ data }: { data: HistoryRecord[] }) {
  if (!data || data.length === 0) {
    return (
      <EmptyState
        icon={<History className="w-8 h-8 text-gray-400 dark:text-gray-500" />}
        title="No History Records"
        description="No code reviews have been triggered yet"
        className="py-8"
      />
    )
  }

  return (
    <div className="rounded-xl border border-gray-200 dark:border-slate-700 bg-white/90 dark:bg-slate-800/90 overflow-hidden shadow-sm flex flex-col">
      {/* Fixed Header */}
      <Table className="table-fixed w-full">
        <TableHeader>
          <TableRow className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-slate-800/50 dark:to-slate-700/50 border-b border-gray-200 dark:border-slate-700">
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[70px]">Project</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[80px]">Change #</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[90px]">Commit ID</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[120px]">Author Name</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[80px]">Status</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[100px]">Review Link</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[80px]">Created</TableHead>
            <TableHead className="font-bold text-gray-700 dark:text-gray-300 w-[80px]">Updated</TableHead>
          </TableRow>
        </TableHeader>
      </Table>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto max-h-[240px]">
        <Table className="table-fixed w-full">
          <TableBody>
            {data.map((record) => (
              <TableRow
                key={record.requestId}
                className="hover:bg-gradient-to-r hover:from-gray-50/50 hover:to-gray-100/50 dark:hover:from-slate-800/30 dark:hover:to-slate-700/30 transition-all duration-200 border-b border-gray-100 dark:border-slate-800"
              >
                <TableCell className="font-normal text-gray-800 dark:text-gray-200 w-[70px]">
                  <div className="truncate" title={record.project}>
                    {formatProjectName(record.project)}
                  </div>
                </TableCell>
                <TableCell className="font-medium text-gray-700 dark:text-gray-300 w-[80px]">{record.changeNum}</TableCell>
                <TableCell className="w-[90px]">
                  <code className="px-2 py-1 bg-gradient-to-r from-gray-100 to-gray-200 dark:from-slate-700 dark:to-slate-600 rounded-md text-xs font-mono text-gray-700 dark:text-gray-300 shadow-sm">
                    {formatCommitId(record.commit)}
                  </code>
                </TableCell>
                <TableCell className="font-normal text-gray-700 dark:text-gray-300 w-[120px]">
                  <div className="truncate" title={record.name}>
                    {record.name}
                  </div>
                </TableCell>
                <TableCell className="w-[80px]">
                  <Badge className={`${getStatusVariant(record.status)} font-medium px-3 py-1 shadow-sm`}>
                    {record.status === 'success' ? 'Success' :
                      record.status === 'failed' ? 'Failed' :
                        record.status === 'ongoing' ? 'Ongoing' :
                          record.status === 'pending' ? 'Pending' : 'Queued'}
                  </Badge>
                </TableCell>
                <TableCell className="w-[100px]">
                  {record.status === 'failed' ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-red-100 dark:bg-red-900/20 text-red-600 dark:text-red-400 rounded-md text-xs font-medium cursor-not-allowed opacity-60">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 15.5c-.77.833.192 2.5 1.732 2.5z" />
                      </svg>
                      Failed
                    </div>
                  ) : record.status === 'queued' ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-amber-100 dark:bg-amber-900/20 text-amber-600 dark:text-amber-400 rounded-md text-xs font-medium cursor-not-allowed opacity-60">
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Queued
                    </div>
                  ) : record.status === 'ongoing' ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-gray-100 dark:bg-gray-800 text-gray-500 dark:text-gray-400 rounded-md text-xs font-medium cursor-not-allowed opacity-60">
                      <svg className="w-3 h-3 animate-spin" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                      Processing
                    </div>
                  ) : record.status === 'pending' ? (
                    <div className="inline-flex items-center gap-1 px-2 py-1 bg-orange-100 dark:bg-orange-900/20 text-orange-600 dark:text-orange-400 rounded-md text-xs font-medium cursor-not-allowed opacity-60">
                      <svg className="w-3 h-3 animate-pulse" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                      Pending
                    </div>
                  ) : (
                    <a
                      href={generateReviewLink(record.project, record.commit)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 bg-blue-100 hover:bg-blue-200 dark:bg-blue-900/20 dark:hover:bg-blue-800/30 text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 rounded-md text-xs font-medium transition-colors duration-200"
                    >
                      <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14" />
                      </svg>
                      View
                    </a>
                  )}
                </TableCell>
                <TableCell className="text-sm text-gray-600 dark:text-gray-400 font-medium w-[80px]">
                  {new Date(record.createdAt).toLocaleString()}
                </TableCell>
                <TableCell className="text-sm text-gray-600 dark:text-gray-400 font-medium w-[80px]">
                  {new Date(record.updatedAt).toLocaleString()}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}

function TriggerHistoryCard({
  isExpanded,
  setIsExpanded,
  historyData,
  connectionStatus,
  onReconnect,
}: {
  isExpanded: boolean
  setIsExpanded: (value: boolean) => void
  historyData: HistoryRecord[]
  connectionStatus: 'connecting' | 'connected' | 'disconnected'
  onReconnect?: () => void
}) {
  return (
    <Card className="shadow-xl border-0 bg-white/80 backdrop-blur-sm dark:bg-slate-900/80 w-full lg:w-3/5 flex flex-col h-[420px] hover:shadow-2xl transition-all duration-300">
      <CardHeader className="pb-4 space-y-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-100 to-emerald-200 dark:from-emerald-900/30 dark:to-emerald-800/30 shadow-sm">
              <History className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="flex-1">
              <CardTitle className="text-xl font-bold tracking-tight">Trigger History</CardTitle>
              <CardDescription className="text-base font-medium mt-1 flex items-center gap-2">
                Latest 25 code review triggers
                <div className="flex items-center gap-1">
                  <div className={`w-2 h-2 rounded-full ${connectionStatus === 'connected' ? 'bg-green-500' :
                    connectionStatus === 'connecting' ? 'bg-yellow-500 animate-pulse' :
                      'bg-red-500'
                    }`}></div>
                  <span className="text-xs text-gray-500">
                    {connectionStatus === 'connected' ? 'Live' :
                      connectionStatus === 'connecting' ? 'Connecting...' :
                        'Offline'}
                  </span>
                  {connectionStatus !== 'connected' && onReconnect && (
                    <button
                      onClick={onReconnect}
                      className="ml-2 px-2 py-1 text-xs bg-blue-500 text-white rounded hover:bg-blue-600 transition-colors"
                    >
                      Reconnect
                    </button>
                  )}
                </div>
              </CardDescription>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setIsExpanded(!isExpanded)}
            className="gap-2 hover:bg-emerald-50 dark:hover:bg-emerald-900/20 text-emerald-600 dark:text-emerald-400 transition-all duration-200"
          >
            {isExpanded ? (
              <>
                <ChevronUp className="w-4 h-4" />
                Collapse
              </>
            ) : (
              <>
                <ChevronDown className="w-4 h-4" />
                Expand
              </>
            )}
          </Button>
        </div>
        <Separator className="bg-gradient-to-r from-transparent via-gray-200 dark:via-slate-700 to-transparent" />
      </CardHeader>
      {isExpanded ? (
        <CardContent className="pt-0 flex-1 flex flex-col">
          <HistoryTable data={historyData} />
        </CardContent>
      ) : (
        <CardContent className="pt-0 pb-4 flex-1">
          <div className="flex items-center justify-center py-8 text-gray-500 dark:text-gray-400">
            <div className="text-center space-y-3">
              <div className="flex items-center gap-3 text-sm justify-center">
                <Badge variant="secondary" className="text-xs font-semibold px-3 py-1 bg-blue-100 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400">
                  {historyData.length} records
                </Badge>
                <span className="text-gray-400">•</span>
                <span className="text-xs font-medium">
                  Last: {historyData.length > 0 ? new Date(historyData[0].updatedAt).toLocaleDateString() : 'N/A'}
                </span>
              </div>
              <p className="text-xs text-gray-400 dark:text-gray-500 font-medium">
                Click expand to view detailed records
              </p>
            </div>
          </div>
        </CardContent>
      )}
    </Card>
  )
}

function AppFooter() {
  return (
    <footer className="border-t bg-white/60 backdrop-blur-sm dark:bg-slate-950/60 dark:border-slate-800 mt-4">
      <div className="container mx-auto px-4 sm:px-6 lg:px-8 py-6">
        <div className="text-center space-y-4">
          <Separator className="bg-gradient-to-r from-transparent via-blue-200 dark:via-blue-800 to-transparent" />
          <div className="flex items-center justify-center gap-2 text-blue-600 dark:text-blue-400">
            <Code2 className="w-5 h-5" />
            <span className="font-semibold">AI-Driven + Human-Verified Code Excellence</span>
          </div>
          <p className="text-sm text-gray-600 dark:text-gray-400 font-medium max-w mx-auto leading-relaxed">
            Ensure gerrit URL is properly configured. Contact system administrator if needed.
          </p>
          <div className="text-xs text-gray-500 dark:text-gray-500 font-medium">
            © 2025 Company Technologies. All rights reserved.
          </div>
        </div>
      </div>
    </footer>
  )
}

export default function CodeReviewSystem() {
  const [gerritUrl, setGerritUrl] = useState("")
  const [isHistoryExpanded, setIsHistoryExpanded] = useState(true)
  const [historyData, setHistoryData] = useState<HistoryRecord[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [connectionStatus, setConnectionStatus] = useState<'connecting' | 'connected' | 'disconnected'>('disconnected')
  const [shouldReAuthenticate, setShouldReAuthenticate] = useState(false)
  const { toast } = useToast()
  const { logout, login, setAuthState } = useAuth()

  // 处理自动重新认证
  useEffect(() => {
    if (shouldReAuthenticate) {
      const reAuthenticate = async () => {
        try {
          console.log('Auto re-authenticating...')
          await logout()
          await login()
        } catch (error) {
          console.error('Auto re-authentication failed:', error)
        } finally {
          setShouldReAuthenticate(false)
        }
      }
      reAuthenticate()
    }
  }, [shouldReAuthenticate])

  // 存储当前的 EventSource 实例
  const eventSourceRef = useRef<EventSource | null>(null)

  // 获取历史数据
  const fetchHistoryData = useCallback(async () => {
    try {
      setIsLoading(true)
      const response = await fetch('/api/manual-review/status')

      if (!response.ok) {
        throw new Error('Failed to fetch history data')
      }

      const result = await response.json()
      if (result.success && result.requests) {
        setHistoryData(result.requests)
      }
    } catch (error) {
      console.error('Failed to fetch history data:', error)
      toast({
        title: "Failed to load history",
        description: "Unable to fetch review history data",
        duration: 3000,
      })
    } finally {
      setIsLoading(false)
    }
  }, [toast])

  // 建立SSE连接
  const connectSSE = useCallback(() => {
    console.log('Starting SSE connection...')

    // 先关闭现有连接
    if (eventSourceRef.current) {
      console.log('Closing existing SSE connection...')
      eventSourceRef.current.close()
      eventSourceRef.current = null
    }

    setConnectionStatus('connecting')

    const eventSource = new EventSource('/api/review-updates')
    eventSourceRef.current = eventSource

    eventSource.onopen = () => {
      console.log('SSE connection established')
      // 注意：不在这里设置 connected 状态，等待服务器的 connected 消息
    }

    eventSource.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data)

        switch (data.type) {
          case 'connected':
            console.log('SSE welcome message:', data.message)
            setConnectionStatus('connected')
            break

          case 'heartbeat':
            // 心跳包，保持连接活跃
            break

          case 'status_update':
          case 'new_request':
          case 'request_completed':
            // 状态更新，刷新历史数据
            console.log('Received status update:', data)
            // 直接调用，不依赖外部函数
            setHistoryData([])
            setIsLoading(true)
            fetch('/api/manual-review/status')
              .then(res => res.json())
              .then(data => {
                // 正确处理响应数据结构
                if (data.success && data.requests) {
                  setHistoryData(data.requests)
                } else {
                  setHistoryData([])
                }
                setIsLoading(false)
                return data
              })
              .catch(err => {
                console.error('Failed to fetch history data:', err)
                setHistoryData([])
                setIsLoading(false)
              })

            // 显示状态更新通知 - 直接调用而不依赖外部toast
            // 这里我们暂时移除toast调用以避免依赖问题
            break

          default:
            console.log('Unknown SSE message type:', data.type)
        }
      } catch (error) {
        console.error('Failed to parse SSE message:', error)
      }
    }

    eventSource.onerror = (error) => {
      console.error('SSE connection error:', error)
      setConnectionStatus('disconnected')
      eventSource.close()
      eventSourceRef.current = null
    }

    // 清理函数
    return () => {
      console.log('Cleaning up SSE connection')
      if (eventSourceRef.current) {
        eventSourceRef.current.close()
        eventSourceRef.current = null
      }
      setConnectionStatus('disconnected')
    }
  }, [])

  // Reconnect 函数
  const handleReconnect = useCallback(() => {
    console.log('Manual reconnect triggered...')
    // 重新连接SSE
    connectSSE()
    // 同时刷新表格数据
    setIsLoading(true)
    fetch('/api/manual-review/status')
      .then(res => res.json())
      .then(data => {
        // 正确处理响应数据结构
        if (data.success && data.requests) {
          setHistoryData(data.requests)
        } else {
          setHistoryData([])
        }
        setIsLoading(false)
        return data
      })
      .catch(err => {
        console.error('Failed to fetch history data during reconnect:', err)
        setHistoryData([])
        setIsLoading(false)
      })
  }, [connectSSE])

  // 触发成功后的处理（移除快速刷新逻辑）
  const onTriggerSuccess = useCallback(() => {
    // 立即获取一次数据
    setIsLoading(true)
    fetch('/api/manual-review/status')
      .then(res => res.json())
      .then(data => {
        // 正确处理响应数据结构
        if (data.success && data.requests) {
          setHistoryData(data.requests)
        } else {
          setHistoryData([])
        }
        setIsLoading(false)
        return data
      })
      .catch(err => {
        console.error('Failed to fetch history data:', err)
        setHistoryData([])
        setIsLoading(false)
      })
    // SSE会自动推送后续更新，不需要改变刷新间隔
  }, [])

  // 初始化：获取历史数据并建立SSE连接
  useEffect(() => {
    console.log('Component mounted, initializing...')

    // 检查URL参数中的认证数据和错误信息
    const urlParams = new URLSearchParams(window.location.search)
    const authParam = urlParams.get('auth')
    const errorParam = urlParams.get('error')
    console.log('Current URL:', window.location.href)
    console.log('Auth param present:', !!authParam)
    console.log('Error param present:', !!errorParam)

    if (authParam) {
      try {
        console.log('Found auth param in URL, parsing...');
        const authData = JSON.parse(atob(authParam))
        console.log('Parsed auth data:', authData)
        setAuthState({
          ...authData,
          expiresOn: authData.expiresOn ? new Date(authData.expiresOn) : null,
          lastLoginTime: authData.lastLoginTime ? new Date(authData.lastLoginTime) : null,
        })
        // 清理URL
        window.history.replaceState({}, document.title, window.location.pathname)
        console.log('URL cleaned')
      } catch (error) {
        console.error('Failed to parse auth data from URL:', error)
      }
    }

    if (errorParam) {
      console.log('Found error param in URL:', errorParam)
      let errorMessage

      switch (errorParam) {
        case 'auth_url_failed':
          errorMessage = 'Failed to obtain authentication URL. Please try logging in again.';
          break;
        case 'auth_failed':
          errorMessage = 'Authentication failed. Please try logging in again.';
          break;
        case 'token_exchange_failed':
          errorMessage = 'Failed to exchange authentication token. Please try again.';
          break;
        case 'refresh_token_expired':
          errorMessage = 'Refresh token has expired. Please re-authenticate by logging in again.';
          break;
        case 'access_token_invalid':
          errorMessage = 'Access token is invalid or expired. A refresh attempt was made, but failed. Please re-authenticate.';
          break;
        case 'obo_access_token_invalid':
          errorMessage = 'OBO (On-Behalf-Of) access token is invalid or expired. Please re-authenticate.';
          break;
        case 'interaction_required':
          errorMessage = 'Token refresh requires interactive authentication (e.g., MFA). Please re-authenticate.';
          break;
        case 'obo_interaction_required':
          errorMessage = 'OBO flow requires additional interactive authentication. Please re-authenticate.';
          break;
        case 'no_user':
          errorMessage = 'User session not found. Please log in.';
          break;
        case 'user_not_authenticated':
          errorMessage = 'User is not authenticated. Please log in.';
          break;
        case 'no_account':
          errorMessage = 'Account not found in cache. Please log in again.';
          break;
        case 'token_acquisition_failed':
          errorMessage = 'General token acquisition failed. Please re-authenticate.';
          break;
        case 'obo_token_acquisition_failed':
          errorMessage = 'OBO token acquisition failed. Please re-authenticate.';
          break;
        case 'db_update_failed':
          errorMessage = 'Failed to update user information in database. Please try again later.';
          break;
        default:
          errorMessage = `An unknown authentication error occurred: ${errorParam}`;
      }


      // 触发自动重新认证
      setShouldReAuthenticate(true)

      // 清理URL中的错误参数
      window.history.replaceState({}, document.title, window.location.pathname)
      console.log('Error URL cleaned')
    }

    fetchHistoryData()

    // 只在组件挂载时连接一次
    const cleanup = connectSSE()

    return cleanup
  }, []) // 移除updateAuthState依赖，避免不必要的重新运行

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-blue-50/40 to-emerald-50/60 dark:from-slate-950 dark:via-blue-900/20 dark:to-emerald-950/40">
      <AppHeader />

      <main className="container mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        {/* Hero Section */}
        <div className="text-center space-y-6 py-4">
          {/* <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-blue-100 dark:bg-blue-900/20 text-blue-700 dark:text-blue-300 text-sm font-semibold">
            <Code2 className="w-4 h-4" />
            Professional Code Review Platform
          </div> */}
          <h1 className="text-4xl md:text-5xl font-bold text-gray-900 dark:text-white tracking-tight">
            Hybrid Code Review Platform
          </h1>
          <p className="text-xl text-gray-600 dark:text-gray-300 max-w-2xl mx-auto font-medium leading-relaxed">
            Professional, accurate, and intelligent code quality inspection to improve development efficiency and ensure code quality
          </p>
        </div>

        {/* Main Content Cards */}
        <div className="flex flex-col lg:flex-row gap-8 items-stretch">
          <ReviewConfigurationCard
            gerritUrl={gerritUrl}
            setGerritUrl={setGerritUrl}
            onTriggerSuccess={onTriggerSuccess}
          />

          <TriggerHistoryCard
            isExpanded={isHistoryExpanded}
            setIsExpanded={setIsHistoryExpanded}
            historyData={historyData}
            connectionStatus={connectionStatus}
            onReconnect={handleReconnect}
          />
        </div>

        {/* Feature Highlights */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-8">
          <div className="text-center p-6 rounded-xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm shadow-lg hover:shadow-xl transition-all duration-300">
            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-gradient-to-br from-green-100 to-emerald-100 dark:from-green-900/30 dark:to-emerald-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-green-600 dark:text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white mb-2">Automated Inspection</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">Intelligent detection of code quality issues with automatic review report generation</p>
          </div>

          <div className="text-center p-6 rounded-xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm shadow-lg hover:shadow-xl transition-all duration-300">
            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-gradient-to-br from-blue-100 to-sky-100 dark:from-blue-900/30 dark:to-sky-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-blue-600 dark:text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 7a2 2 0 0 1 2 2m4 0a6 6 0 0 1-7.743 5.743L11 17H9v2H7v2H4a1 1 0 0 1-1-1v-2.586a1 1 0 0 1 .293-.707l5.964-5.964A6 6 0 1 1 21 9z" />
              </svg>
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white mb-2">Manual Trigger</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">Manually trigger code reviews anytime using your own CompanyGPT account credentials</p>
          </div>

          <div className="text-center p-6 rounded-xl bg-white/60 dark:bg-slate-900/60 backdrop-blur-sm shadow-lg hover:shadow-xl transition-all duration-300">
            <div className="w-12 h-12 mx-auto mb-4 rounded-full bg-gradient-to-br from-purple-100 to-violet-100 dark:from-purple-900/30 dark:to-violet-900/30 flex items-center justify-center">
              <svg className="w-6 h-6 text-purple-600 dark:text-purple-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 00-2-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
              </svg>
            </div>
            <h3 className="font-bold text-gray-900 dark:text-white mb-2">Detailed Analysis</h3>
            <p className="text-sm text-gray-600 dark:text-gray-400">In-depth code structure analysis with improvement suggestions</p>
          </div>
        </div>
      </main>

      <AppFooter />
    </div>
  )
}
