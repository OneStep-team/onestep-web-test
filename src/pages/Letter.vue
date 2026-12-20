<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue'
import { useGame } from '../stores/game'
import { useAuth } from '../stores/auth'
import { api, ApiError, message } from '../api'
import { type AudioClip, type Feedback, emotions, type Emotion } from '../domain'
import { levelFor, letterForm } from '../letter.mjs'
import { useVideoLetterAi, preloadFaceLandmarker } from '../../mediapipe-client/src/useVideoLetterAi.js'
const game = useGame(),
  auth = useAuth(),
  session = game.session!,
  intro = game.closing!,
  ai = useVideoLetterAi()
const base = '/game/sessions/' + session.sessionId
const video = ref<HTMLVideoElement>(),
  level = ref(0),
  frame = ref<{ faceDetected: boolean; detectedEmotion?: Emotion; isLookingAtNpc: boolean }>()
const phase = ref<
  'intro' | 'preparing' | 'record' | 'sending' | 'retry' | 'feedback' | 'finishError' | 'done'
>('intro')
const error = ref(''),
  result = ref<Feedback>(),
  example = ref(''),
  speaking = ref(false)
let alive = true,
  stream: MediaStream | undefined,
  payload: FormData | undefined,
  player: HTMLAudioElement | undefined,
  interrupt: (() => void) | undefined
const preload = () => preloadFaceLandmarker({ wasmPath: '/wasm' })
onMounted(() => {
  if (!auth.demo) {
    void preload().catch(() => {})
    void api<AudioClip[]>('/game/coaching-pack').catch(() => {})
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
async function submit(data: Payload) {
  if (!alive || phase.value !== 'record') return
  phase.value = 'sending'
  stop()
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
  error.value = ''
  phase.value = 'preparing'
  frame.value = undefined
  speaking.value = false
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
    if (!alive) return
    const media = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true })
    if (!alive) {
      media.getTracks().forEach((t) => t.stop())
      return
    }
    stream = media
    video.value!.srcObject = media
    await video.value!.play()
    if (!result.value) await play(intro.greetingAudioBase64, intro.audioMimeType)
    if (!alive) return
    phase.value = 'record'
    await ai.startHandsFreeSession({
      videoElement: video.value!,
      audioStream: new MediaStream(media.getAudioTracks()),
      landmarker: model,
      npcSide: 'LEFT',
      targetEmotion: session.topicEmotion,
      commLevel: levelFor(session.timings.noResponseThresholdMs),
      onVolume: (value: number) => (level.value = value),
      stopOnSilence: true,
      onFrame: (data) => (frame.value = data),
      onSpeechStarted: () => (speaking.value = true),
      onAutoSpeechEnded: submit,
      onNoResponse: (metrics: Record<string, unknown>) => {
        void submit({ metrics: { ...metrics, exceptionType: 'NO_RESPONSE' }, audioBlob: null })
      },
    })
  } catch {
    stop()
    void ai.stopByUser()
    phase.value = 'intro'
    error.value = '카메라와 마이크 권한, 모델 연결을 확인한 뒤 Chrome이나 Edge에서 다시 시도해 주세요.'
  }
}
async function finish() {
  if (!alive) return
  phase.value = 'sending'
  error.value = ''
  try {
    await api(base + '/finish', 'POST')
    phase.value = 'done'
  } catch (e) {
    error.value = message(e)
    phase.value = 'finishError'
  }
}
async function send() {
  if (!payload || !alive) return
  phase.value = 'sending'
  error.value = ''
  try {
    const r = await api<Feedback>(base + '/video-letters', 'POST', payload)
    if (!alive) return
    payload = undefined
    result.value = r
    if (r.showModelAnswer)
      example.value = [r.modelAnswerExpressionGuide, r.modelAnswerSpeech].filter(Boolean).join(' · ')
    if (!r.isBlocked)
      for (const audio of r.feedbackAudios || []) await play(audio.audioBase64, audio.mimeType)
    if (r.finished || r.isBlocked) await finish()
    else phase.value = 'feedback'
  } catch (e) {
    error.value = message(e)
    phase.value = e instanceof ApiError && e.status === 503 ? 'retry' : 'intro'
    if (phase.value !== 'retry') payload = undefined
  }
}
</script>
<template>
  <div class="center">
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
        <button class="primary" :disabled="!frame?.faceDetected" @click="manual">다 했어요</button></template
      >
      <p v-if="phase === 'sending'" role="status">조금만 기다려 주세요…</p>
      <button v-if="phase === 'retry'" @click="send">다시 보내기</button
      ><button v-if="phase === 'finishError'" @click="finish">마무리 다시 시도</button>
      <template v-if="result && ['feedback', 'done'].includes(phase)"
        ><h2 v-if="result.isBlocked">{{ result.stabilizingMessage }}</h2>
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
  </div>
</template>
