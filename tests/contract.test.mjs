import { test } from 'node:test'
import assert from 'node:assert/strict'
import { letterForm, levelFor } from '../src/letter.mjs'
test('timing presets follow Spring', () => assert.deepEqual([15000, 12000, 10000].map(levelFor), [1, 2, 3]))
test('WebM audio plus JSON metadata only', async () => {
  const form = letterForm(
    { detectedEmotion: 'SAD', frames: [1], video: true, eyeContactRatio: 30 },
    new Blob(['test'], { type: 'audio/webm' }),
  )
  assert.deepEqual([...form.keys()], ['metadata', 'audio'])
  assert.equal(form.get('metadata').type, 'application/json')
  assert.deepEqual(JSON.parse(await form.get('metadata').text()), {
    detectedEmotion: 'SAD',
    eyeContactRatio: 30,
  })
  assert.throws(() => letterForm({}, new Blob(['video'], { type: 'video/webm' })))
})
test('silence never uploads recordings', () =>
  assert.equal(letterForm({ exceptionType: 'NO_RESPONSE' }, new Blob(['ignore'])).has('audio'), false))
