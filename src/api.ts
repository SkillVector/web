/// <reference types="vite/client" />

// Optional same-origin API deployment; the static client works without it.
const base = import.meta.env.VITE_API_BASE_URL?.replace(/\/$/, '')
export const apiEnabled = Boolean(base)

export async function api(path: string, token: string, body?: unknown) {
  if (!base) throw new Error('AI 服务尚未连接。当前问题仅保留在本页。')
  const response = await fetch(`${base}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: {
      Accept: 'application/json',
      ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!response.ok) throw new Error(response.status === 401 ? '请先登录，再向助手提问。' : `服务请求失败（HTTP ${response.status}）。`)
  return response.json()
}
