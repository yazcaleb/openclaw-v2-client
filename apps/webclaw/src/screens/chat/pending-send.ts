import type { GatewayMessage } from './types'
import type { AttachmentFile } from '@/components/attachment-button'

export type PendingSendPayload = {
  sessionKey: string
  friendlyId: string
  message: string
  optimisticMessage: GatewayMessage
  attachments?: Array<AttachmentFile>
}

let pendingSendQueue: Array<PendingSendPayload> = []
let pendingGeneration = false
let recentSession: { friendlyId: string; at: number } | null = null

export function stashPendingSend(payload: PendingSendPayload) {
  pendingSendQueue.push(payload)
}

export function hasPendingSend() {
  return pendingSendQueue.length > 0
}

export function setPendingGeneration(value: boolean) {
  pendingGeneration = value
}

export function hasPendingGeneration() {
  return pendingGeneration
}

export function resetPendingSend() {
  pendingSendQueue = []
  pendingGeneration = false
}

export function clearPendingSendForSession(
  sessionKey: string,
  friendlyId: string,
) {
  pendingSendQueue = pendingSendQueue.filter((pendingSend) => {
    if (sessionKey && pendingSend.sessionKey === sessionKey) {
      return false
    }
    if (friendlyId && pendingSend.friendlyId === friendlyId) {
      return false
    }
    return true
  })

  if (pendingSendQueue.length === 0) {
    pendingGeneration = false
  }
}

export function setRecentSession(friendlyId: string) {
  recentSession = { friendlyId, at: Date.now() }
}

export function isRecentSession(friendlyId: string, maxAgeMs = 15000) {
  if (!recentSession) return false
  if (recentSession.friendlyId !== friendlyId) return false
  if (Date.now() - recentSession.at > maxAgeMs) return false
  return true
}

export function consumePendingSend(
  sessionKey: string,
  friendlyId?: string,
): PendingSendPayload | null {
  const index = pendingSendQueue.findIndex((pendingSend) => {
    if (sessionKey && pendingSend.sessionKey === sessionKey) {
      return true
    }
    if (friendlyId && pendingSend.friendlyId === friendlyId) {
      return true
    }
    return false
  })

  if (index < 0) return null

  const [payload] = pendingSendQueue.splice(index, 1)
  return payload
}
