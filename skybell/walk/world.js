import * as T from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
export const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z)
export const tau=Math.PI*2
export function mesh(group,geometry,mat,x=0,y=0,z=0){
 const o=new T.Mesh(geometry,mat);group.add(o);o.position.set(x,y,z);return o
}
export function group(parent,x=0,y=0,z=0){let g=new T.Group();g.position.set(x,y,z);parent.add(g);return g}
export const mat=(c,opts)=>new T.MeshLambertMaterial({color:c,...opts})
export const basic=(color,opts)=>new T.MeshBasicMaterial({color,...opts})
export function bar(o,m,a,b,r=.05,r2=r,n=8){
 const p=vec(...a),q=vec(...b),d=q.clone().sub(p)
 const ob=mesh(o,new T.CylinderGeometry(r2,r,d.length(),n),m,...p.lerp(q,.5).toArray())
 ob.quaternion.setFromUnitVectors(vec(0,1,0),d.normalize());return ob
}
export function box(o,m,x,y,z,w,h,d){return mesh(o,new T.BoxGeometry(w,h,d),m,x,y,z)}
export function ball(o,m,x,y,z,w,h=w,d=w,n=12){const a=mesh(o,new T.SphereGeometry(1,n,Math.max(5,n*.66|0)),m,x,y,z);a.scale.set(w,h,d);return a}
export function canvasTex(w,h,fn){const cv=document.createElement('canvas');cv.width=w;cv.height=h;fn(cv.getContext('2d'),w,h);const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;return t}
export function world(scene,atlas,sky,facade,botany){
 let seed=927;function r(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 const obstacles=[],cameras=[],town=group(scene),staticSet=group(town),plants=group(town)
 function block(x,z,w,d,cam=true){
   obstacles.push([x-w/2,z-d/2,x+w/2,z+d/2]);if(cam)cameras.push(obstacles.at(-1))
 }
 // Mirrored wrapping on separate tile samples prevents texture-atlas bleed.
 const maps=[0,1,2,3].map(n=>{
   const w=atlas.width/2,h=atlas.height/2
   let t=canvasTex(w-4,h-4,(ctx)=>ctx.drawImage(atlas,(n%2)*w+2,(n>>1)*h+2,w-4,h-4,0,0,w-4,h-4))
   t.wrapS=t.wrapT=T.MirroredRepeatWrapping;t.anisotropy=8;return t
 })
 // Keep decoration variants independent from the map and collision seed.
 let ornament=10801
 function pick(){ornament=(Math.imul(ornament,1664525)+1013904223)>>>0;return ornament/4294967296}
 const buildings=[],crowns=[],planters=[]
 function section(source,x,y,w,h){
  const n=source.width/650
  const t=canvasTex(Math.round(n*w),Math.round(n*h),(c,a,b)=>c.drawImage(source,x*n,y*n,w*n,h*n,0,0,a,b))
  t.anisotropy=8;t.wrapS=t.wrapT=T.MirroredRepeatWrapping;return t
 }
 const pavers=section(facade,2,2,320,321),lime=section(facade,328,3,319,319)
 const shutter=mat(0xfff9ec,{map:section(facade,2,326,320,319)})
 const entry=mat(0xfff5e2,{map:section(facade,327,326,321,322)})
 const [leaf,field,roses,vines]=[[1,1,325,275],[331,1,319,273],[1,305,331,329],[340,302,308,346]].map(a=>section(botany,...a))
 const greenery=(map,color=0xffffff)=>mat(color,{map,alphaTest:.39,side:T.DoubleSide})
 const wild=greenery(field),geranium=greenery(roses),ivy=greenery(vines)
 const card=(o,m,x,y,z,w,h,a=0)=>{let q=mesh(o,new T.PlaneGeometry(w,h),m,x,y,z);q.rotation.y=a;return q}
 const M=(color,i)=>mat(color,{map:maps[i]})
 const path=M(0xdfdfe2,0),stone=M(0xf4efec,2),edge=M(0xd6d1c5,2),roof=M(0xf4c1a0,1),wood=M(0x986446,3),lightwood=M(0xe4ba8c,3),dark=M(0x664030,3)
 const navy=mat(0x144554),glass=mat(0x1b3042),cream=mat(0xfff0cd),amber=mat(0xf3af47),green=mat(0x447236),red=mat(0xb23e25),blue=mat(0x2a7290),copper=mat(0x479793),black=mat(0x403638)
 const ashlar=mat(0xf5eadc,{map:pavers}),limestone=mat(0xd1ceca,{map:pavers})
 const plasters=[0xfff8e8,0xfce3c7,0xefece1,0xffeadb,0xf5d8b8].map(c=>mat(c,{map:lime}))
 const cube=new T.BoxGeometry(),tmp=new T.Object3D()
 // Fit the diffuse texture in local metres, even along a thin edge.
 function brick(parent,m,x,y,z,a,b,c,scale=2.7,ang=0){
   const ob=mesh(parent,cube.clone(),m,x,y,z);ob.scale.set(a,b,c);ob.rotation.x=ang
   if(m.map){const uv=ob.geometry.attributes.uv
    for(let i=0;i<24;i++){const j=i>>3;uv.setXY(i,uv.getX(i)*(j===0?c:a)/scale,uv.getY(i)*(j===1?c:b)/scale)}
   }return ob
 }
 const add=(m,x,y,z,w,h,d,s,angle)=>brick(staticSet,m,x,y,z,w,h,d,s,angle)
 // Cylindrical distant matte. The rear half mirrors only the mountains, leaving one island.
 const bg=mesh(scene,new T.CylinderGeometry(136,136,560,192,1,true),new T.ShaderMaterial({
   side:T.BackSide,depthWrite:false,uniforms:{sky:{value:sky}},
   vertexShader:'varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
   fragmentShader:`varying vec3 dir;uniform sampler2D sky;
   void main(){float a=atan(dir.x,-dir.z); float u=a/2.22+.68;
   if(u>1.){u=1.-(u-1.)*.82;}if(u<0.)u=-u*.72;
   float v=.258+dir.y/85.;vec3 c=texture2D(sky,vec2(u,clamp(v,.0,.995))).rgb;
   c=mix(c,vec3(.13,.387,.753),smoothstep(.875,1.,v));gl_FragColor=vec4(c,1.);
   #include <colorspace_fragment>
   }`}),0,0,0)
 bg.scale.y=1.02;bg.renderOrder=-99
 const water=mesh(scene,new T.PlaneGeometry(296,296),new T.ShaderMaterial({
  uniforms:{clock:{value:0},sky:{value:sky}},
  vertexShader:`varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}`,
  fragmentShader:`varying vec3 p;uniform sampler2D sky;uniform float clock;
  void main(){vec3 d=normalize(p-cameraPosition);float t=clock;
    float rip=sin(p.z*9.+sin(p.x*2.+t)*1.6+t)+sin(p.z*16.+p.x*3.1-t*1.4)+.6*sin(p.z*32.+3.*sin(p.x*4.-t)+t);
    float u=atan(d.x,-d.z)/2.7+.63;if(u>1.)u=2.-u;
    vec3 l=texture2D(sky,vec2(abs(u)+.002*rip,.27-d.y*.60+rip*.016)).rgb;
    float f=pow(1.-abs(d.y),4.);
    vec3 col=mix(vec3(.008,.37,.41),l,clamp(.13+f*.72,.0,.87));
    col+=.018*rip+smoothstep(2.05,2.71,rip)*vec3(.88,.87,.71)*.29;
    gl_FragColor=vec4(col,1.);
    #include <colorspace_fragment>
  }`
 }),0,-.78,0);water.rotation.x=-Math.PI/2
 // Plaza, enclosed artisan streets, causeway, clock island, docks
 add(path,0,-.11,3,36,.22,32,3.17);add(stone,0,-1.27,3,35.98,2.37,31.98)
 add(path,8,-.11,-17.75,4,.22,9.5,3.7)
 for(const x of [6.13,9.87]){add(stone,x,.27,-17.4,.24,.54,8.9);for(let n=0;n<5;n++)add(edge,x,.4,-13.3-n*2,.36,.8,.4)}
 add(stone,8,-.72,-24,11,1.4,10);add(path,8,-.07,-24,11,.14,10)
 add(lightwood,-6,-.1,-16.95,5,.2,8.1,3.9)
 for(let i=0;i<2;i++)for(let n=0;n<4;n++){let x=i?-3.63:-8.37;bar(staticSet,wood,[x,-2,-14-2.25*n],[x,.35,-14-2.25*n],.12)}
 for(let x of [-16,-13,-10,-2,1,4,12,15,17.5]){
  let w=x===17.5?1:2.96;add(stone,x,.29,-12.87,w,.58,.45);add(edge,x,.61,-12.86,w,.1,.51)
 }
 for(const s of [-1,1])add(stone,s*17.9,.19,3,.25,.39,32)
 add(stone,0,.2,18.9,36,.4,.22)
 // Alternating paving and recessed curbs frame the artisan street.
 for(const side of [-1,1]){
  add(ashlar,side*8.1,-.094,3,3.08,.21,31.92,2.95)
  for(let i=0;i<18;i++)add(edge,side*6.5,-.08,-12.06+i*1.771,.16,.204,1.75)
  for(let dx of [5.22,5.46])add(limestone,side*dx,-.049,2.95,.13,.11,31.78)
 }
 for(const z of [-9.34,10.75]){
  add(ashlar,0,-.094,z,12.9,.21,1.55,2.85)
  for(const d of [-1,1])add(edge,0,-.084,z+d*.83,12.9,.19,.13)
 }
 function house(x,z,width,depth,h,rot=0,far=false){
  const o=group(staticSet,x,far?-1.2:0,z);o.rotation.y=rot
  const b=(m,...args)=>brick(o,m,...args)
  const wall=plasters[r()*plasters.length|0],shade=[blue,green,red,navy][r()*4|0],face=depth*.5+.02
  if(!far)buildings.push([x,z,Math.abs(Math.sin(rot))>.5?depth:width,Math.abs(Math.sin(rot))>.5?width:depth,h])
  b(wall,0,h*.5,0,width,h,depth,4.65)
  b(stone,0,.43,0,width+.06,.86,depth+.06)
  b(dark,0,h-.16,0,width+.22,.24,depth+.22)
  const angle=.57, rise=depth*.5*Math.tan(angle),slope=(depth/2+.45)/Math.cos(angle)
  for(let sign of [-1,1]){
   b(roof,0,h+rise*.48-.1,sign*(depth*.25+.21),width+.84,.2,slope,3.8,sign*angle)
   b(dark,0,h-.32,sign*(depth*.5+.37),width+.85,.16,.18)
   const tri=new T.BufferGeometry(),u=width*.5*sign,k=depth*.5
   tri.setAttribute('position',new T.Float32BufferAttribute([u,h-.06,-k,u,h-.06,k,u,h+rise,0],3))
   tri.setIndex(sign<0?[0,1,2]:[2,1,0]);tri.computeVertexNormals()
   tri.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,.5,.58],2))
   mesh(o,tri,wall)
   if(!far){
    const loft=group(o,u+sign*.04,h+rise*.31,0);loft.rotation.y=sign*Math.PI*.5
    card(loft,shutter,0,.0,.01,.94,.86)
    for(let j=-3;j<=3;j++)b(dark,j*width/7,h-.38,sign*(depth/2+.22),.141,.24,.55)
   }
  }
  b(roof,0,h+rise+.03,0,width+.9,.21,.25)
  const cx=width*.27;b(stone,cx,h+rise*.6+.6,0,.64,2.4,.61);b(edge,cx,h+rise*.6+1.79,0,.86,.24,.8)
  b(dark,0,2.88,0,width+.12,.17,depth+.13)
  if(!far){
   b(ashlar,0,2.727,0,width+.22,.133,depth+.23)
   b(ashlar,0,h-.35,0,width+.25,.12,depth+.25)
   for(const dx of [-.16,.14])bar(o,red,[cx+dx,h+rise*.6+1.84,0],[cx+dx,h+rise*.6+2.28,0],.122,.114)
   for(const sign of [-1,1])for(const t of [-1,1])b(ashlar,sign*(width/2-.09),1.39,t*(depth/2-.09),.36,2.78,.36)
  }
  for(let s of [-1,1])b(dark,s*(width/2-.07),h/2,0,.21,h,depth+.16)
  for(let side=0;side<(far?1:4);side++){
   const lateral=side%2, ww=lateral?depth:width,ff=(lateral?width:depth)*.5+.04
   const q=group(o);q.rotation.y=side*Math.PI/2
   const f=(m,...a)=>brick(q,m,...a)
   if(!side){
    f(dark,0,1.3,ff,2.36,2.61,.12)
    card(q,entry,0,1.304,ff+.067,2.4,2.599)
    f(ashlar,0,.069,ff+.232,2.48,.138,.47)
    for(const u of [-1,1])bar(q,dark,[u*1.14,2.09,ff],[u*1.14,2.49,ff+1.12],.034)
    for(let i=-3;i<=3;i++)f(i%2?shade:cream,i*.35,2.74,ff+.58,.353,.105,1.23,3,.32)
    for(let i=-3;i<=3;i++)f(i%2?shade:cream,i*.35,2.43,ff+1.13,.352,.25,.09)
   }
   if(!far){
    for(let t of [-1,1]){
     f(dark,t*ww*.476,h/2,ff,.15,h-.14,.165)
     if(pick()<.77)card(q,ivy,t*ww*.37,h-.966,ff+.554,2.09,2.05+pick()*.76)
     if(!side)card(q,ivy,t*1.32,2.595,ff+.226,.779,1.06)
    }
    if(pick()<.66)card(q,ivy,ww*(.42-pick()*.84),h-.55,ff+.562,1.64,1.19)
   }
   for(let row=0;row<(h>7?3:2);row++){
    const num=row?3:2
    for(let i=0;i<num;i++){
     const x=(i-(num-1)/2)*(ww/(row?3.12:1.54)),y=row*2.39+1.64
     const ww2=Math.min(1.69,ww/(row?3.37:2.85))
     f(dark,x,y,ff,ww2*.88,1.505,.112)
     card(q,shutter,x,y,ff+.061,ww2,1.54)
     f(ashlar,x,y-.771,ff+.1,ww2*.97,.112,.32)
     if(!far){
      if(r()<.53){
       f(wood,x,y-.662,ff+.258,ww2*.74,.174,.276)
       card(q,geranium,x,y-.646,ff+.408,ww2*.874,.813)
       for(let j=0;j<12;j++)r()
      }
      if(row===1&&i===1&&side===0){
       f(ashlar,x,y-.823,ff+.43,ww2+.37,.148,.93)
       for(const py of [-.706,-.144])f(black,x,y+py,ff+.856,ww2+.31,.038,.039)
       for(let j=-5;j<=5;j++)f(black,x+j*(ww2+.299)/10,y-.441,ff+.856,.027,.65,.027)
       for(const u of [-1,1])f(black,x+u*(ww2+.31)*.5,y-.144,ff+.43,.038,.042,.845)
      }
     }
    }
   }
  }
  if(!far)block(x,z,Math.abs(Math.cos(rot))>.5?width:depth,Math.abs(Math.cos(rot))>.5?depth:width)
 }
 for(const s of [-1,1])for(let n=0;n<3;n++)house(s*(13+r()*.7),n*8.55-4.8,7.1,6.3,n===1?7.6:5.55,-s*Math.PI/2)
 for(const x of [-5.45,4.65])house(x,16.6,7.4,4.4,6.3,Math.PI)
 for(let i=0;i<13;i++)house(i*6-36,24,5.9,5.6,7+r()*3,Math.PI,true)
 for(let n=0;n<9;n++)for(let s of [-1,1])house(s*(21+r()*3),n*6.6-17,5.8,6.2,4.9+r()*4,-s*Math.PI/2,true)
 // Carved dial with enamel, gold leaf and a star-shaped counterweight.
 let dial=canvasTex(1024,1024,(c,w)=>{
  c.translate(512,512)
  c.fillStyle='#16374a';c.fillRect(-512,-512,w,w)
  const ring=(r,b,color)=>{c.strokeStyle=color;c.lineWidth=b;c.beginPath();c.arc(0,0,r,0,tau);c.stroke()}
  const gold='#fbe19e',ink='#19354a'
  ring(490,19,'#d6aa5f');ring(470,4,gold);ring(376,132,'#f9edcd');ring(443,7,'#b98948');ring(305,8,gold);ring(242,3,gold);ring(182,3,'#80b8ae')
  c.textAlign='center';c.textBaseline='middle';c.font='bold 78px serif'
  const hours=['XII','I','II','III','IV','V','VI','VII','VIII','IX','X','XI']
  for(let i=0;i<60;i++){
   c.fillStyle=gold;c.fillRect(-3,-292,6,i%5?13:35)
   if(!(i%5)){c.fillStyle=ink;c.fillText(hours[i/5],0,-375)}
   c.rotate(tau/60)
  }
  for(let i=0;i<16;i++){
   c.rotate(tau/16);c.fillStyle=i%2?'#a87342':gold
   c.beginPath();c.moveTo(-28,-57);c.lineTo(0,i%2?-157:-237);c.lineTo(28,-57);c.closePath();c.fill()
  }
  for(let [a,n] of [[-1.034,286],[.855,394]]){
   c.save();c.rotate(a);c.strokeStyle=ink;c.lineWidth=14;c.fillStyle=gold
   c.beginPath();c.moveTo(-11,77);c.lineTo(-22,-n*.76);c.lineTo(0,-n);c.lineTo(22,-n*.76);c.lineTo(11,77);c.closePath();c.fill();c.stroke();c.restore()
  }
  ring(23,42,gold)
 })
 const clock=mat(0xffffff,{map:dial}),tx=8,tz=-25
 add(ashlar,tx,4.95,tz,4.5,9.9,4.5);block(tx,tz,4.7,4.7)
 for(let y of [.24,5.2,9.8,13.6])add(edge,tx,y,tz,4.98,.36,4.98)
 for(let s of [-1,1])for(let t of [-1,1]){
  add(ashlar,tx+s*2,6.89,tz+t*2,.59,13.78,.59)
  add(cream,tx+s*2,12.95,tz+t*2,.82,.4,.82)
 }
 for(let i=0;i<4;i++){
  let a=i*tau/4;let dialObj=mesh(staticSet,new T.CircleGeometry(1.7,48),clock,tx+Math.sin(a)*2.27,7.48,tz+Math.cos(a)*2.27);dialObj.rotation.y=a
 }
 for(let i=0;i<4;i++){
  const a=i*tau/4,o=group(staticSet,tx,0,tz);o.rotation.y=a
  const f=(m,...args)=>brick(o,m,...args)
  for(const [y,w,d] of [[.6,.19,.42],[4.91,.106,.236],[5.46,.123,.33],[9.41,.129,.33],[10.04,.2,.54],[13.23,.16,.55]]){
   f(ashlar,0,y,2.25,4.64,w,d)
  }
  const bezel=mesh(o,new T.TorusGeometry(1.685,.092,6,48),amber,0,7.48,2.289)
  for(const u of [-1,1]){
   f(ashlar,u*1.783,7.422,2.275,.235,3.776,.275)
   f(ashlar,u*1.55,2.815,2.257,.31,4.28,.283)
   for(let j=0;j<7;j++)f(limestone,u*2.032,.976+.591*j,2.267,.489,.53,.277,1.2)
   for(const y of [2.3,3.78,5.693,9.211,10.18,11.08,12.4])f(ashlar,u*1.96,y,2.308,.732,.18,.48)
   bar(o,ashlar,[u*1.57,10.24,1.976],[u*1.57,12.01,1.976],.186,.162,10)
   f(cream,u*1.57,11.864,1.974,.48,.164,.48)
   for(let j=0;j<7;j++){
    const q=(j+.5)*Math.PI/14
    f(ashlar,u*1.566*Math.cos(q),11.851+1.566*Math.sin(q),1.986,.52,.347,.52,1.5).rotation.z=u*q
   }
  }
  if(!i)card(o,entry,0,1.56,2.293,3.044,3.18)
  else card(o,shutter,0,2.79,2.293,1.97,2.68)
  for(let j=-5;j<=5;j++)f(ashlar,j*.4,10.36,2.27,.139,.57,.14)
  f(limestone,0,10.666,2.27,4.69,.11,.221)
  card(o,ivy,1.789,4.315,2.634,1.76,2.601)
 }
 for(const [y,r1,r2,d] of [[10.7,1.27,1.27,.15],[10.85,1.19,.87,.35],[11.2,.87,.72,.69],[11.89,.72,.612,.35],[12.24,.612,.178,.267]]){
  bar(staticSet,amber,[tx,y,tz],[tx,y+d,tz],r1,r2,24)
 }
 ball(staticSet,dark,8,10.59,tz,.246)
 bar(staticSet,dark,[tx,12.38,tz],[tx,13.6,tz],.116)
 const spire=[[13.73,3.65,2.401,.835],[14.565,2.401,1.84,1.063],[15.628,1.84,1.04,1.983],[17.611,1.04,.31,2.464],[20.075,.31,.07,1.12]]
 for(const [y,a,b,h] of spire){
  const o=mesh(staticSet,new T.CylinderGeometry(b,a,h,4),copper,tx,y+h*.5,tz);o.rotation.y=Math.PI/4
  for(const u of [-.707,.707])for(const v of [-.707,.707])bar(staticSet,amber,[tx+u*a,y,tz+v*a],[tx+u*b,y+h,tz+v*b],.049,.032)
 }
 for(const u of [-1,1])for(const v of [-1,1]){
  const x=tx+u*2.197,z=tz+v*2.197;bar(staticSet,cream,[x,13.692,z],[x,14.838,z],.263,.196)
  bar(staticSet,copper,[x,14.838,z],[x,16.224,z],.326,.044);ball(staticSet,amber,x,16.24,z,.112)
 }
 ball(staticSet,amber,8,21.19,tz,.24)
 bar(staticSet,amber,[8,21.14,tz],[8,22.24,tz],.061)
 const crest=mesh(staticSet,new T.TorusGeometry(.358,.06,6,26),amber,tx,21.78,tz)
 // Hand-painted cutout foliage clusters, varied branching and shaded flower beds.
 const leaves=[0xc9e57e,0xfffbca,0x95d68f].map(c=>greenery(leaf,c))
 const meadow=mat(0x688230)
 function tree(x,z,height){
  block(x,z,.7,.7,false)
  crowns.push([x,z,height]);const t=height/6
  bar(staticSet,dark,[x,0,z],[x+.22,2.5*t,z],.29*t,.17*t,10)
  for(let j=0;j<8;j++){
    let angle=j*2.39,cx=x+Math.sin(angle)*(j?1.58:0)*t,cz=z+Math.cos(angle)*(j?1.66:0)*t,cy=height*(j?.58+r()*.24:.93)
    bar(staticSet,wood,[x+.15,1.93*t,z],[cx,cy,cz],.135*t,.05*t)
    for(let k=0;k<14;k++){
     const a=new T.PlaneGeometry(2.39*t,1.86*t)
     const cl=mesh(plants,a,leaves[r()*3|0],cx+(r()-.5)*2*t,cy+(r()-.5)*1.65*t,cz+(r()-.5)*2*t)
     cl.rotation.set((r()-.5)*pi,r()*pi,(r()-.5)*1.46)
    }
  }
 }
 const pi=Math.PI
 for(let [x,z,h] of [[-5,9,7],[6.1,11,7.3],[-8,-9.25,6],[13,-10,7],[9,6.86,5.6],[-9,0,5.8],[.1,16.1,6.1],[-2,11.8,4.6],[-13.7,-10,6],[16,17,7],[11.8,-24,7.2],[4.6,-24,5.1]])tree(x,z,h)
 function bed(x,z,w,d){
  planters.push([x,z,w,d]);add(limestone,x,.136,z,w,.27,d);add(meadow,x,.274,z,w-.09,.12,d-.08);block(x,z,w,d,false)
  for(let j=0;j<w*d*10;j++){
   const cx=x+(r()-.5)*(w-.12),cz=z+(r()-.5)*(d-.1),cy=.42+r()*.26
   const a=r(),b=r(),c=r(),u=r()
   if(j%3)continue
   const pl=card(plants,j%9===0?geranium:wild,cx,cy+.026,cz,.77+u*.48,.56+.46*a,b*pi)
   pl.rotation.x=-c*.22
   if(j%6===0)card(plants,wild,cx,.572,cz,.844,.54,b*pi+pi*.5)
  }
 }
 for(const [x,z,w,d] of [[-5,9,4,1.8],[6.1,11,4,2],[-9,0,1.35,2.4],[-1.5,-11.6,2.7,1.4],[3.34,-11.6,3.75,1.4],[13,-10.6,7.2,1.5],[-13,-10.6,8,1.5],[4.65,-24,1.4,4.7],[11.85,-24,1.4,4.7],[-.15,15.8,1.8,4]])bed(x,z,w,d)

 // Embedded compass rose at the centre of the training square
 const inlay=canvasTex(1024,1024,(c,w)=>{
  c.translate(512,512)
  for(const [r,b] of [[478,25],[382,23],[105,24]]){
   c.beginPath();c.arc(0,0,r,0,tau);c.strokeStyle='#11455a';c.lineWidth=b;c.stroke()
  }
  for(let j=0;j<32;j++){
   c.rotate(tau/32);c.fillStyle=j%4?'#336571':'#78502d';c.beginPath();c.moveTo(-12,432);c.lineTo(0,452);c.lineTo(12,432);c.lineTo(0,401);c.closePath();c.fill()
  }
  c.strokeStyle='#ffedb9';c.fillStyle='#ffdf90'
  for(let radius of [489,468,391,371,116,94]){
   c.beginPath();c.arc(0,0,radius,0,tau);c.lineWidth=radius===468?9:4;c.stroke()
  }
  for(let j=0;j<64;j++){c.rotate(tau/64);c.fillRect(-2,416,4,j%4?16:41)}
  for(let j=0;j<8;j++){c.rotate(tau/8);c.beginPath();c.moveTo(-42,92);c.lineTo(0,j%2?395:266);c.lineTo(42,92);c.closePath();c.stroke();c.lineTo(0,92);c.lineTo(0,j%2?395:266);c.fill()}
 })
 const mark=mesh(town,new T.PlaneGeometry(9.6,9.6),mat(0xffdc90,{map:inlay,transparent:true,opacity:.9,depthWrite:false}),0,.029,0)
 mark.rotation.x=-pi/2
 for(let s of [-1,1]){bed(s*6.24,.8,1.12,3.9);bed(s*6.5,-7.23,2.4,1.1)}
 for(let j=0;j<65;j++){
  const x=(r()-.5)*18,z=(r()-.5)*24
  const petal=mesh(staticSet,new T.OctahedronGeometry(.04),r()<.45?cream:amber,x,.014,z)
  petal.scale.set(.78,.14,1.32);petal.rotation.y=r()*pi
 }
 // Work benches, produce, hearth and a turret square.
 const stations=[
  {x:-7.6,z:4.2,job:8,label:'锻造台',icon:'锻'}, {x:7.5,z:-4,job:9,label:'湖畔灶台',icon:'烹'},
  {x:7.68,z:4.1,job:10,label:'裁缝铺',icon:'裁'}, {x:-6,z:-19.7,job:11,label:'垂钓点',icon:'钓'},
  {x:8,z:-21.55,job:12,label:'钟楼',icon:'钟'}
 ]
 for(const {x,z,job} of stations.slice(0,3)){
   block(x,z,2.25,1.1,false);add(lightwood,x,.88,z,2.25,.16,1.04)
   for(let s of [-.91,.91])add(wood,x+s,.41,z,.18,.85,.8)
   if(job===8){
    add(black,x,1.07,z,.94,.28,.49);add(black,x,1.25,z,1.25,.23,.58)
    bar(staticSet,black,[x+.55,1.26,z],[x+1,1.28,z],.12,.022)
    for(let j=0;j<4;j++)add(amber,x-.85,.99+j*.07,z,.32,.07,.2)
   }else if(job===9){
    bar(staticSet,black,[x,.95,z],[x,1.23,z],.34,.45,16)
    bar(staticSet,red,[x,1.221,z],[x,1.26,z],.43)
    for(let k=0;k<10;k++)ball(staticSet,k%3?red:amber,x+Math.sign(k-4.5)*(.58+r()*.33),1.055,z+r()*.61-.31,.112)
   }else for(let i=0;i<4;i++)bar(staticSet,[red,blue,amber,copper][i],[x-.76+i*.5,1.14,z-.42],[x-.76+i*.5,1.14,z+.44],.184)
 }
 for(let j=0;j<16;j++){
   let x=Math.sign(j%2-.5)*(8.48+r()*.55),z=r()*21-10;if(Math.abs(Math.abs(z)-4)<1.43)continue
   block(x,z,.86,.86,false);add(lightwood,x,.41,z,.8,.82,.8);for(let yy of [.08,.72])add(dark,x,yy,z,.84,.08,.84)
 }
 for(let i=0;i<2;i++){
  const [x,z]=i?[5.3,-7.3]:[-6.15,-2.8]
  add(edge,x,.05,z,.9,.1,.9)
  bar(staticSet,black,[x,0,z],[x,3.15,z],.071)
  bar(staticSet,black,[x,.1,z],[x,.68,z],.17,.118)
  bar(staticSet,cream,[x,3,z],[x,3.52,z],.226,.29,6)
  bar(staticSet,black,[x,3.52,z],[x,3.91,z],.374,.04,6)
  for(let j=0;j<6;j++)bar(staticSet,black,[x+Math.sin(j*pi/3)*.225,3,z+Math.cos(j*pi/3)*.225],[x+Math.sin(j*pi/3)*.293,3.52,z+Math.cos(j*pi/3)*.293],.019)
  block(x,z,.48,.48,false)
 }
 // Low multi-span viaduct and terraced shore, beyond the playable pier.
 for(let i=-4;i<=4;i++){
  const x=-14+8*i,z=-49+Math.abs(i)*.83
  const q=group(staticSet,x,0,z);q.rotation.y=i>0?-.1035:.1035
  brick(q,stone,-4,.66,0,1.46,3.82,3.41,3.45)
  brick(q,limestone,-4,2.71,0,1.92,.22,3.54)
  brick(q,ashlar,0,3.71,0,8.12,.69,3.18,3)
  brick(q,edge,0,4.126,0,8.23,.19,3.24)
  for(let k=0;k<15;k++){
   const a=(k+.5)*Math.PI/15,y=.34+3.313*Math.sin(a)
   const b=brick(q,ashlar,3.584*Math.cos(a),y,0,.737,.51,3.29,1.67)
   b.rotation.z=a
   const depth=3.752-y
   brick(q,stone,3.6*Math.cos(a),3.752-depth*.5,0,.78,depth,3.146,2.89)
  }
 }
 for(const u of [-1,1]){
  const x0=u===1?19:-47
  add(stone,x0+u*10,.027,-47,32,2.38,27,4)
  for(let i=0;i<27;i++){
   const x=x0+u*(i%8)*3.05,z=-36-Math.floor(i/8)*4.46-1.05*pick(),h=3.84+pick()*4.71+Math.floor(i/8)*1.4
   const w=2.57+pick()*.487
   add(plasters[i%5],x,h*.5,z,w,h,3.19,3.33)
   for(const s of [-1,1])add(roof,x+s*w*.27,h+.406,z,w*.75,.164,3.608,2.46).rotation.z=-s*.535
   add(stone,x+.85,h+.56,z,.427,1.958,.376)
   for(let k=0;k<h/2.11;k++)for(const a of [-1,1])card(staticSet,shutter,x+a*.641,h-1.051-k*1.84,z+1.601,.836,1.01)
   if(i%3===1){
    const y=6.2+pick()*4
    bar(staticSet,dark,[x,1,z+1.815],[x,y-2,z+1.815],.17)
    bar(staticSet,green,[x,1.93,z+1.815],[x,y,z+1.815],.873,.076)
   }
  }
 }
 // Decorative street lamps on the quay with hanging guild pennants.
 const gilt=mat(0xd0994e),lamp=basic(0xffe3a4)
 for(const [x,z] of [[-9.96,-12.83],[-2.981,-12.83],[4.965,-12.83],[11.55,-12.83],[6.13,-16.776],[9.87,-16.776]]){
  const o=group(staticSet,x,0,z)
  bar(o,black,[0,.203,0],[0,2.693,0],.065,.041)
  for(const [y,d,w] of [[.62,.363,.139],[.975,.061,.103],[2.292,.085,.089],[2.496,.179,.113],[2.655,.077,.229],[3.165,.071,.286]]){
   bar(o,gilt,[0,y,0],[0,y+d,0],w,w,8)
  }
  bar(o,lamp,[0,2.699,0],[0,3.197,0],.164,.241,6)
  bar(o,navy,[0,3.198,0],[0,3.471,0],.324,.044,6);ball(o,gilt,0,3.483,0,.069,.104,.069,7)
  for(let j=0;j<6;j++){
   const dx=Math.sin(j*pi/3),dz=Math.cos(j*pi/3)
   bar(o,black,[dx*.169,2.658,dz*.169],[dx*.245,3.19,dz*.245],.017)
  }
  if(z< -14)continue
  const t=x<0?1:-1
  bar(o,gilt,[0,2.484,0],[t*.774,2.484,0],.029)
  box(o,navy,t*.442,1.957,0,.569,.957,.036)
  box(o,gilt,t*.442,1.554,.022,.571,.024,.038)
  const emblem=mesh(o,new T.TorusGeometry(.182,.015,4,18),gilt,t*.442,2.003,.032)
  const star=mesh(o,new T.OctahedronGeometry(.138),amber,t*.442,2.003,.046);star.scale.set(.536,1.46,.202)
 }
 // A street canopy at each workbench, with striped valances and tacking.
 for(const {x,z,job} of stations.slice(0,3)){
  const m=[navy,red,blue][job-8]
  for(const s of [-1,1]){
   bar(staticSet,wood,[x+1.056*s,.18,z-.467],[x+1.056*s,2.841,z-.467],.055)
   bar(staticSet,dark,[x+1.056*s,1.746,z-.467],[x+1.056*s,2.381,z+.729],.032)
   bar(staticSet,amber,[x+1.056*s,2.743,z-.467],[x+1.056*s,2.834,z-.467],.088)
  }
  for(let i=-4;i<=4;i++){
   add(i%2?cream:m,x+i*.296,2.567,z+.057,.299,.076,1.623,3,.299)
   add(i%2?cream:m,x+i*.296,2.256,z+.83,.299,.179,.053)
  }
  for(const t of [-1,1]){
   const x1=x+.803*t
   bar(staticSet,red,[x1,0,z+.44],[x1,.39,z+.44],.129,.206,9)
   bar(staticSet,wood,[x1,.34,z+.44],[x1,.417,z+.44],.214)
   card(plants,wild,x1,.59,z+.48,.752,.68)
  }
 }
 // A transparent light map keeps leaf shadows on the square in power saving mode.
 const lightMap=canvasTex(1728,1536,(c,w,h)=>{
  c.scale(w/36,h/32);c.translate(18,13)
  function oval(x,z,u,v,a){
   c.save();c.translate(x,z);c.scale(u,v)
   const tone=c.createRadialGradient(0,0,0,0,0,1)
   tone.addColorStop(0,'rgba(23,32,60,'+a+')');tone.addColorStop(.64,'rgba(26,38,67,'+(.54*a)+')');tone.addColorStop(1,'rgba(29,41,72,0)')
   c.fillStyle=tone;c.fillRect(-1,-1,2,2);c.restore()
  }
  for(const [x,z,a,b,h] of buildings){
   c.fillStyle='rgba(32,50,85,.31)'
   const dx=h*.674,dz=h*.37
   c.beginPath();c.moveTo(x-a/2-dx,z-b/2-dz);c.lineTo(x+a/2-dx,z-b/2-dz);c.lineTo(x+a/2,z-b/2)
   c.lineTo(x+a/2,z+b/2);c.lineTo(x-a/2,z+b/2);c.lineTo(x-a/2-dx,z+b/2-dz);c.closePath();c.fill()
   oval(x,z,a*.94,b*.77,.53)
  }
  for(const [x,z,a,b] of planters)oval(x-.256,z-.156,a*.736+.55,b*.711+.43,.53)
  for(const [x,z,h] of crowns){
   const k=h/6
   oval(x,z,1.446,1.229,.56);oval(x-2.67*k,z-1.972*k,3.94*k,3.041*k,.349)
   c.strokeStyle='rgba(26,39,68,.31)';c.lineWidth=.21;c.beginPath();c.moveTo(x,z);c.lineTo(x-2.67*k,z-1.972*k);c.stroke()
   for(let i=0;i<111;i++){
    const a=pick()*tau,d=Math.sqrt(pick())*3.35
    const xx=x+(Math.cos(a)*d-2.71)*k,zz=z+(.791*Math.sin(a)*d-1.93)*k
    oval(xx,zz,(.22+.527*pick())*k,.469*k,.339)
    for(let j=0;j<13;j++){
     c.fillStyle='rgba(25,42,76,'+(.063+pick()*.186)+')';c.beginPath();c.ellipse(xx+pick()-.5,zz+pick()-.5,.061+.11*pick(),.034+.042*pick(),pick()*pi,0,tau);c.fill()
    }
   }
  }
  for(const {x,z} of stations.slice(0,3)){oval(x,z,2.19,.967,.53);oval(x-1.257,z-.626,2.057,1.351,.35)}
  for(const [l,b,r,t] of obstacles)if(r-l<1.47&&t-b<1.47)oval((l+r)*.5-.217,(b+t)*.5-.11,r-l+.222,t-b+.19,.527)
 })
 lightMap.anisotropy=4
 const shadow=mesh(staticSet,new T.PlaneGeometry(36,32),basic(0xffffff,{map:lightMap,transparent:true,depthWrite:false,opacity:.996}),0,.026,3)
 shadow.rotation.x=-pi/2;shadow.material.name='sunPatch'
 function batch(source,cast){
  source.updateMatrixWorld(true)
  const by=new Map()
  source.traverse(o=>{
   if(!o.isMesh)return
   let a=o.geometry
   // Normalize geometry layout and bake transforms.
   if(!a.index){a.setIndex(Array.from({length:a.attributes.position.count},(_,i)=>i))}
   if(!a.attributes.uv)a.setAttribute('uv',new T.BufferAttribute(new Float32Array(a.attributes.position.count*2),2))
   a.applyMatrix4(o.matrixWorld)
   if(!by.has(o.material))by.set(o.material,[])
   by.get(o.material).push(a)
  })
  for(const [m,arr] of by){
   const geo=mergeGeometries(arr,false)
   const o=mesh(town,geo,m);o.receiveShadow=cast;o.castShadow=!m.transparent
   for(let g of arr)g.dispose()
  }
  source.removeFromParent()
 }
 batch(staticSet,true);batch(plants,false)
 const terraces=[[-17.4,-12.18,17.4,18.4],[6.6,-20.6,9.4,-11.8],[3,-28.5,13,-19.45],[-8.02,-20.72,-3.98,-11.8]]
 function pass(x,z){
   if(!terraces.some(([l,b,h,t])=>x>=l&&z>=b&&x<=h&&z<=t))return false
   return !obstacles.some(([l,b,h,t])=>x>l-.32&&z>b-.32&&x<h+.32&&z<t+.32)
 }
 function cameraDistance(eye,delta){
  for(let x=.36;x<delta.length();x+=.12){
   const p=eye.clone().addScaledVector(delta,x/delta.length())
   if(cameras.some(([l,b,h,t])=>p.x>l-.32&&p.z>b-.32&&p.x<h+.32&&p.z<t+.32))return Math.max(.28,x-.17)
  }return delta.length()
 }
 return {pass,cameraDistance,stations,animate(t,camera){water.material.uniforms.clock.value=t;bg.position.set(camera.position.x,0,camera.position.z)}}
}
