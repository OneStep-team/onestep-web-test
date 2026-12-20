import * as THREE from 'three'
import { type Collision, spawn } from './Collision'
import { playerShade } from './Daylight'
import { metresPerUnit, unit } from './Terrain'
import { surface } from './Village'

const clamp = THREE.MathUtils.clamp

export function createWalk(canvas: HTMLCanvasElement, stick: HTMLElement, draw: () => void,
  collision: Collision, reach: (from: THREE.Vector3, way: THREE.Vector3, far: number) => number) {
  const camera = new THREE.PerspectiveCamera(55, 1, .05, 120)
  const player = new THREE.Group()
  player.scale.setScalar(unit)
  player.position.set(spawn[0],0,spawn[1])
  const startYaw = Math.atan2(-2,9)
  player.rotation.y = startYaw
  // Local -Z is forward. Preserve the existing ground pivot and collision radius.
  const ball = new THREE.SphereGeometry(1, 20, 14)
  const sprout = new THREE.Group()
  const shadow = playerShade()
  player.add(shadow, sprout)
  function oval(color:number, x:number,y:number,z:number,w:number,h:number,d:number){
    const part=new THREE.Mesh(ball,new THREE.MeshStandardMaterial({color,roughness:.84}))
    part.position.set(x,y,z)
    part.scale.set(w,h,d)
    sprout.add(part)
    return part
  }
  oval(0xffb54d,0,.57,0,.46,.49,.44)
  oval(0xfff2c8,0,.59,-.28,.36,.36,.185)
  for(const side of [-1,1]){
    oval(0x573b27,side*.135,.65,-.45,.034,.057,.02)
    oval(0xff9677,side*.22,.55,-.427,.065,.035,.014)
    oval(0xca7635,side*.18,.11,-.04,.15,.108,.185)
    oval(side===1?0x6ba84b:0x99c649,side*.116,1.13,0,.19,.085,.088).rotation.z=side*.58
  }
  oval(0x70422a,0,.53,-.465,.046,.025,.014)
  oval(0xd57c39,0,.53,.375,.26,.26,.13)
  oval(0xffd67a,0,.56,.477,.21,.09,.035)
  const motion=matchMedia('(prefers-reduced-motion: reduce)')

  let active = false
  let yaw = startYaw, pitch = .31, distance = 5.4
  const target = new THREE.Vector3()
  const stickInput = new THREE.Vector2()
  const input = new THREE.Vector2()
  const keys = new Set<string>()
  const pointers = new Map<number, THREE.Vector2>()
  let stickId: number | null = null
  let frame = 0, last = 0
  const way = new THREE.Vector3()
  let shown = distance
  // Only explicit pinch/wheel input changes the orbit radius.
  function updateCamera() {
    target.copy(player.position).multiplyScalar(metresPerUnit)
    target.y += 1.07
    way.set(Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw))
    // Pull in at once when a building is behind the player, then ease back out.
    shown = Math.min(distance, reach(target, way, distance), shown + .12)
    camera.position.copy(way).multiplyScalar(shown).add(target)
    camera.lookAt(target)
    draw()
  }
  function reset() {
    yaw = startYaw
    pitch = .31
    distance = shown = 5.4
    updateCamera()
  }
  function tick(now: number) {
    frame = 0
    const dt = clamp((now - last) / 1000, 0, .05)
    last = now
    const key = (code: string) => Number(keys.has(code))
    input.set(key('KeyD') - key('KeyA'), key('KeyS') - key('KeyW'))
    if (input.lengthSq()) {
      input.setLength(key('ShiftLeft') || key('ShiftRight') ? 5 : 3)
    } else {
      const amount = stickInput.length()
      if (amount < .12) {sprout.position.y=0; draw(); return}
      input.copy(stickInput).setLength(amount > .88 ? 5 : 3 * (amount - .12) / .76)
    }
    const dx = input.x * Math.cos(yaw) + input.y * Math.sin(yaw)
    const dz = -input.x * Math.sin(yaw) + input.y * Math.cos(yaw)
    collision.move(player.position,dx*dt*unit,dz*dt*unit)
    player.position.y = surface(player.position.x, player.position.z)
    player.rotation.y = Math.atan2(-dx, -dz)
    sprout.position.y=motion.matches?0:Math.abs(Math.sin(now*.012))*.065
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
    const range = rect.width * .32
    stickInput.set(e.clientX - rect.left - rect.width / 2,
      e.clientY - rect.top - rect.height / 2).divideScalar(range).clampLength(0, 1)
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
    sprout.position.y=0
    cancelAnimationFrame(frame)
    frame = 0
    keys.clear()
    pointers.clear()
    releaseStick()
  }
  const events = new AbortController()
  const options = { signal: events.signal }
  stick.addEventListener('pointerdown', e => {
    if (!active || stickId !== null || e.button !== 0) return
    stickId = e.pointerId
    stick.setPointerCapture(e.pointerId)
    moveStick(e)
  }, options)
  stick.addEventListener('pointermove', moveStick, options)
  canvas.addEventListener('pointerdown', e => {
    if (!active || e.button !== 0 || pointers.size >= 2) return
    canvas.setPointerCapture(e.pointerId)
    pointers.set(e.pointerId, new THREE.Vector2(e.clientX, e.clientY))
  }, options)
  for (const event of ['lostpointercapture', 'pointerup', 'pointercancel'] as const) {
    stick.addEventListener(event, e => {
      if (e.pointerId === stickId) releaseStick()
    }, options)
    canvas.addEventListener(event, e => pointers.delete(e.pointerId), options)
  }
  canvas.addEventListener('pointermove', e => {
    const prev = pointers.get(e.pointerId)
    if (!prev) return
    const next = new THREE.Vector2(e.clientX, e.clientY)
    if (pointers.size === 2) {
      const other = [...pointers.values()].find(p => p !== prev)!
      distance = clamp(distance * Math.max(10, prev.distanceTo(other)) /
        Math.max(10, next.distanceTo(other)), 2.4, 9)
      shown = distance
    } else {
      yaw -= (next.x - prev.x) * .007
      pitch = clamp(pitch + (next.y - prev.y) * .005, .12, 1.25)
    }
    prev.copy(next)
    updateCamera()
  }, options)
  canvas.addEventListener('wheel', e => {
    if (!active) return
    e.preventDefault()
    distance = clamp(distance + e.deltaY * .004, 2.4, 9)
    shown = distance
    updateCamera()
  }, { ...options, passive: false })
  window.addEventListener('keydown', e => {
    if (!active || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return
    if (/^(Key[WASD]|ShiftLeft|ShiftRight)$/.test(e.code)) {
      keys.add(e.code)
      start()
    }
  }, options)
  window.addEventListener('keyup', e => keys.delete(e.code), options)
  window.addEventListener('blur', stop, options)
  document.addEventListener('visibilitychange', stop, options)
  return {
    snapshot:()=>({x:player.position.x,z:player.position.z,yaw,pitch,distance}),
    resume(value:{x:number;z:number;yaw:number;pitch:number;distance:number}){
      player.position.set(value.x,surface(value.x,value.z),value.z)
      yaw=value.yaw;pitch=value.pitch;distance=shown=value.distance
      updateCamera()
    },
    camera, player, reset,
    resize(width: number, height: number) {
      const aspect = width / height
      // Keep the horizon and the path ahead visible without changing orbit distance.
      const wide = THREE.MathUtils.smoothstep(aspect, 1, 1.8)
      camera.fov = clamp(THREE.MathUtils.radToDeg(2 * Math.atan(1 / aspect)), 49, 55)
      camera.setViewOffset(width, height, 0, -height * (.095 * wide), width, height)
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
      events.abort()
    },
  }
}
