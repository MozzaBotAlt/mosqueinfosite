export const DISPLAY_TOKEN_KEY = 'mosque_display_token'
export const DISPLAY_CLIENT_KEY = 'mosque_display_client'
export const MANAGER_TOKEN_KEY = 'mosque_manager_token'
export const OWNER_TOKEN_KEY = 'mosque_owner_token'
export const DEVICE_KEY = 'mosque_device_id'

const apiBase = (process.env.NEXT_PUBLIC_MOSQUE_API_BASE || 'https://gapim.onrender.com/mosqueinfosite/api').replace(/\/+$/, '')

export class TenantApiError extends Error {
  constructor(message: string, public readonly status: number) {
    super(message)
  }
}

export async function tenantRequest<T>(path: string, options: { method?: string; token?: string; body?: unknown } = {}): Promise<T> {
  const headers = new Headers({ Accept: 'application/json' })
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`)
  if (options.body !== undefined) headers.set('Content-Type', 'application/json')
  const response = await fetch(`${apiBase}/${path}`, {
    method: options.method || 'GET',
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: 'no-store',
    signal: AbortSignal.timeout(15000),
  })
  let result: unknown
  try {
    result = await response.json()
  } catch {
    throw new TenantApiError(`Backend returned an invalid response (${response.status})`, response.status)
  }
  if (!response.ok) {
    const message = result && typeof result === 'object' && 'error' in result && typeof result.error === 'string'
      ? result.error : `Request failed (${response.status})`
    throw new TenantApiError(message, response.status)
  }
  return result as T
}

export type TenantSession = { token: string; clientKey: string; folderPath: string }
