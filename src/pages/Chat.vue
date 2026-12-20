<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import Modal from '../components/Modal.vue'
import { useRouter } from 'vue-router'
import { api, message } from '../api'
import { readSession, unsure } from '../session'
import { useGame } from '../stores/game'
import { emotions, colors, type Choice, type Closing, type Answer, type Turn } from '../domain'
const game = useGame(),
  router = useRouter(),
  s = game.session!
const note = ref(''),
  error = ref(''),
  busy = ref(false),
  waiting = ref(false),
  ended = ref(false),
  retry = ref<() => void>(),
  hint = ref<number>()
const chosen = ref<number>(),
  reacted = ref(false)
const leave = ref(false)
let time = performance.now(),
  timer = 0,
  transition = 0,
  alive = true
onUnmounted(() => {
  alive = false
  clearTimeout(timer)
  clearTimeout(transition)
})
function moveTo(turn: Turn) {
  chosen.value = undefined
  reacted.value = false
  hint.value = undefined
  s.turn = turn
  note.value = ''
  time = performance.now()
}
// 응답을 받지 못했을 때: 서버가 어디까지 처리했는지 확인하고 그 단계에서 이어간다.
async function recover(c: Choice, reason: string) {
  try {
    const state = await readSession(s.sessionId)
    if (!alive) return
    if (state.status === 'DONE') {
      ended.value = true
      note.value = '오늘 이야기 즐거웠어. 다음에 또 만나!'
    } else if (state.turn && state.turn.turnNo > s.turn.turnNo) moveTo(state.turn)
    else if (state.status === 'CALL') {
      ended.value = true
      note.value = '마을에서 다시 만나자!'
    } else if (c.closingChoice) {
      error.value = reason
      retry.value = () => answer(c)
    } else {
      chosen.value = undefined
      note.value = '다시 한번 골라 볼까?'
      time = performance.now()
    }
  } catch (e) {
    if (!alive) return
    error.value = message(e)
    retry.value = () => resume(c, reason)
  }
}
async function resume(c: Choice, reason: string) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  retry.value = undefined
  await recover(c, reason)
  busy.value = false
}
async function answer(c: Choice) {
  if (busy.value || ended.value) return
  chosen.value = c.index
  reacted.value = false
  busy.value = true
  note.value = ''
  error.value = ''
  retry.value = undefined
  timer = window.setTimeout(() => (waiting.value = true), 1000)
  const base = '/game/sessions/' + s.sessionId
  try {
    if (c.closingChoice) {
      const end = await api<Closing>(base + '/closing', 'POST', { choice: c.closingChoice }, 'member', 35000)
      if (!alive) return
      if (c.closingChoice === 'QUIT') {
        ended.value = true
        note.value = end.greetingText || '오늘 이야기 즐거웠어. 다음에 또 만나!'
      } else {
        game.closing = end
        await router.replace('/letter')
      }
      return
    }
    const a = await api<Answer>(base + '/answers', 'POST', {
      turnNo: s.turn.turnNo,
      choiceIndex: c.index,
      responseLatencyMs: Math.round(performance.now() - time),
    })
    clearTimeout(timer)
    waiting.value = false
    if (!alive) return
    if (a.result === 'BLOCKED') {
      note.value = a.stabilizingMessage
      ended.value = true
      return
    }
    reacted.value = true
    note.value = a.npcReaction
    hint.value = a.correctChoiceIndex
    if (a.result === 'CORRECT' && a.nextTurn) {
      await new Promise<void>((resolve) => {
        transition = window.setTimeout(resolve, a.transitionDelayMs ?? s.timings.dialogueTransitionDelayMs)
      })
      if (!alive) return
      moveTo(a.nextTurn)
    }
    time = performance.now()
  } catch (e) {
    if (!alive) return
    if (unsure(e)) await recover(c, message(e))
    else {
      error.value = message(e)
      retry.value = () => answer(c)
    }
  } finally {
    clearTimeout(timer)
    busy.value = false
    waiting.value = false
  }
}
</script>
<template>
  <div class="center talk">
    <section class="panel conversation">
      <div class="row">
        <button class="back" :disabled="busy" @click="leave = true">← 마을로</button
        ><strong>{{ s.topicTitle }}</strong
        ><b>{{ s.turn.turnNo }} / 4</b>
      </div>
      <div class="steps" aria-hidden="true">
        <i v-for="n in 4" :key="n" :class="{ on: n <= s.turn.turnNo }" />
      </div>
      <div class="speaker">
        <div class="face" :style="{ background: colors[s.topicEmotion] }">
          {{ emotions[s.topicEmotion].split(' ')[0] }}
        </div>
        <b>{{ game.npc }}</b>
      </div>
      <div class="bubble" aria-live="polite">
        <h2 v-if="!ended">{{ s.turn.npcLine }}</h2>
        <p v-if="note || waiting" :class="{ reply: !ended }">{{ waiting ? '생각하고 있어요…' : note }}</p>
      </div>
      <button v-if="ended" class="primary" @click="router.replace('/village')">마을로 돌아가기</button>
      <template v-else>
        <p v-if="error" role="alert" class="error">
          {{ error }} <button v-if="retry" @click="retry()">다시 시도</button>
        </p>
        <p v-if="s.turn.turnNo === 4" class="hint">영상편지를 보내거나 여기서 마쳐도 좋아요.</p>
        <button
          v-for="(c, i) in s.turn.choices"
          :key="s.turn.turnNo + '-' + c.index"
          class="listitem"
          :class="{
            picked: chosen === c.index && (reacted || busy),
            letter: c.closingChoice === 'VIDEO_LETTER',
            hint: hint === c.index,
          }"
          :disabled="busy"
          @click="answer(c)"
        >
          <span>{{ c.emoji || i + 1 }}</span><strong
            >{{ c.text }}<small v-if="hint === c.index">이 말은 어때?</small></strong
          ><span aria-hidden="true">›</span>
        </button>
      </template>
    </section>
    <Modal v-if="leave" title="마을로 돌아갈까요?" @close="leave = false"
      ><p>지금 나눈 이야기는 여기서 끝나요.</p>
      <div class="row">
        <button @click="leave = false">계속 이야기하기</button
        ><button class="primary" @click="router.replace('/village')">마을로 돌아가기</button>
      </div></Modal
    >
  </div>
</template>
<style scoped>
.talk {
  background:
    linear-gradient(#e2f4ff66, #f4f6d599 42%, #f4f6d5 74%),
    url(/village.jpg) center/cover fixed;
}
.conversation {
  width: min(100%, 580px);
  background: #fffaf0fa;
  box-shadow: 0 18px 70px #233d3529;
  border: 3px solid #fff;
  padding: clamp(16px, 4vw, 34px);
}
.row > b,
.back {
  white-space: nowrap;
  font-size: 14px;
}
.back {
  padding: 10px 12px;
}
.row > strong {
  font-size: 15px;
}
.steps {
  display: flex;
  gap: 6px;
  margin: 17px 0;
}
.steps i {
  flex: 1;
  height: 7px;
  border-radius: 8px;
  background: #eae6d9;
}
.steps .on {
  background: #88b36c;
}
.speaker {
  display: grid;
  justify-items: center;
  gap: 5px;
}
.face {
  width: 88px;
  height: 88px;
  margin: 0;
  font-size: 50px;
  border: 4px solid white;
  box-shadow: 0 3px 8px #3f562016;
}
.bubble {
  position: relative;
  background: white;
  border-radius: 22px;
  padding: 20px 16px;
  margin: 16px 0 22px;
  box-shadow: 0 3px 0 #ece7d7;
}
.bubble:before {
  content: '';
  position: absolute;
  top: -8px;
  left: calc(50% - 9px);
  background: white;
  width: 18px;
  height: 18px;
  transform: rotate(45deg);
}
.bubble p,
.bubble h2 {
  margin: 0;
  line-height: 1.55;
}
.bubble .reply {
  margin-top: 8px;
  color: #466d36;
  font-weight: 700;
}
.listitem {
  display: grid;
  grid-template-columns: 36px 1fr 16px;
  background: #fff;
  border: 2px solid #e6e5d6;
  box-shadow: 0 3px 0 #e6e5d6;
  padding: 12px 16px;
  min-height: 64px;
}
.listitem span {
  font-size: 22px;
  text-align: center;
}
.listitem:hover,
.listitem.picked,
.listitem.letter {
  background: #e7f4d8;
  border-color: #9fbf7d;
  box-shadow: 0 3px 0 #9fbf7d;
  opacity: 1;
}
.listitem.hint {
  background: #fff3c4;
  border-color: #e3a72f;
  box-shadow: 0 0 0 4px #f6cf6a88;
  animation: nudge 1.2s ease-in-out 3;
}
.listitem small {
  font-weight: 600;
  color: #7a5200;
}
@keyframes nudge {
  50% {
    transform: scale(1.025);
  }
}
p.hint {
  font-size: 15px;
}
.conversation > .primary {
  width: 100%;
}
@media (max-height: 620px) {
  .speaker {
    display: flex;
    justify-content: center;
  }
  .face {
    width: 48px;
    height: 48px;
    font-size: 26px;
  }
  .bubble {
    padding: 10px;
    margin-bottom: 12px;
  }
  .listitem {
    min-height: 46px;
    padding: 5px 12px;
  }
}
</style>
