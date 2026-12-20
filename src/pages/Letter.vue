<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { onBeforeRouteLeave, useRouter } from 'vue-router'
import Modal from '../components/Modal.vue'
import Celebrate from '../components/Celebrate.vue'
import { useUi } from '../stores/ui'
import { finishLetter, letterClosed, readSession, trackLetter, unsure } from '../session'
import { createCoach, cueOf, cueTexts, findClip } from '../coach.mjs'
import { useGame } from '../stores/game'
import { useAuth } from '../stores/auth'
import { api, ApiError, message } from '../api'
import { type AudioClip, type Feedback, emotions } from '../domain'
import { letterForm } from '../letter.mjs'
import {
  useVideoLetterAi,
  preloadFaceLandmarker,
  type Frame,
} from '../../mediapipe-client/src/useVideoLetterAi.js'
const game = useGame(),
  auth = useAuth(),
  session = game.session!,
  intro = game.closing!,
  ai = useVideoLetterAi(),
  router = useRouter(),
  ui = useUi()
const base = '/game/sessions/' + session.sessionId
const video = ref<HTMLVideoElement>(),
  level = ref(0),
  frame = ref<Frame>()
const phase = ref<
  'intro' | 'preparing' | 'record' | 'sending' | 'retry' | 'feedback' | 'finishError' | 'done'
>('intro')
const error = ref(''),
  result = ref<Feedback>(),
  example = ref(''),
  speaking = ref(false),
  tip = ref(''),
  notice = ref(''),
  asking = ref(false),
  leaving = ref(false),
  leaveError = ref('')
let alive = true,
  run = 0,
  attempts = 0,
  uncertain = false,
  allowed = false,
  clips: AudioClip[] = [],
  coach = createCoach(),
  stream: MediaStream | undefined,
  payload: FormData | undefined,
  player: HTMLAudioElement | undefined,
  interrupt: (() => void) | undefined
const preload = () => preloadFaceLandmarker({ wasmPath: '/wasm' })
onMounted(() => {
  if (!auth.demo) {
    void preload().catch(() => {})
    trackLetter(session.sessionId)
    api<AudioClip[]>(base + '/coaching-pack', 'GET', undefined, 'member', 35000)
      .then((list) => (clips = list))
      .catch(() => {})
  }
})
async function play(data: string, mime: string) {
  if (game.muted || !data || !alive) return
  const audio = new Audio('data:' + (mime || 'audio/mpeg') + ';base64,' + data)
  player = audio
  audio.volume = 0.45
  await new Promise<void>((resolve) => {
    interrupt = resolve
    audio.onended = audio.onerror = () => resolve()
    audio.play().catch(() => resolve())
  })
  interrupt = undefined
  player = undefined
}
function mute() {
  game.muted = !game.muted
  if (game.muted) {
    player?.pause()
    interrupt?.()
  }
}
function stop() {
  stream?.getTracks().forEach((t) => t.stop())
  stream = undefined
  if (video.value) video.value.srcObject = null
}
function dispose() {
  alive = false
  stop()
  player?.pause()
  interrupt?.()
  void ai.stopByUser()
  payload = undefined
}
onMounted(() => window.addEventListener('pagehide', dispose))
onUnmounted(() => {
  window.removeEventListener('pagehide', dispose)
  dispose()
})
type Payload = { metrics: Record<string, unknown>; audioBlob: Blob | null }
// 말하기 전에만 표정을 알려준다. 음성이 나오는 동안에는 아이 목소리 감지를 멈춘다.
async function advise(data: Frame) {
  frame.value = data
  if (phase.value !== 'record' || speaking.value || player) return
  const cue = coach(cueOf(data), performance.now())
  if (!cue) return
  tip.value = cueTexts[cue] || ''
  const clip = findClip(clips, cue)
  if (!clip?.audioBase64 || game.muted) return
  ai.setNpcSpeaking(true)
  await play(clip.audioBase64, clip.mimeType)
  ai.setNpcSpeaking(false)
}
async function submit(data: Payload) {
  if (!alive || phase.value !== 'record') return
  phase.value = 'sending'
  asking.value = false
  stop()
  player?.pause()
  interrupt?.()
  try {
    payload = letterForm(data.metrics, data.audioBlob)
    await send()
  } catch {
    phase.value = 'intro'
    error.value = 'WebM 녹음을 지원하는 Chrome이나 Edge에서 시도해 주세요.'
  }
}
async function manual() {
  if (phase.value !== 'record' || !frame.value?.faceDetected) return
  phase.value = 'sending'
  const data = await ai.submitNow()
  if (!alive) return
  phase.value = 'record'
  await submit(data)
}
async function start() {
  if (!['intro', 'feedback'].includes(phase.value)) return
  const id = ++run
  const current = () => alive && id === run
  error.value = ''
  notice.value = ''
  tip.value = ''
  phase.value = 'preparing'
  frame.value = undefined
  speaking.value = false
  coach = createCoach()
  if (auth.demo) {
    phase.value = 'sending'
    payload = letterForm({ exceptionType: 'NO_RESPONSE' }, null)
    await send()
    return
  }
  try {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder?.isTypeSupported('audio/webm'))
      throw new Error()
    const model = await preload()
    if (!current()) return
    const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true })
    if (!current()) {
      media.getTracks().forEach((t) => t.stop())
      return
    }
    stream = media
    video.value!.srcObject = media
    await video.value!.play()
    if (!attempts) await play(intro.greetingAudioBase64, intro.audioMimeType)
    if (!current()) return
    phase.value = 'record'
    await ai.startHandsFreeSession({
      videoElement: video.value!,
      audioStream: new MediaStream(media.getAudioTracks()),
      landmarker: model,
      npcSide: 'LEFT',
      targetEmotion: session.topicEmotion,
      commLevel: session.commLevel,
      onVolume: (value: number) => (level.value = value),
      stopOnSilence: true,
      onFrame: advise,
      onSpeechStarted: () => {
        speaking.value = true
        tip.value = ''
      },
      onAutoSpeechEnded: submit,
      onNoResponse: (metrics: Record<string, unknown>) => {
        void submit({ metrics: { ...metrics, exceptionType: 'NO_RESPONSE' }, audioBlob: null })
      },
    })
  } catch {
    if (!current()) return
    stop()
    void ai.stopByUser()
    phase.value = result.value ? 'feedback' : 'intro'
    error.value = '카메라와 마이크 권한, 모델 연결을 확인한 뒤 Chrome이나 Edge에서 다시 시도해 주세요.'
  }
}
async function finish() {
  if (!alive) return
  phase.value = 'sending'
  error.value = ''
  try {
    if (auth.demo) await api(base + '/finish', 'POST')
    else await finishLetter(session.sessionId)
    phase.value = 'done'
  } catch (e) {
    error.value = message(e)
    phase.value = 'finishError'
  }
}
async function send(): Promise<void> {
  if (!payload || !alive) return
  phase.value = 'sending'
  error.value = ''
  try {
    const r = await api<Feedback>(base + '/video-letters', 'POST', payload, 'member', 35000)
    if (!alive) return
    payload = undefined
    uncertain = false
    attempts = r.attemptNo || attempts + 1
    result.value = r
    if (r.showModelAnswer)
      example.value = [r.modelAnswerExpressionGuide, r.modelAnswerSpeech].filter(Boolean).join(' · ')
    if (!r.isBlocked)
      for (const audio of r.feedbackAudios || []) await play(audio.audioBase64, audio.mimeType)
    if (r.finished || r.isBlocked) await finish()
    else phase.value = 'feedback'
  } catch (e) {
    if (!alive) return
    if (unsure(e)) return recover(message(e))
    error.value = message(e)
    // 413, 400은 같은 녹음을 다시 보내도 실패하므로 새로 녹음한다.
    if (e instanceof ApiError && [400, 413].includes(e.status)) {
      payload = undefined
      phase.value = result.value ? 'feedback' : 'intro'
    } else phase.value = 'retry'
  }
}
// 응답을 받지 못했을 때: 서버에 시도가 기록됐는지 확인한 뒤 다시 보낼지 정한다.
async function recover(reason: string, resend = false): Promise<void> {
  phase.value = 'sending'
  error.value = ''
  uncertain = true
  try {
    const state = await readSession(session.sessionId)
    if (!alive) return
    if (state.status === 'DONE' || state.videoLetterFinished) {
      payload = undefined
      result.value = undefined
      if (state.status === 'DONE') {
        letterClosed()
        phase.value = 'done'
      } else await finish()
      return
    }
    if (state.videoLetterAttemptCount > attempts) {
      attempts = state.videoLetterAttemptCount
      payload = undefined
      result.value = undefined
      uncertain = false
      notice.value = '편지는 잘 도착했어요. 한 번 더 이야기해 볼까요?'
      phase.value = 'feedback'
      return
    }
    uncertain = false
    if (resend) return send()
    error.value = reason
    phase.value = 'retry'
  } catch (e) {
    if (!alive) return
    error.value = message(e)
    phase.value = 'retry'
  }
}
function again() {
  return uncertain ? recover(error.value, true) : send()
}
onBeforeRouteLeave((to) => {
  if (allowed || phase.value === 'done' || !auth.member || to.path === '/error') return
  if (phase.value === 'sending') {
    ui.notify('편지를 보내고 있어요. 조금만 기다려 주세요.')
    return false
  }
  if (['preparing', 'record'].includes(phase.value)) {
    run++
    stop()
    player?.pause()
    interrupt?.()
    phase.value = result.value || notice.value ? 'feedback' : 'intro'
    void ai.stopByUser()
  }
  leaveError.value = ''
  asking.value = true
  return false
})
async function leave(force = false) {
  if (leaving.value) return
  leaving.value = true
  leaveError.value = ''
  try {
    if (!force) {
      if (auth.demo) await api(base + '/finish', 'POST')
      else await finishLetter(session.sessionId)
    }
    allowed = true
    await router.replace('/village')
  } catch (e) {
    leaveError.value = message(e)
  } finally {
    leaving.value = false
  }
}
</script>
<template>
  <div class="center">
    <Celebrate v-if="phase === 'done' && result?.playEndingAnimation" />
    <section class="panel conversation">
      <div class="row">
        <RouterLink replace to="/village">← 마을로</RouterLink
        ><button @click="mute">{{ game.muted ? '소리 켜기' : '소리 끄기' }}</button>
      </div>
      <h1>{{ game.npc }}에게 영상편지</h1>
      <div class="tiles">
        <div class="face">{{ emotions[session.topicEmotion].split(' ')[0] }}</div>
        <video
          v-show="['preparing', 'record'].includes(phase)"
          ref="video"
          playsinline
          muted
          style="width: 100%; transform: scaleX(-1); border-radius: 20px"
        />
      </div>
      <p class="error" v-if="error">{{ error }}</p>
      <template v-if="phase === 'intro'"
        ><h2>{{ intro.greetingText }}</h2>
        <p v-if="auth.demo">체험 모드에서는 카메라와 마이크를 켜지 않아요.</p>
        <p v-else>
          시작하면 카메라와 마이크를 켜요. 영상은 이 기기에서만 분석하고 음성과 측정 결과를 자동으로 보내요.
        </p>
        <button class="primary" @click="start">
          {{ auth.demo ? '예시 결과 보기' : '영상편지 시작하기' }}
        </button></template
      >
      <p v-if="phase === 'preparing'">인사를 듣고 준비해요…</p>
      <template v-if="phase === 'record'"
        ><p>{{ speaking ? '듣고 있어요' : '이제 말해 볼까요?' }}</p>
        <meter :value="level" max="1" />
        <p v-if="frame?.faceDetected">
          {{ frame.detectedEmotion && emotions[frame.detectedEmotion] }} ·
          {{ frame.isLookingAtNpc ? '친구를 보고 있어요' : '왼쪽 친구를 바라봐요' }}
        </p>
        <p v-else>얼굴이 화면 안에 보이게 해 주세요.</p>
        <p v-if="tip" class="tip" role="status">💡 {{ tip }}</p>
        <button class="primary" :disabled="!frame?.faceDetected" @click="manual">다 했어요</button></template
      >
      <p v-if="phase === 'sending'" role="status">조금만 기다려 주세요…</p>
      <button v-if="phase === 'retry'" @click="again">다시 보내기</button
      ><button v-if="phase === 'finishError'" @click="finish">마무리 다시 시도</button>
      <template v-if="['feedback', 'done'].includes(phase)"
        ><h2 v-if="result?.isBlocked">{{ result.stabilizingMessage }}</h2>
        <h2 v-else-if="!result">{{ phase === 'done' ? '오늘도 열심히 연습했어요!' : notice }}</h2>
        <template v-else
          ><h2>{{ result.npcReaction }}</h2>
          <p>{{ result.expressionCoachingText }}</p>
          <p v-if="example && !result.isSuccess">{{ example }}</p>
          <h2 v-if="phase === 'done'">
            {{
              result.isSuccess
                ? '🌟 ' + (intro.successText || '마음을 잘 전했어요!')
                : '오늘도 열심히 연습했어요!'
            }}
          </h2></template
        >
        <button v-if="phase === 'feedback'" @click="start">한 번 더 해 보기</button
        ><RouterLink v-else replace to="/village">마을로 돌아가기</RouterLink></template
      >
    </section>
    <Modal v-if="asking" title="영상편지를 그만할까요?" @close="!leaving && (asking = false)"
      ><p>지금까지 연습한 내용은 기록으로 남아요.</p>
      <p v-if="leaveError" class="error" role="alert">{{ leaveError }}</p>
      <div class="row">
        <button :disabled="leaving" @click="asking = false">계속하기</button
        ><button class="primary" :disabled="leaving" @click="leave()">
          {{ leaving ? '마무리하는 중…' : '마치고 마을로' }}
        </button>
      </div>
      <button v-if="leaveError" :disabled="leaving" @click="leave(true)">그냥 나가기</button></Modal
    >
  </div>
</template>
<style scoped>
.tip {
  background: #fff3c4;
  border-radius: 14px;
  padding: 10px 14px;
  font-weight: 700;
}
</style>
