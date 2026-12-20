import { test } from 'node:test'
import assert from 'node:assert/strict'
import axios, { AxiosError } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { createServer } from 'vite'
test('Spring 응답, 역할별 토큰, PIN 실패와 세션 만료', async () => {
  const storage = new Map()
  globalThis.sessionStorage = {
    getItem: (k) => storage.get(k),
    setItem: (k, v) => storage.set(k, v),
    removeItem: (k) => storage.delete(k),
  }
  globalThis.window = new EventTarget()
  let expired = false
  window.addEventListener('session-expired', () => (expired = true))
  const vite = await createServer({
    configFile: false,
    server: { middlewareMode: true, hmr: false, watch: null },
    optimizeDeps: { noDiscovery: true },
  })
  const old = axios.defaults.adapter
  const calls = []
  try {
    axios.defaults.adapter = async (config) => {
      calls.push(config)
      const code = config.url.slice(1)
      if (code === 'OFFLINE') throw new AxiosError('Network Error', 'ERR_NETWORK', config)
      if (['PIN_MISMATCH', 'LOGIN_FAILED', 'UNAUTHORIZED'].includes(code))
        throw new AxiosError('401', undefined, config, undefined, {
          status: 401,
          data: { code, message: 'denied' },
        })
      return { status: 200, headers: {}, config, data: { isSuccess: true, result: { testValue: 42 } } }
    }
    setActivePinia(createPinia())
    const { api, fieldErrors, guardian, message, ApiError } = await vite.ssrLoadModule('/src/api.ts')
    const { useAuth } = await vite.ssrLoadModule('/src/stores/auth.ts')
    const auth = useAuth()
    auth.login('test-member')
    auth.guardian = 'test-guardian'
    assert.deepEqual(await api('/profiles'), { testValue: 42 })
    await guardian('/reports')
    assert.equal(calls[0].timeout, 20000)
    assert.equal(calls[0].headers.Authorization, 'Bearer test-member')
    assert.equal(calls[1].headers.Authorization, 'Bearer test-guardian')
    await api('/slow', 'POST', {}, 'member', 35000)
    assert.equal(calls.pop().timeout, 35000)
    await assert.rejects(api('/OFFLINE'), { code: 'NETWORK', status: 0 })
    calls.pop()
    const invalid = new ApiError(
      '입력값 오류',
      'INVALID_INPUT',
      [{ field: 'child.nickname', reason: '필수' }],
      400,
    )
    assert.deepEqual(fieldErrors(invalid), { 'child.nickname': '필수' })
    assert.equal(message(invalid, false), '입력값 오류')
    await assert.rejects(api('/LOGIN_FAILED', 'POST', {}, 'public'))
    assert.equal(calls[2].headers.Authorization, undefined)
    await assert.rejects(api('/PIN_MISMATCH', 'POST'))
    assert.equal(auth.member, 'test-member')
    assert(!expired)
    auth.child(1)
    assert.equal(auth.guardian, '')
    await assert.rejects(guardian('/reports'))
    assert.equal(calls.length, 4)
    await assert.rejects(api('/UNAUTHORIZED'))
    assert(expired)
    assert.equal(storage.size, 0)
  } finally {
    axios.defaults.adapter = old
    await vite.close()
  }
})
