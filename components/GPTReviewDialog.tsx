'use client'

import { useEffect, useRef, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription, DialogOverlay } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { DialogTrigger } from '@radix-ui/react-dialog'
import ReactDOM from 'react-dom'
import { useToast } from "@/hooks/use-toast"

interface ReviewFeedback {
  filePath: string;
  functionLocation: string;
  functionName: string;
  reviewComments: string;
  feedback: string | null;
  additionalComment: string | null;
  feedbackDate: Date | null;
}

interface GPTReviewDialogProps {
  container: HTMLElement
  repoName: string
  commitId: string
  filePath: string
  functionLocation: string
  reviewComments: string
  onSubmitSuccess: (updatedFeedback: ReviewFeedback) => void
  feedback: string | null
  additionalComment: string | null
}

interface FormState {
  feedback: string
  additionalComment: string
}

function usePrevious<T>(value: T): T | undefined {
  const ref = useRef<T>(undefined)
  useEffect(() => {
    ref.current = value
  }, [value])
  return ref.current
}

export default function GPTReviewDialog({ container, repoName, commitId, filePath, functionLocation, reviewComments, onSubmitSuccess, feedback, additionalComment }: GPTReviewDialogProps) {
  const [formState, setFormState] = useState<FormState>({
    feedback: feedback ?? '',
    additionalComment: additionalComment ?? ''
  })
  const [isSubmitted, setIsSubmitted] = useState<boolean>(!!feedback)
  const prevFormState = usePrevious(formState)
  const { toast } = useToast()

  useEffect(() => {
    if (!prevFormState) return
    const hasChanges = formState.feedback !== prevFormState.feedback || formState.additionalComment !== prevFormState.additionalComment
    if (hasChanges && isSubmitted) {
      setIsSubmitted(false)
    }
  }, [formState, isSubmitted])

  const handleFormChange = (field: keyof FormState) => (value: string) => {
    setFormState((prevState) => ({
      ...prevState,
      [field]: value
    }))
  }

  const handleSubmit = async () => {
    const data = {
      repoName,
      commitId,
      filePath,
      functionLocation,
      feedback: formState.feedback,
      additionalComment: formState.additionalComment,
      feedbackDate: new Date()
    }

    console.log('Submitting feedback:', data);

    const response = await fetch('/api/review-feedback', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(data)
    })
    if (response.ok) {
      const result = await response.json()
      console.log('Review submitted successfully:', result)

      // newFeedback will be undefined if the feedback was not updated
      const feedbackData = result.newFeedback || result;
      console.log('Feedback data structure:', feedbackData)
      console.log('Feedback value:', feedbackData.feedback)

      setIsSubmitted(true)

      // Format current date and time
      const now = new Date();
      const weekday = now.toLocaleDateString('en-US', { weekday: 'long' });
      const dateTimeStr = `${weekday}, ${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()} ${now.getHours()}:${now.getMinutes().toString().padStart(2, '0')}`;

      // Show success notification
      toast({
        title: "Submitted successfully",
        description: dateTimeStr,
        duration: 3000,
      });

      // Pass the correct feedback object
      onSubmitSuccess(feedbackData)
    } else {
      console.error('Failed to submit review')
      toast({
        title: "Submission failed",
        description: "Please try again later",
        variant: "destructive",
        duration: 3000,
      });
    }
  }

  const dialogElement = (
    <Dialog>
      <DialogTrigger asChild>
        <button className={`hunk-comment-button relative mx-0 my-0 px-1 py-0 text-white rounded-md ${isSubmitted ? 'bg-slate-400' : 'bg-green-500'}`}>Review</button>
      </DialogTrigger>
      {/* Enable GPU acceleration and opacity transition */}
      <DialogOverlay className="fixed inset-0 bg-black/50 will-change-opacity transition-opacity duration-300 ease-in-out hover:opacity-100" />
      <DialogContent className="sm:max-w-[50vw] max-h-[96vh] min-h-[600px] bg-white rounded-lg p-4 flex flex-col">
        <DialogHeader>
          <DialogTitle>GPT Review</DialogTitle>
          <DialogDescription>Please provide your feedback based on the CompanyGPT code review results.</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col flex-grow overflow-auto">
          <div className="bg-muted p-2 rounded-md flex-grow overflow-y-auto text-sm font-medium leading-normal peer-disabled:cursor-not-allowed peer-disabled:opacity-70" dangerouslySetInnerHTML={{ __html: reviewComments }}>
          </div>
          <div className="grid gap-2 mt-4">
            <Label className="font-bold text-sm">Review Result</Label>
            <RadioGroup onValueChange={handleFormChange('feedback')} value={formState.feedback}>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="accept-without-correction-needed" id="accept-without-correction-needed" />
                <Label htmlFor="accept-without-correction-needed" className="text-sm">Accept without Correction Needed</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="accept-with-correction-needed" id="accept-with-correction-needed" />
                <Label htmlFor="accept-with-correction-needed" className="text-sm">Accept with Correction Needed</Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="reject" id="reject" />
                <Label htmlFor="reject" className="text-sm">Reject</Label>
              </div>
            </RadioGroup>
          </div>
          <div className="grid gap-2 mt-2">
            <Label htmlFor="additional-comments" className="font-bold text-sm"></Label>
            <Textarea
              id="additional-comments"
              value={formState.additionalComment}
              onChange={e => handleFormChange('additionalComment')(e.target.value)}
              placeholder="Please enter additional comments..."
              className="h-24"
            />
          </div>
        </div>
        <DialogFooter>
          <Button onClick={handleSubmit} disabled={isSubmitted}>Submit</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
  return ReactDOM.createPortal(dialogElement, container)
}
