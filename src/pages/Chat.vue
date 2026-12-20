<script setup lang="ts">
import { ref, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { api, message } from '../api'
import { useGame } from '../stores/game'
import { emotions, colors, type Choice, type Closing, type Answer } from '../domain'
const game = useGame(),
  router = useRouter(),
  s = game.session!
const note = ref(''),
  error = ref(''),
  busy = ref(false),
  waiting = ref(false),
  ended = ref(false),
  retry = ref<Choice>()
let time = performance.now(),
  timer = 0,
  transition = 0,
  alive = true
onUnmounted(() => {
  alive = false
  clearTimeout(timer)
  clearTimeout(transition)
})
async function answer(c: Choice) {
  if (busy.value || ended.value) return
  busy.value = true
  note.value = ''
  error.value = ''
  retry.value = undefined
  timer = window.setTimeout(() => (waiting.value = true), 1000)
  const base = '/game/sessions/' + s.sessionId
  try {
    if (c.closingChoice) {
      const end = await api<Closing>(base + '/closing', 'POST', { choice: c.closingChoice })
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
    note.value = a.npcReaction
    if (a.result === 'CORRECT' && a.nextTurn) {
      await new Promise<void>((resolve) => {
        transition = window.setTimeout(resolve, a.transitionDelayMs ?? s.timings.dialogueTransitionDelayMs)
      })
      if (!alive) return
      s.turn = a.nextTurn
      note.value = ''
    }
    time = performance.now()
  } catch (e) {
    error.value = message(e)
    retry.value = c
  } finally {
    clearTimeout(timer)
    busy.value = false
    waiting.value = false
  }
}
</script>
<template>
  <div class="center">
    <section class="panel conversation">
      <div class="row">
        <RouterLink replace to="/village">← 마을로</RouterLink><b>{{ s.turn.turnNo }} / 4</b>
      </div>
      <progress :value="s.turn.turnNo" max="4" />
      <div class="face" :style="{ background: colors[s.topicEmotion] }">
        {{ emotions[s.topicEmotion].split(' ')[0] }}
      </div>
      <b>{{ game.npc }}</b>
      <h2 v-if="!ended">{{ s.turn.npcLine }}</h2>
      <p aria-live="polite">{{ waiting ? '생각하고 있어요…' : note }}</p>
      <button v-if="ended" class="primary" @click="router.replace('/village')">마을로 돌아가기</button>
      <template v-else
        ><p class="error" v-if="error">
          {{ error }} <button v-if="retry" @click="answer(retry)">다시 시도</button>
        </p>
        <button
          v-for="c in s.turn.choices"
          :key="c.index"
          class="listitem"
          :disabled="busy"
          @click="answer(c)"
        >
          {{ c.emoji }} {{ c.text }}
        </button></template
      >
    </section>
  </div>
</template>
