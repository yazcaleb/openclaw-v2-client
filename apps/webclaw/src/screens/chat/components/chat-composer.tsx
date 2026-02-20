import { memo, useCallback, useRef, useState } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowUp02Icon } from '@hugeicons/core-free-icons'
import type { Ref } from 'react'

import type { AttachmentFile } from '@/components/attachment-button'
import {
  AttachmentButton,
  MAX_ATTACHMENTS,
  buildAttachmentFile,
} from '@/components/attachment-button'
import {
  PromptInput,
  PromptInputAction,
  PromptInputActions,
  PromptInputTextarea,
} from '@/components/prompt-kit/prompt-input'
import { Button } from '@/components/ui/button'
import { AttachmentPreviewList } from '@/components/attachment-preview'
import { useChatSettings } from '@/hooks/use-chat-settings'
import { cn } from '@/lib/utils'
import { TooltipProvider } from '@/components/ui/tooltip'

type ChatComposerProps = {
  onSubmit: (value: string, helpers: ChatComposerHelpers) => void
  isLoading: boolean
  disabled: boolean
  wrapperRef?: Ref<HTMLDivElement>
}

type ChatComposerHelpers = {
  reset: () => void
  setValue: (value: string) => void
  attachments?: Array<AttachmentFile>
}

function ChatComposerComponent({
  onSubmit,
  isLoading,
  disabled,
  wrapperRef,
}: ChatComposerProps) {
  const { settings } = useChatSettings()
  const [attachments, setAttachments] = useState<Array<AttachmentFile>>([])
  const [attachmentError, setAttachmentError] = useState<string | null>(null)
  const [isDragActive, setIsDragActive] = useState(false)
  const promptRef = useRef<HTMLTextAreaElement | null>(null)
  const valueRef = useRef('')
  const setValueRef = useRef<((value: string) => void) | null>(null)
  const focusPrompt = useCallback(() => {
    if (typeof window === 'undefined') return
    window.requestAnimationFrame(() => {
      promptRef.current?.focus()
    })
  }, [])
  const reset = useCallback(() => {
    if (setValueRef.current) {
      setValueRef.current('')
    }
    setAttachments((prev) => {
      prev.forEach((attachment) => {
        if (attachment.preview) {
          URL.revokeObjectURL(attachment.preview)
        }
      })
      return []
    })
    setAttachmentError(null)
    focusPrompt()
  }, [focusPrompt])

  const appendAttachment = useCallback((file: AttachmentFile) => {
    setAttachments((prev) => {
      if (prev.length >= MAX_ATTACHMENTS) {
        if (file.preview) {
          URL.revokeObjectURL(file.preview)
        }
        setAttachmentError(`You can attach up to ${MAX_ATTACHMENTS} files.`)
        return prev
      }
      setAttachmentError(null)
      return [...prev, file]
    })
  }, [])

  const handleFileSelect = useCallback((file: AttachmentFile) => {
    appendAttachment(file)
  }, [appendAttachment])
  const handleRemoveAttachment = useCallback((id: string) => {
    setAttachments((prev) => {
      const removed = prev.find((attachment) => attachment.id === id)
      if (removed?.preview) {
        URL.revokeObjectURL(removed.preview)
      }
      return prev.filter((attachment) => attachment.id !== id)
    })
    setAttachmentError(null)
  }, [])

  const attachFiles = useCallback(
    async (files: Array<File>) => {
      for (const file of files) {
        const attachment = await buildAttachmentFile(file)
        appendAttachment(attachment)
      }
    },
    [appendAttachment],
  )

  const handlePaste = useCallback(
    (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const files = Array.from(event.clipboardData.files)
      if (files.length === 0) return
      event.preventDefault()
      void attachFiles(files)
    },
    [attachFiles],
  )

  const handleDragOver = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!event.dataTransfer.types.includes('Files')) return
    event.preventDefault()
    setIsDragActive(true)
  }, [])

  const handleDragLeave = useCallback((event: React.DragEvent<HTMLDivElement>) => {
    if (!event.currentTarget.contains(event.relatedTarget as Node)) {
      setIsDragActive(false)
    }
  }, [])

  const handleDrop = useCallback(
    (event: React.DragEvent<HTMLDivElement>) => {
      if (event.dataTransfer.files.length === 0) return
      event.preventDefault()
      setIsDragActive(false)
      const files = Array.from(event.dataTransfer.files)
      void attachFiles(files)
    },
    [attachFiles],
  )
  const setComposerValue = useCallback(
    (nextValue: string) => {
      if (setValueRef.current) {
        setValueRef.current(nextValue)
      }
      focusPrompt()
    },
    [focusPrompt],
  )
  const handleSubmit = useCallback(() => {
    if (disabled) return
    const body = valueRef.current.trim()
    // Allow submit if there's text OR valid attachments
    const validAttachments = attachments.filter((a) => !a.error && a.base64)
    if (body.length === 0 && validAttachments.length === 0) return
    onSubmit(body, {
      reset,
      setValue: setComposerValue,
      attachments: validAttachments,
    })
    focusPrompt()
  }, [disabled, focusPrompt, onSubmit, reset, setComposerValue, attachments])
  const submitDisabled = disabled

  return (
    <div
      className="mx-auto w-full max-w-full px-5 sm:max-w-[768px] relative pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
      ref={wrapperRef}
      onDragOver={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
    >
      <TooltipProvider>
        <PromptInput
          valueRef={valueRef}
          setValueRef={setValueRef}
          onSubmit={handleSubmit}
          isLoading={isLoading}
          disabled={disabled}
          className={cn(isDragActive && 'outline-primary-400 bg-primary-50')}
        >
          <AttachmentPreviewList
            attachments={attachments}
            onRemove={handleRemoveAttachment}
          />
          {attachmentError ? (
            <p className="px-4 text-xs text-red-600 text-pretty">{attachmentError}</p>
          ) : null}
          <PromptInputTextarea
            placeholder="Type a message…"
            inputRef={promptRef}
            onPaste={handlePaste}
            submitOnEnter={settings.enterToSend}
          />
          <PromptInputActions className="justify-end px-3">
            <div className="flex items-center gap-2 min-h-8 flex-nowrap">
              <PromptInputAction
                tooltip="Attach image"
                render={(triggerProps) => (
                  <AttachmentButton
                    onFileSelect={handleFileSelect}
                    disabled={disabled}
                    buttonProps={{
                      ...triggerProps,
                      className: cn('rounded-full', triggerProps.className),
                    }}
                  />
                )}
              />
              <PromptInputAction
                tooltip="Send message"
                render={(triggerProps) => (
                  <Button
                    {...triggerProps}
                    onClick={(event) => {
                      triggerProps.onClick?.(event)
                      handleSubmit()
                    }}
                    disabled={submitDisabled || triggerProps.disabled}
                    size="icon-sm"
                    variant="default"
                    className={cn('rounded-full', triggerProps.className)}
                    aria-label="Send message"
                  >
                    <HugeiconsIcon
                      icon={ArrowUp02Icon}
                      size={20}
                      strokeWidth={1.5}
                    />
                  </Button>
                )}
              />
            </div>
          </PromptInputActions>
        </PromptInput>
      </TooltipProvider>
    </div>
  )
}

const MemoizedChatComposer = memo(ChatComposerComponent)

export { MemoizedChatComposer as ChatComposer }
export type { ChatComposerHelpers }
