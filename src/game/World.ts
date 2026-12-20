import { createVisibility } from './Visibility'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { cellIndex, createTerrain, SIZE, MAP_METRES, metresPerUnit } from './Terrain'
import { finishTerrain } from './Surfaces'
import { loadCascades,loadRiver,loadSea } from './Waterways'
import { createEnvironment,scenery,type ViewTarget } from './Environment'
import { villageLight,contactMap,softenColors } from './Daylight'
import { createWalk } from './Walk'
import { createVillage, surface } from './Village'
import { disposeMesh,loadModels,models,props,type Model } from './Models'

export type Cell = { x: number; z: number }

export function createWorld(canvas: HTMLCanvasElement, stick: HTMLElement, report: (cell: Cell | null) => void, waterMode='compact',propsMode='compact', optimize=false, measure?: (calls:number, triangles:number)=>void) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
  const scene = new THREE.Scene()
  const { terrain, ground, cursor, grid } = createTerrain()
  const {sun,haze}=villageLight(scene,renderer)
  grid.position.y = .068
  grid.visible = false
  const { village, collision, slots, fallback, surfaces } = createVillage()
  const disposeSurfaces=finishTerrain(ground,surfaces)
  const contacts=contactMap(slots,ground,surfaces)
  const map = new THREE.Group()
  map.scale.setScalar(metresPerUnit)
  map.add(terrain, village)
  scene.add(map)

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 250)
  const controls = new OrbitControls(camera, canvas)
  let walking = true, inputActive=true
  controls.enabled = false
  let loaded=new Map<Model,THREE.Object3D>()
  // Keep the walking camera outside the houses instead of showing their insides.
  const cameraRay = new THREE.Raycaster()
  function cameraReach(from:THREE.Vector3,way:THREE.Vector3,far:number) {
    const houses=(['cottage','bakery','town_hall'] as const).flatMap(name=>loaded.get(name)??[])
    cameraRay.set(from,way)
    cameraRay.far=far+.4
    const hit=cameraRay.intersectObjects(houses,true)[0]
    return hit ? Math.max(1.3,hit.distance-.4) : far
  }
  const walk = createWalk(canvas, stick, render, collision, cameraReach)
  map.add(walk.player)
  // Project the player's exclusion area onto the plan only when requested.
  let mask: THREE.Mesh<THREE.PlaneGeometry,THREE.MeshBasicMaterial> | undefined
  function setMask(visible:boolean) {
    if(visible && !mask) {
      const n=SIZE*10
      const pixels=new Uint8Array(n*n*4)
      for(let row=0;row<n;row++) for(let col=0;col<n;col++){
        const x=(col+.5)/10-SIZE/2, z=SIZE/2-(row+.5)/10
        if(collision.blocked(x,z)) pixels.fill(255,4*(row*n+col),4*(row*n+col+1))
      }
      const texture=new THREE.DataTexture(pixels,n,n)
      texture.needsUpdate=true
      mask=new THREE.Mesh(new THREE.PlaneGeometry(SIZE,SIZE),
        new THREE.MeshBasicMaterial({map:texture,color:0xd43238,transparent:true,opacity:.48,
          depthWrite:false,depthTest:false}))
      mask.rotation.x=-Math.PI/2
      mask.renderOrder=10
      map.add(mask)
    }
    if(mask) mask.visible=visible
    controls.enableRotate=!visible
    if(visible) reset(true)
    else render()
  }
  controls.maxPolarAngle = Math.PI * .46
  controls.minZoom = .6
  controls.maxZoom = 26
  controls.screenSpacePanning = false
  controls.zoomToCursor = true
  const ray = new THREE.Raycaster()
  const pointer = new THREE.Vector2()
  let inside = false

  let visibility: ReturnType<typeof createVisibility> | undefined
  // The loading panel covers the scene until all local models are bound.
  let disposed=false
  let prepared = false
  let projecting = false
  let onProjection: (() => void) | undefined
  function paint(view: THREE.Camera) {
    if (!prepared || disposed) return
    if (visibility && optimize && !renderer.shadowMap.needsUpdate) {
      visibility.draw(view, () => renderer.render(scene, view))
    } else {
      visibility?.restore()
      renderer.render(scene, view)
    }
    measure?.(renderer.info.render.calls, renderer.info.render.triangles)
  }
  let lastDraw=0
  function render() {
    if (!prepared || disposed) return
    if (onProjection && !projecting) {
      projecting = true
      queueMicrotask(() => { projecting=false; if (!disposed) onProjection?.() })
    }
    lastDraw=performance.now()
    scene.fog=walking ? haze : null
    if (walking) {
      cursor.visible = false
      const { x, z } = walk.player.position
      report({ x: Math.round(x * metresPerUnit * 10) / 10, z: Math.round(z * metresPerUnit * 10) / 10 })
      paint(walk.camera)
      return
    }
    camera.updateMatrixWorld()
    ray.setFromCamera(pointer, camera)
    const point = inside && grid.visible ? ray.intersectObject(ground)[0]?.point : null
    cursor.visible = !!point
    if (point) {
      const x = cellIndex(point.x)
      const z = cellIndex(point.z)
      cursor.position.set(x + .5, .025, z + .5)
      report({ x, z })
    } else report(null)
    paint(camera)
  }
  function move(event: PointerEvent) {
    if (walking || (optimize && !grid.visible)) return
    const rect = canvas.getBoundingClientRect()
    pointer.set(2 * (event.clientX - rect.left) / rect.width - 1,
      1 - 2 * (event.clientY - rect.top) / rect.height)
    inside = true
    render()
  }
  function leave() {
    if (walking) return
    inside = false
    render()
  }
  // Keep the user's orbit and zoom relative to the fitted view on rotation.
  let framing: 'plan' | 'overview' | 'detail' = 'plan'
  function fittedZoom() {
    if (framing === 'plan') return .9
    if (framing === 'detail') return 1
    // The projected village is about two thirds as tall as it is wide.
    return Math.min(camera.right * 2 * .94, camera.top * 2 * 1.24) / MAP_METRES
  }
  function reset(top = false) {
    framing = top ? 'plan' : 'overview'
    controls.target.set(0, top ? 0 : 4.4 * metresPerUnit, 0)
    camera.position.set(0, 80 * metresPerUnit, top ? 0 : 121 * metresPerUnit)
    camera.zoom = fittedZoom()
    camera.updateProjectionMatrix()
    controls.update()
    render()
  }
  function resize() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    const relativeZoom = camera.zoom / fittedZoom()
    const units = MAP_METRES / Math.min(w * .88, Math.max(h * .5, h - 175))
    camera.right = w * units / 2
    camera.left = -camera.right
    camera.top = h * units / 2
    camera.bottom = -camera.top
    camera.zoom = THREE.MathUtils.clamp(relativeZoom * fittedZoom(), controls.minZoom, controls.maxZoom)
    camera.updateProjectionMatrix()
    walk.resize(w, h)
    // Keep up to 2x on phones. Bound high-DPI landscape fill cost without going below 1x.
    const ratio=Math.min(window.devicePixelRatio,2,Math.max(1,Math.sqrt(2560000/(w*h))))
    if (canvas.width!==Math.floor(w*ratio) || canvas.height!==Math.floor(h*ratio)) {
      renderer.setDrawingBufferSize(w,h,ratio)
    }
    render()
  }
  const environment=createEnvironment(map,surfaces.get('river')!.material,()=>{
    // Movement and camera controls already draw immediately.
    if(performance.now()-lastDraw>18) paint(walking?walk.camera:camera)
  })
  softenColors(terrain)
  for (const child of village.children) softenColors(child)
  softenColors(walk.player)
  walk.enable(true)
  resize()
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  controls.addEventListener('change', render)
  canvas.addEventListener('pointermove', move)
  canvas.addEventListener('pointerleave', leave)


  let alternatives=new Map<Model,THREE.Object3D>()
  let compressedProps=false
  function setModels(enabled:boolean) {
    environment.setModels(enabled)
    for(const [name,mesh] of loaded) {
      const original=fallback.get(name)
      if(original) village.remove(original)
      village.remove(mesh)
      if(enabled) village.add(mesh)
      else if(original) village.add(original)
    }
    renderer.shadowMap.needsUpdate=true
    render()
  }
  async function prepareWater(compact:boolean){
    const groups=await Promise.all([loadCascades(compact),loadRiver(compact),loadSea(compact)])
    if(disposed){
      for(const group of groups)if(group)disposeMesh(group)
      return
    }
    const version=environment.prepareWater(...groups)
    if(groups[0])softenColors(groups[0])
    return version
  }
  const versions=new Map<boolean,NonNullable<Awaited<ReturnType<typeof prepareWater>>>>()
  const ready=Promise.all([
    loadModels(slots,propsMode==='compact'?'compact':'original'),
    prepareWater(waterMode==='compact'),
    waterMode==='compare'?prepareWater(true):undefined,
    propsMode==='compare'?loadModels(slots,'alternate'):undefined,
  ]).then(([result,initial,alternate,other])=>{
    if(disposed||!initial){
      other?.forEach(disposeMesh)
      result.forEach(disposeMesh)
      return []
    }
    loaded=result
    environment.bind(loaded)
    if(initial.complete)versions.set(waterMode==='compact',initial)
    if(alternate?.complete)versions.set(true,alternate)
    initial.activate()
    loaded.forEach(root=>softenColors(root))
    if(other && props.every(name=>other.has(name)&&loaded.has(name))){
      alternatives=other
      environment.bind(other)
      other.forEach(root=>softenColors(root))
    }else other?.forEach(disposeMesh)
    prepared=true
    setModels(true)
    if (optimize || measure) visibility = createVisibility(loaded.values())
    if (optimize && measure) render()
    return [...loaded.keys()]
  })

  // 마커 앞을 건물이나 나무가 가리는지 확인한다. 이동 중에는 0.2초마다만 검사한다.
  const covered=[false,false]
  let checkedAt=-Infinity, recheck=0
  const sightRay=new THREE.Raycaster()
  function hides(view:THREE.Camera,spot:THREE.Vector3) {
    const origin=view.getWorldPosition(new THREE.Vector3())
    if(!walking) return false
    const way=spot.clone().sub(origin)
    sightRay.set(origin,way.clone().normalize())
    sightRay.far=way.length()-1
    return sightRay.far>0 && sightRay.intersectObjects([...loaded.values()],true).length>0
  }
  return {
    onProjectionChange(fn:()=>void){ onProjection=fn; fn() },
    pauseInput(paused:boolean) {
      controls.enabled = !walking && !paused
      if (walking && paused) walk.enable(false)
      else if (walking && !paused && !inputActive) walk.enable(true)
      inputActive = !paused
    },
    snapshot:walk.snapshot,resume:walk.resume,
    markers() {
      const now=performance.now()
      const check=now-checkedAt>200
      if(check) checkedAt=now
      else if(!recheck) recheck=window.setTimeout(()=>{recheck=0;if(!disposed)onProjection?.()},220)
      const view=walking?walk.camera:camera
      return (['PLAYGROUND','BAKERY']).flatMap((code,i)=>{
        const x=i?11.8:-9.5,z=i?4.4:0
        const spot=new THREE.Vector3(x,surface(x,z)+1.5,z).multiplyScalar(metresPerUnit)
        if(check) covered[i]=hides(view,spot)
        const point=spot.clone().project(view)
        if(Math.abs(point.z)>1||Math.abs(point.x)>.76||Math.abs(point.y)>.68)return []
        return [{code,covered:covered[i],x:(point.x+1)*50,y:(1-point.y)*50,near:walking&&Math.hypot(x-walk.player.position.x,z-walk.player.position.z)<2.8}]
      })
    },
    setModels, ready,
    setOptimized(value: boolean) {
      optimize = value
      render()
    },
    hasProps:()=>alternatives.size===props.length,
    switchProps(compact:boolean){
      if(compressedProps===compact || !alternatives.size)return
      compressedProps=compact
      for(const [name,next] of alternatives){
        const current=loaded.get(name)!
        village.remove(current)
        alternatives.set(name,current)
        loaded.set(name,next)
        village.add(next)
      }
      renderer.shadowMap.needsUpdate=true
      render()
    },
    hasWater:(compact:boolean)=>versions.has(compact),
    switchWater(compact:boolean){
      versions.get(compact)?.activate()
      render()
    },
    setMotion:environment.setEnabled,
    inspect(name:ViewTarget) {
      framing = 'detail'
      const {focus:[x,z,angle],height,span}={...models,...scenery}[name]
      const a=THREE.MathUtils.degToRad(angle+18)
      controls.target.set(x,height,z).multiplyScalar(metresPerUnit)
      const highView=/^(flowers|foliage|rock|pot)_/.test(name)||name in scenery||["sandbox","seesaw","wood_stairs","fence"].includes(name)
      camera.position.set(65*Math.sin(a),highView?52:25,65*Math.cos(a)).add(controls.target)
      camera.zoom=Math.min(controls.maxZoom,Math.min(camera.right,camera.top*.69)*2/(span*metresPerUnit))
      camera.updateProjectionMatrix()
      controls.update()
      render()
    },
    setMask,
    reset() {
      if (walking) walk.reset()
      else reset()
    },
    setWalking(value: boolean) {
      walking = value
      inside = false
      controls.enabled = !value
      walk.enable(value)
      if (!value) reset(true)
    },
    setGrid(visible: boolean) {
      grid.visible = visible
      render()
    },
    dispose() {
      disposed=true
      window.clearTimeout(recheck)
      onProjection=undefined
      environment.dispose()
      disposeSurfaces()
      contacts.dispose()
      alternatives.forEach(disposeMesh)
      loaded.forEach(mesh=>{village.remove(mesh);disposeMesh(mesh)})
      fallback.forEach(mesh=>{village.remove(mesh);disposeMesh(mesh)})
      mask?.material.map?.dispose()
      walk.dispose()
      observer.disconnect()
      canvas.removeEventListener('pointermove', move)
      canvas.removeEventListener('pointerleave', leave)
      controls.removeEventListener('change', render)
      controls.dispose()
      sun.shadow.dispose()
      scene.traverse(object => {
        if (object instanceof THREE.Mesh || object instanceof THREE.LineSegments) {
          object.geometry.dispose()
          object.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
