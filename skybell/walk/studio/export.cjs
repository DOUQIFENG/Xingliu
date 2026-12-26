// Snapshot the same builders used in the browser. Keep houses separate before batching.
const fs=require('node:fs'),path=require('node:path'),esbuild=require('esbuild')
const {createCanvas,loadImage}=require('@napi-rs/canvas')
process.chdir(path.resolve(__dirname,'..'))
const read=f=>fs.readFileSync(f,'utf8')
const dir=path.resolve('studio/.stage')
fs.mkdirSync(dir,{recursive:true})
function replace(text,a,b){if(!text.includes(a))throw Error('Update the capture point: '+a);return text.replace(a,b)}
function tagWorld(){
 let s=read('world.js')
 s=replace(s,'export function mesh','let tag="Roads/Plaza",number=0;export function mesh')
 s=replace(s,'group.add(o);o.position','o.name=tag;group.add(o);o.position')
 const tagBefore=(a,name)=>s=replace(s,a,'tag="'+name+'";\n '+a)
 tagBefore('add(path,8,-.11','Roads/Bridge')
 tagBefore('add(stone,8,-.72','Roads/Island')
 tagBefore('add(lightwood,-6','Roads/Pier')
 tagBefore('for(let x of [-16','Roads/Quay walls')
 tagBefore('for(let i=-4;i<=4;i++){\n  const x=-14','Distant homes/Viaduct')
 tagBefore('const gilt=mat','Roads/Quay lanterns')
 tagBefore('const lightMap=canvasTex','Roads/Dappled light')
 tagBefore('let dial=canvasTex','Tower/Bell tower')
 tagBefore('const mark=mesh','Roads/Compass')
 tagBefore('for(let j=0;j<65;j++)','Garden/Petals')
 tagBefore('for(let j=0;j<16;j++)','Workshop/Crates')
 tagBefore('for(let i=0;i<2;i++){\n  const [x,z]','Roads/Lanterns')
 s=replace(s,'const o=group(staticSet,x,far?', 'tag=(far?"Distant homes/":"Street/")+"House "+(++number);const o=group(staticSet,x,far?')
 s=replace(s,'function tree(x,z,height){','function tree(x,z,height){tag="Garden/Tree "+(++number);')
 s=replace(s,'function bed(x,z,w,d){','function bed(x,z,w,d){tag="Garden/Flowers "+(++number);')
 s=replace(s,'block(x,z,2.25','tag="Workshop/"+({8:"Forge",9:"Kitchen",10:"Tailor"})[job];block(x,z,2.25')
 s=replace(s,'batch(staticSet,true);batch(plants,false)','scene.userData.town=town;')
 return s
}
async function capture(studio,atlas,facade,botany){
 const {T,world,actor,fox,extras}=studio
 const scene=new T.Scene()
 const {stations}=world(scene,atlas,new T.Texture(),facade,botany)
 const geo={},mats={},images={},objects={}
 function add(o,name,relative){
   const g=o.geometry,m=o.material
   if(!g||!m.color)return
   const tex=m.map
   if(tex&&!(tex.id in images)){
    const alpha=m.transparent||m.alphaTest>0
    images[tex.id]=tex.image.toDataURL(alpha?'image/png':'image/jpeg',.937)
   }
   const key=[m.color.getHexString(),tex?.id??'',m.alphaTest||0,m.opacity].join('-')
   mats[key]??={color:m.color.toArray(),map:tex?.id,clip:m.alphaTest||0,opacity:m.opacity}
   geo[g.id]??={p:[...g.attributes.position.array],i:g.index?[...g.index.array]:null,uv:g.attributes.uv?[...g.attributes.uv.array]:null}
   const t=relative?relative.clone().multiply(o.matrixWorld):o.matrixWorld
   ;(objects[name]??=[]).push([g.id,key,t.toArray()])
 }
 const town=scene.userData.town
 town.updateMatrixWorld(true);town.traverse(o=>{if(o.isMesh)add(o,o.name)})
 const pet=fox(scene);pet.o.updateMatrixWorld(true)
 pet.o.traverse(o=>{if(o.isMesh&&!o.material.transparent)add(o,'Wildlife/Snow fox')})
 const pals=extras(new T.Scene())
 pals.baddies.forEach((e,i)=>{e.o.updateMatrixWorld(true);e.body.traverse(o=>{if(o.isMesh)add(o,'Wildlife/Crystal '+(i+1))})})
 pals.plants.forEach((e,i)=>{e.o.updateMatrixWorld(true);e.o.traverse(o=>{if(o.isMesh)add(o,'Wildlife/Star herb '+(i+1))})})
 const dummy=new T.Group(),bones=['Hips','Chest','Head','Cloth','Ribbon0','Ribbon1','Ribbon2','Ribbon3','Lids','LockL','LockR','Nape']
 for(const tag of ['Thigh','Shin','Foot','Arm','Fore','Grip'])bones.push(tag+'L',tag+'R')
 for(let name of bones){let b=new T.Bone();b.name=name;dummy.add(b)}
 const av=actor(new T.Group(),{scene:dummy})
 const {items}=av,gearNames=['Sword','Shield','Lance','Gauntlet','Bow','Flute','Flask','Lyre','Hammer','Pan','Shears','Rod']
 const gear={}
 items.forEach((slot,i)=>{av.equip(i);av.pose(0,0,0,1,1,0,0,0)
   slot.forEach(g=>{
    if(gear[g.uuid])return
    const side=g.parent.name,label='Weapons/'+gearNames[i]+' '+side
    g.updateWorldMatrix(true,true)
    const inv=g.matrixWorld.clone().invert()
    g.traverse(o=>{if(o.isMesh)add(o,label,inv)})
    gear[g.uuid]={label,side,p:g.position.toArray(),q:g.quaternion.toArray()}
   })
 })
 av.equip(0)
 const frames=[]
 for(let i=0;i<144;i++){
   const speed=i>=36&&i<93?Math.min(4.2,(i-35)*.7,(93-i)*.8):0
   let k=i-100;const combo=k>=15?2:1,cycle=k>=0&&k<30?(k%15)/14:1
   av.pose(1/30,i/30,speed,cycle,1,0,combo,0)
   frames.push({q:bones.map(b=>av.bones[b].quaternion.toArray()),h:av.bones.Hips.position.y,blink:av.bones.Lids.scale.y,lidDepth:av.bones.Lids.position.z,sword:items[0][0].quaternion.toArray()})
 }
 return {objects,mats,geo,images,bones,gear:Object.values(gear),frames,stations}
}
;(async()=>{
 const game=read('game.js')
 const snippets=[['const rests=', 'const baddies='],['const crystal=', 'const sunbeam=']].map(([a,b])=>game.slice(game.indexOf(a),game.indexOf(b))).join('\nconst baddies=[];\n')
 const entry=`import * as T from 'three';import {world,vec,group,bar,mat,box,mesh,ball,tau,basic} from './world.js';import {actor,fox,shade} from './actor.js'
 function extras(scene){const state={herbs:[]}
 ${snippets}
 return {baddies,plants}}
 module.exports={T,world,actor,fox,extras}`
 const result=await esbuild.build({stdin:{contents:entry,resolveDir:process.cwd()},write:false,bundle:true,platform:'node',format:'cjs',plugins:[{name:'capture',setup(b){
  b.onLoad({filter:/world\.js$/},()=>({contents:tagWorld()}))
  b.onLoad({filter:/actor\.js$/},()=>({contents:replace(read('actor.js'),'return {equip,pose,bones,point,medal}','return {equip,pose,bones,point,medal,items}')}))
 }}]})
 const mod={exports:{}}
 const canvasFactory={createElement(tag){if(tag!=='canvas')throw Error(tag);return createCanvas(1,1)}}
 new Function('module','exports','document',result.outputFiles[0].text)(mod,mod.exports,canvasFactory)
 const snapshot=await capture(mod.exports,...await Promise.all(['materials','facade','botany'].map(n=>loadImage('assets/'+n+'.png'))))
  for(const [id,str] of Object.entries(snapshot.images)){
    const file='tile'+id+(str.startsWith('data:image/png')?'.png':'.jpg')
    fs.writeFileSync(path.join(dir,file),Buffer.from(str.split(',')[1],'base64'));snapshot.images[id]=file
  }
  await require('sharp')('assets/lake.png').jpeg({quality:97,chromaSubsampling:'4:4:4'}).toFile(path.join(dir,'lake.jpg'))
  fs.writeFileSync(path.join(dir,'world.json'),JSON.stringify(snapshot))
  console.log(Object.keys(snapshot.objects).length,'groups',snapshot.frames.length,'frames',Object.keys(snapshot.images).length,'textures')

})().catch(e=>{console.error(e);process.exitCode=1})
