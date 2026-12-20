import * as T from 'three'
import type { Model,Slot } from './Models'
import type { Finish } from './Surfaces'
import { SIZE, metresPerUnit } from './Terrain'
import { terraces } from './Terraces'

// Shared by the village and the standalone GLB viewer. Only the key casts shadows.
export function daylight(scene:T.Scene){
  const sun=new T.DirectionalLight(0xffedce,2.78)
  sun.position.set(-27,42,20)
  const sky=new T.HemisphereLight(0xe5f2ff,0xffdfc3,1.78)
  const rim=new T.DirectionalLight(0xfff4d7,.44)
  rim.position.set(20,14,-35)
  scene.add(sun,sky,rim)
  return sun
}

export function villageLight(scene:T.Scene,renderer:T.WebGLRenderer){
  const sun=daylight(scene)
  sun.position.multiplyScalar(metresPerUnit)
  sun.castShadow=true
  sun.shadow.mapSize.set(2048,2048)
  Object.assign(sun.shadow.camera,{left:-49,right:49,top:49,bottom:-49,near:5,far:126})
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.normalBias=.027
  sun.shadow.bias=-.00009
  sun.shadow.radius=3.1
  sun.shadow.intensity=.78
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=T.PCFShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  return {sun,haze:new T.Fog(0xdceef9,16*metresPerUnit,78*metresPerUnit)}
}

// Grade lit surfaces in linear light. Keep the overlay, collision mask and grid untouched.
export function softenColors(root:T.Object3D, sight?: {value:number}){
  const seen=new Set<T.MeshStandardMaterial>()
  root.traverse(object=>{
    if(!(object instanceof T.Mesh))return
    const material=object.material
    if(!(material instanceof T.MeshStandardMaterial)||seen.has(material))return
    seen.add(material)
    const compile=material.onBeforeCompile
    const key=material.customProgramCacheKey()
    material.customProgramCacheKey=()=>key+'-daylight'+(sight?'-sight':'')
    material.onBeforeCompile=function(shader,renderer){
      compile.call(this,shader,renderer)
      if(sight){
        shader.uniforms.uSight=sight
        // Open a soft, dithered window only in foreground fragments covering
        // the player. Depth and shadows elsewhere stay unchanged.
        shader.fragmentShader='uniform float uSight;\n'+shader.fragmentShader.replace('#include <clipping_planes_fragment>',`
          #include <clipping_planes_fragment>
          if (uSight > 0. && vViewPosition.z < uSight - .38) {
            vec2 p = vViewPosition.xy * uSight / max(.05, vViewPosition.z);
            p.y -= .30;
            float edge = length(p / vec2(.94, 1.10));
            float noise = fract(52.982 * fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
            if (edge < .76 + noise * .32) discard;
          }
        `)
      }
      shader.fragmentShader=shader.fragmentShader.replace('#include <tonemapping_fragment>',`
        vec3 lit=gl_FragColor.rgb;
        float luminance=dot(lit,vec3(.2126,.7152,.0722));
        lit=mix(lit,vec3(luminance),.085);
        lit*=vec3(1.025,1.005,.985);
        lit+=vec3(.018,.015,.023)*(1.-smoothstep(0.,.45,luminance));
        vec3 excess=max(lit-.75,vec3(0.));
        gl_FragColor.rgb=min(lit,vec3(.75))+excess/(1.+excess*4.);
        #include <tonemapping_fragment>
      `)
    }
    material.needsUpdate=true
  })
}

// Soft contact darkening, painted once from the same transforms as the placed models.
// Width and depth are falloff radii in model metres.
const footprints:Partial<Record<Model,[number,number,number]>>={
  beach_lounger:[.61,1.16,.5],sandbox:[1.82,1.82,.65],seesaw:[1.28,.56,.44],cafe_set:[1.3,.84,.48],
  apple_tree:[1.3,1.15,.65],orange_tree:[1.05,.95,.65],pine:[.98,.91,.56],palm:[.93,.82,.52],
  cottage:[3.55,2.95,.91],bakery:[3.75,2.88,.91],town_hall:[4.48,3.1,.93],
  bench:[1.48,.73,.62],streetlamp:[.49,.46,.66],fountain:[2.65,2.65,.92],
  bus_stop:[2.23,1.5,.64],fence:[1.43,.39,.52],swing:[2.34,1.34,.24],
  slide:[.92,2.76,.45],rock_03:[1.5,1.02,.73],rock_12:[.87,.69,.65],
  foliage_06:[.72,.69,.54],foliage_08:[.72,.69,.54],foliage_12:[.55,.5,.55],
}

export function contactMap(slots:Slot[], ground:T.Mesh<T.PlaneGeometry,T.MeshStandardMaterial>,
  surfaces:Map<Finish,T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>>){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=1024
  const ctx=canvas.getContext('2d')!
  ctx.fillStyle='#fff'
  ctx.fillRect(0,0,1024,1024)
  ctx.translate(512,512)
  ctx.scale(1024/SIZE,1024/SIZE)
  function shade(x:number,z:number,w:number,d:number,opacity:number){
    ctx.save()
    ctx.translate(x,z)
    ctx.scale(w,d)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'rgba(0,0,0,'+opacity+')')
    g.addColorStop(.52,'rgba(0,0,0,'+opacity*.67+')')
    g.addColorStop(1,'rgba(0,0,0,0)')
    ctx.fillStyle=g
    ctx.fillRect(-1,-1,2,2)
    ctx.restore()
  }
  for(const {name,matrix} of slots){
    const e=matrix.elements
    const shape=footprints[name]??[.52,.39,.24]
    ctx.save()
    ctx.transform(e[0],e[2],e[8],e[10],e[12],e[14])
    shade(0,0,...shape)
    if(name==='bench')for(const x of [-.72,.72])shade(x,0,.31,.48,.46)
    if(name==='swing')for(const x of [-1.55,1.55])for(const z of [-.78,.78])shade(x,z,.38,.32,.58)
    if(name.endsWith('_tree')||name==='pine'||name==='palm')shade(0,0,.52,.47,.62)
    ctx.restore()
  }
  // Fade the foot of each bank, leaving the grass edge on the upper level bright.
  for(const {outline} of terraces){
    ctx.save()
    ctx.beginPath()
    for(const [x,z] of outline)ctx.lineTo(x,z)
    ctx.closePath()
    ctx.rect(-SIZE/2,-SIZE/2,SIZE,SIZE)
    ctx.clip('evenodd')
    ctx.beginPath()
    for(const [x,z] of outline)ctx.lineTo(x,z)
    ctx.closePath()
    ctx.lineJoin='round'
    ctx.strokeStyle='rgba(0,0,0,.042)'
    for(let i=1;i<=12;i++){ctx.lineWidth=i*.13;ctx.stroke()}
    ctx.restore()
  }
  const map=new T.CanvasTexture(canvas)
  map.flipY=false
  map.channel=1
  function apply(mesh:T.Mesh<T.BufferGeometry,T.MeshStandardMaterial>){
    const pos=mesh.geometry.attributes.position
    const uv=new Float32Array(pos.count*2)
    for(let i=0;i<pos.count;i++){
      uv[2*i]=.5+pos.getX(i)/SIZE
      uv[2*i+1]=.5+(mesh===ground?-pos.getY(i):pos.getZ(i))/SIZE
    }
    mesh.geometry.setAttribute('uv1',new T.BufferAttribute(uv,2))
    mesh.material.aoMap=map
  }
  apply(ground)
  surfaces.forEach((mesh,kind)=>{if(kind!=='cliff')apply(mesh)})
  return map
}

// A feathered footprint moves with the player without redrawing the village shadow map.
export function playerShade(){
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=96
  const ctx=canvas.getContext('2d')!
  const g=ctx.createRadialGradient(48,48,0,48,48,48)
  for(const [offset,alpha] of [[0,.54],[.36,.38],[.72,.19],[1,0]])
    g.addColorStop(offset,'rgba(255,255,255,'+alpha+')')
  ctx.fillStyle=g
  ctx.fillRect(0,0,96,96)
  const map=new T.CanvasTexture(canvas)
  const mesh=new T.Mesh(new T.PlaneGeometry(1.38,1.38),
    new T.MeshBasicMaterial({color:0x443a33,map,transparent:true,depthWrite:false}))
  mesh.rotation.x=-Math.PI/2
  mesh.position.y=.035
  return mesh
}
