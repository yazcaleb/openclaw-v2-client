'use client'

import { useCallback, useRef } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { PlusSignIcon } from '@hugeicons/core-free-icons'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export const MAX_FILE_SIZE = 25 * 1024 * 1024
export const MAX_ATTACHMENTS = 5

/** Maximum dimension (width or height) for resized images */
const MAX_IMAGE_DIMENSION = 1280

/** Initial JPEG compression quality (0-1) */
const IMAGE_QUALITY = 0.75

/**
 * Target compressed image size in bytes (~300KB).
 * WebSocket limit is 512KB, and base64 encoding adds ~33% overhead.
 */
const TARGET_IMAGE_SIZE = 300 * 1024

const ACCEPTED_IMAGE_TYPES = [
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
]

const ACCEPTED_DOCUMENT_TYPES = [
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/json',
]

const ACCEPTED_MEDIA_PREFIXES = ['audio/', 'video/']

const ACCEPTED_EXTENSIONS =
  '.png,.jpg,.jpeg,.gif,.webp,.pdf,.txt,.md,.json,.mp3,.wav,.m4a,.ogg,.mp4,.mov,.webm'

type AttachmentType = 'image' | 'document' | 'audio' | 'video'

/**
 * Represents an image attachment ready to be sent with a message.
 */
export type AttachmentFile = {
  id: string
  file: File
  preview: string | null
  type: AttachmentType
  base64: string | null
  error?: string
}

type AttachmentButtonProps = {
  onFileSelect: (file: AttachmentFile) => void
  disabled?: boolean
  buttonProps?: React.ComponentProps<typeof Button>
}

function isCanvasSupported(): boolean {
  if (typeof document === 'undefined') return false
  try {
    const canvas = document.createElement('canvas')
    return Boolean(canvas.getContext('2d'))
  } catch {
    return false
  }
}

async function compressImage(file: File): Promise<string> {
  if (!isCanvasSupported()) {
    throw new Error('Image compression not available in this browser')
  }

  return new Promise((resolve, reject) => {
    const img = new Image()
    const objectUrl = URL.createObjectURL(file)

    const cleanup = () => {
      URL.revokeObjectURL(objectUrl)
    }

    img.onload = () => {
      try {
        let width = img.width
        let height = img.height

        if (width > MAX_IMAGE_DIMENSION || height > MAX_IMAGE_DIMENSION) {
          if (width > height) {
            height = Math.round((height * MAX_IMAGE_DIMENSION) / width)
            width = MAX_IMAGE_DIMENSION
          } else {
            width = Math.round((width * MAX_IMAGE_DIMENSION) / height)
            height = MAX_IMAGE_DIMENSION
          }
        }

        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height

        const ctx = canvas.getContext('2d')
        if (!ctx) {
          cleanup()
          reject(new Error('Failed to get canvas context'))
          return
        }

        ctx.drawImage(img, 0, 0, width, height)

        const outputType =
          file.type === 'image/png' ? 'image/png' : 'image/jpeg'
        let quality = IMAGE_QUALITY

        let dataUrl = canvas.toDataURL(outputType, quality)

        if (outputType === 'image/jpeg') {
          const targetDataUrlSize = TARGET_IMAGE_SIZE * 1.37
          while (dataUrl.length > targetDataUrlSize && quality > 0.3) {
            quality -= 0.1
            dataUrl = canvas.toDataURL(outputType, quality)
          }
        }

        const base64 = dataUrl.split(',')[1]
        if (!base64) {
          cleanup()
          reject(new Error('Failed to encode image'))
          return
        }

        cleanup()
        resolve(base64)
      } catch (err) {
        cleanup()
        reject(
          err instanceof Error ? err : new Error('Image compression failed'),
        )
      }
    }

    img.onerror = () => {
      cleanup()
      reject(new Error('Failed to load image'))
    }

    img.src = objectUrl
  })
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : ''
      const base64 = result.includes(',') ? result.split(',')[1] : ''
      if (!base64) {
        reject(new Error('Failed to encode file'))
        return
      }
      resolve(base64)
    }
    reader.onerror = () => {
      reject(new Error('Failed to read file'))
    }
    reader.readAsDataURL(file)
  })
}

function inferAttachmentType(file: File): AttachmentType {
  const mimeType = file.type.toLowerCase()
  if (ACCEPTED_IMAGE_TYPES.includes(mimeType)) return 'image'
  if (mimeType.startsWith('audio/')) return 'audio'
  if (mimeType.startsWith('video/')) return 'video'
  return 'document'
}

function isAcceptedFile(file: File): boolean {
  const mimeType = file.type.toLowerCase()
  if (ACCEPTED_IMAGE_TYPES.includes(mimeType)) return true
  if (ACCEPTED_DOCUMENT_TYPES.includes(mimeType)) return true
  if (ACCEPTED_MEDIA_PREFIXES.some((prefix) => mimeType.startsWith(prefix))) {
    return true
  }
  return false
}

export async function buildAttachmentFile(file: File): Promise<AttachmentFile> {
  const id = crypto.randomUUID()
  const attachmentType = inferAttachmentType(file)

  if (!isAcceptedFile(file)) {
    return {
      id,
      file,
      preview: null,
      type: attachmentType,
      base64: null,
      error: 'Unsupported file type for attachments.',
    }
  }

  if (file.size > MAX_FILE_SIZE) {
    return {
      id,
      file,
      preview: null,
      type: attachmentType,
      base64: null,
      error: 'File is too large. Maximum size is 25MB.',
    }
  }

  try {
    const base64 =
      attachmentType === 'image'
        ? await compressImage(file)
        : await readFileAsBase64(file)
    const preview = attachmentType === 'image' ? URL.createObjectURL(file) : null

    return {
      id,
      file,
      preview,
      type: attachmentType,
      base64,
    }
  } catch (err) {
    return {
      id,
      file,
      preview: null,
      type: attachmentType,
      base64: null,
      error: err instanceof Error ? err.message : 'Failed to process file',
    }
  }
}

export function AttachmentButton({
  onFileSelect,
  disabled = false,
  buttonProps,
}: AttachmentButtonProps) {
  const inputRef = useRef<HTMLInputElement>(null)

  const handleClick = useCallback(() => {
    inputRef.current?.click()
  }, [])

  const handleFileChange = useCallback(
    async (event: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(event.target.files ?? [])
      event.target.value = ''

      for (const file of files) {
        const attachment = await buildAttachmentFile(file)
        onFileSelect(attachment)
      }
    },
    [onFileSelect],
  )

  return (
    <>
      <input
        ref={inputRef}
        type="file"
        multiple
        accept={ACCEPTED_EXTENSIONS}
        onChange={handleFileChange}
        className="hidden"
        aria-hidden="true"
      />
      <Button
        variant={buttonProps?.variant ?? 'ghost'}
        size={buttonProps?.size ?? 'icon-sm'}
        onClick={(event) => {
          buttonProps?.onClick?.(event)
          handleClick()
        }}
        disabled={disabled || buttonProps?.disabled}
        className={cn('rounded-full', buttonProps?.className)}
        aria-label="Attach file"
        type={buttonProps?.type ?? 'button'}
        {...buttonProps}
      >
        <HugeiconsIcon icon={PlusSignIcon} size={20} strokeWidth={1.5} />
      </Button>
    </>
  )
}
