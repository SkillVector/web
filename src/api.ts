/// <reference types="vite/client" />

const base = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '')
export const roleNames = { student: '学生', teacher: '教职工', recruiter: '招聘者' } as const
export type Role = keyof typeof roleNames
export type User = { id: string; display_name: string; email: string; role: Role; developer?: boolean }
type RequestOptions<T> = RequestInit & { read?: (response: Response) => Promise<T> }
export type Api = <T>(path: string, options?: RequestOptions<T>) => Promise<T>
export type Session = { user: User; api: Api; expiresAt: number; logout: () => void }

async function request<T>(path: string, { read, ...options }: RequestOptions<T>, token?: string, expired?: () => void): Promise<T> {
  const headers = new Headers(options.headers)
  if (!headers.has('Accept')) headers.set('Accept', 'application/json')
  if (typeof options.body === 'string') headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)
  let response: Response
  try {
    response = await fetch(base + path, { ...options, headers, redirect: 'error', cache: 'no-store' })
  } catch {
    throw new Error('无法连接服务器，请检查网络或服务配置。')
  }
  if (response.status === 401) expired?.()
  if (response.ok && read) return read(response)
  const json = response.headers.get('Content-Type')?.includes('application/json')
  const data = json ? await response.json() : undefined
  if (!response.ok) throw new Error(data?.error?.message || `请求失败（HTTP ${response.status}）。`)
  if (!json && response.status !== 204 && response.status !== 201) throw new Error('服务响应异常，请检查接口地址。')
  return data
}

// A null session requires first-login password setup. No token is issued yet.
export async function login(fields: FormData, onEnd: (reason: string) => void): Promise<Session | null> {
  const result = await request<{ must_change_password?: boolean; access_token?: string; expires_at: number }>(
    '/auth/login', { method: 'POST', body: JSON.stringify(Object.fromEntries(fields)) },
  )
  if (result.must_change_password) return null
  const token = result.access_token
  const expiresAt = result.expires_at * 1000
  if (!token || !Number.isFinite(expiresAt)) throw new Error('服务没有返回有效登录凭据。')
  const controller = new AbortController()
  function end(reason: string) {
    if (controller.signal.aborted) return
    controller.abort()
    onEnd(reason)
  }
  const expired = () => end('登录已失效，请重新登录。')
  const api: Api = (path, options = {}) => {
    if (Date.now() >= expiresAt) expired()
    controller.signal.throwIfAborted()
    const signal = options.signal ? AbortSignal.any([controller.signal, options.signal]) : controller.signal
    return request(path, { ...options, signal }, token, expired)
  }
  const user = await api<User>('/me')
  if (!user?.id || !Object.hasOwn(roleNames, user.role)) throw new Error('当前账号身份不受支持。')
  return { user, api, expiresAt, logout() {
    end('')
    void request('/auth/logout', { method: 'POST', keepalive: true }, token).catch(() => {
      // Local logout is immediate even while offline; server sessions also expire.
    })
  } }
}
