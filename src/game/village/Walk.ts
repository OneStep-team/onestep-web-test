import * as THREE from 'three'
import { type Collision, spawn } from './Collision'
import { playerShade } from './Daylight'
import { createPlayerSprite } from './PlayerSprite'
import { metresPerUnit, unit } from './Terrain'
import { surface } from './Village'

const clamp = THREE.MathUtils.clamp

export function createWalk(
  canvas: HTMLCanvasElement,
  stick: HTMLElement,
  draw: () => void,
  collision: Collision,
  /** 카메라가 target 에서 way 방향으로 far 만큼 갈 때 건물에 막히는 거리 */
  reach: (from: THREE.Vector3, way: THREE.Vector3, far: number) => number = (_f, _w, far) => far,
) {
  const camera = new THREE.PerspectiveCamera(55, 1, 0.05, 120)
  const player = new THREE.Group()
  player.scale.setScalar(unit)
  player.position.set(spawn[0], 0, spawn[1])
  const startYaw = Math.atan2(-2, 9)
  player.rotation.y = startYaw
  const shadow = playerShade()
  const sprite = createPlayerSprite(() => updateCamera())
  player.add(sprite.object, shadow)

  let active = false
  let yaw = startYaw,
    pitch = 0.31,
    distance = 5.4
  const target = new THREE.Vector3()
  const moved = new THREE.Vector3()
  const stickInput = new THREE.Vector2()
  const input = new THREE.Vector2()
  const keys = new Set<string>()
  const pointers = new Map<number, THREE.Vector2>()
  let stickId: number | null = null
  let frame = 0,
    last = 0
  // Only explicit pinch/wheel input changes the orbit radius.
  const way = new THREE.Vector3()
  // 실제로 카메라를 둔 거리. 건물에 막히면 distance 보다 짧아진다
  let shown = distance
  // 투명화 셰이더가 쓰는 실제 카메라 거리
  const sightDistance = { value: distance }
  function updateCamera() {
    target.copy(player.position).multiplyScalar(metresPerUnit)
    target.y += 1.07
    way.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw))
    // 뒤에 건물이 있으면 바로 당기고, 벗어나면 천천히 원래 거리로 돌아간다
    shown = Math.min(distance, reach(target, way, distance), shown + 0.12)
    camera.position.copy(way).multiplyScalar(shown).add(target)
    sightDistance.value = shown
    camera.lookAt(target)
    sprite.face(yaw, player.rotation.y)
    draw()
  }
  function reset() {
    yaw = startYaw
    pitch = 0.31
    distance = shown = 5.4
    updateCamera()
  }
  function tick(now: number) {
    frame = 0
    const dt = clamp((now - last) / 1000, 0, 0.05)
    last = now
    const key = (code: string) => Number(keys.has(code))
    input.set(
      key('KeyD') + key('ArrowRight') - key('KeyA') - key('ArrowLeft'),
      key('KeyS') + key('ArrowDown') - key('KeyW') - key('ArrowUp'),
    )
    if (input.lengthSq()) {
      input.setLength(key('ShiftLeft') || key('ShiftRight') ? 5 : 3)
    } else {
      const amount = stickInput.length()
      if (amount < 0.12) {
        sprite.step(0)
        updateCamera()
        return
      }
      input.copy(stickInput).setLength(amount > 0.88 ? 5 : (3 * (amount - 0.12)) / 0.76)
    }
    const dx = input.x * Math.cos(yaw) + input.y * Math.sin(yaw)
    const dz = -input.x * Math.sin(yaw) + input.y * Math.cos(yaw)
    const before = moved.copy(player.position)
    collision.move(player.position, dx * dt * unit, dz * dt * unit)
    sprite.step(Math.hypot(player.position.x - before.x, player.position.z - before.z) / unit)
    player.position.y = surface(player.position.x, player.position.z)
    player.rotation.y = Math.atan2(-dx, -dz)
    updateCamera()
    frame = requestAnimationFrame(tick)
  }
  function start() {
    if (frame) return
    last = performance.now()
    frame = requestAnimationFrame(tick)
  }
  function moveStick(e: PointerEvent) {
    if (stickId !== e.pointerId) return
    const rect = stick.getBoundingClientRect()
    const range = rect.width * 0.32
    stickInput
      .set(e.clientX - rect.left - rect.width / 2, e.clientY - rect.top - rect.height / 2)
      .divideScalar(range)
      .clampLength(0, 1)
    stick.style.setProperty('--x', stickInput.x * range + 'px')
    stick.style.setProperty('--y', stickInput.y * range + 'px')
    start()
  }
  function releaseStick() {
    stickId = null
    stickInput.set(0, 0)
    stick.style.removeProperty('--x')
    stick.style.removeProperty('--y')
  }
  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    keys.clear()
    pointers.clear()
    releaseStick()
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  stick.addEventListener(
    'pointerdown',
    (e) => {
      if (!active || stickId !== null || e.button !== 0) return
      stickId = e.pointerId
      stick.setPointerCapture(e.pointerId)
      moveStick(e)
    },
    options,
  )
  stick.addEventListener('pointermove', moveStick, options)
  canvas.addEventListener(
    'pointerdown',
    (e) => {
      if (!active || e.button !== 0 || pointers.size >= 2) return
      canvas.setPointerCapture(e.pointerId)
      pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY))
    },
    options,
  )
  for (const event of ['lostpointercapture', 'pointerup', 'pointercancel'] as const) {
    stick.addEventListener(
      event,
      (e) => {
        if (e.pointerId === stickId) releaseStick()
      },
      options,
    )
    canvas.addEventListener(event, (e) => pointers.delete(e.pointerId), options)
  }
  canvas.addEventListener(
    'pointermove',
    (e) => {
      const prev = pointers.get(e.pointerId)
      if (!prev) return
      const next = new THREE.Vector2(e.clientX, e.clientY)
      if (pointers.size === 2) {
        const other = [...pointers.values()].find((p) => p !== prev)!
        distance = clamp(
          (distance * Math.max(10, prev.distanceTo(other))) / Math.max(10, next.distanceTo(other)),
          2.4,
          9,
        )
        shown = distance
      } else {
        yaw -= (next.x - prev.x) * 0.007
        pitch = clamp(pitch + (next.y - prev.y) * 0.005, 0.12, 1.25)
      }
      prev.copy(next)
      updateCamera()
    },
    options,
  )
  canvas.addEventListener(
    'wheel',
    (e) => {
      if (!active) return
      e.preventDefault()
      distance = shown = clamp(distance + e.deltaY * 0.004, 2.4, 9)
      updateCamera()
    },
    { ...options, passive: false },
  )
  window.addEventListener(
    'keydown',
    (e) => {
      if (!active || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
      if (/^(Key[WASD]|Arrow(Up|Down|Left|Right)|ShiftLeft|ShiftRight)$/.test(e.code)) {
        keys.add(e.code)
        start()
      }
    },
    options,
  )
  window.addEventListener('keyup', (e) => keys.delete(e.code), options)
  window.addEventListener('blur', stop, options)
  document.addEventListener('visibilitychange', stop, options)
  return {
    camera,
    player,
    reset,
    sightDistance,
    resize(width: number, height: number) {
      const aspect = width / height
      // Keep the horizon and the path ahead visible without changing orbit distance.
      const wide = THREE.MathUtils.smoothstep(aspect, 1, 1.8)
      camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(1 / aspect)), 49, 55)
      camera.setViewOffset(width, height, 0, -height * (0.095 * wide), width, height)
    },
    enable(value: boolean) {
      active = value
      player.visible = true
      stop()
      if (active) updateCamera()
    },
    dispose() {
      stop()
      shadow.material.map?.dispose()
      sprite.dispose()
      events.abort()
    },
  }
}
