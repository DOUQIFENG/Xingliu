import * as T from 'three'
import {group,bar,vec,tau,mesh,ball,box,mat,basic,canvasTex} from './world'
const pi=Math.PI
const metal=mat(0xc6e2ee),gold=mat(0xf7b94c),leather=mat(0x8b4827),dark=mat(0x203652),white=mat(0xfff6dc),blue=mat(0x1487b6),gem=basic(0x6afafa)
let oval
export function shade(g,w,d,height=.024){
 oval??=canvasTex(128,128,c=>{const q=c.createRadialGradient(64,64,2,64,64,63);q.addColorStop(0,'#130c1a99');q.addColorStop(1,'#0c091300');c.fillStyle=q;c.fillRect(0,0,128,128)})
 const obj=mesh(g,new T.PlaneGeometry(w,d),basic(0xffffff,{map:oval,transparent:true,depthWrite:false}),0,height,0)
 obj.rotation.x=-pi*.5;return obj
}
// Use linear colour ramp stops matching the editable Cycles nodes in avatar.py.
const unlit=new Set(['liner','lip','blush','sclera','spark','sunlit','honey','umber','glint','light','jewel','shadow'])
function travelerMaterial(src){
 if(unlit.has(src.name))return basic(src.color,{side:T.DoubleSide})
 const m=mat(src.color,{side:T.DoubleSide})
 const skin=src.name==='skin'||src.name==='portray'
 if(src.map)m.map=src.map
 m.customProgramCacheKey=()=>skin?'face-v2':'fabric-v2'
 m.onBeforeCompile=shader=>{
  const shade=skin?`
   vec3 dye=mix(vec3(.67,.46,.48),vec3(.91,.685,.701),clamp(v/.29,0.,1.));
   dye=mix(dye,vec3(1.,.939,.98),clamp((v-.29)/.04,0.,1.));
   dye=mix(dye,vec3(1.04,1.,1.),clamp((v-.33)/.57,0.,1.));`:`
   vec3 dye=mix(vec3(.37,.38,.53),vec3(.5,.51,.69),clamp(v/.47,0.,1.));
   dye=mix(dye,vec3(.79,.81,.92),clamp((v-.47)/.015,0.,1.));
   dye=mix(dye,vec3(.86,.88,.96),clamp((v-.485)/.205,0.,1.));
   dye=mix(dye,vec3(1.03,1.015,.986),clamp((v-.69)/.014,0.,1.));
   dye=mix(dye,vec3(1.13,1.09,1.08),clamp((v-.704)/.296,0.,1.));`
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
   vec3 worldNormal=inverseTransformDirection(normal,viewMatrix);
   float v=dot(worldNormal,vec3(-.46,.73,.49))*.5+.5;
   ${shade}
   outgoingLight=diffuseColor.rgb*dye;
   #include <opaque_fragment>
  `)
 }
 return m
}
export function actor(root,model){
 const rig=model.scene;root.add(rig)
 const bones={},cloth=[]
 rig.traverse(o=>{
  if(o.isBone)bones[o.name]=o
  if(o.isMesh){
   const m=o.material
   o.material=travelerMaterial(m);o.material.name=m.name
   if(m.name==='blue')cloth.push(o.material)
   o.castShadow=true;o.frustumCulled=false
  }
 })
 const lidZ=bones.Lids.position.z
 shade(root,.85,.65)
 const a=bones.GripR,b=bones.GripL
 const sword=group(a,0,-.044,0)
 bar(sword,dark,[0,0,-.142],[0,0,.119],.016)
 for(let i=0;i<9;i++)bar(sword,leather,[0,0,-.117+i*.025],[0,0,-.113+i*.025],.017)
 ball(sword,gold,0,0,-.143,.024,.024,.035);ball(sword,gem,0,.021,-.144,.011)
 for(const z of [-.122,.102,.115])bar(sword,gold,[0,0,z],[0,0,z+.009],.021)
 for(let s of [-1,1]){
  bar(sword,gold,[0,0,.14],[.091*s,0,.119],.026,.014,6)
  bar(sword,gold,[.091*s,0,.119],[.146*s,0,.158],.016,.002,6)
  bar(sword,gold,[.012*s,0,.152],[.075*s,0,.209],.018,.001,6)
  bar(sword,metal,[.052*s,0,.135],[.122*s,0,.178],.012,.001,5)
 }
 ball(sword,gold,0,0,.148,.042,.025,.061);ball(sword,dark,0,.016,.148,.029,.014,.045)
 ball(sword,gem,0,.027,.148,.017,.008,.025)
 const blade=bar(sword,metal,[0,0,.165],[0,0,1.077],.042,.022,4);blade.scale.z=.36
 const tip=bar(sword,metal,[0,0,1.076],[0,0,1.22],.022,.0001,4);tip.scale.z=.36
 bar(sword,blue,[0,.012,.201],[0,.007,1.06],.007,.002)
 bar(sword,gem,[0,.016,.201],[0,.01,.986],.003,.001)
 for(const i of [-1,1])bar(sword,gold,[.033*i,.008,.182],[.008*i,.017,.312],.009,.001,5)
 const shield=group(b,.032,.156,.088)
 // Bevelled kite shield built from nested plates, with a raised compass.
 const shape=[[0,.345],[-.16,.29],[-.291,.27],[-.273,.051],[-.212,-.173],[0,-.424],[.212,-.173],[.273,.051],[.291,.27],[.16,.29]]
 function plate(m,scale,x,depth){
  const path=new T.Shape(shape.map(([z,y])=>new T.Vector2(-z*scale,y*scale)))
  const geo=new T.ExtrudeGeometry(path,{depth,bevelSegments:2,bevelSize:.007,bevelThickness:.006})
  geo.rotateY(pi*.5);mesh(shield,geo,m,x,0,0)
 }
 bar(shield,leather,[0,-.20,-.051],[0,.054,-.051],.018)
 plate(dark,1,.057,.032);plate(gold,.996,.092,.012)
 plate(blue,.917,.108,.011);plate(dark,.823,.122,.006)
 for(const [z,y] of shape)ball(shield,gold,.125,y*.86,z*.86,.012)
 const edge=mesh(shield,new T.TorusGeometry(.133,.011,6,28),gold,.143,.047,0);edge.rotation.y=pi*.5
 for(let i=0;i<8;i++){
  const x=tau*i/8,reach=i%2?.113:i===4?.349:i===0?.26:.21
  bar(shield,i%2?metal:gold,[.139,.047,0],[.145,.047+reach*Math.cos(x),reach*Math.sin(x)],i%2?.028:.045,.002,4)
 }
 ball(shield,gold,.173,.047,0,.033,.067,.067);ball(shield,gem,.195,.047,0,.022,.047,.047)
 const lance=group(a,0,-.04,0)
 bar(lance,leather,[0,0,-.82],[0,0,1.43],.021)
 bar(lance,dark,[0,0,-.19],[0,0,.23],.022)
 for(let z of [-.82,-.69,-.19,.195,.83,1.17,1.29])bar(lance,gold,[0,0,z],[0,0,z+.024],.025)
 bar(lance,metal,[0,0,1.415],[0,0,1.545],.024,.066,4)
 bar(lance,metal,[0,0,1.54],[0,0,1.85],.066,.001,4)
 bar(lance,gold,[0,0,1.35],[0,0,1.43],.037)
 bar(lance,blue,[0,.041,1.48],[0,.018,1.75],.014,.001,4)
 for(let s of [-1,1])bar(lance,gold,[.018*s,0,1.398],[.09*s,0,1.518],.023,.002,5)
 const tassel=mat(0xb8301d)
 for(let i=0;i<5;i++)bar(lance,tassel,[0,0,1.36],[(i-2)*.036,-.15,.98+.025*i],.028,.003)
 const fists=[a,b].map(g=>{
  const q=group(g)
  ball(q,leather,0,-.021,0,.073,.082,.072);bar(q,dark,[0,.013,0],[0,.125,0],.059,.065)
  for(const h of [.015,.09,.12])bar(q,gold,[0,h,0],[0,h+.014,0],.066,.066)
  for(let i=-1;i<=1;i++)ball(q,gold,.035*i,-.044,.048-.006*i*i,.022,.05,.026)
  for(let i of [-1,1])ball(q,gem,.063*i,.061,0,.008,.022,.022)
  return q
 })
 const bow=group(b,0,-.035,0)
 for(let s of [-1,1]){
  const p=[[0,0,0],[0,s*.14,.017],[0,s*.265,.029],[0,s*.47,-.031],[0,s*.64,-.164],[0,s*.73,-.151]]
  for(let i=1;i<p.length;i++)bar(bow,[null,dark,gold,leather,white,gold][i],p[i-1],p[i],i===2?.034:.021,i===5?.008:.019)
  bar(bow,gold,p[1],[0,s*.302,.101],.026,.002,5)
  ball(bow,gem,0,s*.174,.052,.016)
  bar(bow,white,p.at(-1),[0,0,-.24],.002)
 }
 const flute=group(a);bar(flute,white,[0,-.04,-.15],[0,-.04,.22],.017,.024)
 for(let i=0;i<5;i++)ball(flute,dark,0,-.019,.056+i*.032,.006)
 for(const z of [-.15,-.112,.19,.217])bar(flute,gold,[0,-.04,z],[0,-.04,z+.011],.025)
 bar(flute,gold,[0,-.04,-.12],[0,-.17,-.12],.003);ball(flute,gem,0,-.176,-.12,.013,.025,.013)
 const flask=group(a);ball(flask,mat(0x51cd98),0,-.097,.017,.072,.084,.072)
 bar(flask,gold,[0,-.062,.017],[0,.003,.017],.029)
 bar(flask,leather,[0,0,.017],[0,.026,.017],.022,.026)
 bar(flask,gold,[0,-.109,.017],[0,-.095,.017],.074)
 ball(flask,white,-.042,-.077,.074,.009);ball(flask,gold,0,-.168,.017,.038,.016,.039)
 const harp=group(b,0,-.034,.016)
 for(const s of [-1,1]){
  bar(harp,gold,[0,0,0],[s*.146,.096,0],.039,.028)
  bar(harp,leather,[s*.146,.096,0],[s*.175,.25,0],.028,.023)
  bar(harp,gold,[s*.175,.25,0],[s*.14,.39,0],.024,.012)
  ball(harp,gem,s*.141,.386,0,.022)
 }
 bar(harp,gold,[-.163,.35,0],[.163,.35,0],.017)
 for(let j=-3;j<=3;j++){
  bar(harp,white,[j*.039,.011+.025*Math.abs(j),0],[j*.039,.35,0],.003)
  ball(harp,dark,j*.039,.356,.015,.009)
 }
 ball(harp,gem,0,0,.031,.019)
 const hammer=group(a,0,-.038,0)
 bar(hammer,leather,[0,0,-.13],[0,0,.43],.023);box(hammer,dark,0,0,.39,.158,.29,.174)
 for(let j of [-1,1]){
  box(hammer,metal,0,j*.154,.39,.176,.045,.19)
  box(hammer,gold,0,j*.112,.39,.166,.016,.18)
  ball(hammer,gold,j*.079,0,.39,.013,.048,.048)
  ball(hammer,gem,j*.089,0,.39,.009,.028,.028)
 }
 for(const z of [-.134,.113,.271])bar(hammer,gold,[0,0,z],[0,0,z+.022],.028)
 const pan=group(a,0,-.039,0);bar(pan,leather,[0,0,-.06],[0,0,.309],.022)
 bar(pan,gold,[0,0,.19],[0,0,.243],.024)
 bar(pan,dark,[0,0,.43],[0,.059,.43],.174,.208,24)
 bar(pan,metal,[0,.059,.43],[0,.066,.43],.211,.211,24)
 bar(pan,dark,[0,.066,.43],[0,.067,.43],.197,.197,24)
 const veg=mat(0x4f9b43),carrot=mat(0xff7442)
 for(let i=0;i<10;i++)ball(pan,[carrot,gold,veg][i%3],Math.sin(i*2.4)*.119,.079,.43+Math.cos(i*2.4)*.119,.031,.021,.036)
 ball(pan,white,0,.078,.43,.085,.021,.072);ball(pan,gold,0,.093,.43,.036,.018,.036)
 const cut=group(a,0,-.039,0)
 for(const s of [-1,1]){
  bar(cut,metal,[s*.04,0,0],[-s*.045,0,.32],.021,.004,4)
  const q=mesh(cut,new T.TorusGeometry(.041,.01,5,15),gold,s*.046,0,0);q.rotation.x=pi/2
 }
 ball(cut,gold,0,0,.151,.019)
 const rod=group(a,0,-.041,0)
 bar(rod,leather,[0,0,-.14],[0,0,2.05],.018,.006)
 bar(rod,dark,[0,0,-.132],[0,0,.234],.021)
 for(const z of [-.14,.102,.232,.53,.92,1.23,1.52,1.81,2.031]){
  const r=.023-Math.max(0,z)*.0068
  bar(rod,gold,[0,0,z],[0,0,z+.025],r)
  if(z>.51)ball(rod,metal,0,-.018,z,.007,.014,.008)
 }
 bar(rod,dark,[0,-.061,.16],[0,0,.16],.014)
 bar(rod,gold,[-.028,-.062,.16],[.028,-.062,.16],.043)
 bar(rod,blue,[-.032,-.062,.16],[.032,-.062,.16],.034)
 bar(rod,metal,[0,-.04,.173],[0,-.02,2.052],.0016)
 const items=[[sword],[shield,sword],[lance],fists,[bow],[flute],[flask],[harp],[hammer],[pan],[cut],[rod]]
 const swish=mesh(root,new T.RingGeometry(1.05,1.21,30,1,.2,2.7),basic(0x9bfcff,{side:T.DoubleSide,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,.94,0)
 const rim=mesh(root,new T.RingGeometry(1.21,1.236,30,1,.2,2.7),basic(0xffffff,{side:T.DoubleSide,transparent:true,depthWrite:false}),0,.94,0)
 let job=0,phase=0,stride=0
 function equip(index){
  job=index
  items.flat().forEach(q=>q.visible=false);items[job].forEach(q=>q.visible=true)
  const color=[0x1a3153,0x165275,0x993e42,0x854429,0x255939,0x316560,0x227b5d,0x644379,0x663c2f,0x343f4a,0x932e4f,0x296d88][index]
  for(const material of cloth)material.color.set(color)
 }
 function pose(dt,t,speed,progress,roll,use,combo,fall){
  stride+=((speed>.1?1:0)-stride)*(1-Math.exp(-dt*14))
  phase+=speed*dt*3
  const kick=Math.sin(phase)*stride
  const hit=progress<1?Math.sin(progress*pi):0
  const breathe=Math.sin(t*2.88)
  const spin=roll<1?Math.sin(roll*pi):0
  const rest=(1-stride)*(1-spin)*(1-hit),sway=Math.sin(t*1.56)
  bones.Hips.position.y=.887-.015*stride+.031*stride*Math.cos(phase*2)+breathe*.002-.125*spin-.11*fall
  bones.Hips.rotation.set(.11*stride+.5*spin,.11*kick-.099*rest,.019*kick+.012*rest)
  bones.Chest.rotation.set(-.027+.017*breathe+.13*hit+.63*spin-.12*fall,-.29*kick+hit*(combo===2?-.64:.72)+(.201+.034*sway)*rest,-.073*kick-.042*rest)
  bones.Head.rotation.set(-.088*stride+.013*breathe-.074*hit+.025*rest,.12*kick+.073*Math.sin(t*.87)-.092*rest,.031*Math.cos(t*1.6)+.046*rest)
  const blink=Math.min(Math.abs(t%7.45-1.04),Math.abs(t%7.45-4.26),Math.abs(t%7.45-4.57))
  bones.Lids.scale.y=.047+.953*Math.min(1,Math.max(0,(blink-.016)/.072))
  bones.Lids.position.z=lidZ-.0005*Math.max(0,1-(bones.Lids.scale.y-.047)*3.7)
  bones.Nape.rotation.set(.186*stride+.078*Math.sin(4.7*t)+.046,.088*sway,0)
  bones.Cloth.rotation.set(.28*stride+.038*Math.sin(t*3.4)+.026,-.047*kick,.038*breathe)
  for(let i=0;i<4;i++)bones['Ribbon'+i].rotation.set((i===0?.084:.011)+.088*Math.sin(t*5.9-i*1.39)+(i===0?.105:0)*stride,i===0?.805+.15*Math.cos(t*2.33)-.52*stride:.137*Math.cos(t*4.25-i*1.29),.111*Math.sin(t*4+i))
  for(const [s,c] of [[1,'L'],[-1,'R']]){
   const swing=kick*s,knee=stride*Math.max(0,s*Math.cos(phase))*.99
   bones['Lock'+c].rotation.set(.175*stride+.068*Math.sin(t*4.7+s*.4),.043*Math.cos(t*2.7+s),s*(.016+.045*Math.sin(t*3.8+s)))
   bones['Thigh'+c].rotation.set(.63*swing-.27*stride-.73*spin-.25*fall+(s<0?-.125:.057)*rest,.113*s*rest,(.053+.012*s)*s)
   bones['Shin'+c].rotation.x=knee+.21*stride+.89*spin+.41*fall+(s<0?.148:.028)*rest
   bones['Foot'+c].rotation.x=-.25*knee-.28*swing-(s<0?.023:.085)*rest
   let u=-.51*swing+(s<0?.025:.128)*rest,v=-.23-.56*stride-(s>0?.156:.045)*rest,z=(.093+.044*rest)*s,y=(s<0?-.15:-.13)*rest
   if(job===3){u=-.88-.21*swing;v=-1.3;z=.18*s}
   if(job===1&&s>0){u=-.43-hit*.38;v=-.88;y=-.51-hit*.69}
   if(job===4&&s>0){u-=hit*1.19;v=-.19;y=-hit*.33}
   if(job===7&&s>0){u=-.36;v=-1.11}
   if(s<0){
    if(job===4){v-=hit*1.41;z-=hit*.78}
    else if(job===2){u=-.18-hit*.92;v=-.14-.14*hit}
    else if(job===11){u=-.48-.37*use;v=-.87-hit*.87}
    else if(job===3){u-=hit*.6;v+=hit*1.1}
    else if(job===0||job===1){u-=1.27*hit;z-=.63*hit;y+=(combo===2?-1:1)*Math.sin(2*pi*progress)*.5}
    else {u-=.8*hit;v-=.74*hit}
   }
   bones['Arm'+c].rotation.set(u,y,z,'YXZ')
   bones['Fore'+c].rotation.set(v,0,-(.068+.124*rest)*s)
   bones['Grip'+c].rotation.set(-.5*(u+v),0,0)
  }
  sword.rotation.set(.68-hit*1.04,(-.44+hit*.28)+(combo===2?1:-1)*Math.sin(2*pi*progress)*.63,0)
  lance.rotation.set(-.41*(1-hit),-.23,0);bow.rotation.x=.18+hit*.76;shield.rotation.y=-.47-hit*.36
  rod.rotation.set(use?.13:-.19,use?0:-.235,0)
  harp.rotation.x=.82;pan.rotation.x=.23
  for(const part of [swish,rim]){
   part.visible=hit>.27&&job<=3
   part.rotation.set(pi/2+hit*(combo===2?.35:-.32),0,(progress-.5)*1.45*(combo===2?-1:1),'XZY')
   part.scale.setScalar((job===2?1.52:job===3?.84:1.13)*(.71+.5*hit))
   part.material.opacity=hit*(part===swish?.53:1)
  }
 }
 pose.save=()=>({phase,stride})
 pose.restore=s=>{phase=s.phase;stride=s.stride}
 equip(0)
 const point=group(rod,0,0,2.06);const medal=mesh(bones.Cloth,new T.TorusGeometry(.059,.005,5,24),gold,-.018,-.179,-.111)
 return {equip,pose,bones,point,medal}
}
export function fox(scene){
 const o=group(scene),q=group(o),feet=[];shade(o,.64,.76)
 ball(q,white,0,.32,0,.17,.188,.353)
 ball(q,white,0,.50,.25,.217,.21,.19)
 for(let i of [-1,1]){
  bar(q,white,[.13*i,.6,.22],[.19*i,.85,.182],.114,.001,5)
  bar(q,blue,[.13*i,.624,.282],[.18*i,.801,.239],.064,.001,5)
  ball(q,dark,.088*i,.51,.421,.023,.034,.02)
  for(const s of [1,-1])feet.push(bar(q,white,[i*.095,.042,s*.19],[i*.09,.27,s*.186],.051,.063))
 }
 ball(q,white,0,.458,.43,.084,.068,.091)
 ball(q,dark,0,.471,.512,.026)
 const tail=group(q,0,.34,-.235);bar(tail,white,[0,0,0],[0,.29,-.336],.052,.14);bar(tail,white,[0,.29,-.336],[0,.52,-.38],.14,.014)
 bar(q,blue,[0,.38,.214],[0,.405,.214],.176)
 return {o,step(t,move){tail.rotation.y=.63*Math.sin(5*t);q.position.y=move?.068*Math.abs(Math.sin(t*10)):0;feet.forEach((f,i)=>f.rotation.x=move?.56*Math.cos(10*t+i*2):0)}}
}
