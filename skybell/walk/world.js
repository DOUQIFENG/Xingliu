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
export function world(scene,atlas,sky){
 let seed=927;function r(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
 const obstacles=[],cameras=[],town=group(scene),staticSet=group(town),plants=group(town)
 function block(x,z,w,d,cam=true){
   obstacles.push([x-w/2,z-d/2,x+w/2,z+d/2]);if(cam)cameras.push(obstacles.at(-1))
 }
 // Mirrored wrapping on separate tile samples prevents texture-atlas bleed.
 const maps=[0,1,2,3].map(n=>{
   const w=atlas.width/2,h=atlas.height/2
   let t=canvasTex(w-4,h-4,(ctx)=>ctx.drawImage(atlas,(n%2)*w+2,(n>>1)*h+2,w-4,h-4,0,0,w-4,h-4))
   t.wrapS=t.wrapT=T.MirroredRepeatWrapping;t.anisotropy=4;return t
 })
 const M=(color,i)=>mat(color,{map:maps[i]})
 const path=M(0xd7d7d7,0),stone=M(0xf4efec,2),edge=M(0xd6d1c5,2),roof=M(0xd99172,1),wood=M(0x986446,3),lightwood=M(0xe4ba8c,3),dark=M(0x664030,3)
 const navy=mat(0x144554),glass=mat(0x1b3042),cream=mat(0xfff0cd),amber=mat(0xf3af47),green=mat(0x447236),red=mat(0xb23e25),blue=mat(0x2a7290),copper=mat(0x479793),black=mat(0x403638)
 const plasters=[0xffeed3,0xffdfb8,0xeae3cf,0xffe0c4,0xe2c4a1].map(c=>mat(c))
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
 const bg=mesh(scene,new T.CylinderGeometry(136,136,108,192,1,true),new T.ShaderMaterial({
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
 add(path,0,-.11,3,36,.22,32,3.8);add(stone,0,-1.27,3,35.98,2.37,31.98)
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
 function house(x,z,width,depth,h,rot=0,far=false){
  const o=group(staticSet,x,far?-1.2:0,z);o.rotation.y=rot
  const b=(m,...args)=>brick(o,m,...args)
  const wall=plasters[r()*plasters.length|0],shade=[blue,green,red,navy][r()*4|0],face=depth*.5+.02
  b(wall,0,h*.5,0,width,h,depth)
  b(stone,0,.43,0,width+.06,.86,depth+.06)
  b(dark,0,h-.16,0,width+.22,.24,depth+.22)
  const angle=.57, rise=depth*.5*Math.tan(angle),slope=(depth/2+.45)/Math.cos(angle)
  for(let sign of [-1,1]){
   b(roof,0,h+rise*.48-.1,sign*(depth*.25+.21),width+.84,.2,slope,3.8,sign*angle)
   b(dark,0,h-.32,sign*(depth*.5+.37),width+.85,.16,.18)
   const tri=new T.BufferGeometry(),u=width*.5*sign,k=depth*.5
   tri.setAttribute('position',new T.Float32BufferAttribute([u,h-.06,-k,u,h-.06,k,u,h+rise,0],3))
   tri.setIndex(sign<0?[0,1,2]:[2,1,0]);tri.computeVertexNormals()
   mesh(o,tri,wall)
  }
  b(roof,0,h+rise+.03,0,width+.9,.21,.25)
  const cx=width*.27;b(stone,cx,h+rise*.6+.6,0,.64,2.4,.61);b(edge,cx,h+rise*.6+1.79,0,.86,.24,.8)
  b(dark,0,2.88,0,width+.12,.17,depth+.13)
  for(let s of [-1,1])b(dark,s*(width/2-.07),h/2,0,.21,h,depth+.16)
  for(let side=0;side<(far?1:4);side++){
   const lateral=side%2, ww=lateral?depth:width,ff=(lateral?width:depth)*.5+.04
   const q=group(o);q.rotation.y=side*Math.PI/2
   const f=(m,...a)=>brick(q,m,...a)
   if(!side){
    f(dark,0,1.25,ff,1.68,2.51,.22)
    f(wood,0,1.18,ff+.09,1.4,2.36,.18)
    f(black,0,1.87,ff+.205,.86,.66,.08);f(lightwood,0,1.87,ff+.27,.07,.65,.05)
    f(lightwood,0,1.87,ff+.26,.86,.07,.05)
    ball(q,amber,.51,1.05,ff+.22,.07)
    for(let i=-3;i<=3;i++)f(i%2?shade:cream,i*.35,2.74,ff+.58,.353,.105,1.23,3,.32)
    for(let i=-3;i<=3;i++)f(i%2?shade:cream,i*.35,2.43,ff+1.13,.352,.25,.09)
   }
   for(let row=0;row<(h>7?3:2);row++){
    const num=row?3:2
    for(let i=0;i<num;i++){
     const x=(i-(num-1)/2)*(ww/(row?3.12:1.54)),y=row*2.39+1.64
     f(dark,x,y,ff,1.12,1.52,.12);f(glass,x,y,ff+.07,.95,1.32,.08)
     f(cream,x,y,ff+.12,.05,1.28,.035);f(cream,x,y+.16,ff+.12,.92,.06,.04)
     f(dark,x,y-.76,ff+.07,1.4,.11,.31)
     if(!far){
      for(let s of [-1,1])f(shade,x+.74*s,y,ff+.06,.37,1.42,.06)
      if(r()<.53){f(wood,x,y-.68,ff+.26,1.18,.22,.27);f(green,x,y-.516,ff+.27,1.06,.14,.23)
       for(let j=0;j<6;j++)ball(q,r()<.51?red:cream,x-.44+j*.17,y-.402+r()*.08,ff+.38,.071,.083,.08,6)}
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
 // Clock faces and lantern cupola
 let dial=canvasTex(512,512,(c,w)=>{
  c.translate(256,256);c.fillStyle='#f8e4b5';c.fillRect(-256,-256,w,w);c.textAlign='center';c.textBaseline='middle'
  c.strokeStyle=c.fillStyle='#493523';c.lineWidth=10;c.beginPath();c.arc(0,0,246,0,tau);c.stroke();c.font='bold 46px Georgia'
  for(let i=1;i<=12;i++){c.fillText(i,Math.sin(i*tau/12)*192,-Math.cos(i*tau/12)*192)}
  c.lineWidth=17;c.beginPath();c.moveTo(-112,-65);c.lineTo(0,0);c.lineTo(85,-138);c.stroke()
 })
 const clock=mat(0xffffff,{map:dial}),tx=8,tz=-25
 add(stone,tx,4.95,tz,4.5,9.9,4.5);block(tx,tz,4.7,4.7)
 for(let y of [.24,5.2,9.8,13.6])add(edge,tx,y,tz,4.98,.36,4.98)
 for(let s of [-1,1])for(let t of [-1,1]){
  add(edge,tx+s*2,6.89,tz+t*2,.59,13.78,.59)
  add(cream,tx+s*2,12.95,tz+t*2,.82,.4,.82)
 }
 for(let i=0;i<4;i++){
  let a=i*tau/4;let dialObj=mesh(staticSet,new T.CircleGeometry(1.7,48),clock,tx+Math.sin(a)*2.27,7.48,tz+Math.cos(a)*2.27);dialObj.rotation.y=a
 }
 add(dark,8,1.72,-22.697,2.1,3.43,.14);add(wood,8,1.52,-22.608,1.84,3,.1)
 bar(staticSet,amber,[8,10.66,tz],[8,12.63,tz],1.18,.59,20)
 bar(staticSet,amber,[8,10.53,tz],[8,10.79,tz],1.34,1.26,20)
 ball(staticSet,dark,8,10.47,tz,.25)
 for(const [y,a,b,h] of [[13.78,3.63,2.12,1.9],[15.68,2.12,.38,2.5],[18.18,.42,.07,1]]){
   const o=mesh(staticSet,new T.CylinderGeometry(b,a,h,4),copper,8,y+h*.5,tz);o.rotation.y=Math.PI/4
 }
 ball(staticSet,amber,8,19.19,tz,.25)
 bar(staticSet,amber,[8,19,tz],[8,20.1,tz],.08);bar(staticSet,amber,[7.45,19.68,tz],[8.55,19.68,tz],.08)
 // Hand-painted cutout foliage clusters, varied branching and shaded flower beds.
 const leaf=canvasTex(256,256,c=>{
  c.translate(128,128)
  for(let i=0;i<210;i++){
   const a=r()*tau,q=r()**.62*112,u=85+r()*155|0
   c.fillStyle='rgb('+u+','+u+','+u+')';c.beginPath();c.ellipse(Math.cos(a)*q,Math.sin(a)*q,7+r()*14,5+r()*6,a+r(),0,tau);c.fill()
  }
 })
 const leaves=[0x79983d,0xb7c749,0x599239].map(c=>mat(c,{map:leaf,side:T.DoubleSide,alphaTest:.47}))
 const meadow=mat(0x739935),flower=[cream,amber,mat(0xa4a1fc),mat(0xfc8782)]
 function tree(x,z,height){
  block(x,z,.7,.7,false)
  const t=height/6
  bar(staticSet,dark,[x,0,z],[x+.22,2.5*t,z],.29*t,.17*t,10)
  for(let j=0;j<8;j++){
    let angle=j*2.39,cx=x+Math.sin(angle)*(j?1.58:0)*t,cz=z+Math.cos(angle)*(j?1.66:0)*t,cy=height*(j?.58+r()*.24:.93)
    bar(staticSet,wood,[x+.15,1.93*t,z],[cx,cy,cz],.135*t,.05*t)
    for(let k=0;k<14;k++){
     const a=new T.PlaneGeometry(2.04*t,1.6*t)
     const cl=mesh(plants,a,leaves[r()*3|0],cx+(r()-.5)*2*t,cy+(r()-.5)*1.65*t,cz+(r()-.5)*2*t)
     cl.rotation.set((r()-.5)*pi,r()*pi,r()*pi)
    }
  }
 }
 const pi=Math.PI
 for(let [x,z,h] of [[-5,9,7],[6.1,11,7.3],[-8,-9.25,6],[13,-10,7],[9,6.86,5.6],[-9,0,5.8],[.1,16.1,6.1],[-2,11.8,4.6],[-13.7,-10,6],[16,17,7],[11.8,-24,7.2],[4.6,-24,5.1]])tree(x,z,h)
 function bed(x,z,w,d){
  add(edge,x,.136,z,w,.27,d);add(meadow,x,.274,z,w-.09,.12,d-.08);block(x,z,w,d,false)
  for(let j=0;j<w*d*10;j++){
   const cx=x+(r()-.5)*(w-.12),cz=z+(r()-.5)*(d-.1),cy=.42+r()*.26
   let pl=mesh(plants,new T.PlaneGeometry(.65,.56),leaves[j%3],cx,.43,cz)
   pl.rotation.set(-r()*pi*.6,r()*pi,r()*.6)
   let f=mesh(staticSet,new T.IcosahedronGeometry(.043+r()*.052),flower[j%4],cx,cy,cz)
   f.scale.y=.73
  }
 }
 for(const [x,z,w,d] of [[-5,9,4,1.8],[6.1,11,4,2],[-9,0,1.35,2.4],[-1.5,-11.6,2.7,1.4],[3.34,-11.6,3.75,1.4],[13,-10.6,7.2,1.5],[-13,-10.6,8,1.5],[4.65,-24,1.4,4.7],[11.85,-24,1.4,4.7],[-.15,15.8,1.8,4]])bed(x,z,w,d)

 // Embedded compass rose at the centre of the training square
 const inlay=canvasTex(1024,1024,(c,w)=>{
  c.translate(512,512);c.strokeStyle='#fff3cc';c.fillStyle='#fff3cc'
  for(let radius of [489,468,391,371,116,94]){
   c.beginPath();c.arc(0,0,radius,0,tau);c.lineWidth=radius===468?9:4;c.stroke()
  }
  for(let j=0;j<64;j++){c.rotate(tau/64);c.fillRect(-2,416,4,j%4?16:41)}
  for(let j=0;j<8;j++){c.rotate(tau/8);c.beginPath();c.moveTo(-42,92);c.lineTo(0,j%2?395:266);c.lineTo(42,92);c.closePath();c.stroke();c.lineTo(0,92);c.lineTo(0,j%2?395:266);c.fill()}
 })
 const mark=mesh(town,new T.PlaneGeometry(9.6,9.6),mat(0xffdc90,{map:inlay,transparent:true,opacity:.73,depthWrite:false}),0,.012,0)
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
   const o=mesh(town,geo,m);o.receiveShadow=cast;o.castShadow=true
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
