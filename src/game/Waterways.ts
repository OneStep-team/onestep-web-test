import { originals } from './OriginalAssets'
import * as T from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { waterLevel } from './Shore'
import { falls, rise, reach } from './Terraces'
const files=import.meta.glob<string>('../../assets/blender_lab/han_glb/water-compact/{waterfall,river,beach}.glb',
  {query:'?url',import:'default',eager:true})

// Decode only the water primitives. Each source tile also contains its own
// terrain, vegetation and cut faces that would overlap the village.
async function waterParts(name:string, accept:RegExp,compact:boolean) {
  const folder=compact?'water-compact':'glb'
  const url=(compact?files:originals)['../../assets/blender_lab/han_glb/'+folder+'/'+name+'.glb']
  if(!url)return
  const loader=new GLTFLoader()
  loader.register(parser=>({
    name:'VillageWater',
    async beforeRoot(){
      const {nodes,meshes,materials,scenes}=parser.json
      scenes[0].nodes=nodes.flatMap((node:{mesh?:number},i:number)=>{
        if(node.mesh===undefined)return []
        const primitive=meshes[node.mesh].primitives[0]
        return accept.test(materials[primitive.material].name)?[i]:[]
      })
      if(!scenes[0].nodes.length)throw new Error('No matching water material')
    }
  }))
  try {
    if(compact){
      const {MeshoptDecoder}=await import('three/addons/libs/meshopt_decoder.module.js')
      loader.setMeshoptDecoder(MeshoptDecoder)
    }
    return (await loader.loadAsync(url)).scene
  } catch(error) {
    console.warn('Using procedural water',url,error)
  }
}

export async function loadCascades(compact=false){
  const source=await waterParts('waterfall',/^Fall_/,compact)
  if(!source)return
  const group=new T.Group()
  group.name='Village cascades'
  group.position.set(falls[0],0,falls[1])
  group.rotation.y=T.MathUtils.degToRad(falls[2])
  // Reuse the two different lips twice. Anchor each at the bottom pool.
  for(const mesh of source.children){
    if(!(mesh instanceof T.Mesh))continue
    mesh.geometry.computeBoundingBox()
    const high=mesh.geometry.boundingBox.min.z<0
    for(const level of high?[1,3]:[0,2]){
      const sheet=mesh.clone()
      const base=level===0 ? waterLevel : level*rise
      sheet.scale.set(1.49,((level+1)*rise-base)/1.3,1.02)
      sheet.position.set(high?-.09:-.04,.025+base-(high?1.1:-.2)*sheet.scale.y,
        -level*reach-(high?-1.60:1.25)*sheet.scale.z)
      group.add(sheet)
    }
  }
  return group
}

export function loadRiver(compact=false){
  return waterParts('river',/^Water_river$/,compact)
}

export function loadSea(compact=false){
  return waterParts('beach',/^Water_sea$/,compact)
}
