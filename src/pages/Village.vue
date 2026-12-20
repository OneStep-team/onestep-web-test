<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import Service from '../Service.vue'
import { api, message } from '../api'
import { useGame } from '../stores/game'
import { useAuth } from '../stores/auth'
import { weatherNames, emotions, type Session, type Place, type Weather } from '../domain'
import Modal from '../components/Modal.vue'
import Pin from '../components/Pin.vue'
const router = useRouter(),
  auth = useAuth(),
  game = useGame()
const selected = ref<Place>(),
  pin = ref(false),
  loading = ref(false),
  error = ref(''),
  starting = ref(false),
  failure = ref(''),
  version = ref(0)
const markers = ref<{ x: number; y: number; near: boolean; code: string }[]>([])
const friends = computed(() =>
  game.places.map((p) => ({ p, mark: markers.value.find((m) => m.code === p.code) })),
)
let alive = true
onUnmounted(() => (alive = false))
async function load() {
  loading.value = true
  error.value = ''
  api<Weather>('/game/weather')
    .then((w) => {
      if (alive) game.weather = w
    })
    .catch(() => {
      if (alive) game.weather = null
    })
  try {
    const data = await api<Place[]>('/game/places')
    if (alive) game.places = data
  } catch (e) {
    error.value = message(e)
  } finally {
    loading.value = false
  }
}
onMounted(load)
function open(p: Place) {
  selected.value = p
  failure.value = ''
}
async function start(topicId: number) {
  if (!selected.value || starting.value) return
  starting.value = true
  failure.value = ''
  try {
    const data = await api<Session>('/game/sessions', 'POST', {
      childId: auth.childId,
      placeId: selected.value.placeId,
      topicId,
    })
    if (!alive) return
    game.npc = selected.value.npc.name
    game.session = data
    await router.push('/chat')
  } catch (e) {
    failure.value = message(e)
  } finally {
    starting.value = false
  }
}
</script>
<template>
  <div class="town" :class="game.weather?.weatherType">
    <Service :key="version" @markers="markers = $event" @reload="version++" :paused="!!selected || pin" />
    <div class="villagebar">
      <button @click="pin = true">보호자</button
      ><small v-if="game.weather"
        >{{ weatherNames[game.weather.weatherType] }}
        {{ game.weather.temperature == null ? '' : game.weather.temperature + '°' }}</small
      >
    </div>
    <template v-for="{ p, mark } in friends" :key="p.placeId">
      <button v-if="mark" class="marker" :style="{ left: mark.x + '%', top: mark.y + '%' }" @click="open(p)">
        {{ emotions[p.topics[0]?.npcEmotion]?.split(' ')[0] || '👋' }} {{ p.npc.name }}
        {{ mark.near ? '· 말 걸기' : '' }}
      </button></template
    >
    <div class="friends">
      <button v-if="error" @click="load">{{ error }} · 다시 시도</button
      ><span v-else-if="loading">친구를 찾고 있어요…</span
      ><span v-else-if="!game.places.length">지금은 만날 친구가 없어요.</span>
      <button v-for="p in game.places" :key="p.placeId" @click="open(p)">
        {{ p.name }} · {{ p.npc.name }}
      </button>
    </div>
    <Pin v-if="pin" @close="pin = false" />
    <Modal
      v-if="selected"
      :title="selected.npc.name + '와 이야기하기'"
      @close="!starting && (selected = undefined)"
    >
      <p v-if="!selected.topics.length">아직 연습 주제가 없어요.</p>
      <p role="status" v-if="starting">친구가 이야기를 준비하고 있어요…</p>
      <p class="error" v-if="failure">{{ failure }}</p>
      <button
        class="listitem"
        v-for="t in selected.topics"
        :key="t.topicId"
        :disabled="starting"
        @click="start(t.topicId)"
      >
        {{ emotions[t.npcEmotion] }} · {{ t.title }} <small>{{ t.isDefault ? '추천' : '우리 가족' }}</small>
      </button>
    </Modal>
  </div>
</template>
<style scoped>
.town {
  position: relative;
  height: 100dvh;
  overflow: hidden;
}
.CLOUDY :deep(canvas) {
  filter: saturate(0.8) brightness(0.94);
}
.RAINY :deep(canvas) {
  filter: brightness(0.86) hue-rotate(7deg);
}
.SNOWY :deep(canvas) {
  filter: saturate(0.65) brightness(1.08);
}
.RAINY:after,
.SNOWY:after {
  content: '';
  position: absolute;
  inset: 0;
  pointer-events: none;
  background: radial-gradient(ellipse 1px 7px, #ffffff99, transparent) 0 0/63px 85px;
  animation: drop 1s linear infinite;
}
.SNOWY:after {
  background: radial-gradient(circle 3px, #fff, transparent) 0 0/63px 85px;
  animation-duration: 4s;
}
@keyframes drop {
  to {
    background-position: 0 85px;
  }
}
.villagebar,
.friends,
.marker {
  position: absolute;
  display: flex;
  align-items: center;
  gap: 7px;
  white-space: nowrap;
}
.villagebar {
  left: 3vw;
  top: max(16px, env(safe-area-inset-top));
}
.villagebar small,
.friends span,
.marker,
.town button {
  background: #fff9e7;
  border-radius: 32px;
  padding: 12px;
  color: #35452e;
  box-shadow: 0 3px 12px #493c2826;
}
.marker {
  transform: translate(-50%, -100%);
  border: 2px solid white;
}
.friends {
  right: 3vw;
  bottom: max(4vh, env(safe-area-inset-bottom));
  flex-wrap: wrap;
  justify-content: flex-end;
  max-width: min(50vw, 420px);
}
@media (max-width: 720px), (pointer: coarse) {
  .friends {
    flex-direction: column;
    align-items: end;
  }
}
@media (max-width: 400px) {
  .villagebar {
    gap: 3px;
  }
  .villagebar small,
  .town button {
    font-size: 13px;
    padding: 10px;
  }
}
</style>
