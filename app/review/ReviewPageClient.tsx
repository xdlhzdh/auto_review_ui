'use client'

import React, { useEffect, useRef, useState, useCallback, useMemo } from 'react'
import { useSearchParams } from 'next/navigation'
import { UIVerseDialog, UIVerseButton } from '@/components/UIVerseDialog'
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import * as Diff2Html from 'diff2html'
import 'diff2html/bundles/css/diff2html.min.css'
import parse from 'html-react-parser'
import { ReviewHeader } from '@/components/ReviewHeader'
import { useToast } from "@/hooks/use-toast";
import { capitalizeFirstLetter } from '@/lib/utils'
import { getUUID } from '@/lib/getUUID';
import { ErrorPage, getErrorProps } from '@/components/ErrorPage';
import { LoadingSpinner, SimpleLoadingSpinner } from '@/components/LoadingSpinner';


interface GPTComments {
  filePath: string;
  functionName: string; // not used
  functionLocation: string;
  reviewComments: string;
}

interface ReviewButton {
  id: string;
  buttonContainer: HTMLElement;
  reviewComments: string;
  filePath: string;
  functionLocation: string;
  feedback: string | null;
  additionalComment: string | null;
}

interface VaildComments {
  repoName: string;
  commitId: string;
  totalCommentsNum: number;
  validCommentsNum: number;
}

interface ReviewComments {
  repoName: string;
  commitId: string;
  gptComments: GPTComments;
}

interface ReviewFeedback {
  filePath: string;
  functionLocation: string;
  functionName: string;
  reviewComments: string;
  feedback: string | null;
  additionalComment: string | null;
  feedbackDate: Date | null;
}

const ReviewTriggerInjector: React.FC<{
  container: HTMLElement | null;
  onClick: () => void;
  feedback: string | null;
  id: string;
  isDialogOpen?: boolean; // 新增prop来判断对话框是否打开
}> = ({ container, onClick, feedback, id, isDialogOpen = false }) => {

  useEffect(() => {
    if (!container) return;

    // 只在对话框未打开时保存和恢复滚动位置
    const currentScrollPosition = !isDialogOpen ? window.scrollY : null;

    const buttonIdAttribute = 'data-review-trigger-id';
    let button = container.querySelector(`button[${buttonIdAttribute}="${id}"]`) as HTMLButtonElement | null;

    // 如果按钮不存在，创建新按钮
    if (!button) {
      // Only remove old buttons that don't match the current id
      const oldButtons = container.querySelectorAll('.hunk-comment-button');
      oldButtons.forEach(oldBtn => {
        if (oldBtn.getAttribute(buttonIdAttribute) !== id) {
          container.removeChild(oldBtn);
        }
      });

      button = document.createElement('button');
      button.textContent = 'Review';
      button.setAttribute(buttonIdAttribute, id);

      // 更安全的方式：只清除文本节点和非按钮元素，保留原有的行号等重要内容
      const childNodes = Array.from(container.childNodes);
      childNodes.forEach(child => {
        if (child.nodeType === Node.TEXT_NODE ||
          (child.nodeType === Node.ELEMENT_NODE &&
            !(child as Element).classList.contains('hunk-comment-button'))) {
          // 保存原始文本内容作为备份
          if (child.nodeType === Node.TEXT_NODE && child.textContent?.trim()) {
            container.setAttribute('data-original-text', child.textContent);
          }
          container.removeChild(child);
        }
      });

      container.appendChild(button);
    }

    // 总是更新点击事件，确保使用最新的 onClick 函数
    button.onclick = onClick;

    // 只更新样式，不重新设置 onclick（避免触发重新渲染）
    const newClassName = `hunk-comment-button relative mx-0 my-0 px-1 py-0 text-white rounded-md ${feedback ? 'bg-slate-400' : 'bg-green-500'}`;

    // 只有在样式真正改变时才更新，避免不必要的DOM操作
    if (button.className !== newClassName) {
      button.className = newClassName;
    }

    // 只在对话框未打开且有保存的位置时恢复滚动位置
    if (!isDialogOpen && currentScrollPosition !== null) {
      requestAnimationFrame(() => {
        window.scrollTo({ top: currentScrollPosition, behavior: 'instant' });
      });
    }

  }); // 完全移除依赖数组，让useEffect每次都执行

  return null; // This component does not render any JSX itself
};

export default function ReviewPageClient() {
  const searchParams = useSearchParams()
  const repo = searchParams.get('repo')
  const commit = searchParams.get('commit')
  const { toast } = useToast()

  if (!repo || !commit) {
    return <ErrorPage errorCode={404} errorMessage="Missing repository or commit parameter" />
  }

  const [diffHtml, setDiffHtml] = useState<React.ReactNode>(null)
  const [reviewComments, setReviewComments] = useState<GPTComments[]>([])
  const [reviewReport, setReviewReport] = useState<string | undefined>(undefined)
  const [validComments, setValidComments] = useState(0)
  const [reviewFeedback, setReviewFeedback] = useState<ReviewFeedback[]>([])
  const [resolvedComments, setResolvedComments] = useState(0)
  const [buttons, setButtons] = useState<ReviewButton[]>([])
  const [currentButtonId, setCurrentButtonId] = useState<string>('')
  const [activeDialogId, setActiveDialogId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false)
  // 管理对话框表单状态
  const [dialogFormStates, setDialogFormStates] = useState<{ [buttonId: string]: { feedback: string; additionalComment: string } }>({})
  const containerRef = useRef<HTMLDivElement>(null)
  const initialValidCommentsRef = useRef<number | null>(null) // 缓存初次计算的有效评论数
  const savedScrollPositionRef = useRef<number>(0) // 保存对话框打开前的滚动位置
  const isProcessingRef = useRef<boolean>(false) // 防止重复执行按钮处理

  // 加载状态管理
  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [loadingStage, setLoadingStage] = useState<'fetch' | 'diff' | 'processing' | 'complete'>('fetch')
  const [loadingProgress, setLoadingProgress] = useState<number>(0)
  const progressIntervalRef = useRef<NodeJS.Timeout | null>(null)
  const currentProgressRef = useRef<number>(0) // 用ref追踪实际进度值，避免状态异步问题

  // 平滑进度更新函数
  const smoothUpdateProgress = (targetProgress: number, duration: number = 800) => {
    return new Promise<void>((resolve) => {
      const startProgress = currentProgressRef.current // 使用ref值而不是状态值
      const progressDiff = targetProgress - startProgress
      const startTime = Date.now()

      // 如果目标进度小于等于当前进度，直接完成
      if (targetProgress <= startProgress) {
        resolve()
        return
      }

      // 清除之前的定时器
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
      }

      progressIntervalRef.current = setInterval(() => {
        const elapsed = Date.now() - startTime
        const progressRatio = Math.min(elapsed / duration, 1)

        // 使用easeOut缓动函数让进度更平滑
        const easeOut = 1 - Math.pow(1 - progressRatio, 3)
        const currentProgress = startProgress + (progressDiff * easeOut)

        // 同时更新ref和状态
        currentProgressRef.current = currentProgress
        setLoadingProgress(currentProgress)

        if (progressRatio >= 1) {
          if (progressIntervalRef.current) {
            clearInterval(progressIntervalRef.current)
            progressIntervalRef.current = null
          }
          // 确保最终值正确
          currentProgressRef.current = targetProgress
          setLoadingProgress(targetProgress)
          resolve()
        }
      }, 16) // 60fps更新
    })
  }

  // 初始化进度ref
  useEffect(() => {
    currentProgressRef.current = 0
  }, [])

  useEffect(() => {
    const abortController = new AbortController()

    const loadDiffFile = async () => {
      // 开始加载
      setIsLoading(true)
      setLoadingStage('fetch')
      await smoothUpdateProgress(15, 300) // 初始进度

      let response;
      try {
        // 模拟网络请求进度
        await smoothUpdateProgress(35, 600)
        response = await fetch(`/api/diff-info?repo=${repo}&commit=${commit}`, {
          signal: abortController.signal
        })
        setLoadingStage('diff')
        await smoothUpdateProgress(50, 400)
      } catch (error) {
        // 检查是否是用户取消或网络中断导致的错误
        if (error instanceof Error && (
          error.name === 'AbortError' ||
          error.message.includes('NetworkError') ||
          error.message.includes('fetch')
        )) {
          console.log('Request was cancelled or interrupted:', error.message)
          return
        }
        console.error('Error fetching diff-info:', error)
        setDiffHtml(ErrorPage({ errorCode: 500, errorMessage: 'Internal Server Error' }))
        setIsLoading(false)
        setLoadingStage('complete')
        await smoothUpdateProgress(100, 200)
        return
      }
      if (!response.ok) {
        let error = await getErrorProps(response);
        console.error(`Error fetching diff-info: ${error}`);
        setDiffHtml(ErrorPage(error))
        setIsLoading(false)
        setLoadingStage('complete')
        await smoothUpdateProgress(100, 200)
        return
      }

      await smoothUpdateProgress(65, 500)
      const responseData = await response.json()
      setLoadingStage('processing')
      await smoothUpdateProgress(80, 500)

      // 存储原始的 HTML 字符串，用于在原始报告页面中显示 - 提前设置, 以便 "Full Review Report" 按钮提前渲染
      setReviewReport(responseData.reviewReport)

      const diffJson = Diff2Html.parse(responseData.diff)
      const diffHtml = Diff2Html.html(diffJson, {
        drawFileList: true, // 顶部文件列表
        outputFormat: 'side-by-side', // 侧边对比模式
        matching: 'lines', // 高亮匹配行
        diffStyle: 'word', // 单词级高亮
        renderNothingWhenEmpty: true // 空文件不显示
      })

      // 使用 parse 解析 diffHtml，因为它是正确格式化的 HTML 片段
      const reactElements = parse(diffHtml)
      setDiffHtml(reactElements)
      await smoothUpdateProgress(90, 300)

      if (Array.isArray(responseData.reviewCommentsJson)) {
        setReviewComments([...responseData.reviewCommentsJson])
        console.log('comments: ', responseData.reviewCommentsJson)
        await smoothUpdateProgress(92, 300)
      } else {
        console.error('Invalid data format: reviewCommentsJson is not an array')
        setDiffHtml(ErrorPage({ errorCode: 400, errorMessage: 'Invalid data format' }))
        setIsLoading(false)
        setLoadingStage('complete')
        await smoothUpdateProgress(100, 200)
        return
      }
      if (Array.isArray(responseData.reviewFeedback)) {
        console.log('reviewFeedback: ', responseData.reviewFeedback)
        setReviewFeedback(responseData.reviewFeedback)
        // 立即更新resolvedComments计数
        const initialResolvedCount = responseData.reviewFeedback.filter((f: ReviewFeedback) => !!f.feedback).length
        console.log('Initial resolvedComments count:', initialResolvedCount)
        setResolvedComments(initialResolvedCount)
        await smoothUpdateProgress(97, 200)
      } else {
        console.error('Invalid data format: reviewFeedback is not an array')
        setDiffHtml(ErrorPage({ errorCode: 400, errorMessage: 'Invalid data format' }))
        setIsLoading(false)
        setLoadingStage('complete')
        await smoothUpdateProgress(100, 200)
        return
      }

      // 完成加载，最终阶段
      setLoadingStage('complete')
      await smoothUpdateProgress(100, 400)

      // 短暂延迟后隐藏loading界面
      setTimeout(() => {
        setIsLoading(false)
      }, 200)
    }

    loadDiffFile()

    // 清理函数
    return () => {
      abortController.abort()
      if (progressIntervalRef.current) {
        clearInterval(progressIntervalRef.current)
      }
    }
  }, [repo, commit]) // 依赖于基本参数

  const parseDiffLine = (diffLine: string): [number, number] => {
    const regex = /@@ -\d+(?:,\d+)? \+(\d+)(?:,(\d+))? @@/
    const match = diffLine.match(regex)

    if (!match) {
      throw new Error('Invalid diff line format')
    }

    const newStartLine = parseInt(match[1], 10)
    const newLineCount = match[2] ? parseInt(match[2], 10) : 1
    const newEndLine = newStartLine + newLineCount - 1

    return [newStartLine, newEndLine]
  }

  const updateValidCommentsNum = async ({ repoName, commitId, totalCommentsNum, validCommentsNum }: VaildComments) => {
    // 只更新validComments，不要干扰resolvedComments的计算
    setValidComments(validCommentsNum)
    console.log('totalCommentsNum: ', totalCommentsNum)
    console.log('validCommentsNum: ', validCommentsNum)

    // 移除这里的resolvedComments更新，因为会导致状态覆盖
    // resolvedComments的更新应该只由reviewFeedback状态变化触发

    const data = { repoName, commitId, totalCommentsNum, validCommentsNum }
    let response;
    try {
      response = await fetch('/api/valid-comments', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      })
    } catch (error) {
      console.error('Error submitting valid comments number:', error)
      return
    }
    if (response.ok) {
      const result = await response.json()
      console.log('Succeed to submit valid comments number: ', result)
    } else {
      let errorMsg = await getErrorProps(response);
      console.error('Failed to submit valid comments number: ', errorMsg)
    }
  }

  const updateReviewCommentsToFeedbackTable = async (data: ReviewComments) => {
    const { repoName, commitId, gptComments } = data
    const { filePath, functionName, functionLocation, reviewComments } = gptComments

    let response;
    try {
      response = await fetch('/api/review-feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          repoName,
          commitId,
          filePath,
          functionLocation,
          functionName,
          reviewComments
        })
      })
    } catch (error) {
      console.error('Error submitting review comments:', error)
      return
    }
    if (response.ok) {
      const result = await response.json()
      console.log('Succeed to submit review comments: ', result)
      return
    } else {
      let errorMsg = await getErrorProps(response);
      console.error('Failed to submit review comments: ', errorMsg)
      return
    }
  }

  useEffect(() => {
    // 这里containerRef等同于document
    const container = containerRef.current
    if (!container) {
      console.log('Container not ready, waiting...')
      return
    }

    // 必须等待所有数据都准备好才开始处理
    if (!diffHtml || !reviewComments || reviewComments.length === 0) {
      console.log('Data not ready yet, diffHtml:', !!diffHtml, 'reviewComments:', !!reviewComments)
      return
    }

    // 如果已经缓存了有效的结果，且当前按钮数量大于0，则跳过重新计算
    if (initialValidCommentsRef.current !== null && buttons.length > 0) {
      console.log(`Using cached valid comments count: ${initialValidCommentsRef.current}, current buttons: ${buttons.length}`)
      return
    }

    // 使用异步函数处理DOM检测和按钮计算
    const processButtons = async () => {
      if (isProcessingRef.current) {
        console.log('Button processing already in progress, skipping...')
        return
      }

      isProcessingRef.current = true
      console.log('Starting button calculation process')
      let newButtons: ReviewButton[] = []
      const processedLocations = new Set<string>() // Track processed locations to prevent duplicates

      try {
        // 等待DOM完全渲染 - 使用更可靠的方式，带超时保护
        const startTime = Date.now()
        const maxWaitTime = 5000 // 最大等待5秒

        await new Promise<void>((resolve, reject) => {
          const checkDOM = () => {
            const elapsed = Date.now() - startTime
            if (elapsed > maxWaitTime) {
              console.warn('DOM检测超时，强制继续执行')
              reject(new Error('DOM detection timeout'))
              return
            }

            const diffLines = container.querySelectorAll('td.d2h-info .d2h-code-side-line')
            if (diffLines && diffLines.length > 0) {
              console.log(`DOM ready! Found ${diffLines.length} diff lines after ${elapsed}ms`)
              resolve()
            } else {
              console.log(`DOM not ready after ${elapsed}ms, checking again...`)
              setTimeout(checkDOM, 50) // 减少检查间隔到50ms，更及时
            }
          }

          // 立即开始检查
          checkDOM()
        }).catch(() => {
          // 超时后继续执行，但会记录警告
          console.warn('Proceeding with button calculation despite DOM detection timeout')
        })

        // 查找所有包含 @@ 的行
        const diffLines = container.querySelectorAll('td.d2h-info .d2h-code-side-line')
        console.log(`Found ${diffLines.length} diff lines`)

        if (!diffLines?.length) {
          console.log('Diff lines not found, DOM may not be ready yet')
          return
        }

        // 使用 for...of 替代 forEach 以支持异步操作
        for (const line of Array.from(diffLines)) {
          // 判断是否包含 @@
          if (!line.textContent?.includes('@@')) continue

          console.log(`Processing diff line: ${line.textContent}`)

          // 找到当前行的祖先容器d2h-file-wrapper
          const fileWrapper = line.closest('.d2h-file-wrapper')
          // 找到d2h-file-wrapper的直接子元素d2h-file-header
          const fileHeader = fileWrapper?.querySelector(':scope > .d2h-file-header')
          // 找到d2h-file-header的子元素d2h-file-name
          const fileName = fileHeader?.querySelector('.d2h-file-name')
          const filePath = fileName?.textContent?.trim()
          if (!filePath) {
            console.log('File path not found for line:', line.textContent)
            continue
          }
          console.log(`Processing file: ${filePath}`)

          try {
            const [changeStart, changeEnd] = parseDiffLine(line.textContent)
            console.log(`Change range: ${changeStart}-${changeEnd}`)
            const fileComments = reviewComments.filter(comment => comment.filePath === filePath)

            for (const comment of fileComments) {
              const [start, end] = comment.functionLocation.split('-').map(part => part.trim()).map(Number)
              // console.log(`Checking comment at ${start}-${end} against change range ${changeStart}-${changeEnd}`)

              if (start < changeStart || end > changeEnd) {
                // console.log(`Comment ${start}-${end} is outside change range ${changeStart}-${changeEnd}, skipping`)
                continue
              }

              // Create a unique location key to prevent duplicates
              const locationKey = `${filePath}-${comment.functionLocation}`
              if (processedLocations.has(locationKey)) {
                // console.log(`Already processed ${locationKey}, skipping`)
                continue
              }

              processedLocations.add(locationKey)
              console.log(`Processing comment: ${filePath}, ${start}-${end}`)

              // 找到当前行的祖先容器d2h-files-diff
              const filesDiffContainer = line.closest('.d2h-files-diff')
              const rightSideDiffContainer = filesDiffContainer?.querySelectorAll('.d2h-file-side-diff')[1]

              if (!rightSideDiffContainer) {
                // console.error('Right side diff container not found')
                continue
              }

              const rightFuncLines = rightSideDiffContainer.querySelectorAll('table > tbody > tr > td.d2h-code-side-linenumber')

              // 找到rightFuncLines中满足(parseInt(td?.textContent?.trim() || '', 10) === start)的元素
              const rightFuncLine = rightFuncLines && Array.from(rightFuncLines).find(
                (td) => parseInt(td?.textContent?.trim() || '', 10) === start
              )

              if (!(rightFuncLine && rightFuncLine instanceof HTMLElement)) {
                // console.log(`Could not find line element for line ${start}`)
                continue
              }

              // 清空rightFuncLine的行号
              rightFuncLine.textContent = ''

              const buttonId = getUUID()
              newButtons.push({
                id: buttonId,
                buttonContainer: rightFuncLine,
                reviewComments: comment.reviewComments,
                filePath,
                functionLocation: comment.functionLocation,
                feedback: null,
                additionalComment: null
              })

              console.log(`Successfully added button: filePath: ${filePath}, start: ${start}, end: ${end}, buttonId: ${buttonId}`)

              await updateReviewCommentsToFeedbackTable({
                repoName: repo,
                commitId: commit,
                gptComments: comment
              })
            }
          } catch (error) {
            console.error(`Error processing line "${line.textContent}":`, error)
          }
        }

        // 只有在找到按钮或确认没有有效按钮时才更新状态
        console.log(`Total new buttons found: ${newButtons.length}`)

        // 设置按钮状态（不包含feedback信息，这将在后续单独处理）
        setButtons(newButtons)

        // Update valid comments count with stable value
        const validCommentsCount = newButtons.length
        console.log(`Setting validComments to ${validCommentsCount}`)

        // 缓存第一次成功计算的结果（只有在确实找到按钮时才缓存）
        if (validCommentsCount > 0) {
          initialValidCommentsRef.current = validCommentsCount
        }

        await updateValidCommentsNum({
          repoName: repo,
          commitId: commit,
          totalCommentsNum: reviewComments.length,
          validCommentsNum: validCommentsCount
        })
      } catch (error) {
        console.error('Error in processButtons:', error)
      } finally {
        isProcessingRef.current = false
      }
    }

    // 执行按钮处理
    processButtons()
  }, [diffHtml, reviewComments]) // 移除 reviewFeedback 依赖，避免循环触发

  // 专门处理按钮和feedback状态同步的useEffect
  useEffect(() => {
    if (buttons.length === 0 || reviewFeedback.length === 0) {
      return
    }

    console.log('Syncing button feedback states with database data')
    console.log('Current reviewFeedback:', reviewFeedback.length, 'buttons:', buttons.length)

    setButtons(prevButtons => {
      return prevButtons.map(button => {
        const feedback = reviewFeedback.find(
          f => f.filePath === button.filePath && f.functionLocation === button.functionLocation
        )

        if (feedback) {
          console.log(`Updating button ${button.id} with feedback: ${feedback.feedback}`)
          return {
            ...button,
            feedback: feedback.feedback,
            additionalComment: feedback.additionalComment
          }
        }
        return button
      })
    })
  }, [reviewFeedback, buttons.length]) // 当reviewFeedback变化或按钮数量变化时同步

  // Update Unresolved Comments value in response to reviewFeedback changes
  useEffect(() => {
    console.log('reviewFeedback state updated, updating resolved comments count');
    console.log('reviewFeedback length:', reviewFeedback.length);

    // Update resolved comments count
    const resolvedCount = reviewFeedback.filter((feedback: ReviewFeedback) => !!feedback.feedback).length;
    console.log('updating resolvedComments to:', resolvedCount);
    setResolvedComments(resolvedCount);
  }, [reviewFeedback])

  // Update dialog form states when buttons change
  useEffect(() => {
    const newFormStates: { [buttonId: string]: { feedback: string; additionalComment: string } } = {}
    buttons.forEach(button => {
      newFormStates[button.id] = {
        feedback: button.feedback || '',
        additionalComment: button.additionalComment || ''
      }
    })
    setDialogFormStates(newFormStates)
  }, [buttons])

  const updateReviewFeedbackCB = (updatedFeedback: ReviewFeedback) => {
    // console.log('Received feedback update:', updatedFeedback);
    // console.log('Feedback value:', updatedFeedback.feedback);

    setReviewFeedback(prevFeedback => {
      // console.log('Previous feedback count:', prevFeedback.length);
      // console.log('Previous resolved count:', prevFeedback.filter(f => !!f.feedback).length);

      // Check if feedback for this item already exists
      const exists = prevFeedback.some(
        feedback => feedback.filePath === updatedFeedback.filePath &&
          feedback.functionLocation === updatedFeedback.functionLocation
      );
      console.log('Feedback already exists:', exists);

      let newFeedback;
      if (exists) {
        // If matching item found, replace it
        newFeedback = prevFeedback.map(feedback =>
          feedback.filePath === updatedFeedback.filePath &&
            feedback.functionLocation === updatedFeedback.functionLocation
            ? { ...feedback, ...updatedFeedback }
            : feedback
        );
      } else {
        // If no matching item found, insert new item
        newFeedback = [...prevFeedback, updatedFeedback];
      }

      // Calculate and log resolved comments count
      // const resolvedCount = newFeedback.filter(feedback => !!feedback.feedback).length;
      // console.log('Updated feedback count:', newFeedback.length);
      // console.log('Updated resolved count:', resolvedCount);

      return newFeedback;
    });
    setActiveDialogId(null); // Close dialog on submit
    setIsSubmitting(false); // Reset submitting state

    // 恢复对话框打开前的滚动位置
    requestAnimationFrame(() => {
      window.scrollTo({ top: savedScrollPositionRef.current, behavior: 'smooth' });
    });
  }

  const handleDialogSubmit = useCallback(async (buttonId: string, feedbackValue: string, additionalCommentValue: string) => {
    const button = buttons.find(b => b.id === buttonId);
    if (!button) return;
    if (isSubmitting) return; // Prevent multiple submissions

    // Set submitting state to disable the button
    setIsSubmitting(true);

    const data = {
      repoName: repo!,
      commitId: commit!,
      filePath: button.filePath,
      functionLocation: button.functionLocation,
      feedback: feedbackValue,
      additionalComment: additionalCommentValue,
      feedbackDate: new Date()
    };

    console.log('Submitting feedback via UIVerseDialog:', data);

    let response;
    try {
      response = await fetch('/api/review-feedback', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(data)
      });
    } catch (error) {
      console.error('Failed to submit review via UIVerseDialog: ', error);
      // Show error notification
      toast({
        title: "Submission failed",
        description: "Please try again later",
        variant: "destructive",
        duration: 2000,
      });
      // Close dialog on error
      setActiveDialogId(null);
      setIsSubmitting(false);
      // 恢复对话框打开前的滚动位置
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollPositionRef.current, behavior: 'smooth' });
      });
      return;
    }

    if (response.ok) {
      const result = await response.json();
      console.log('Review submitted successfully via UIVerseDialog:', result);
      const feedbackData = result.newFeedback || result;
      updateReviewFeedbackCB(feedbackData);
      // Show success notification
      const now = new Date();
      const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });
      const dateTimeStr = `${weekday}, ${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()} ${now.getHours()}:${now.getMinutes().toString().padStart(2, '0')}`;
      toast({
        title: "Submitted successfully",
        description: dateTimeStr,
        duration: 2000,
      });
    } else {
      // Show error notification for non-ok response
      let error = await getErrorProps(response);
      console.error('Failed to submit review via UIVerseDialog: ', error);
      toast({
        title: "Submission failed",
        description: error.errorMessage,
        variant: "destructive",
        duration: 2000,
      });
      // Close dialog on error
      setActiveDialogId(null);
      setIsSubmitting(false);
      // 恢复对话框打开前的滚动位置
      requestAnimationFrame(() => {
        window.scrollTo({ top: savedScrollPositionRef.current, behavior: 'smooth' });
      });
    }
  }, [buttons, isSubmitting, repo, commit, updateReviewFeedbackCB, toast]);

  // 创建优化的按钮点击处理函数 - 使用更稳定的实现
  const handleButtonClick = useCallback((id: string, feedback: string | null, additionalComment: string | null) => {
    return () => {
      // 保存当前滚动位置
      savedScrollPositionRef.current = window.scrollY;

      setActiveDialogId(currentActiveId => {
        return id;
      });
    };
  }, []); // 空依赖数组，函数保持稳定

  // 使用 useMemo 优化渲染的按钮列表 - 分离按钮和对话框渲染
  const renderedButtons = useMemo(() => {
    return buttons.map(({ id, buttonContainer, reviewComments, filePath, functionLocation, feedback, additionalComment }) => {
      const buttonClickHandler = handleButtonClick(id, feedback, additionalComment);

      return (
        <ReviewTriggerInjector
          key={`button-${id}`}
          container={buttonContainer}
          onClick={buttonClickHandler}
          feedback={feedback}
          id={id}
          isDialogOpen={activeDialogId === id} // 传递对话框打开状态
        />
      );
    })
  }, [buttons, handleButtonClick, activeDialogId]); // 添加activeDialogId依赖

  // 使用 useMemo 优化 diff container 的渲染
  const memoizedDiffContainer = useMemo(() => (
    <div className="mx-1 relative z-0" ref={containerRef}>
      {diffHtml}
    </div>
  ), [diffHtml]);

  // 独立渲染活跃的对话框
  const activeDialog = useMemo(() => {
    if (!activeDialogId) return null;

    const activeButton = buttons.find(btn => btn.id === activeDialogId);
    if (!activeButton) return null;

    const { id, reviewComments } = activeButton;
    const formState = dialogFormStates[id] || {
      feedback: activeButton.feedback || '',
      additionalComment: activeButton.additionalComment || ''
    };

    return (
      <UIVerseDialog
        key={`dialog-${id}`}
        isOpen={true}
        onOpenChange={(isOpen) => {
          if (!isOpen) {
            setDialogFormStates(prev => ({
              ...prev,
              [id]: {
                feedback: activeButton.feedback || '',
                additionalComment: activeButton.additionalComment || ''
              }
            }));
            setActiveDialogId(null);
            setIsSubmitting(false);

            // 恢复对话框打开前的滚动位置
            requestAnimationFrame(() => {
              window.scrollTo({ top: savedScrollPositionRef.current, behavior: 'smooth' });
            });
          }
        }}
        title={"GPT Review"}
        description={"Please provide your feedback based on the CompanyGPT code review results."}
        footerContent={
          <>
            <UIVerseButton
              variant="primary"
              onClick={() => handleDialogSubmit(id, formState.feedback, formState.additionalComment)}
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Submitting...' : 'Submit'}
            </UIVerseButton>
          </>
        }
      >
        <div className="flex flex-col gap-4">
          <div
            className="bg-muted px-2 rounded-md text-sm font-medium leading-normal flex-shrink-0"
            dangerouslySetInnerHTML={{ __html: reviewComments }}
          >
          </div>
          <div>
            <Label className="font-bold text-sm mb-2 block">Review Result</Label>
            <RadioGroup
              onValueChange={(value: string) => {
                setDialogFormStates(prev => ({
                  ...prev,
                  [id]: { ...formState, feedback: value }
                }))
              }}
              value={formState.feedback}
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="accept-without-correction-needed" id={`accept-without-${id}`} />
                <Label htmlFor={`accept-without-${id}`} className="text-sm">Accept without Correction Needed</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="accept-with-correction-needed" id={`accept-with-${id}`} />
                <Label htmlFor={`accept-with-${id}`} className="text-sm">Accept with Correction Needed</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="reject" id={`reject-${id}`} />
                <Label htmlFor={`reject-${id}`} className="text-sm">Reject</Label>
              </div>
            </RadioGroup>
          </div>
          <div>
            <Label htmlFor={`additional-comments-${id}`} className="font-bold text-sm mb-1 block">Additional Comments</Label>
            <Textarea
              id={`additional-comments-${id}`}
              value={formState.additionalComment}
              onChange={e => {
                setDialogFormStates(prev => ({
                  ...prev,
                  [id]: { ...formState, additionalComment: e.target.value }
                }))
              }}
              showCornerEffects={true}
              placeholder="Please enter additional comments..."
              className="resize-none w-full min-h-[100px]"
              rows={4}
            />
          </div>
        </div>
      </UIVerseDialog>
    );
  }, [activeDialogId, buttons, dialogFormStates, isSubmitting, handleDialogSubmit]);

  // // Handle navigation back to dashboard
  // useEffect(() => {
  //   // Clear the dashboard visited flag when entering review page
  //   // This ensures that when user returns to dashboard, it can properly detect back navigation
  //   sessionStorage.removeItem('dashboardVisited')

  //   // Set up handler for when user navigates back to dashboard
  //   const handlePopState = (event: PopStateEvent) => {
  //     // Check if we're going back to dashboard (root path)
  //     const targetPath = window.location.pathname
  //     if (targetPath === '/' || targetPath === '') {
  //       sessionStorage.setItem('backFromReview', 'true')
  //       console.log('Set backFromReview flag for back navigation to dashboard')
  //     }
  //   }

  //   // Also handle direct navigation away from review page
  //   const handleBeforeUnload = () => {
  //     // If user is navigating away (not just refreshing), clear the visited flag
  //     // This helps with proper state management in edge cases
  //     if (performance.navigation.type !== 1) {
  //       sessionStorage.removeItem('dashboardVisited')
  //     }
  //   }

  //   window.addEventListener('popstate', handlePopState)
  //   window.addEventListener('beforeunload', handleBeforeUnload)

  //   return () => {
  //     window.removeEventListener('popstate', handlePopState)
  //     window.removeEventListener('beforeunload', handleBeforeUnload)
  //   }
  // }, [])

  // 使用 useCallback 优化 ReviewHeader 组件的 onNavigateToNextCommentAction 函数
  const onNavigateToNextCommentAction = useCallback(() => {
    console.log('Navigation button clicked, current resolved:', resolvedComments, 'total:', validComments);
    if (!buttons.length) return

    const allResolved = validComments === resolvedComments
    let nextButtonIndex = -1
    const currentIndex = currentButtonId
      ? buttons.findIndex(button => button.id === currentButtonId)
      : -1

    if (allResolved) {
      // 所有评论已解决，循环到下一个按钮
      nextButtonIndex = currentIndex === buttons.length - 1 ? 0 : (currentIndex + 1)
    } else {
      // 查找下一个未解决的按钮
      for (let i = currentIndex + 1; i < buttons.length; i++) {
        if (!buttons[i].feedback) {
          nextButtonIndex = i
          break
        }
      }
      // 如果未找到，从头查找
      if (nextButtonIndex === -1) {
        for (let i = 0; i <= currentIndex; i++) {
          if (!buttons[i].feedback) {
            nextButtonIndex = i
            break
          }
        }
      }
    }

    // 如果找到有效索引，更新并滚动
    if (nextButtonIndex !== -1) {
      const nextButton = buttons[nextButtonIndex]
      setCurrentButtonId(nextButton.id)

      // 使用 requestAnimationFrame 确保DOM更新后再滚动
      requestAnimationFrame(() => {
        nextButton.buttonContainer.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    }
  }, [buttons, currentButtonId, resolvedComments, validComments])

  // 使用 useMemo 优化 ReviewHeader 组件
  const memoizedReviewHeader = useMemo(() => (
    <ReviewHeader
      projectName={capitalizeFirstLetter(repo)}
      versionId={commit}
      totalComments={validComments}
      resolvedComments={resolvedComments}
      reviewReport={reviewReport}
      onNavigateToNextCommentAction={onNavigateToNextCommentAction}
    />
  ), [repo, commit, validComments, resolvedComments, reviewReport, onNavigateToNextCommentAction])

  return (
    <main className="min-h-screen bg-background">
      {/* 页面加载状态组件 */}
      {isLoading && (
        <LoadingSpinner
          loadingStage={loadingStage}
          progress={loadingProgress}
        />
      )}
      {memoizedReviewHeader}
      {memoizedDiffContainer}
      {renderedButtons}
      {activeDialog}
    </main>
  )
}
