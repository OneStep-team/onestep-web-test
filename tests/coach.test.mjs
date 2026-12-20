import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createCoach, cueOf, cueTexts, findClip } from '../src/coach.mjs'
test('같은 단서가 이어질 때만, 간격과 횟수를 지켜 알려준다', () => {
  const coach = createCoach({ holdMs: 2500, gapMs: 7000, limit: 2 })
  const at = [0, 2000, 2500, 5000, 9500, 30000].map((now) => coach('RELAX_FACE', now))
  assert.deepEqual(at, ['', '', 'RELAX_FACE', '', 'RELAX_FACE', ''])
})
test('단서가 바뀌거나 사라지면 처음부터 다시 잰다', () => {
  const coach = createCoach()
  coach('RELAX_FACE', 0)
  assert.equal(coach('', 2400), '')
  assert.equal(coach('RELAX_FACE', 2600), '')
  assert.equal(coach('RELAX_FACE', 5100), 'RELAX_FACE')
})
test('화면 측정값에서 단서를 고르고 문구나 cue로 음성을 찾는다', () => {
  assert.equal(cueOf({ faceDetected: false, noFaceAlert: true }), 'FACE_NOT_VISIBLE')
  assert.equal(cueOf({ faceDetected: false }), '')
  assert.equal(cueOf({ faceDetected: true, isExpressionOk: true, expressionCue: 'NONE' }), '')
  assert.equal(
    cueOf({ faceDetected: true, isExpressionOk: false, expressionCue: 'FURROW_BROWS' }),
    'FURROW_BROWS',
  )
  const byText = { text: cueTexts.RELAX_FACE }
  assert.equal(findClip([{ text: '다른 말' }, byText], 'RELAX_FACE'), byText)
  const byCue = { cue: 'FURROW_BROWS', text: '바뀐 문구' }
  assert.equal(findClip([byText, byCue], 'FURROW_BROWS'), byCue)
})
