import * as THREE from 'three'
import { sculpt, riverBed } from './Shore'

export const SIZE = 52
// The authored splines, water UVs and colliders stay in the 52-unit layout.
export const MAP_METRES = 66
export const metresPerUnit = MAP_METRES / SIZE
export const unit = 1 / metresPerUnit
const half = SIZE / 2

export function createTerrain() {
  const terrain = new THREE.Group()
  const geometry=new THREE.PlaneGeometry(SIZE,SIZE,312,312)
  sculpt(geometry)
  const ground=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true}))
  // Interpolate distance before colouring the lip to avoid a sawtooth edge.
  ground.material.onBeforeCompile=shader=>{
    shader.vertexShader='attribute vec2 bank; varying vec2 vBank;\n'+shader.vertexShader
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vBank=bank;')
    shader.fragmentShader='varying vec2 vBank;\n'+shader.fragmentShader
      .replace('#include <color_fragment>',`#include <color_fragment>
        float lip=smoothstep(.015,.055,vBank.x);
        float stripe=.96+.04*cos(vMapUv.x*54.+vMapUv.y*36.);
        vec3 clay=mix(vec3(.57,.29,.14),vec3(.80,.49,.25),smoothstep(-.21,.04,vBank.x));
        diffuseColor.rgb=mix(clay*stripe*texture2D(map,vMapUv).rgb,diffuseColor.rgb,max(lip,vBank.y));`)
  }
  // Close the outside of the cutaway, following the same heights as the top.
  const walls:number[]=[]
  for(let side=0;side<4;side++){
    const point=(t:number)=>new THREE.Vector3(t,0,half).applyAxisAngle(new THREE.Vector3(0,1,0),side*Math.PI/2)
    for(let i=0;i<312;i++){
      const a=point(i/6-half),b=point((i+1)/6-half)
      const c=a.clone().setY(-1.5),d=b.clone().setY(-1.5)
      a.y=riverBed(a.x,a.z)
      b.y=riverBed(b.x,b.z)
      for(const v of [a,c,b,b,c,d])walls.push(v.x,v.y,v.z)
    }
  }
  const sides=new THREE.BufferGeometry()
  sides.setAttribute('position',new THREE.Float32BufferAttribute(walls,3))
  sides.computeVertexNormals()
  const soil=new THREE.Mesh(sides,new THREE.MeshStandardMaterial({color:0xd59d73,side:THREE.DoubleSide}))
  ground.rotation.x = -Math.PI / 2
  ground.receiveShadow = true
  const grid = new THREE.Group()
  function lines(points: number[], color: number, opacity: number) {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
    grid.add(new THREE.LineSegments(geometry,
      new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false })))
  }
  const minor: number[] = []
  const major: number[] = []
  const extent = MAP_METRES / 2
  grid.scale.setScalar(unit)
  for (let i = -extent; i <= extent; i++) {
    if (i === 0) continue
    const points = i % 5 ? minor : major
    points.push(i, .01, -extent, i, .01, extent, -extent, .01, i, extent, .01, i)
  }
  lines(minor, 0x527e41, .29)
  lines(major, 0x527e41, .62)
  lines([-extent, .01, 0, extent, .01, 0], 0xc65a35, 1)
  lines([0, .01, -extent, 0, .01, extent], 0x287794, 1)
  const cursor = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({ color: 0xfff3a0, transparent: true, opacity: .85 }))
  cursor.rotation.x = -Math.PI / 2
  cursor.visible = false
  grid.add(cursor)
  terrain.add(soil, ground, grid)
  return { terrain, ground, grid, cursor }
}

export function cellIndex(value: number) {
  return THREE.MathUtils.clamp(Math.floor(value), -MAP_METRES/2, MAP_METRES/2 - 1)
}
