import { createFileRoute } from '@tanstack/react-router'
import { acquireGatewayClient, gatewayRpcShared } from '../../server/gateway'

type StreamEventPayload = {
  event: string
  payload?: unknown
  seq?: number
  stateVersion?: number
}

export const Route = createFileRoute('/api/stream')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const url = new URL(request.url)
        const sessionKey = url.searchParams.get('sessionKey')?.trim() || ''
        const friendlyId = url.searchParams.get('friendlyId')?.trim() || ''
        const requestLastEventId =
          request.headers.get('last-event-id') ||
          url.searchParams.get('lastEventId') ||
          ''
        const parsedLastEventId = Number.parseInt(requestLastEventId, 10)
        const encoder = new TextEncoder()

        let releaseClient: (() => void) | null = null
        let closed = false
        let reconnectTimer: ReturnType<typeof setTimeout> | null = null
        let reconnectAttempt = 0
        let nextEventId = Number.isFinite(parsedLastEventId)
          ? Math.max(0, parsedLastEventId) + 1
          : 1

        const stream = new ReadableStream({
          start(controller) {
            function send(data: StreamEventPayload) {
              if (closed) return
              try {
                controller.enqueue(
                  encoder.encode(
                    `id: ${String(nextEventId++)}\ndata: ${JSON.stringify(data)}\n\n`,
                  ),
                )
              } catch {
                closed = true
              }
            }

            const key = sessionKey || friendlyId

            function scheduleReconnect() {
              if (closed || !key || reconnectTimer) return
              reconnectAttempt += 1
              const backoff = Math.min(15_000, 500 * 2 ** (reconnectAttempt - 1))
              reconnectTimer = setTimeout(() => {
                reconnectTimer = null
                void connectGatewayClient()
              }, backoff)
            }

            async function connectGatewayClient() {
              if (closed || !key) return
              releaseClient?.()
              releaseClient = null

              try {
                const handle = await acquireGatewayClient(key, {
                  onEvent(event) {
                    send({
                      event: event.event,
                      payload: event.payload,
                      seq: event.seq,
                      stateVersion: event.stateVersion,
                    })
                  },
                  onError(error) {
                    send({ event: 'error', payload: error.message })
                    scheduleReconnect()
                  },
                })

                reconnectAttempt = 0
                releaseClient = handle.release

                if (sessionKey) {
                  void gatewayRpcShared(
                    'chat.history',
                    { sessionKey, limit: 1 },
                    sessionKey,
                  )
                }
              } catch (error: unknown) {
                const message =
                  error instanceof Error ? error.message : String(error)
                send({ event: 'error', payload: message })
                scheduleReconnect()
              }
            }

            const heartbeat = setInterval(() => {
              controller.enqueue(encoder.encode('event: ping\ndata: {}\n\n'))
            }, 15000)

            if (key) {
              void connectGatewayClient()
            }

            request.signal.addEventListener(
              'abort',
              () => {
                if (closed) return
                closed = true
                if (reconnectTimer) {
                  clearTimeout(reconnectTimer)
                  reconnectTimer = null
                }
                clearInterval(heartbeat)
                releaseClient?.()
                try {
                  controller.close()
                } catch {
                  return
                }
              },
              { once: true },
            )
          },
          cancel() {
            if (closed) return
            closed = true
            if (reconnectTimer) {
              clearTimeout(reconnectTimer)
              reconnectTimer = null
            }
            releaseClient?.()
          },
        })

        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream',
            'Cache-Control': 'no-cache',
            Connection: 'keep-alive',
          },
        })
      },
    },
  },
})
