import { createFileRoute } from '@tanstack/react-router'
import { json } from '@tanstack/react-start'
import { gatewayConnectCheck } from '../../server/gateway'

type PingCategory = 'auth' | 'network' | 'timeout' | 'config' | 'unknown'

function detectPingCategory(message: string): PingCategory {
  const normalized = message.toLowerCase()
  if (normalized.includes('missing gateway auth')) return 'config'
  if (
    normalized.includes('auth') ||
    normalized.includes('token') ||
    normalized.includes('password') ||
    normalized.includes('unauthorized') ||
    normalized.includes('forbidden') ||
    normalized.includes('policy violation') ||
    normalized.includes('pairing')
  ) {
    return 'auth'
  }
  if (normalized.includes('timeout')) return 'timeout'
  if (
    normalized.includes('econnrefused') ||
    normalized.includes('enotfound') ||
    normalized.includes('network') ||
    normalized.includes('websocket error')
  ) {
    return 'network'
  }
  return 'unknown'
}

export const Route = createFileRoute('/api/ping')({
  server: {
    handlers: {
      GET: async () => {
        try {
          await gatewayConnectCheck()
          return json({
            ok: true,
            url:
              process.env.CLAWDBOT_GATEWAY_URL?.trim() ||
              'ws://127.0.0.1:18789',
          })
        } catch (err) {
          const errorMessage = err instanceof Error ? err.message : String(err)
          const category = detectPingCategory(errorMessage)
          return json(
            {
              ok: false,
              error: errorMessage,
              category,
              pairingRequired: errorMessage.toLowerCase().includes('pairing'),
            },
            { status: 503 },
          )
        }
      },
    },
  },
})
