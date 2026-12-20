<script setup lang="ts">
import { onMounted, onUnmounted, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import Service from '../Service.vue'
import { api, message } from '../api'
import { closeLeftLetter } from '../session'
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
const available = ref(false)
const markers = ref<{ x: number; y: number; near: boolean; covered: boolean; code: string }[]>([])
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
      if (alive) game.weather = { weatherType: 'SUNNY', temperature: null, regionName: null, isDefault: true }
    })
  try {
    const data = await api<Place[]>('/game/places')
    if (alive) game.places = data.filter((p) => p.npc)
  } catch (e) {
    error.value = message(e)
  } finally {
    loading.value = false
  }
}
onMounted(() => {
  void load()
  if (!auth.demo) void closeLeftLetter()
})
const near = computed(() => friends.value.find((f) => f.mark?.near)?.p)
function greet(event: KeyboardEvent) {
  if (
    event.code === 'KeyE' &&
    !event.repeat &&
    !event.ctrlKey &&
    !event.altKey &&
    !event.metaKey &&
    near.value &&
    !pin.value &&
    !selected.value
  )
    open(near.value)
}
onMounted(() => window.addEventListener('keydown', greet))
onUnmounted(() => window.removeEventListener('keydown', greet))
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
    <Service
      @available="available = $event"
      :key="version"
      @markers="markers = $event"
      @reload="version++"
      :paused="!!selected || pin"
    />
    <div class="villagebar">
      <button @click="pin = true">보호자</button
      ><small
        v-if="game.weather"
        :title="
          game.weather.isDefault ? '날씨를 불러오지 못해 맑은 마을로 보여요' : game.weather.regionName || ''
        "
        >{{ game.weather.isDefault ? '☀️ 맑은 마을' : weatherNames[game.weather.weatherType] }}
        {{ game.weather.temperature == null ? '' : game.weather.temperature + '°' }}</small
      >
    </div>
    <template v-if="available"
      ><template v-for="{ p, mark } in friends" :key="p.placeId">
        <button
          v-if="mark"
          class="marker"
          :class="{ near: mark.near, covered: mark.covered }"
          :style="{ left: mark.x + '%', top: mark.y + '%' }"
          @click="open(p)"
        >
          <span class="portrait" :class="{ bread: p.code === 'BAKERY' }" aria-hidden="true">{{
            p.code === 'BAKERY' ? '🍞' : '🛝'
          }}</span>
          {{ p.npc.name }}
          {{ mark.near ? '· 말 걸기' : '' }}
        </button></template
      >
      <div class="friends" aria-label="친구 바로 만나기">
        <button v-if="error" @click="load">{{ error }} · 다시 시도</button
        ><span v-else-if="loading">친구를 찾고 있어요…</span
        ><span v-else-if="!game.places.length">지금은 만날 친구가 없어요.</span>
        <button v-for="p in game.places" :key="p.placeId" @click="open(p)">
          <span class="portrait" :class="{ bread: p.code === 'BAKERY' }" aria-hidden="true">{{
            p.code === 'BAKERY' ? '🍞' : '🛝'
          }}</span><span>{{ p.name }} · {{ p.npc.name }}</span
          ><span aria-hidden="true">›</span>
        </button>
      </div> </template
    ><Pin v-if="pin" @close="pin = false" />
    <Modal
      v-if="selected"
      :title="selected.name + ' · ' + selected.npc.name"
      @close="!starting && (selected = undefined)"
    >
      <p v-if="selected.topics.length">어떤 이야기를 나눠 볼까요?</p>
      <p v-if="!selected.topics.length">
        아직 나눌 이야기가 없어요. 보호자 공간에서 연습 주제를 추가해 주세요.
      </p>
      <p role="status" v-if="starting">친구가 이야기를 준비하고 있어요…</p>
      <p class="error" v-if="failure">{{ failure }}</p>
      <button
        class="listitem"
        v-for="t in selected.topics"
        :key="t.topicId"
        :disabled="starting"
        @click="start(t.topicId)"
      >
        <span class="mood">{{ emotions[t.npcEmotion].split(' ')[0] }}</span><span>{{ t.title }}</span
        ><small>{{ t.isDefault ? '추천' : '우리 가족' }}</small>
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
.friends > span,
.marker,
.town > .villagebar button,
.friends button {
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

.friends button,
.marker {
  display: flex;
  align-items: center;
  gap: 9px;
  padding: 6px 14px 6px 7px;
  border: 2px solid white;
  min-height: 48px;
}
.portrait {
  display: grid;
  place-items: center;
  background: #dbeab6;
  border-radius: 50%;
  width: 34px;
  height: 34px;
  font-size: 19px;
}
.bread {
  background: #ffe1b5;
}
.marker.near,
.friends button:hover {
  background: #365d3c;
  color: white;
}
.marker {
  transition: opacity 0.25s;
}
.marker.covered:not(.near) {
  opacity: 0;
  visibility: hidden;
}
.marker:after {
  content: '';
  position: absolute;
  top: 100%;
  left: calc(50% - 6px);
  border: 6px solid transparent;
  border-top-color: white;
}
.friends button span:last-child {
  font-size: 21px;
}
.listitem {
  display: grid;
  grid-template-columns: auto 1fr auto;
  background: #fffdf4;
  border-color: #e3e8cf;
  padding: 12px;
}
.listitem:hover {
  background: #f0f6dc;
}
.listitem small {
  background: #e8f1d9;
  border-radius: 12px;
  padding: 4px 8px;
  font-size: 12px;
}
.mood {
  font-size: 26px;
}
@media (max-width: 480px) {
  .friends button {
    gap: 5px;
    padding: 5px 9px 5px 5px;
  }
  .marker {
    padding: 5px 9px;
  }
  .marker .portrait {
    display: none;
  }
  .friends {
    max-width: 55vw;
  }
  .town .villagebar small {
    font-size: 12px;
    padding: 9px;
  }
  .friends button span:nth-child(2) {
    white-space: normal;
  }
}

.villagebar {
  left: max(3vw, var(--edge-l));
  z-index: 1;
}
.friends {
  right: max(3vw, var(--edge-r));
  bottom: max(4dvh, calc(10px + var(--edge-b)));
}
.marker {
  max-width: 45vw;
  white-space: normal;
}
@media (max-width: 550px) {
  .marker {
    max-width: 36vw;
    font-size: 13px;
  }
  .villagebar {
    left: max(8px, var(--edge-l));
  }
  .friends {
    max-width: 52vw;
  }
}
@media (max-width: 360px) {
  .villagebar small {
    max-width: 75px;
    white-space: normal;
  }
  .friends .portrait {
    display: none;
  }
}
@media (max-height: 500px) {
  .villagebar {
    top: max(10px, var(--edge-t));
  }
  .friends button {
    min-height: 44px;
    font-size: 13px;
    padding-block: 3px;
  }
  .friends .portrait {
    width: 30px;
    height: 30px;
  }
}
</style>
