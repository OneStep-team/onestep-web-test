import { api, ApiError } from './api'
import type { SessionState } from './domain'

// 요청이 서버에서 처리됐는지 알 수 없는 오류. 세션을 조회해 현재 단계를 확인한다.
export const unsure = (e: unknown) => e instanceof ApiError && (e.code === 'NETWORK' || e.status === 409)
export const readSession = (id: number) => api<SessionState>('/game/sessions/' + id)

const key = 'one.letter'
export function trackLetter(id: number) {
  sessionStorage.setItem(key, String(id))
}
export function letterClosed() {
  sessionStorage.removeItem(key)
}
export async function finishLetter(id: number) {
  try {
    await api('/game/sessions/' + id + '/finish', 'POST')
  } catch (e) {
    if (!unsure(e) || (await readSession(id)).status !== 'DONE') throw e
  }
  letterClosed()
}
// 새로고침이나 오류로 끝내지 못한 영상편지를 마을에서 마무리한다.
export async function closeLeftLetter() {
  const id = Number(sessionStorage.getItem(key))
  if (!id) return
  try {
    const { status } = await readSession(id)
    if (status === 'READY' || status === 'CALL') await finishLetter(id)
    else letterClosed()
  } catch (e) {
    if (e instanceof ApiError && [403, 404].includes(e.status)) letterClosed()
  }
}
