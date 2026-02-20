type SendQueueAttachment = {
  mimeType: string
  content: string
}

export type SendQueueItem = {
  clientId: string
  sessionKey: string
  friendlyId: string
  message: string
  thinking?: string
  idempotencyKey: string
  attachments?: Array<SendQueueAttachment>
  status: 'pending' | 'failed'
  attempts: number
  updatedAt: number
  lastError?: string
}

const SEND_QUEUE_STORAGE_KEY = 'webclaw-send-queue'
const MAX_QUEUE_ITEMS = 50

function isBrowser() {
  return typeof window !== 'undefined'
}

function readQueue(): Array<SendQueueItem> {
  if (!isBrowser()) return []
  try {
    const raw = window.localStorage.getItem(SEND_QUEUE_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed)) return []
    return parsed.filter((item): item is SendQueueItem => {
      if (!item || typeof item !== 'object') return false
      const candidate = item as Record<string, unknown>
      return (
        typeof candidate.clientId === 'string' &&
        typeof candidate.sessionKey === 'string' &&
        typeof candidate.friendlyId === 'string' &&
        typeof candidate.message === 'string' &&
        typeof candidate.idempotencyKey === 'string' &&
        (candidate.status === 'pending' || candidate.status === 'failed')
      )
    })
  } catch {
    return []
  }
}

function writeQueue(queue: Array<SendQueueItem>) {
  if (!isBrowser()) return
  try {
    const trimmed = queue.slice(-MAX_QUEUE_ITEMS)
    window.localStorage.setItem(SEND_QUEUE_STORAGE_KEY, JSON.stringify(trimmed))
  } catch {
    // ignore storage write errors
  }
}

export function upsertSendQueueItem(item: SendQueueItem) {
  const queue = readQueue()
  const index = queue.findIndex((entry) => entry.clientId === item.clientId)
  if (index >= 0) {
    queue[index] = item
  } else {
    queue.push(item)
  }
  writeQueue(queue)
}

export function removeSendQueueItem(clientId: string) {
  const queue = readQueue().filter((entry) => entry.clientId !== clientId)
  writeQueue(queue)
}

export function markSendQueueFailed(clientId: string, error: string) {
  const queue = readQueue()
  const index = queue.findIndex((entry) => entry.clientId === clientId)
  if (index < 0) return
  const current = queue[index]
  queue[index] = {
    ...current,
    status: 'failed',
    attempts: current.attempts + 1,
    updatedAt: Date.now(),
    lastError: error,
  }
  writeQueue(queue)
}

export function markSendQueuePending(clientId: string) {
  const queue = readQueue()
  const index = queue.findIndex((entry) => entry.clientId === clientId)
  if (index < 0) return
  const current = queue[index]
  queue[index] = {
    ...current,
    status: 'pending',
    updatedAt: Date.now(),
    lastError: undefined,
  }
  writeQueue(queue)
}

export function getSendQueueItem(clientId: string): SendQueueItem | null {
  const queue = readQueue()
  return queue.find((entry) => entry.clientId === clientId) ?? null
}
