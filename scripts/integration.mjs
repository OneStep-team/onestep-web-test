import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync, unlinkSync, rmdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
const { STEP_EMAIL: email, STEP_PASSWORD: password, STEP_PIN: pin } = process.env
assert(email && password && pin, 'Set STEP_EMAIL, STEP_PASSWORD and STEP_PIN')
const mode = process.argv[2] || 'full'
assert(['guardian', 'signup', 'full', 'reports', 'village', 'silence', 'smile'].includes(mode))
const health = await (await fetch('http://localhost:8081/api/ai/health')).json()
assert.equal(health.status, 'UP')
assert.equal(health.apiKeyConfigured, false, 'Only run against a local keyless AI server')
const seen = new Set()
const errors = []
const origin = 'http://localhost:5173'
const server = 'http://localhost:8080/api'
const dir = mkdtempSync(join(tmpdir(), 'onestep-'))
const wav = join(dir, 'sample.wav')
const rate = 48000,
  n = rate * 6,
  buf = Buffer.alloc(44 + 2 * n)
buf.write('RIFF')
buf.writeUInt32LE(36 + 2 * n, 4)
buf.write('WAVEfmt ', 8)
buf.writeUInt32LE(16, 16)
buf.writeUInt16LE(1, 20)
buf.writeUInt16LE(1, 22)
buf.writeUInt32LE(rate, 24)
buf.writeUInt32LE(rate * 2, 28)
buf.writeUInt16LE(2, 32)
buf.writeUInt16LE(16, 34)
buf.write('data', 36)
buf.writeUInt32LE(n * 2, 40)
for (let i = mode === 'silence' ? n : rate; i < 3 * rate; i++)
  buf.writeInt16LE(Math.round(16000 * Math.sin((i * 2 * Math.PI * 300) / rate)), 44 + i * 2)
writeFileSync(wav, buf)
// Chrome supplies generated frames and a 300 Hz tone or silence. Never open physical devices.
const b = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-unsafe-swiftshader',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
    '--use-file-for-fake-audio-capture=' + wav,
  ],
})
const p = await b.newPage({ viewport: { width: 1280, height: 800 } })
p.setDefaultTimeout(25000)
const exact = (name) => p.getByText(name, { exact: true }).first(),
  click = (name) => exact(name).click()
const loc = (s) => p.locator(s)
const input = (i, v) => loc('form input').nth(i).fill(v)
const resp = (path) => p.waitForResponse((r) => r.url() === server + path, { timeout: 65000 })
const check = async (r) => {
  const d = await r.json()
  if (!r.ok() || !d.isSuccess) {
    console.log(d.code)
    throw Error('api ' + r.status())
  }
  return d.result
}
const calls = []
p.on('pageerror', (e) => errors.push(e.name))
p.on('response', (r) => {
  if (r.url().startsWith(server)) {
    calls.push(r)
    console.log(r.status(), r.url().slice(server.length))
  } else if (r.status() >= 400) console.log('resource', r.status(), new URL(r.url()).pathname)
})
p.on('requestfailed', (r) => console.log('failed', new URL(r.url()).pathname, r.failure()?.errorText))
await p.route('**/*', (r) => {
  const u = new URL(r.request().url())
  return [origin, 'http://localhost:8080', 'https://storage.googleapis.com', 'data:', 'blob:'].includes(
    u.origin,
  ) || ['data:', 'blob:'].includes(u.protocol)
    ? r.continue()
    : r.abort()
})
// Isolated fixture: only substitute the face detector output in this Chrome page.
// Classification, recording, API requests and responses are unchanged.
const smile = mode === 'smile'
if (smile)
  await p.route(origin + '/mediapipe-client/src/useVideoLetterAi.js*', async (route) => {
    const response = await route.fetch()
    const js = await response.text()
    const call = 'landmarker.detectForVideo(videoElement, nowMs)'
    assert(js.includes(call), 'Detector call changed')
    const frame = {
      faceLandmarks: [
        Array.from({ length: 478 }, (_, i) => ({
          x: i === 33 || i === 362 ? 0.3 : i === 133 || i === 263 ? 0.7 : 0.54,
          y: 0.5,
          z: 0,
        })),
      ],
      faceBlendshapes: [
        {
          categories: ['mouthSmileLeft', 'mouthSmileRight', 'cheekSquintLeft', 'cheekSquintRight'].map(
            (categoryName) => ({ categoryName, score: 0.93 }),
          ),
        },
      ],
    }
    await route.fulfill({ response, body: js.replace(call, JSON.stringify(frame)) })
  })
async function run() {
  if (mode === 'signup') {
    await p.goto(origin + '/signup')
    await input(0, email)
    await input(1, password)
    await input(2, '테스트보호자')
    await loc('form select').selectOption({ index: 1 })
    await click('다음')
    await input(0, '새싹테스트')
    await input(1, '2018-01-01')
    await input(2, '그림 그리기')
    await loc('input[type=radio]').nth(1).check()
    await click('다음')
    await input(0, pin)
    await input(1, pin)
    await loc('input[type=checkbox]').check()
    const result = resp('/members')
    await click('가입하기')
    await check(await result)
    await p.waitForURL('**/login')
    console.log('SIGNUP OK')
  } else await p.goto(origin + '/login')
  await input(0, email)
  await input(1, password)
  const auth = resp('/auth/login')
  await loc('form button[type=submit]').click()
  assert.equal((await check(await auth)).role, 'MEMBER')
  await exact('보호자 공간').waitFor()
  console.log('LOGIN OK')
  const guardian = async () => {
    await loc('dialog input').fill(pin)
    const result = resp('/profiles/guardian')
    await click('확인')
    assert.equal((await check(await result)).role, 'GUARDIAN')
    await exact('연습 리포트').waitFor()
    console.log('PIN OK')
  }
  await click('보호자 공간')
  await guardian()
  const prev = await check(calls.find((r) => r.url() === server + '/reports'))
  for (const row of prev) seen.add(row.reportId)
  if (mode === 'guardian') {
    const title = '연습 확인 ' + Date.now()
    await p.getByLabel('리포트 상태').selectOption('DONE')
    if (prev.some((r) => r.status === 'DONE')) {
      seen.clear()
      await reports()
    }
    await click('연습 주제')
    await click('주제 추가')
    await click('AI로 초안 채우기')
    await p.getByLabel('연습할 상황').fill('놀이터에서 친구와 그네를 번갈아 타요.')
    const summary = resp('/topics/summarize')
    await click('초안 만들기')
    await check(await summary)
    await exact('초안 적용 전으로 되돌리기').waitFor()
    await loc('dialog input').fill(title)
    await loc('dialog select').nth(2).selectOption({ label: '차례 기다리기' })
    const added = resp('/topics')
    await click('저장')
    const result = await check(await added)
    await click(title)
    await loc('dialog input').fill(title + ' 수정')
    await click('저장')
    await exact(title + ' 수정').waitFor()
    await p.reload()
    await guardianPage()
    await p.getByLabel('주제 유형').selectOption('family')
    await p.getByLabel('주제 검색').fill(title)
    await click(title + ' 수정')
    await exact('주제 수정').waitFor()
    const loaded = calls.findLast((r) => r.url().match(/\/topics\/\d+$/) && r.request().method() === 'GET')
    const detail = await check(loaded)
    assert.equal(detail.title, title + ' 수정')
    if (result?.topicId) assert(loaded.url().endsWith('/' + result.topicId))
    await click('삭제')
    await click('삭제 확인')
    await loc('dialog').waitFor({ state: 'hidden' })
    await exact(title + ' 수정').waitFor({ state: 'hidden' })
    await click('내 정보')
    await exact('아이 정보 저장').waitFor()
    await p.getByLabel('계정 관리 항목').selectOption('pin')
    for (const [idx, v] of ['sample', '1234', '4567'].entries()) await loc('.security input').nth(idx).fill(v)
    await click('변경하기')
    await exact('새 값과 확인 입력이 일치하지 않아요.').waitFor()
    assert(!calls.some((r) => r.url().includes('/members/me') && r.request().method() !== 'GET'))
    console.log('GUARDIAN OK')
    return
  }
  async function guardianPage() {
    await loc('dialog input').fill(pin)
    await click('확인')
    await exact('주제 추가').waitFor()
  }
  if (mode === 'signup') return
  if (mode === 'reports') {
    seen.clear()
    return reports()
  }
  await click('아이 화면으로')
  const places = resp('/game/places')
  await click('마을에서 놀기')
  const list = await check(await places)
  console.log(
    'places',
    list.map((x) => [x.code, x.topics.length]),
  )
  await exact('마을 전경').waitFor({ timeout: 55000 })
  console.log('VILLAGE OK')
  if (mode === 'village') return
  const index = list.findIndex(
    (x) => x.topics.length && x.code === (mode === 'silence' || smile ? 'BAKERY' : 'PLAYGROUND'),
  )
  assert(index >= 0, 'no topics')
  await loc('.friends button').nth(index).click()
  const created = resp('/game/sessions')
  const topic = smile ? list[index].topics.findIndex((t) => t.npcEmotion === 'HAPPY') : 0
  assert(topic >= 0)
  await loc('dialog .listitem').nth(topic).click()
  const session = await check(await created)
  const base = '/game/sessions/' + session.sessionId
  let turn = session.turn
  for (let i = 1; i <= 3; i++) {
    await exact(i + ' / 4').waitFor()
    const choices = turn.choices
    let passed = false
    for (let j = 0; j < choices.length; j++) {
      const reply = resp(base + '/answers')
      await loc('.conversation .listitem').nth(j).click()
      const ans = await check(await reply)
      console.log('turn', i, ans.result)
      if (ans.result === 'CORRECT') {
        turn = ans.nextTurn
        passed = true
        break
      }
    }
    assert(passed)
  }
  await exact('4 / 4').waitFor()
  const closing = resp(base + '/closing')
  await loc('.conversation .listitem')
    .nth(turn.choices.findIndex((x) => x.closingChoice === 'VIDEO_LETTER'))
    .click()
  await check(await closing)
  await exact('영상편지 시작하기').waitFor()
  console.log('CHAT OK')
  await letter(base)
}
async function reports() {
  const latest = loc(
    'a[href^="/guardian/reports/"]' +
      [...seen].map((id) => ':not([href="/guardian/reports/' + id + '"])').join(''),
  ).first()
  await latest.waitFor({ timeout: 80000 })
  await latest.click()
  await exact('가정 미션').waitFor()
  const detail = await check(calls.findLast((r) => /\/reports\/\d+$/.test(r.url())))
  console.log('report', detail.status, !!detail.summary, Object.keys(detail.detail || {}))
  assert.equal(detail.status, 'DONE')
  assert(detail.summary && detail.detail?.sessionOverview && detail.detail?.homeMissions?.length)
  await exact('다음 연습').waitFor()
  console.log('REPORT OK')
}
async function letter(base) {
  await click('소리 끄기')
  for (let i = 0; i < 3; i++) {
    const sent = resp(base + '/video-letters')
    await click(i ? '한 번 더 해 보기' : '영상편지 시작하기')
    const r = await sent
    const request = r.request()
    const data = await new Response(request.postDataBuffer(), {
      headers: { 'Content-Type': request.headers()['content-type'] },
    }).formData()
    const silent = mode === 'silence'
    assert.deepEqual([...data.keys()].sort(), silent ? ['metadata'] : ['audio', 'metadata'])
    assert.equal(data.get('metadata').type, 'application/json')
    const meta = JSON.parse(await data.get('metadata').text())
    if (smile) {
      assert.equal(meta.detectedEmotion, 'HAPPY')
      assert.equal(meta.isExpressionOk, true)
    } else assert.equal(meta.exceptionType, silent ? 'NO_RESPONSE' : 'NO_FACE')
    if (!silent) {
      const audio = data.get('audio')
      assert.match(audio.type, /^audio\/webm/)
      assert(audio.size > 0)
      assert.equal(Buffer.from(await audio.slice(0, 4).arrayBuffer()).toString('hex'), '1a45dfa3')
    }
    console.log('upload', meta.exceptionType, [...data.keys()])
    const a = await check(r)
    assert.equal(a.attemptNo, i + 1)
    console.log('feedback', a.finished, a.isSuccess, a.failureReason, a.showModelAnswer)
    if (smile) assert.equal(a.isSuccess, true)
    else assert.equal(a.failureReason, meta.exceptionType)
    assert.equal(a.finished, smile || i === 2)
    if (a.finished || a.isBlocked) break
  }
  await exact('마을로 돌아가기').waitFor()
  await check(calls.find((r) => r.url() === server + base + '/finish'))
  console.log('LETTER OK')
  await click('마을로 돌아가기')
  await click('보호자')
  await loc('dialog input').fill(pin)
  await click('확인')
  await exact('연습 리포트').waitFor()
  await reports()
  assert.equal(calls.filter((r) => r.url() === server + base + '/finish').length, 1)
}
try {
  await run()
  assert.deepEqual(errors, [])
} catch (e) {
  console.log('ERROR', e.message.split('\n')[0], new URL(p.url()).pathname)
  process.exitCode = 1
} finally {
  await b.close()
  unlinkSync(wav)
  rmdirSync(dir)
}
