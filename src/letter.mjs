export function levelFor(ms) {
  return ms === 15000 ? 1 : ms === 10000 ? 3 : 2
}
const fields =
  'detectedEmotion confidence peakConfidence targetMatchRatio eyeContactRatio isExpressionOk expressionCue exceptionType speechStartLatencyMs speechDurationMs targetMatchedDurationMs facePresenceRatio lowVolumeDetected emotionScores'.split(
    ' ',
  )
export function letterForm(metrics, audio) {
  const data = new FormData()
  const meta = Object.fromEntries(fields.map((key) => [key, metrics[key]]))
  data.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }), 'metadata.json')
  if (audio && meta.exceptionType !== 'NO_RESPONSE') {
    if (!/^audio\/webm(;|$)/.test(audio.type)) throw new Error('WebM audio required')
    data.append('audio', audio, 'voice.webm')
  }
  return data
}
