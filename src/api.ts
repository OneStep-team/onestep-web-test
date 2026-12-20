import axios from 'axios'
import { useAuth } from './stores/auth'
type Scope = 'public' | 'member' | 'guardian'
const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080/api',
  timeout: 20000,
})
export class ApiError extends Error {
  constructor(
    message: string,
    public code = '',
    public result?: { remainingCount?: number; lockedUntil?: string } | { field: string; reason: string }[],
    public status = 0,
  ) {
    super(message)
  }
}
const messages: Record<number, string> = {
  400: '입력 내용을 확인해 주세요.',
  401: '로그인이 필요해요.',
  403: '접근 권한이 없어요.',
  404: '정보를 찾지 못했어요.',
  409: '현재 상태에서는 진행할 수 없어요.',
  413: '음성 파일이 너무 커요. 더 짧게 말해 볼까요?',
  423: '잠시 후 다시 시도해 주세요.',
  500: '서버 오류가 발생했어요.',
  503: '잠시 후 다시 시도해 주세요.',
}
export function fieldErrors(e: unknown): Record<string, string> {
  if (!(e instanceof ApiError) || !Array.isArray(e.result)) return {}
  return Object.fromEntries(e.result.map((x) => [x.field, x.reason]))
}
export function message(e: unknown, withFields = true) {
  return e instanceof ApiError
    ? [e.message, ...(withFields && Array.isArray(e.result) ? e.result.map((x) => x.reason) : [])].join(' ')
    : '잠시 후 다시 시도해 주세요.'
}
export async function api<T = void>(
  url: string,
  method = 'GET',
  data?: unknown,
  scope: Scope = 'member',
  timeout = 20000,
): Promise<T> {
  const auth = useAuth()
  const token = scope === 'public' ? '' : auth[scope]
  if (scope !== 'public' && !token) throw new ApiError('다시 로그인해 주세요.')
  if (import.meta.env.DEV && auth.demo) return (await import('./demo')).respond(url, method, data) as T
  try {
    const { data: body } = await http.request({
      url,
      method,
      data,
      timeout,
      headers: token ? { Authorization: 'Bearer ' + token } : {},
    })
    if (!body.isSuccess) throw new ApiError(body.message, body.code, body.result)
    if (scope !== 'public' && auth[scope] !== token) throw new ApiError('접근 시간이 끝났어요.')
    return body.result as T
  } catch (e) {
    if (!axios.isAxiosError(e)) throw e
    const status = e.response?.status || 0,
      body = e.response?.data
    if (status === 401 && body?.code === 'UNAUTHORIZED' && scope !== 'public' && auth[scope] === token) {
      auth.logout()
      window.dispatchEvent(new Event('session-expired'))
    }
    throw new ApiError(
      body?.message ||
        messages[status] ||
        (e.code === 'ECONNABORTED'
          ? '응답이 늦어지고 있어요. 다시 시도해 주세요.'
          : '서버 연결을 확인해 주세요.'),
      body?.code || (e.response ? '' : 'NETWORK'),
      body?.result,
      status,
    )
  }
}
export const guardian = <T = void>(path: string, method = 'GET', data?: unknown) =>
  api<T>(path, method, data, 'guardian')
