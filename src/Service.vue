<script setup lang="ts">
import { onMounted, onUnmounted, ref, watch } from 'vue'
import { createWorld } from './game/World'
import { useGame } from './stores/game'
import { names } from './game/Models'

const emit = defineEmits(['markers', 'reload', 'available'])
const props = defineProps<{ paused: boolean }>()

const game = useGame()
const canvas = ref<HTMLCanvasElement>()
const stick = ref<HTMLElement>()
const ready = ref(false)
const failed = ref(false)
const walking = ref(true)
let world: ReturnType<typeof createWorld> | undefined

const query = new URLSearchParams(location.search)
const motion = matchMedia('(prefers-reduced-motion: reduce)')
function syncMotion() {
  world?.setMotion(ready.value && !props.paused && !motion.matches)
}
function fail() {
  ready.value = false
  failed.value = true
  emit('available', false)
  world?.dispose()
  world = undefined
}
function resetView() {
  world?.reset()
}
function shortcut(event: KeyboardEvent) {
  if (props.paused || !ready.value || event.repeat || event.ctrlKey || event.metaKey || event.altKey) return
  if (event.code === 'KeyM') switchView()
  if (event.code === 'KeyR') resetView()
}
function switchView() {
  walking.value = !walking.value
  world?.setWalking(walking.value)
  if (!walking.value) world?.reset()
}

watch(
  () => props.paused,
  (paused) => {
    world?.pauseInput(paused)
    syncMotion()
  },
)
onMounted(async () => {
  try {
    world = createWorld(canvas.value!, stick.value!, () => {}, 'compact', 'compact', true, undefined)
    motion.addEventListener('change', syncMotion)
    const loaded = await world.ready
    if (!world) return
    if (loaded.length !== names.length || !world.hasWater(true)) {
      throw new Error('Incomplete village assets')
    }
    if (game.position) world.resume(game.position)
    if (query.get('view') === 'overview') switchView()
    world.pauseInput(props.paused)
    ready.value = true
    emit('available', true)
    syncMotion()
    world.onProjectionChange(() => emit('markers', world?.markers() || []))
    window.addEventListener('keydown', shortcut)
  } catch (error) {
    if (canvas.value) fail()
  }
})
onUnmounted(() => {
  window.removeEventListener('keydown', shortcut)
  motion.removeEventListener('change', syncMotion)
  if (world && game.session) game.position = world.snapshot()
  world?.dispose()
  world = undefined
})
</script>

<template>
  <main>
    <canvas
      @webglcontextlost.prevent="fail"
      @touchstart.prevent
      ref="canvas"
      aria-label="한걸음 마을 · 드래그로 시점 회전"
    ></canvas>
    <div v-show="walking && ready" @touchstart.prevent ref="stick" class="stick" aria-label="이동 조이스틱">
      <svg viewBox="0 0 100 100" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
        <path d="M45 13l5-5 5 5 M45 87l5 5 5-5 M13 45l-5 5 5 5 M87 45l5 5-5 5" />
      </svg>
      <div></div>
    </div>
    <template v-if="ready">
      <nav class="view" aria-label="시점 조작">
        <button
          class="reset"
          @click="resetView"
          title="시점 초기화 (R)"
          aria-label="시점 초기화"
          aria-keyshortcuts="R"
        >
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
            <path d="M3 11a9 9 0 1 1 2 7M3 4v7h7" />
          </svg>
        </button>
        <button @click="switchView" aria-keyshortcuts="M">
          <svg width="21" height="21" viewBox="0 0 24 24" aria-hidden="true">
            <path v-if="walking" d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16M15 5v16" />
            <path
              v-else
              d="M15 4a2 2 0 1 1-4 0 2 2 0 0 1 4 0M5 13l2-4 5-2 4 5 4 1M12 7l-2 7 5 2 2 6M10 14l-2 5-4 2"
            />
          </svg>
          {{ walking ? '마을 전경' : '걷기' }}
        </button>
      </nav>
      <div class="guide">
        <template v-if="walking"
          ><span><kbd>WASD</kbd> 이동</span><span><kbd>Shift</kbd> 달리기</span></template
        >
        <span v-else>우클릭 드래그로 이동</span>
        <span>드래그 회전</span><span>휠 확대·축소</span>
      </div>
    </template>
    <div v-else class="loading">
      <p v-if="failed" role="alert">
        마을을 열지 못했어요. 연결과 브라우저의 WebGL 2 지원을 확인해 주세요.
        <button @click="emit('reload')">다시 시도</button>
      </p>
      <p v-else role="status">마을을 불러오고 있어요…</p>
    </div>
  </main>
</template>

<style scoped>
button {
  white-space: nowrap;
}
button,
p {
  background: #fff9e7;
  color: #48452f;
  border: 1px solid #fff;
  border-radius: 28px;
  padding: 12px 20px;
  font: inherit;
  box-shadow: 0 3px 12px #493c2826;
}
section {
  position: absolute;
  top: max(16px, env(safe-area-inset-top));
  left: max(12px, env(safe-area-inset-left));
  padding: 5px;
  background: #fff9e7f5;
  box-shadow: 0 3px 12px #493c2826;
  border-radius: 19px;
}
.options {
  display: flex;
  gap: 3px;
}
.options button {
  flex: auto;
  padding: 9px 6px;
  font-size: 13px;
  background: transparent;
  border: none;
  box-shadow: none;
  cursor: pointer;
}
.options [aria-pressed='true'] {
  color: white;
  background: #516d36;
}
.stats {
  padding: 5px 7px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}

.view {
  position: absolute;
  top: max(16px, env(safe-area-inset-top));
  right: max(16px, env(safe-area-inset-right));
  display: flex;
  gap: 9px;
}
.view button {
  display: flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  min-height: 46px;
}
.view svg {
  fill: none;
  stroke: currentColor;
  stroke-linecap: round;
  stroke-linejoin: round;
  stroke-width: 2;
}
.view .reset {
  padding: 0;
  width: 46px;
  justify-content: center;
}
.identity,
.guide,
.view .reset {
  display: none;
}
@media (orientation: landscape) and (min-width: 640px) {
  .identity,
  .view .reset {
    display: flex;
  }
  .identity,
  .view {
    top: max(clamp(14px, 3.2vh, 34px), env(safe-area-inset-top));
  }
  .view {
    right: max(3vw, calc(12px + env(safe-area-inset-right)));
  }
  .identity {
    position: absolute;
    left: max(3vw, calc(12px + env(safe-area-inset-left)));
    align-items: center;
    gap: 8px;
    pointer-events: none;
    background: #fff9e7;
    border: 1px solid white;
    padding: 7px 21px 8px 15px;
    border-radius: 32px;
    box-shadow: 0 3px 12px #493c2826;
    font-size: 21px;
    font-weight: 800;
    letter-spacing: -0.05em;
  }
  .stick {
    bottom: max(7vh, calc(18px + env(safe-area-inset-bottom)));
    left: max(6vw, calc(18px + env(safe-area-inset-left)));
    width: clamp(100px, 17vh, 144px);
  }
  .view button {
    font-size: 15px;
    min-height: 48px;
  }
  .view .reset {
    width: 48px;
  }
}
@media (orientation: landscape) and (min-width: 640px) and (hover: hover) and (pointer: fine) and (not (any-pointer: coarse)) {
  .stick {
    display: none;
  }
  .guide {
    display: flex;
    align-items: center;
    position: absolute;
    left: 3vw;
    bottom: 4vh;
    gap: 16px;
    color: #fffbec;
    font-size: 13px;
    padding: 11px 18px;
    border-radius: 24px;
    background: #333820bf;
    box-shadow: 0 2px 10px #31250d14;
    pointer-events: none;
  }
  kbd {
    border: 1px solid #fffbec94;
    border-radius: 5px;
    padding: 2px 5px;
    font: 600 12px system-ui;
    margin-right: 3px;
  }
  .view button:hover {
    background: #e8f2cb;
  }
}
@media (max-width: 395px) {
  section + .view {
    top: calc(100px + env(safe-area-inset-top));
  }
}
.loading {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  background: inherit;
  padding: 20px;
}

@media (max-width: 480px) {
  .view {
    right: max(10px, var(--edge-r));
  }
  .view button {
    font-size: 14px;
    padding-inline: 12px;
    gap: 5px;
  }
}
@media (max-height: 500px) {
  .stick {
    width: clamp(86px, 26dvh, 116px);
    bottom: max(12px, var(--edge-b));
  }
  .view {
    top: max(10px, var(--edge-t));
  }
}
@media (max-width: 960px) {
  .guide {
    display: none;
  }
}
.loading {
  padding-inline: max(16px, var(--edge-l)) max(16px, var(--edge-r));
}
</style>
