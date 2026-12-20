import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

// Exercise failure states without locking a real account or changing local records.
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const p = await browser.newPage({ viewport: { width: 360, height: 740 } })
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  const origin = 'http://localhost:5173'
  let login = 0,
    profile = 0,
    pin = 0
  await p.route('**/*', async (route) => {
    const req = route.request(),
      url = new URL(req.url())
    if (url.origin === origin) return route.continue()
    if (!url.pathname.includes('/api/')) return route.abort()
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization,content-type',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
    }
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers })
    const send = (status, code, message, result) =>
      route.fulfill({ headers, status, json: { isSuccess: status === 200, code, message, result } })
    if (url.pathname.endsWith('/auth/login')) {
      if (++login === 1) return route.abort('internetdisconnected')
      if (login === 2) return send(401, 'LOGIN_FAILED', '로그인 정보를 확인하세요.')
      return send(200, 'OK', '', { role: 'MEMBER', accessToken: 'test-only' })
    }
    if (url.pathname.endsWith('/profiles')) {
      if (++profile === 1) return send(503, 'UNAVAILABLE', '잠시 후 다시 시도하세요.')
      return send(200, 'OK', '', {
        guardian: { name: '테스트' },
        children: [{ nickname: '새싹', childId: 1 }],
      })
    }
    if (url.pathname.endsWith('/profiles/guardian')) {
      if (++pin === 1) return send(401, 'PIN_MISMATCH', '다시 확인하세요.', { remainingCount: 2 })
      if (pin === 2)
        return send(423, 'PIN_LOCKED', '잠시 기다려 주세요.', {
          lockedUntil: new Date(Date.now() + 2000).toISOString(),
        })
      return send(401, 'UNAUTHORIZED', '인증이 필요합니다.')
    }
    return route.abort()
  })
  await p.goto(origin + '/login')
  const input = p.locator('form input'),
    submit = p.locator('form button[type=submit]')
  await input.first().fill('qa@example.invalid')
  await input.nth(1).fill('placeholder')
  await submit.click()
  await p.getByText('서버 연결을 확인해 주세요.').waitFor()
  await submit.click()
  await p.getByText('로그인 정보를 확인하세요.').waitFor()
  await submit.click()
  await p.getByText('다시 시도', { exact: true }).click()
  await p.getByText('보호자 공간').click()
  const verify = async () => {
    await p.locator('dialog input').fill('1111')
    await submit.click()
  }
  await verify()
  await p.getByText('남은 횟수 2회', { exact: false }).waitFor()
  await verify()
  await p.getByText('초 후 다시 시도', { exact: false }).waitFor()
  assert(await submit.isDisabled())
  await verify()
  await p.waitForURL('**/login')
  await p.goto(origin + '/guardian')
  await p.waitForURL('**/login')
  assert.equal(pin, 3)
  assert.deepEqual(errors, [])
  console.log('NETWORK, RETRY, PIN LOCK AND SESSION EXPIRY PASS')
} finally {
  await browser.close()
}
