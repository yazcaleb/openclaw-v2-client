import { MessageStatus } from './message-status'

type GatewayStatusMessageProps = {
  state: 'checking' | 'error' | 'offline' | 'reconnecting'
  error?: string | null
  onRetry?: () => void
  className?: string
}

export function GatewayStatusMessage({
  state,
  error,
  onRetry,
  className,
}: GatewayStatusMessageProps) {
  const isChecking = state === 'checking'
  const isOffline = state === 'offline'
  const isReconnecting = state === 'reconnecting'

  const title = isChecking
    ? 'Checking gateway connection...'
    : isOffline
      ? 'You are offline'
      : isReconnecting
        ? 'Reconnecting to OpenClaw gateway...'
        : 'OpenClaw gateway is unreachable'
  const description = isChecking
    ? 'This dashboard needs access to the OpenClaw gateway configured by your server environment variables.'
    : isOffline
      ? 'Reconnect to the internet and we will retry the gateway connection automatically.'
      : isReconnecting
        ? 'We are attempting to restore the gateway connection.'
        : ''
  return (
    <MessageStatus
      title={title}
      description={
        isChecking ? (
          description
        ) : (
          <>
            We could not reach the gateway from the dashboard server. Start the
            gateway and confirm your server environment has{' '}
            <span className="font-mono">CLAWDBOT_GATEWAY_URL</span> plus{' '}
            <span className="font-mono">CLAWDBOT_GATEWAY_TOKEN</span> (or{' '}
            <span className="font-mono">CLAWDBOT_GATEWAY_PASSWORD</span>).
          </>
        )
      }
      detail={isChecking ? null : error}
      actionLabel={isChecking ? undefined : isReconnecting ? undefined : 'Retry'}
      onAction={isChecking || isReconnecting ? undefined : onRetry}
      className={className}
    />
  )
}
