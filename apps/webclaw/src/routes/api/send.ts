import { randomUUID } from 'node:crypto'
import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'
import { gatewayRpc, gatewayRpcShared } from '../../server/gateway'

const MAX_ATTACHMENTS = 5
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024

const ALLOWED_EXACT_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/gif',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'application/json',
])

function isAllowedMimeType(mimeType: string): boolean {
  if (ALLOWED_EXACT_MIME_TYPES.has(mimeType)) return true
  if (mimeType.startsWith('audio/')) return true
  if (mimeType.startsWith('video/')) return true
  return false
}

function decodeBase64ByteLength(content: string): number {
  try {
    return Buffer.from(content, 'base64').byteLength
  } catch {
    return -1
  }
}

type SessionsResolveResponse = {
  ok?: boolean
  key?: string
}

export const Route = createFileRoute('/api/send')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const body = (await request.json().catch(() => ({}))) as Record<
            string,
            unknown
          >

          const rawSessionKey =
            typeof body.sessionKey === 'string' ? body.sessionKey.trim() : ''
          const friendlyId =
            typeof body.friendlyId === 'string' ? body.friendlyId.trim() : ''
          const message = String(body.message ?? '')
          const thinking =
            typeof body.thinking === 'string' ? body.thinking : undefined

          const rawAttachments = body.attachments
          if (rawAttachments !== undefined && !Array.isArray(rawAttachments)) {
            return json({ ok: false, error: 'invalid attachments payload' }, { status: 400 })
          }

          const attachments: Array<{ mimeType: string; content: string }> = []
          if (Array.isArray(rawAttachments)) {
            if (rawAttachments.length > MAX_ATTACHMENTS) {
              return json(
                {
                  ok: false,
                  error: `too many attachments (max ${MAX_ATTACHMENTS})`,
                },
                { status: 413 },
              )
            }

            for (const attachment of rawAttachments) {
              if (!attachment || typeof attachment !== 'object') {
                return json(
                  { ok: false, error: 'invalid attachment item' },
                  { status: 400 },
                )
              }

              const candidate = attachment as {
                mimeType?: unknown
                content?: unknown
              }
              const mimeTypeValue = candidate.mimeType
              const contentValue = candidate.content

              const mimeType =
                typeof mimeTypeValue === 'string'
                  ? mimeTypeValue.trim().toLowerCase()
                  : ''
              const content =
                typeof contentValue === 'string' ? contentValue : ''

              if (!mimeType || !content) {
                return json(
                  { ok: false, error: 'invalid attachment payload' },
                  { status: 400 },
                )
              }

              if (!isAllowedMimeType(mimeType)) {
                return json(
                  { ok: false, error: `unsupported attachment type: ${mimeType}` },
                  { status: 415 },
                )
              }

              const byteLength = decodeBase64ByteLength(content)
              if (byteLength < 0) {
                return json(
                  { ok: false, error: 'attachment is not valid base64' },
                  { status: 400 },
                )
              }

              if (byteLength > MAX_ATTACHMENT_BYTES) {
                return json(
                  {
                    ok: false,
                    error: `attachment exceeds 25MB limit: ${mimeType}`,
                  },
                  { status: 413 },
                )
              }

              attachments.push({ mimeType, content })
            }
          }

          if (!message.trim() && attachments.length === 0) {
            return json(
              { ok: false, error: 'message required' },
              { status: 400 },
            )
          }

          let sessionKey = rawSessionKey.length > 0 ? rawSessionKey : ''

          if (!sessionKey && friendlyId) {
            const resolved = await gatewayRpc<SessionsResolveResponse>(
              'sessions.resolve',
              {
                key: friendlyId,
                includeUnknown: true,
                includeGlobal: true,
              },
            )
            const resolvedKey =
              typeof resolved.key === 'string' ? resolved.key.trim() : ''
            if (resolvedKey.length === 0) {
              return json(
                { ok: false, error: 'session not found' },
                { status: 404 },
              )
            }
            sessionKey = resolvedKey
          }

          if (sessionKey.length === 0) {
            sessionKey = 'main'
          }

          const res = await gatewayRpcShared<{ runId: string }>(
            'chat.send',
            {
              sessionKey,
              message,
              thinking,
              attachments: attachments.length > 0 ? attachments : undefined,
              deliver: true,
              timeoutMs: 120_000,
              idempotencyKey:
                typeof body.idempotencyKey === 'string'
                  ? body.idempotencyKey
                  : randomUUID(),
            },
            sessionKey,
          )

          return json({ ok: true, ...res, sessionKey })
        } catch (err) {
          return json(
            {
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            },
            { status: 500 },
          )
        }
      },
    },
  },
})
