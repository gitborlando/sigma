import type { AppType } from '@sigma/server/rpc'
import { hc } from 'hono/client'

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export class NetworkError extends Error {
  constructor(cause: unknown) {
    super('Network request failed', { cause })
    this.name = 'NetworkError'
  }
}

export const apiFetch: typeof fetch = async (input, init) => {
  const response = await fetch(input, init).catch((cause) => {
    if (cause instanceof TypeError) throw new NetworkError(cause)
    throw cause
  })

  if (response.ok) return response

  const body = await response.json().catch(() => null)
  const error = body?.error ?? body

  throw new ApiError(
    response.status,
    error?.code ?? 'HTTP_ERROR',
    error?.message ?? response.statusText,
    error?.details,
  )
}

export const api = hc<AppType>('/api', { fetch: apiFetch })

export const buildCollabUrl = () =>
  `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/collab`
