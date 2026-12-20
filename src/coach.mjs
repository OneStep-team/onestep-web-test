// 코칭 음성 6개는 kind가 같아 cue가 오기 전까지 문구로 구분한다.
const cues = {
  '입꼬리를 살짝 위로 올려서 활짝 웃어 볼까?': 'RAISE_MOUTH_CORNERS',
  '눈썹과 입에 힘을 빼고 살짝 아래로 내려 볼까?': 'SOFTEN_BROWS_AND_MOUTH',
  '눈썹을 살짝 찡그리고 입에 힘을 줘 볼까?': 'FURROW_BROWS',
  '두 눈을 동그랗게 크게 뜨고 입을 아~ 벌려 볼까?': 'OPEN_EYES_AND_MOUTH',
  '얼굴에 힘을 빼고 편안하게 정면을 바라볼까?': 'RELAX_FACE',
  '화면 가운데로 얼굴이 잘 보이게 조금만 다가와 줄래?': 'FACE_NOT_VISIBLE',
}
export const cueTexts = Object.fromEntries(Object.entries(cues).map(([text, cue]) => [cue, text]))

export function findClip(clips, cue) {
  return clips.find((clip) => (clip.cue || cues[clip.text]) === cue)
}
export function cueOf(frame) {
  if (!frame.faceDetected) return frame.noFaceAlert ? 'FACE_NOT_VISIBLE' : ''
  return frame.isExpressionOk || frame.expressionCue === 'NONE' ? '' : frame.expressionCue || ''
}
// 같은 단서가 holdMs 동안 이어질 때만, gapMs 간격을 두고 한 시도에 limit번까지 알려준다.
export function createCoach({ holdMs = 2500, gapMs = 7000, limit = 2 } = {}) {
  let cue = '',
    since = 0,
    last = -Infinity,
    count = 0
  return (next, now) => {
    if (next !== cue) {
      cue = next
      since = now
    }
    if (!cue || count >= limit || now - since < holdMs || now - last < gapMs) return ''
    last = now
    count++
    return cue
  }
}
