import { createFileRoute } from '@tanstack/react-router'
import { useState } from 'react'
import { CodeBlock } from '../components/prompt-kit/code-block'

export const Route = createFileRoute('/connect')({
  component: ConnectRoute,
})

function ConnectRoute() {
  const [checking, setChecking] = useState(false)
  const [status, setStatus] = useState<{
    ok: boolean
    error?: string
    category?: string
    url?: string
  } | null>(null)

  async function testConnection() {
    setChecking(true)
    try {
      const response = await fetch('/api/ping')
      const data = (await response.json().catch(() => ({}))) as {
        ok?: boolean
        error?: string
        category?: string
        url?: string
      }
      setStatus({
        ok: Boolean(data.ok),
        error: data.error,
        category: data.category,
        url: data.url,
      })
    } catch (error) {
      setStatus({
        ok: false,
        error: error instanceof Error ? error.message : String(error),
        category: 'network',
      })
    } finally {
      setChecking(false)
    }
  }

  return (
    <div className="min-h-screen bg-primary-50 text-primary-900">
      <div className="max-w-2xl mx-auto px-6 py-10 space-y-8">
        <div className="space-y-3">
          <h1 className="text-3xl font-medium tracking-[-0.02em] text-center mb-2 text-balance">
            Connect to WebClaw
          </h1>
          <p className="text-primary-700 text-pretty">
            Configure this server once, then use WebClaw anywhere as your remote
            OpenClaw client.
          </p>
        </div>

        <div className="space-y-4 text-primary-700">
          <p>
            At the root of the project, create a new file named{' '}
            <code className="inline-code">.env.local</code>.
          </p>
          <div className="space-y-3">
            <p>Paste this into it:</p>
            <CodeBlock
              content={`CLAWDBOT_GATEWAY_URL=wss://your-vps-host:18789\nCLAWDBOT_GATEWAY_TOKEN=YOUR_TOKEN_HERE`}
              ariaLabel="Copy gateway token example"
              language="bash"
            />
            <p className="text-primary-600 text-sm">or:</p>
            <CodeBlock
              content="CLAWDBOT_GATEWAY_PASSWORD=YOUR_PASSWORD_HERE"
              ariaLabel="Copy gateway password example"
              language="bash"
            />
          </div>
          <p>
            Environment variables are loaded at startup. Restart your dev
            server:
          </p>
          <CodeBlock
            content="pnpm dev"
            ariaLabel="Copy pnpm dev"
            language="bash"
          />
          <p>Then refresh this page and test the connection.</p>
        </div>

        <div className="space-y-3 rounded-lg border border-primary-200 bg-surface px-4 py-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm text-primary-800 font-medium">Gateway health check</p>
            <button
              type="button"
              disabled={checking}
              onClick={() => {
                void testConnection()
              }}
              className="rounded border border-primary-300 px-3 py-1 text-sm text-primary-800 hover:bg-primary-100 disabled:opacity-60"
            >
              {checking ? 'Checking...' : 'Test Connection'}
            </button>
          </div>
          {status ? (
            status.ok ? (
              <div className="text-sm text-green-700 text-pretty">
                Connected{status.url ? ` to ${status.url}` : ''}.
              </div>
            ) : (
              <div className="space-y-1">
                <div className="text-sm text-red-700 text-pretty">
                  {status.error || 'Gateway check failed'}
                </div>
                {status.category ? (
                  <div className="text-xs text-primary-600 tabular-nums">
                    category: {status.category}
                  </div>
                ) : null}
              </div>
            )
          ) : (
            <p className="text-sm text-primary-600">No check run yet.</p>
          )}
        </div>

        <div className="space-y-3 rounded-lg border border-primary-200 bg-primary-100 px-4 py-3 text-primary-700 text-sm">
          <p className="text-primary-900 font-medium">
            Where to find these values
          </p>
          <div className="space-y-3">
            <p>
              <code className="inline-code">CLAWDBOT_GATEWAY_URL</code>
              <br />
              Your OpenClaw gateway endpoint (default is
              <code className="inline-code">ws://127.0.0.1:18789</code>).
              For remote machines, prefer
              <code className="inline-code">wss://</code>.
            </p>
            <p>
              <code className="inline-code">CLAWDBOT_GATEWAY_TOKEN</code>{' '}
              (recommended)
              <br />
              Matches your Gateway token (
              <code className="inline-code">gateway.auth.token</code> or
              <code className="inline-code">OPENCLAW_GATEWAY_TOKEN</code>).
            </p>
            <p>
              <code className="inline-code">CLAWDBOT_GATEWAY_PASSWORD</code>{' '}
              (fallback)
              <br />
              Matches your Gateway password (
              <code className="inline-code">gateway.auth.password</code>).
            </p>
          </div>
          <p>
            Gateway docs:{' '}
            <a
              className="text-primary-700 hover:text-primary-900 underline"
              href="https://docs.openclaw.ai/gateway"
              target="_blank"
              rel="noreferrer"
            >
              https://docs.openclaw.ai/gateway
            </a>
          </p>
          <div className="space-y-2 pt-1">
            <p className="text-primary-900 font-medium">Troubleshooting</p>
            <ul className="list-disc pl-5 space-y-1 text-primary-700 text-pretty">
              <li>
                <span className="font-medium">auth</span>: token/password mismatch,
                or device pairing required
              </li>
              <li>
                <span className="font-medium">network</span>: wrong host/port,
                firewall, or gateway not running
              </li>
              <li>
                <span className="font-medium">timeout</span>: high latency path,
                TLS/proxy issues, or overloaded VPS
              </li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  )
}
