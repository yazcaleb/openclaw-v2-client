type RetryOptions = {
  attempts?: number
  baseDelayMs?: number
  maxDelayMs?: number
  signal?: AbortSignal
  shouldRetry?: (error: unknown, attempt: number) => boolean
}

function toError(error: unknown): Error {
  if (error instanceof Error) return error
  return new Error(String(error))
}

function isAbortLikeError(error: unknown): boolean {
  if (error instanceof DOMException && error.name === 'AbortError') return true
  const message = toError(error).message.toLowerCase()
  return message.includes('aborted') || message.includes('abort')
}

async function delay(ms: number, signal?: AbortSignal): Promise<void> {
  if (ms <= 0) return
  await new Promise<void>((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error('Retry aborted'))
      return
    }

    const timer = setTimeout(() => {
      cleanup()
      resolve()
    }, ms)

    function onAbort() {
      cleanup()
      reject(new Error('Retry aborted'))
    }

    function cleanup() {
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
    }

    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export async function withRetry<T>(
  operation: (attempt: number) => Promise<T>,
  options: RetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, options.attempts ?? 3)
  const baseDelayMs = Math.max(0, options.baseDelayMs ?? 500)
  const maxDelayMs = Math.max(baseDelayMs, options.maxDelayMs ?? 2_000)
  const shouldRetry = options.shouldRetry

  let lastError: unknown = null
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    if (options.signal?.aborted) {
      throw new Error('Retry aborted')
    }

    try {
      return await operation(attempt)
    } catch (error) {
      lastError = error
      if (attempt >= attempts) break
      if (isAbortLikeError(error)) throw error
      if (shouldRetry && !shouldRetry(error, attempt)) throw error

      const delayMs = Math.min(maxDelayMs, baseDelayMs * 2 ** (attempt - 1))
      await delay(delayMs, options.signal)
    }
  }

  throw toError(lastError)
}
