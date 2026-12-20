import { chromium } from 'playwright-core'
import assert from 'node:assert/strict'

// Spring과 같은 형식으로 응답하는 모의 서버로 응답 유실, 재시도, 중도 이탈을 재현한다. 실제 기록은 남지 않는다.
const origin = 'http://localhost:5173'
const browser = await chromium.launch({
  channel: 'chrome',
  args: [
    '--enable-unsafe-swiftshader',
    '--use-fake-device-for-media-stream',
    '--use-fake-ui-for-media-stream',
  ],
})
// 얼굴 모델과 마이크 대신 정해진 측정값을 내보낸다. 화면과 전송 코드는 그대로 쓴다.
const recorder = `
export const preloadFaceLandmarker = async () => ({})
export function useVideoLetterAi() {
  let timer
  const metrics = { detectedEmotion: 'NEUTRAL', confidence: 0.7, eyeContactRatio: 60, isExpressionOk: false, exceptionType: null }
  return {
    setNpcSpeaking: (v) => (window.npcSpeaking = v),
    async startHandsFreeSession(o) {
      window.commLevel = o.commLevel
      const begin = performance.now()
      timer = setInterval(() => {
        o.onFrame({ faceDetected: true, detectedEmotion: 'NEUTRAL', isLookingAtNpc: true, isExpressionOk: false, expressionCue: 'RAISE_MOUTH_CORNERS' })
        if (performance.now() - begin < (window.talkAfter || 100)) return
        clearInterval(timer)
        o.onSpeechStarted()
        o.onAutoSpeechEnded({ metrics, audioBlob: new Blob(['x'], { type: 'audio/webm' }) })
      }, 50)
    },
    submitNow: async () => ({ metrics, audioBlob: null }),
    stopByUser: async () => (clearInterval(timer), { metrics, audioBlob: null }),
  }
}`
const choices = [
  { index: 2, text: '슬펐겠다', emoji: '😢' },
  { index: 1, text: '신났겠다', emoji: '😄' },
  { index: 3, text: '잘 모르겠어', emoji: '🤔' },
]
const closing = [
  { index: 1, text: '영상편지 보내기', emoji: '📹', closingChoice: 'VIDEO_LETTER' },
  { index: 2, text: '종료', emoji: '👋', closingChoice: 'QUIT' },
]
const turnOf = (turnNo) => ({
  turnNo,
  turnRole: ['EMOTION', 'SITUATION', 'REACTION', 'CLOSING'][turnNo - 1],
  npcLine: turnNo + '번째 이야기',
  choices: turnNo === 4 ? closing : choices,
})
async function open(first = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const p = await context.newPage()
  p.setDefaultTimeout(20000)
  const s = { status: 'CHAT', turn: 1, wrong: 0, attempts: 0, finished: false, calls: [], fail: {}, ...first }
  const errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  await p.route('**/mediapipe-client/src/useVideoLetterAi.js*', (r) =>
    r.fulfill({ contentType: 'text/javascript', body: recorder }),
  )
  await p.route('http://localhost:8080/**', async (route) => {
    const req = route.request(),
      method = req.method(),
      path = new URL(req.url()).pathname.replace('/api', '').replace('/game/sessions/7', '/s')
    const headers = {
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Headers': 'authorization,content-type',
      'Access-Control-Allow-Methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS',
    }
    if (method === 'OPTIONS') return route.fulfill({ status: 204, headers })
    s.calls.push(method + ' ' + path)
    const send = (result, status = 200, code = 'OK', message = '') =>
      route.fulfill({ headers, status, json: { isSuccess: status < 400, code, message, result } })
    const conflict = () => send(undefined, 409, 'INVALID_STATUS', '학습 세션 단계가 맞지 않습니다.')
    const fail = s.fail[path]?.shift()
    if (fail === 'down') return route.abort('internetdisconnected')
    if (typeof fail === 'number') return send(undefined, fail, 'ERROR', '잠시 후 다시 시도해 주세요. ' + fail)
    // lost: 서버는 처리했지만 응답이 도착하지 않은 상황
    const reply = fail === 'lost' ? () => route.abort('connectionreset') : send
    if (path === '/auth/login') return send({ role: 'MEMBER', accessToken: 'test-only' })
    if (path === '/profiles')
      return send({ guardian: { name: '테스트' }, children: [{ nickname: '새싹', childId: 1 }] })
    if (path === '/members') return s.signup(send)
    if (path === '/game/weather')
      return send({ weatherType: 'RAINY', temperature: 3, regionName: '구미', isDefault: false })
    if (path === '/game/places')
      return send([
        {
          placeId: 1,
          code: 'PLAYGROUND',
          name: '놀이터',
          npc: { name: '민수', modelKey: 'npc_minsu' },
        },
        { placeId: 2, code: 'BAKERY', name: '빵집', npc: { name: '지유', modelKey: 'npc_jiyu' } },
        { placeId: 3, code: 'PARK', name: '공원', npc: null },
      ])
    if (path === '/s/coaching-pack')
      return send([
        {
          kind: 'EXPRESSION_COACHING',
          text: '입꼬리를 살짝 위로 올려서 활짝 웃어 볼까?',
          audioBase64: 'AAAA',
          mimeType: 'audio/mpeg',
        },
      ])
    if (path === '/game/sessions') {
      assert.deepEqual(req.postDataJSON(), { childId: 1, placeId: 1 })
      return send(
        {
          sessionId: 7,
          topicTitle: '그네를 높이 탄 날',
          topicEmotion: 'HAPPY',
          commLevel: 3,
          turn: turnOf(s.turn),
          timings: { noResponseThresholdMs: 10000, dialogueTransitionDelayMs: 100 },
          isFallback: false,
        },
        201,
      )
    }
    if (path === '/s')
      return send({
        sessionId: 7,
        status: s.status,
        turn: turnOf(s.turn),
        videoLetterAttemptCount: s.attempts,
        videoLetterFinished: s.finished,
      })
    if (path === '/s/answers') {
      const body = req.postDataJSON()
      if (s.status !== 'CHAT' || body.turnNo !== s.turn) return conflict()
      if (body.choiceIndex === 1) {
        s.turn++
        s.wrong = 0
        return reply({
          result: 'CORRECT',
          npcReaction: '맞아!',
          nextTurn: turnOf(s.turn),
          transitionDelayMs: 100,
        })
      }
      const highlight = ++s.wrong >= 2
      return reply({
        result: 'RETRY',
        npcReaction: '다시 볼까?',
        highlightCorrectChoice: highlight,
        ...(highlight ? { correctChoiceIndex: 1 } : {}),
      })
    }
    if (path === '/s/closing') {
      const { choice } = req.postDataJSON()
      if (s.status === 'DONE' || (choice === 'QUIT' && s.status !== 'CHAT')) return conflict()
      s.status = choice === 'QUIT' ? 'DONE' : 'READY'
      return reply({
        status: s.status,
        greetingText: '안녕, 새싹아!',
        greetingAudioBase64: '',
        successText: '고마워!',
      })
    }
    if (path === '/s/video-letters') {
      if (!['READY', 'CALL'].includes(s.status) || s.finished) return conflict()
      s.status = 'CALL'
      s.attempts++
      const isSuccess = s.attempts === s.successAt
      s.finished = isSuccess || s.attempts === 3
      return reply({
        attemptNo: s.attempts,
        isSuccess,
        finished: s.finished,
        playEndingAnimation: isSuccess,
        npcReaction: s.attempts + '번째 반응',
        feedbackAudios: [],
        showModelAnswer: false,
        isBlocked: false,
      })
    }
    if (path === '/s/finish') {
      if (!['READY', 'CALL'].includes(s.status)) return conflict()
      s.status = 'DONE'
      return reply({ status: 'DONE' })
    }
    return send(undefined, 404, 'NOT_FOUND', '없음')
  })
  const text = (t) => p.getByText(t, { exact: true }).first()
  const count = (call) => s.calls.filter((c) => c === call).length
  const choose = (t) => p.locator('.conversation .listitem', { hasText: t }).click()
  return { p, s, text, count, choose, errors, close: () => (assert.deepEqual(errors, []), context.close()) }
}
async function village(t) {
  await t.p.goto(origin + '/login')
  await t.p.locator('form input').first().fill('qa@example.invalid')
  await t.p.locator('form input').nth(1).fill('placeholder')
  await t.p.locator('form button[type=submit]').click()
  await t.text('마을에서 놀기').click()
  await t.text('마을 전경').waitFor({ timeout: 90000 })
}
async function talk(t) {
  await t.text('놀이터 · 민수').click()
  await t.text(t.s.turn + ' / 4').waitFor()
}
async function letter(first) {
  const t = await open({ turn: 4, ...first })
  await village(t)
  await talk(t)
  await t.choose('영상편지 보내기')
  await t.text('영상편지 시작하기').waitFor()
  return t
}
try {
  {
    const t = await open()
    let step = 0
    t.s.signup = (send) =>
      ++step === 1
        ? send(undefined, 409, 'DUPLICATE_EMAIL', '이미 가입된 이메일입니다.')
        : send(
            [{ field: 'child.nickname', reason: '닉네임은 필수입니다.' }],
            400,
            'INVALID_INPUT',
            '입력값이 올바르지 않습니다.',
          )
    const input = t.p.locator('form input'),
      next = t.p.locator('form button[type=submit]')
    await t.p.goto(origin + '/signup')
    await input.nth(0).fill('dup@example.invalid')
    await input.nth(1).fill('Sample888')
    await input.nth(2).fill('보호자')
    await t.p.locator('form select').selectOption({ label: '경북 구미시' })
    await next.click()
    await input.nth(0).fill('새싹')
    await input.nth(1).fill('2018-01-01')
    await t.p.locator('input[type=radio]').first().check()
    await next.click()
    const pin = async () => {
      await input.nth(0).fill('1234')
      await input.nth(1).fill('1234')
      await t.p.locator('input[type=checkbox]').check()
      await next.click()
    }
    await pin()
    await t.p.locator('label', { hasText: '이메일' }).getByText('이미 가입된 이메일입니다.').waitFor()
    await t.text('1 / 3').waitFor()
    await next.click()
    await next.click()
    await pin()
    await t.p.locator('label', { hasText: '아이 별명' }).getByText('닉네임은 필수입니다.').waitFor()
    await t.text('2 / 3').waitFor()
    await t.close()
    console.log('SIGNUP FIELD ERRORS OK')
  }
  {
    const t = await open({
      fail: {
        '/game/weather': ['down'],
        '/game/sessions': [503, 503],
        '/s/answers': ['lost'],
        '/s/closing': ['lost'],
      },
    })
    await village(t)
    await t.text('☀️ 맑은 마을').waitFor()
    assert.equal(await t.p.locator('.friends button').count(), 2, 'NPC 없는 장소는 제외')
    await t.text('놀이터 · 민수').click()
    await t.p.locator('dialog [role=alert]').waitFor()
    await t.p.getByLabel('닫기').click()
    await t.text('놀이터 · 민수').click()
    await t.text('다시 시도').click()
    await t.text('1 / 4').waitFor()
    await t.choose('신났겠다')
    await t.text('2 / 4').waitFor()
    await t.choose('슬펐겠다')
    await t.text('다시 볼까?').waitFor()
    assert.equal(await t.p.locator('.listitem.hint').count(), 0)
    await t.choose('잘 모르겠어')
    await t.p.locator('.listitem.hint', { hasText: '신났겠다' }).waitFor()
    await t.choose('신났겠다')
    await t.text('3 / 4').waitFor()
    assert.equal(await t.p.locator('.listitem.hint').count(), 0)
    t.s.fail['/s/answers'] = ['down']
    await t.choose('신났겠다')
    await t.text('다시 한번 골라 볼까?').waitFor()
    t.s.fail = { '/s/answers': ['lost'], '/s': ['down'], '/s/closing': ['lost'] }
    await t.choose('신났겠다')
    await t.text('다시 시도').click()
    await t.text('4 / 4').waitFor()
    await t.choose('영상편지 보내기')
    await t.text('다시 시도').click()
    await t.text('안녕, 새싹아!').waitFor()
    await t.close()
    console.log('CHAT RECOVERY AND HIGHLIGHT OK')
  }
  {
    const t = await open({ turn: 4, fail: { '/s/closing': ['lost'] } })
    await village(t)
    await talk(t)
    await t.choose('종료')
    await t.text('마을로 돌아가기').waitFor()
    await t.close()
    console.log('LOST QUIT OK')
  }
  {
    const t = await letter({ successAt: 3 })
    t.s.fail['/s/video-letters'] = ['lost', 503, 'ok', 'down']
    await t.text('영상편지 시작하기').click()
    await t.p.getByText('편지는 잘 도착했어요.', { exact: false }).waitFor()
    assert.equal(await t.p.evaluate(() => window.commLevel), 3)
    await t.text('한 번 더 해 보기').click()
    await t.p.getByText('503', { exact: false }).waitFor()
    await t.text('다시 보내기').click()
    await t.text('2번째 반응').waitFor()
    await t.text('한 번 더 해 보기').click()
    await t.text('서버 연결을 확인해 주세요.').waitFor()
    assert.equal(t.s.attempts, 2)
    await t.text('다시 보내기').click()
    await t.text('🌟 고마워!').waitFor()
    await t.p.locator('.celebrate').waitFor({ state: 'attached' })
    assert.equal(t.s.attempts, 3)
    assert.equal(t.count('POST /s/finish'), 1)
    await t.text('마을로 돌아가기').click()
    await t.text('마을 전경').waitFor({ timeout: 90000 })
    await t.close()
    console.log('LETTER RETRY OK')
  }
  {
    const t = await letter()
    t.s.fail['/s/video-letters'] = [413, 'ok', 'ok', 'lost']
    t.s.fail['/s/finish'] = ['lost']
    await t.text('영상편지 시작하기').click()
    await t.p.getByText('413', { exact: false }).waitFor()
    await t.text('영상편지 시작하기').click()
    for (const n of [1, 2]) {
      await t.text(n + '번째 반응').waitFor()
      await t.text('한 번 더 해 보기').click()
    }
    await t.text('오늘도 열심히 연습했어요!').waitFor()
    assert.equal(t.s.status, 'DONE')
    await t.close()
    console.log('THREE TRIES, 413 AND LOST FINISH OK')
  }
  {
    const t = await letter()
    await t.p.evaluate(() => (window.talkAfter = 60000))
    await t.text('영상편지 시작하기').click()
    await t.p.getByText('입꼬리를 살짝 위로', { exact: false }).waitFor()
    await t.text('← 마을로').click()
    await t.text('계속하기').click()
    await t.text('영상편지 시작하기').waitFor()
    t.s.fail['/s/finish'] = ['down']
    t.s.fail['/s'] = ['down']
    await t.p.goBack()
    await t.text('마치고 마을로').click()
    await t.text('그냥 나가기').click()
    await t.text('마을 전경').waitFor({ timeout: 90000 })
    for (let i = 0; i < 40 && t.s.status !== 'DONE'; i++) await t.p.waitForTimeout(100)
    assert.equal(t.s.status, 'DONE', '남은 영상편지를 마을에서 마무리')
    await t.close()
    console.log('COACHING AND LEAVE OK')
  }
  {
    const t = await letter()
    await t.p.reload()
    await t.text('마을 전경').waitFor({ timeout: 90000 })
    for (let i = 0; i < 40 && t.s.status !== 'DONE'; i++) await t.p.waitForTimeout(100)
    assert.equal(t.s.status, 'DONE')
    await t.close()
    console.log('RELOAD DURING LETTER OK')
  }
  console.log('RECOVERY TEST PASS')
} finally {
  await browser.close()
}
