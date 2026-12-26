import * as T from 'three'
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js'
import {world,vec,group,mat,basic,bar,mesh,ball,box,tau,canvasTex} from './world'
const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,innerWidth/innerHeight,.055,275)
$('#cover').style.backgroundImage='url('+ART.cover+')'
const glCanvas=document.createElement('canvas')
const gl=glCanvas.getContext('webgl2',{antialias:true,alpha:false,powerPreference:'high-performance'})
if(!gl){$('#intro').textContent='需要支持 WebGL 2 的浏览器，请用系统浏览器打开。';$('#enter').textContent='需启用硬件加速';throw Error('WebGL2 unavailable')}
const renderer=new T.WebGLRenderer({canvas:glCanvas,context:gl,antialias:true,alpha:false,powerPreference:'high-performance'})
document.body.prepend(renderer.domElement)
renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFSoftShadowMap
scene.background=new T.Color(0x65a7e1);scene.fog=new T.FogExp2(0xd7edfb,.014)
const sun=new T.DirectionalLight(0xffebcd,2.28)
sun.position.set(19,29,13);sun.castShadow=true
Object.assign(sun.shadow.camera,{left:-28,right:28,top:28,bottom:-28,near:.8,far:85});sun.shadow.mapSize.setScalar(matchMedia('(pointer:coarse)').matches?1536:2048);sun.shadow.bias=-.00027;sun.shadow.normalBias=.029
scene.add(sun,sun.target,new T.HemisphereLight(0xeff7ff,0xffddc2,1.91))
async function ready(){
 const tex=new T.TextureLoader()
 const [model,lake,atlas,facade,botany]=await Promise.all([new GLTFLoader().loadAsync(ART.hero),tex.loadAsync(ART.lake),tex.loadAsync(ART.atlas),tex.loadAsync(ART.facade),tex.loadAsync(ART.botany)])
 lake.colorSpace=T.SRGBColorSpace
 const map=world(scene,atlas.image,lake,facade.image,botany.image)
 const hero=group(scene,-1.55,0,7.5),p=hero.position,av=actor(hero,model),pet=fox(scene)
 hero.rotation.y=Math.PI
 const mobile=matchMedia('(pointer:coarse)').matches
 const dataKey='skybell-walk-01'
 const read=()=>{try{return JSON.parse(localStorage.getItem(dataKey))}catch{return null}}
 const fresh=()=>({badges:[],herbs:[],job:0,won:false,kills:0,fish:0,meals:0,hp:100,muted:false,invert:false})
 let state={...fresh(),...read()},storage=true
 function save(){try{localStorage.setItem(dataKey,JSON.stringify(state))}catch{storage=false}}
 let t=0,yaw=0,pitch=-.033,range=3.54,focus=.92,job=state.job,playing=false,started=false
 let keys={},stick={x:0,y:0},viewId=null,stickId=null,dx=0,dy=0,paused=false,hold=false,task=null
 const pointer=vec(),velocity=vec(),dash=vec(),direction=vec()
 const clamp=T.MathUtils.clamp, PI=Math.PI
 let attack=1,roll=1,combo=0,chain=0,immune=0,cd=0,hit=0,msgClock=0,dashTimer=0,swingTime=.4,windup=null
 let quality=['high','low'].includes(state.quality)?state.quality:'auto',audio=null,last=0,good=0,bad=0,scale=1
 let panelType='',target=null,guide=null,near=null
 const names=['广场守卫','调配药剂','湖畔演奏','锻造','烹饪','裁衣','钓鱼']
 const line=new T.Line(new T.BufferGeometry().setFromPoints([vec(),vec()]),new T.LineBasicMaterial({color:0xfffbda}))
 scene.add(line);line.visible=false;line.frustumCulled=false
 const redFloat=group(scene);ball(redFloat,mat(0xff391c),0,0,0,.095,.11,.095)
 bar(redFloat,mat(0xffedc4),[0,.06,0],[0,.25,0],.023)
 redFloat.visible=false
 let reeling=false
 function gear(){
   const visible=task?.id===11
   redFloat.visible=visible;line.visible=visible
   if(!visible)return
   redFloat.position.set(-6+.86*Math.sin(t*3),-.734+.045*Math.sin(11*t),-23.5+1.76*task.catch)
   const end=av.point.getWorldPosition(vec()),geo=line.geometry.attributes.position
   geo.setXYZ(0,end.x,end.y,end.z);geo.setXYZ(1,...redFloat.position.toArray());geo.needsUpdate=true
 }
 const skill=['挥剑','盾击','突刺','崩拳','射箭','追猎','调配','演奏','锻造','烹饪','裁衣','下竿']
 const desc=['三段连斩','迎击并格挡','远距贯穿','近身快攻','自动瞄准目标','指挥雪狐出击','采集 3 株花草','合拍演奏 3 次','打造精钢武器','用鲜鱼做烤鱼','缝制轻身披肩','看浮标收线']
 const badgeIndex=i=>i<6?0:i-5
 const done=i=>state.badges.includes(i)
 const allDone=()=>state.badges.length>=3
 const slots=map.stations
 const rests=[[-4.65,7.44],[5.36,9.64],[-6.67,-6.11],[3.76,-10.47],[-2.4,-9.83]]
 const plants=rests.map(([x,z],i)=>{
  const o=group(scene,x,0,z)
  bar(o,mat(0x499343),[0,0,0],[0,.48,0],.02)
  for(let n=0;n<6;n++){
   let a=tau*n/6
   ball(o,mat(0x6baf54),Math.sin(a)*.08,.18,Math.cos(a)*.08,.073,.182,.086).rotation.z=.7*Math.sin(a)
   ball(o,basic(0xfaffe4),Math.sin(a)*.089,.43,Math.cos(a)*.089,.078,.063,.077)
  }
  ball(o,basic(0xffbd3e),0,.48,0,.076)
  const gem=mesh(o,new T.OctahedronGeometry(.127),basic(0x46ffe8),0,.864,0)
  o.visible=!state.herbs.includes(i)
  return {o,x,z,gem,id:i,label:'星露花',job:13}
 })
 const baddies=[],fx=[]
 function spark(pos,color=0xffcd6c,n=14){
  for(let j=0;j<n;j++){
   const o=mesh(scene,crystal,basic(color,{transparent:true}),...pos.toArray())
   o.scale.setScalar(.035+Math.random()*.06)
   fx.push({o,age:0,life:.32+Math.random()*.4,v:vec(Math.random()*5-2.5,Math.random()*4+.6,Math.random()*5-2.5)})
  }
 }
 const crystal=new T.OctahedronGeometry(1),ice=mat(0xc7fcfe),ink=mat(0x10243c)
 function enemy(x,z,n){
  const o=group(scene,x,0,z),body=group(o),skin=mat([0x218fcb,0x2869b4,0x674fbc][n])
  const bodyMesh=ball(body,skin,0,.45,0,.53,.485,.47,24);bodyMesh.castShadow=true
  const pearl=basic(0xffecae),petals=basic(0xf8a19b),pale=mat(0xbeeeff)
  ball(body,pale,0,.30,.274,.356,.202,.195,18)
  for(let s of [-1,1]){
   for(let k=0;k<3;k++)bar(body,k===1?pale:ice,[s*.393,.50-k*.034,-.036],[s*(.705-.052*k),.694-k*.113,-.131],.087,.007,7)
   ball(body,petals,s*.288,.424,.39,.052,.024,.014)
   ball(body,pearl,s*.125,.755,.311,.025,.029,.023)
   bar(body,pearl,[0,.71,.355],[s*.235,.78,.225],.015)
   ball(body,ink,s*.175,.496,.421,.053,.111,.042)
   ball(body,ice,s*.177-.014,.536,.462,.021)
   bar(body,ice,[s*.345,.686,0],[s*.54,1.076,-.08],.137,.01,5)
   ball(body,skin,s*.33,.135,.19,.184,.121,.155)
  }
  mesh(body,crystal,pearl,0,.704,.369).scale.set(.055,.083,.042)
  mesh(body,crystal,ice,0,.88,.067).scale.set(.111,.232,.11)
  shade(o,1.42,1.15)
  const hp=group(o,0,1.36,0)
  box(hp,basic(0x142133),0,0,0,.94,.079,.02);const fill=box(hp,basic(0xff9866),0,0,.022,.9,.045,.01)
  baddies.push({o,body,hp,fill,skin,index:n,origin:vec(x,0,z),hpLeft:80,flinch:0,bite:1,rest:0})
 }
 enemy(-1.75,.57,0);enemy(2.54,-.58,1);enemy(-.61,-3.64,2)
 const sunbeam=basic(0xffe5a3,{transparent:true,opacity:.79,side:T.DoubleSide})
 const hoop=mesh(scene,new T.RingGeometry(.56,.62,42),sunbeam,0,.045,0)
 hoop.rotation.x=-PI/2
 const distance=o=>Math.hypot(p.x-o.x,p.z-o.z)
 const nextEnemy=()=>baddies.filter(e=>!e.rest).sort((l,r)=>p.distanceTo(l.o.position)-p.distanceTo(r.o.position))[0]
 const nextPlant=()=>plants.filter(f=>f.o.visible).sort((a,b)=>distance(a)-distance(b))[0]
 function hint(str,seconds=2.5){$('#msg').textContent=str;msgClock=seconds;$('#msg').style.opacity=1}
 function tone(f,d=.1,vol=.038,slide=1,type='sine',offset=0){
  if(state.muted||!audio)return
  const o=audio.createOscillator(),g=audio.createGain(),now=audio.currentTime+offset
  o.type=type;o.frequency.setValueAtTime(f,now);o.frequency.exponentialRampToValueAtTime(f*slide,now+d)
  g.gain.setValueAtTime(.00001,now);g.gain.exponentialRampToValueAtTime(vol,now+.009);g.gain.exponentialRampToValueAtTime(.00001,now+d)
  o.connect(g).connect(audio.destination);o.start(now);o.stop(now+d+.01)
 }
 function chime(){[523,659,784,1047].forEach((f,i)=>tone(f,.84,.045,1,'sine',i*.117))}
 function award(i){
  if(!done(i)){
   state.badges.push(i);chime();spark(p.clone().add(vec(0,1.52,0)),0xffe682,28)
   hint('获得「'+names[i]+'」钟印'+(allDone()?' · 去钟楼敲钟':' · 还差 '+(3-state.badges.length)+' 枚'),3)
   guide=allDone()?12:null
  }
  save();hud()
 }
 function hud(){
  $('#inspect').hidden=!!task;av.medal.visible=state.won;$('#stars').textContent=state.won?'已敲响':Math.min(3,state.badges.length)+' / 3'
  $('#fill').style.width=state.hp+'%'
  $('#job').textContent=roster[job].name
  $('#act span').textContent=task?({11:'收线',10:'右针',9:'翻面',8:'落锤',7:'拨弦'}[task.id]):skill[job]
  $('#act b').textContent=task?'◆':job<6?'✦':job<8?'♫':'✧'
 }
 function equip(i,notify=true){
  if(task)endTask()
  job=i;state.job=i;attack=1;windup=null;cd=.1;chain=0
  av.equip(i);pet.o.visible=i===5;pet.o.position.copy(p).add(vec(.6,0,.43))
  guide=i;hud()
  if(notify){tone(493);hint(roster[i].name+' · '+desc[i],1.65);save()}
 }
 equip(job,false)
 if(allDone()&&!state.won)guide=12
 function closest(v){return v.slice().sort((a,b)=>distance(a)-distance(b))[0]}
 function goal(){
  if(guide===12||allDone()&&guide==null&&!state.won)return slots[4]
  let j=guide??job
  if(done(badgeIndex(j))&&guide===null&&!allDone()){
    j=[11,9,8,10,7,6,0].find(k=>!done(badgeIndex(k)))
  }
  if(j<6){const e=nextEnemy();return e?{x:e.o.position.x,z:e.o.position.z,label:'广场晶灵 '+state.kills+'/3',job:0}:null}
  if(j===6)return state.herbs.length>=3?{x:p.x,z:p.z,label:'点击调配',job:6}:nextPlant()
  if(j===7)return {x:0,z:0,label:'广场演奏',job:7}
  if(j===9&&!state.fish)return slots[3]
  return slots.find(s=>s.job===j)
 }
 function clearInput(){
  keys={};hold=false;reeling=false;viewId=null;stickId=null;stick={x:0,y:0};$('#knob').style.transform=''
  velocity.set(0,0,0)
 }
 function resume(){clearInput();$('#modal').hidden=true;paused=false;panelType='';last=performance.now()}
 function panel(type,title,html){
  paused=true;clearInput();panelType=type;$('#modal').hidden=false;$('#title2').textContent=title
  $('#panel').innerHTML=html;document.querySelector('article').scrollTop=0
 }
 function bag(){return '鲜鱼 '+state.fish+'　烤鱼 '+state.meals+'　星露花 '+state.herbs.length+'/3　'+(done(3)?'精钢强化 ':'')+(done(5)?'轻身披肩':'')}
 function careers(){
  panel('roles','换职业',`<p>同一位旅人可以随时换装。选择职业后，金色标记会指向试炼地点。</p><div id="grid">${roster.map((r,i)=>'<button data-role="'+i+'" class="'+(i===job?'on':'')+'"><b>'+r.name+(done(badgeIndex(i))?' ✓':'')+'</b><span>'+desc[i]+'</span></button>').join('')}</div><p id="bag">${bag()}</p>`)
  document.querySelectorAll('[data-role]').forEach(el=>el.onclick=()=>{equip(+el.dataset.role);resume()})
 }
 function journal(){
  panel('quest','晨钟试炼　'+state.badges.length+' / 7',`<p>任选三枚不同钟印，过石桥去钟楼敲钟。前六种战斗职业共享「广场守卫」钟印。点一项即可换职并追踪。</p>
   <div id="grid">${names.map((n,i)=>'<button data-guide="'+(i?i+5:0)+'"><b>'+n+'</b><span>'+['击退晶灵 '+state.kills+'/3','采集花草 '+state.herbs.length+'/3','跟随节拍','强化攻击','先钓一条鱼','提高跑速','湖边木码头'][i]+'</span><strong>'+(done(i)?'已取得':'去试试')+'</strong></button>').join('')}<button data-guide="12"><b>钟楼</b><span>${state.won?'再次敲钟':allDone()?'可以敲响':'还差 '+(3-state.badges.length)+' 枚'}</span></button></div>
   <p id="bag">${bag()}</p>`)
  document.querySelectorAll('[data-guide]').forEach(el=>el.onclick=()=>{const g=+el.dataset.guide;if(g!==12)equip(g===0&&job<6?job:g);guide=g;resume()})
 }
 function pause(){
  panel('pause','钟湾镇 · 晴昼',`<b>晨钟试炼</b><p>触屏用左下摇杆移动，拖动画面环顾。键鼠用 WASD 移动、按住左键拖动、滚轮调视距。J 行动，E 互动，空格闪避，C 换职，M 查看试炼，Esc 暂停。\n点左上角职业或试炼可快速切换。靠近工坊时可直接选择对应职业。</p>
  <div class="row"><button id="mute">${state.muted?'开启音效':'关闭音效'}</button><button id="flip">水平视角 · ${state.invert?'反向':'正向'}</button><button id="quality">画质 · ${{auto:'自动',low:'流畅',high:'高清'}[quality]}</button></div>
  <p>${storage?'职业、材料、钟印和奖励保存在此浏览器。重新进入时从广场出发。':'当前浏览器没有提供持久存储，仅保留本次进度。'}</p><div class="row"><button id="home">回广场</button><button id="menu">标题画面</button><button class="primary" id="continue">继续</button></div>`)
  $('#mute').onclick=()=>{state.muted=!state.muted;save();pause()}
  $('#flip').onclick=()=>{state.invert=!state.invert;save();pause()}
  $('#quality').onclick=()=>{quality={auto:'high',high:'low',low:'auto'}[quality];state.quality=quality;save();qualityMode();pause()}
  $('#home').onclick=()=>{if(task)endTask();p.set(-1.55,0,7.5);yaw=0;pitch=.042;hero.rotation.y=PI;range=3.03;resume()}
  $('#continue').onclick=resume
  $('#menu').onclick=()=>{save();if(task)endTask();resume();playing=false;$('#cover').hidden=false;$('#hud').hidden=true;$('#enter').textContent='继续旅程'}
 }
 function ring(){
  if(!allDone()){journal();return}
  state.won=true;save();hud();guide=null
  for(let i=0;i<3;i++){tone(392,3,.11,1,'sine',i*.68);tone(787,2,.046,1,'sine',i*.68)}
  for(let i=0;i<8;i++)spark(vec(6+Math.random()*4,1+Math.random()*4,-22),i%2?0x77f8f2:0xffdd7b,13)
  panel('win','晨钟已响',`<small>SKYBELL　·　晴昼</small><p>钟声越过石桥，传到了湖对岸。你取得了 ${state.badges.length} 枚钟印，成为钟湾镇的守钟人。</p><b>${state.badges.map(i=>names[i]).join('　·　')}</b><p>金色罗盘已点亮。你可以留下来继续收集全部七枚钟印。</p><button id="stay" class="primary">继续探索</button>`)
  $('#stay').onclick=resume
 }
 function startTask(i){
  if(i===11&&near&&near.job===11)hero.rotation.y=PI
  if(i===9&&!state.fish){equip(11,false);hint('需要鲜鱼 · 已换上鱼竿，前往木码头');return}
  if(job!==i)equip(i,false)
  const count={7:3,8:3,9:2,10:3,11:2}[i]
  task={id:i,step:0,count,age:0,center:i===11?.52:i===9?.74:.5,span:i===11?.53:i===9?.31:.34,value:0,catch:0,seq:Array.from({length:6},()=>Math.random()>.5?1:0)}
  reeling=false
  $('#track').classList.toggle('off',i===10)
  $('#meter').classList.toggle('fire',i===9)
  $('#challenge').innerHTML= i===11?'<div id="progress"><span></span></div><p>按住收线，松开卸力。让白线留在金区。</p>':i===10?'<div class="steps"></div><div class="row"><button id="stL">左针 E</button><button id="stR">右针 J</button></div>':i===9?'<p>火候进入绿色区后翻面，烤好两面即可。</p>':''
  if(i===10){$('#stL').onclick=()=>confirm(0);$('#stR').onclick=()=>confirm(1)}
  if(i===11){yaw=0;pitch=.52}
  hero.rotation.y=i===11?PI:i===7?0:Math.atan2(near.x-p.x,near.z-p.z)
  $('#meter').hidden=false;$('#msg').style.opacity=0;msgClock=0
  tone(392);hud();showMeter()
 }
 function showMeter(dt=0){
  const q=task
  if(q.id===10){
   $('#cue').textContent='沿着箭头缝合 · '+q.step+'/6'
   $('.steps').innerHTML='<span>'+q.seq.slice(0,q.step).map(i=>i?'→':'←').join('')+'</span>'+q.seq.slice(q.step).map(i=>i?'→':'←').join('')
   return
  }
  if(q.id===11){
    q.value=clamp(q.value+dt*((reeling?.56:-.36)+Math.sin(q.age*5)*.17),0,1)
    if(q.value>.255&&q.value<.785)q.catch+=dt*.49
    if(q.value>=.97){q.value=.45;q.catch=Math.max(0,q.catch-.28);tone(160);hint('鱼在挣扎 · 松一下线',1.1)}
    $('#progress span').style.width=100*q.catch+'%'
    if(q.catch>=1){finishTask();return}
  }else if(q.id===9){
   q.value=Math.min(1,q.age*(q.step?.46:.35))
   if(q.value>=1){q.age=0;q.value=0;tone(185);hint('火太旺了 · 这一面重来',1)}
  }else q.value=.5-.5*Math.cos(q.age*(q.id===7?3.38:3.08))

  $('#zone').style.left=(q.center-q.span/2)*100+'%';$('#zone').style.width=q.span*100+'%'
  $('#needle').style.left=q.value*100+'%'
  if(q.id===11){$('#cue').textContent='鱼线张力　·　收获 '+Math.floor(100*q.catch)+'%';return}
  if(q.id===9){$('#cue').textContent=q.step?'反面煎制 · 及时起锅':'正面煎制 · 注意火候';return}
  $('#cue').textContent=['合拍拨弦','落锤','翻面','落针','收线'][q.id-7]+'　'+q.step+'/'+q.count+'　·　白线进金区时点行动键'
 }
 function endTask(){if(task?.id===11)pitch=.13;reeling=false;task=null;$('#meter').hidden=true;hud()}
 function confirm(dir=1){
  const q=task
  if(!q)return
  if(q.id===11){reeling=true;return}
  if(q.id===10){
   if(dir===q.seq[q.step]){q.step++;tone(392+q.step*61);attack=0;swingTime=.25}else{q.step=Math.max(0,q.step-1);tone(150)}
   if(q.step===6)finishTask();else showMeter()
   return
  }
  if(Math.abs(q.value-q.center)>q.span/2+.003){tone(170,.18,.052,.53);hint('再试一次，进度保留',.85);return}
  q.step++;tone([392,523,659,784][q.step],.61);attack=0;swingTime=.27
  q.age=0;if(q.id!==9)q.center=[.5,.34,.68,.48][q.step]
  if(q.step<q.count){showMeter();return}
  finishTask()
 }
 function finishTask(){
  const i=task.id;endTask();if(i===11)state.fish++;if(i===9){state.fish--;state.meals++;state.hp=100}
  hint(['演奏完成','精钢强化 · 攻击提升','烤鱼完成 · 生命已回满','披肩完成 · 移速提升','鲜鱼 +1'][i-7])
  spark(p.clone().add(vec(0,1,0)));award(i-5)
 }
 function interact(){
  if(task){confirm(0);return}
  if(!near){action();return}
  if(near.job===12){ring();return}
  if(near.job===13){
   near.o.visible=false;state.herbs.push(near.id);tone(784,.28);spark(vec(near.x,.48,near.z),0x86efad)
   save();hint('采到星露花 · '+state.herbs.length+'/3')
   if(state.herbs.length===3){equip(6,false);hint('材料齐了 · 点击调配药剂')}
   return
  }
  startTask(near.job)
 }
 function strike(enemy,amt){
  if(enemy.rest)return
  enemy.hpLeft-=amt+(done(3)?9:0);enemy.flinch=.24
  spark(enemy.o.position.clone().add(vec(0,.63,0)),0x8cf9f5,8);tone(245,.17,.054,.29,'triangle')
  if(enemy.hpLeft<=0){
    enemy.rest=10;enemy.o.visible=false;state.kills=Math.min(3,state.kills+1);state.hp=Math.min(100,state.hp+16)
    spark(enemy.o.position.clone().add(vec(0,.63,0)),0xffdd83,19)
    if(state.kills===3&&!done(0))award(0);else{hint('晶灵消散 · 生命 +16',1.26);save();hud()}
  }
 }
 function action(){
  if(!playing||paused)return
  if(task){confirm();return}
  if(roll<1||attack<.89||cd>0)return
  if(job>=6){
    if(job===6){
     if(state.herbs.length<3){
      if(near?.job===13){interact();return}
      hint('先采集 3 株星露花 · 靠近青光标记');guide=6;return
     }
     state.herbs=[];state.hp=100;plants.forEach(f=>f.o.visible=true);attack=0;swingTime=.42;cd=.46
     hint('春芽药剂 · 生命已恢复');spark(p.clone().add(vec(0,1.17,0)),0x67f3a1);award(1);return
    }
    if(job===7&&Math.hypot(p.x,p.z)<4.8||near?.job===job){startTask(job);return}
    guide=job;hint('前往'+goal().label+'，靠近后再行动');return
  }
  const range=[2.48,2.27,3.84,2.08,11.5,9][job]
  const enemy=nextEnemy(),has=enemy&&p.distanceTo(enemy.o.position)<range+.29
  if(has){const dir=enemy.o.position.clone().sub(p);hero.rotation.y=Math.atan2(dir.x,dir.z)}
  if(chain<=0)combo=0;combo=combo%3+1;chain=1.05
  swingTime=[.39,.56,.47,.29,.5,.7][job];attack=0;cd=swingTime*.85
  if(job===1)immune=.78
  tone(job===5?1060:510,.17,.044,job===5?1.22:.19,'triangle')
  const aim=has?enemy:null
  windup={job,aim,range,delay:job===5?.43:swingTime*.39}
 }
 function land(){
  const {aim,range,job:j}=windup;windup=null
  const forward=vec(Math.sin(hero.rotation.y),0,Math.cos(hero.rotation.y))
  if(j===4){
   const dest=aim?aim.o.position.clone().add(vec(0,.65,0)):p.clone().addScaledVector(forward,11).add(vec(0,1,0))
   const from=p.clone().add(vec(0,1,0)),o=bar(scene,gem,from.toArray(),dest.toArray(),.019)
   fx.push({o,life:.123,age:0,v:vec(),ray:true})
  }
  for(const e of baddies){
   if(e.rest)continue
   const d=e.o.position.clone().sub(p)
   if(d.length()>range+.11||d.normalize().dot(forward)<(j===2?.7:.18))continue
   if(j>=4&&aim!==e)continue
   strike(e,[32,28,39,24,28,44][j]+(combo===3?13:0))
  }
 }
 const gem=basic(0x9af5ff,{transparent:true})
 function dodge(){
  if(task){endTask();hint('已停下');return}
  if(dashTimer>0||paused||!playing)return
  dash.copy(velocity.lengthSq()>.1?velocity:vec(Math.sin(hero.rotation.y),0,Math.cos(hero.rotation.y))).normalize()
  dashTimer=.78;roll=0;immune=.49;windup=null;attack=1;tone(306,.13,.029,.36,'triangle')
 }
 function move(position,x,z){
  const n=Math.max(1,Math.ceil(Math.hypot(x,z)/.14))
  for(let i=0;i<n;i++){
   if(map.pass(position.x+x/n,position.z))position.x+=x/n
   if(map.pass(position.x,position.z+z/n))position.z+=z/n
  }
 }
 function player(dt){
  let x=Number(!!(keys.KeyD||keys.ArrowRight))-Number(!!(keys.KeyA||keys.ArrowLeft))+stick.x
  let z=Number(!!(keys.KeyS||keys.ArrowDown))-Number(!!(keys.KeyW||keys.ArrowUp))+stick.y
  direction.set(Math.cos(yaw)*x-Math.sin(yaw)*z,0,Math.sin(yaw)*x+Math.cos(yaw)*z).clampLength(0,1)
  if(task&&direction.length()>.29){endTask();hint('已停下',.74)}
  if(task){task.age+=dt;showMeter(dt)}
  attack=Math.min(1,attack+dt/swingTime);roll=Math.min(1,roll+dt/.285)
  cd-=dt;chain-=dt;immune-=dt;hit=Math.max(0,hit-dt*3.38);dashTimer-=dt
  if(hold&&!task&&job<6)action()
  if(windup&&(windup.delay-=dt)<=0)land()
  velocity.lerp(direction.multiplyScalar(task?0:(done(5)?5.7:4.93)*(attack<.7?.41:1)),1-Math.exp(-18*dt))
  const vel=roll<1?dash.clone().multiplyScalar(9.88):velocity
  if(vel.lengthSq()>.06&&attack>.8&&!task){
   const turn=Math.atan2(vel.x,vel.z)-hero.rotation.y
   hero.rotation.y+=Math.atan2(Math.sin(turn),Math.cos(turn))*(1-Math.exp(-20*dt))
  }
  move(p,vel.x*dt,vel.z*dt)
  av.pose(dt,t,Math.min(5,vel.length()),attack,roll,task&&job===11?1:0,combo,hit)
  if(job===5){
    let q=windup?.aim?.o.position||p.clone().add(vec(.79,0,.53))
    const v=q.clone().sub(pet.o.position),d=v.length()
    if(d>14)pet.o.position.copy(p)
    if(d>.29){pet.o.rotation.y=Math.atan2(v.x,v.z);pet.o.position.addScaledVector(v,Math.min(1,dt*(windup?22:6.5)/d))}
    pet.step(t,d>.3)
  }
 }
 function mobs(dt){
  for(const e of baddies){
   const {o,body,origin,index}=e
   if(e.rest>0){e.rest=Math.max(0,e.rest-dt);if(!e.rest){o.visible=true;e.hpLeft=80;o.position.copy(origin)}continue}
   e.flinch=Math.max(0,e.flinch-dt)
   e.skin.emissive.setScalar(e.flinch*1.6)
   const d=p.clone().sub(o.position),len=d.length(),chase=job<6&&!task&&Math.hypot(p.x,p.z)<5.45&&len<4.7
   let delta=chase?d:origin.clone().add(vec(Math.cos(t*.83+index),0,Math.sin(.87*t+index)*.8)).sub(o.position)
   if(chase)o.rotation.y=Math.atan2(d.x,d.z)
   else o.rotation.y+=Math.sin(t+index)*dt*.58
   if(chase&&len<1.24){
    e.bite-=dt
    if(e.bite<0){
      e.bite=1.82
      if(immune<=0&&e.flinch<=0){
       state.hp-=12;hit=1;immune=.83;tone(139,.26,.088,.39,'triangle')
       if(state.hp<=0){
        state.hp=100;p.set(-1.55,0,7.5);immune=2.2;hint('在广场边醒来 · 钟印已保留');save()
       }
       hud()
      }
    }
   }else if(delta.length()>.08&&e.flinch<=0){
    e.bite=Math.min(1.3,e.bite+dt)
    delta.normalize().multiplyScalar(dt*(chase?1.23:.64))
    move(o.position,delta.x,delta.z)
   }
   for(const m of baddies)if(m!==e&&!m.rest){
    let sep=o.position.clone().sub(m.o.position),l=sep.length()
    if(l>0&&l<1.07)o.position.addScaledVector(sep,(1.07-l)*dt*3/l)
   }
   const k=Math.abs(Math.sin(t*3.3+index))
   body.position.y=.13*k;body.scale.y=.89+.14*k-.74*e.flinch
   e.hp.visible=chase||e.hpLeft<80;e.hp.quaternion.copy(camera.quaternion)
   e.fill.scale.x=e.hpLeft/80;e.fill.position.x=-.45*(1-e.hpLeft/80)
  }
  for(let f of plants){f.gem.position.y=.836+.118*Math.sin(t*2+f.id);f.gem.rotation.y=t*2.12}
  for(let i=fx.length-1;i>=0;i--){
   let q=fx[i];q.age+=dt
   if(!q.ray){q.v.y-=dt*7;q.o.position.addScaledVector(q.v,dt);q.o.rotation.x+=dt*6;q.o.material.opacity=Math.max(0,1-q.age/q.life)}
   if(q.age>=q.life){scene.remove(q.o);if(q.ray)q.o.geometry.dispose();else q.o.material.dispose();fx.splice(i,1)}
  }
 }
 function cameraUpdate(){
  const aim=p.clone().add(vec(0,1.16,0))
  const offset=vec(-Math.sin(yaw)*Math.cos(pitch),Math.sin(pitch),Math.cos(yaw)*Math.cos(pitch)).multiplyScalar(range)
  const dist=map.cameraDistance(aim,offset),right=vec(Math.cos(yaw),0,Math.sin(yaw))
  const side=Math.min(focus,innerWidth/innerHeight*.405)*Math.min(1,dist/2)
  const shift=right.multiplyScalar(side)
  if(!map.pass(aim.x+shift.x,aim.z+shift.z))shift.set(0,0,0)
  aim.add(shift);offset.setLength(Math.min(dist,map.cameraDistance(aim,offset)))
  camera.position.copy(aim).add(offset)
  camera.position.y=Math.max(.34,camera.position.y)
  camera.lookAt(aim);camera.updateMatrixWorld()
  hero.visible=dist>.7
  map.animate(t,camera)
 }
 function markers(){
  const current=closest([...slots,...plants.filter(o=>o.o.visible&&state.herbs.length<3)])
  near=distance(current)<(current.job===11?3.38:current.job===12?2.05:2.23)?current:null
  if(job===7&&Math.hypot(p.x,p.z)<4.8)near={x:0,z:0,job:7,label:'演奏'}
  const prompt=$('#prompt')
  prompt.hidden=!near||!!task
  if(!prompt.hidden){
   const n=near.job
   prompt.textContent=n===12?(allDone()?'敲响晨钟':'查看钟印'):n===13?'采集星露花':n===7?'开始演奏':near.label+' · '+(job===n?skill[n]:'换'+roster[n].name)
  }
  target=goal()
  const pin=$('#target');pin.hidden=true;hoop.visible=false
  const crown=$('#goal')
  if(target){
   const dist=distance(target),tx=target.x-p.x,tz=target.z-p.z
   const u=tx*Math.cos(yaw)+tz*Math.sin(yaw),v=tx*Math.sin(yaw)-tz*Math.cos(yaw)
   const arrow=['↑','↗','→','↘','↓','↙','←','↖'][(Math.round(Math.atan2(u,v)*4/PI)+8)%8]
   crown.textContent=(dist<2?'◆ ':arrow+' ')+target.label+(dist<1?'':' · '+Math.round(dist)+'m')
   if(!task&&dist>2&&target.job!==0){
    hoop.position.set(target.x,.034,target.z);hoop.visible=true
    const v=vec(target.x,target.job===12?3:1.81,target.z).project(camera)
    if(v.z<1&&v.z>-1&&Math.abs(v.x)<.83&&Math.abs(v.y)<.74){
      pin.style.left=((v.x+1)*50)+'%';pin.style.top=((1-v.y)*50)+'%';pin.hidden=false
      pin.firstChild.textContent=target.label
    }
   }
  }else crown.textContent='收集钟印　›'
 }
 function qualityMode(){
  const staticLight=quality==='low'||(mobile&&quality!=='high')
  renderer.shadowMap.autoUpdate=!staticLight;renderer.shadowMap.needsUpdate=true
  model.scene.traverse(o=>{if(o.isMesh)o.castShadow=!staticLight})
  baddies.forEach(e=>e.body.traverse(o=>{if(o.isMesh&&o.geometry.type==='SphereGeometry')o.castShadow=!staticLight}))

  renderer.detail=quality
  good=bad=0
  scale=quality==='high'?Math.min(3,Math.max(1.45,devicePixelRatio)):quality==='low'?Math.min(devicePixelRatio,1.15):Math.min(2.4,Math.max(1,devicePixelRatio))
  resize()
 }
 function resize(){
  const w=innerWidth,h=innerHeight
  camera.aspect=w/h;camera.fov=camera.aspect<1?64:58;camera.updateProjectionMatrix()
  const close=!$('#portrait').hidden
  const limit=quality==='low'?1650000:quality==='high'?8294400:close?5800000:4350000
  const density=close&&quality!=='low'?Math.max(scale,Math.min(2.6,Math.max(1.35,devicePixelRatio))):scale
  renderer.setPixelRatio(Math.min(density,Math.sqrt(limit/(w*h))))
  renderer.setSize(w,h)
 }
 window.addEventListener('resize',resize);qualityMode()
 // A reversible portrait view of the same skinned mesh at the square.
 // Freeze the adventure and restore the transform and equipment on cancel.
 let look=null
 const narrow=()=>matchMedia('(orientation:portrait),(max-width:600px) and (min-height:480px)').matches
 function portraitSelect(delta){
  look.role=(look.role+delta+roster.length)%roster.length
  av.equip(look.role)
  const {name,tag,gear}=roster[look.role]
  $('#roleLabel').textContent=name
  $('#roleNo').textContent='TRAVELER   '+String(look.role+1).padStart(2,'0')+' / 12'
  $('#gearLabel').textContent=gear.split('与')[0]+'　·　'+tag
  $('#takeJob').textContent=playing?(job===look.role?'继续旅程':'换为'+name):'以'+name+'出发'
 }
 function setZoom(near){
  look.close=near
  $('#closeUp').setAttribute('aria-pressed',String(near))
  $('#fullBody').setAttribute('aria-pressed',String(!near))
 }
 function openPortrait(){
  if(look||paused||task)return
  clearInput()
  look={pose:av.pose.save(),role:job,time:0,spin:-.19,stride:false,close:true,amount:1,pos:p.clone(),angle:hero.rotation.y,visible:hero.visible,hidden:[]}
  for(const o of [pet.o,hoop,...baddies.map(e=>e.o),...fx.map(e=>e.o)])if(o.visible){look.hidden.push(o);o.visible=false}
  hero.visible=true;p.set(-1.55,0,7.5)
  $('#cover').hidden=true;$('#hud').hidden=true;$('#portrait').hidden=false
  $('#motion').setAttribute('aria-pressed','false')
  portraitSelect(0);setZoom(true);resize()
  last=performance.now()
  renderPortrait(0)
 }
 function closePortrait(choose){
  const targetJob=look.role
  for(const o of look.hidden)o.visible=true
  p.copy(look.pos);hero.rotation.y=look.angle;hero.visible=look.visible
  av.pose.restore(look.pose);look=null;clearInput();av.equip(job)
  if(choose&&targetJob!==job)equip(targetJob)
  $('#portrait').hidden=true;$('#cover').hidden=playing;$('#hud').hidden=!playing
  resize();last=performance.now()
  if(!playing&&choose)start()
  if(playing){av.pose(0,t,0,attack,roll,0,combo,hit);cameraUpdate();markers()}
 }
 function renderPortrait(dt){
  look.time+=dt
  look.amount+=((look.close?1:0)-look.amount)*(1-Math.exp(-dt*10))
  const z=look.amount,vertical=narrow(),angle=.267
  const height=vertical?.705+z*.629:.891+z*.547
  const d=4.13-2.69*z
  const offset=vertical?0:Math.min(.745,innerWidth/innerHeight*.30)*(1-.74*z)
  const aim=p.clone().add(vec(offset*Math.cos(angle),height,-offset*Math.sin(angle)))
  camera.position.copy(aim).add(vec(Math.sin(angle)*d,.073-.15*z,Math.cos(angle)*d))
  camera.fov=vertical?T.MathUtils.lerp(innerHeight<715?40:37.7,Math.max(35,Math.min(51,18.8/camera.aspect)),z):28-1.5*z
  camera.updateProjectionMatrix();camera.lookAt(aim);camera.updateMatrixWorld()
  hero.rotation.y=look.spin+angle
  av.pose(dt,look.time,look.stride?4.25:0,1,1,0,0,0)
  map.animate(t+look.time,camera)
  renderer.render(scene,camera)
 }
 $('#inspect').onclick=$('#gallery').onclick=openPortrait
 $('#back').onclick=()=>closePortrait(false)
 $('#previous').onclick=()=>portraitSelect(-1)
 $('#next').onclick=()=>portraitSelect(1)
 $('#closeUp').onclick=()=>setZoom(true)
 $('#fullBody').onclick=()=>setZoom(false)
 $('#motion').onclick=()=>{
  look.stride=!look.stride
  if(look.stride)setZoom(false)
  $('#motion').setAttribute('aria-pressed',String(look.stride))
 }
 $('#takeJob').onclick=()=>closePortrait(true)
 function frame(now){
  requestAnimationFrame(frame)
  const elapsed=(now-last)/1000;last=now
  if(look){renderPortrait(clamp(elapsed,0,.16));return}
  if(!playing||paused)return
  let dt=clamp(elapsed,0,.12)
  t+=dt
  if(msgClock>0&&(msgClock-=dt)<=0)$('#msg').style.opacity=0
  if(quality==='auto'&&gl){
   const target=Math.min(2.4,Math.max(1,devicePixelRatio))
   const floor=Math.min(target,1.32)
   bad=elapsed>.045?bad+1:Math.max(0,bad-1)
   good=elapsed<.026?good+1:0
   if(bad>=40&&scale>floor){scale=Math.max(floor,scale-.2);resize();bad=0}
   if(good>135&&scale<target){scale=Math.min(target,scale+.12);resize();good=0}
  }
  player(dt);mobs(dt);gear();cameraUpdate();markers()
  renderer.render(scene,camera)
 }
 const canvas=renderer.domElement
 canvas.style.touchAction='none'
 canvas.addEventListener('pointerdown',e=>{if((!playing&&!look)||paused||viewId!=null)return;viewId=e.pointerId;dx=e.clientX;dy=e.clientY;canvas.setPointerCapture(viewId)})
 canvas.addEventListener('pointermove',e=>{
   if(viewId!==e.pointerId)return
   if(look){look.spin+=(e.clientX-dx)*.009;dx=e.clientX;return}
   yaw+=(e.clientX-dx)*.0053*(state.invert?-1:1);pitch=clamp(pitch+(e.clientY-dy)*.004,-.38,.86)
   dx=e.clientX;dy=e.clientY
 })
 canvas.onlostpointercapture=e=>{if(viewId===e.pointerId)viewId=null}
 canvas.onwheel=e=>{if(look){setZoom(e.deltaY<0);return}range=clamp(range+e.deltaY*.004,1.72,6.6)}
 const pad=$('#stick')
 function setStick(e){
  const r=pad.getBoundingClientRect()
  let x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2
  const d=Math.max(1,Math.hypot(x,y)/(r.width*.34))
  x/=d;y/=d
  $('#knob').style.transform='translate('+x+'px,'+y+'px)'
  stick.x=x/(r.width*.34);stick.y=y/(r.width*.34)
 }
 pad.onpointerdown=e=>{stickId=e.pointerId;pad.setPointerCapture(stickId);setStick(e)}
 pad.onpointermove=e=>{if(e.pointerId===stickId)setStick(e)}
 pad.onlostpointercapture=()=>{stickId=null;stick={x:0,y:0};$('#knob').style.transform=''}
 $('#act').onpointerdown=e=>{e.preventDefault();$('#act').setPointerCapture(e.pointerId);hold=job<6&&!task;action()}
 $('#act').onlostpointercapture=()=>{hold=false;reeling=false}
 $('#dodge').onpointerdown=dodge
 $('#prompt').onclick=interact;$('#hero').onclick=careers;$('#quest').onclick=journal;$('#pause').onclick=pause;$('#close').onclick=resume
 $('#modal').onclick=e=>{if(e.target===$('#modal'))resume()}
 window.addEventListener('keydown',e=>{
  if(look){
   if(e.repeat)return
   if(e.code==='Escape')closePortrait(false)
   else if(e.code==='ArrowRight')portraitSelect(1)
   else if(e.code==='ArrowLeft')portraitSelect(-1)
   else if(e.code==='Enter'){e.preventDefault();closePortrait(true)}
   else if(e.code==='Space'){e.preventDefault();$('#motion').click()}
   return
  }
  if(!playing){if(e.code==='Enter'&&!$('#enter').disabled)$('#enter').click();return}
  if(e.ctrlKey||e.metaKey||e.altKey)return
  if(e.code==='Escape'&&!e.repeat){paused?resume():pause();return}
  if(paused)return
  if(e.code==='Space'||e.code.startsWith('Arrow'))e.preventDefault()
  if(e.repeat)return
  keys[e.code]=true
  if(e.code==='KeyJ'){hold=!task&&job<6;action()}
  else if(e.code==='KeyE')interact()
  else if(e.code==='Space')dodge()
  else if(e.code==='KeyC')careers()
  else if(e.code==='KeyP')openPortrait()
  else if(e.code==='KeyM')journal()
 })
 window.addEventListener('keyup',e=>{delete keys[e.code];if(e.code==='KeyJ')hold=false;if(['KeyJ','KeyE'].includes(e.code))reeling=false})
 window.addEventListener('blur',clearInput)
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!look&&playing&&!paused)pause()})
 function start(){
  if(!audio)try{audio=new AudioContext()}catch{}
  audio?.resume().catch(()=>{});playing=true;$('#cover').hidden=true;$('#hud').hidden=false;last=performance.now()
  if(!started){
   if(mobile)hint('左下摇杆移动 · 右侧拖动视角',3.4)
   started=true;chime()
  }
 }
 $('#enter').onclick=start
 av.pose(0,0,0,1,1,0,0,0);cameraUpdate();markers()
 renderer.render(scene,camera)
 $('#gallery').disabled=false;$('#enter').disabled=false;$('#enter').textContent=read()?'继续旅程':'进入钟湾镇'
 // TEST_HOOK
 requestAnimationFrame(frame)
}
import {actor,fox,shade} from './actor'
import roles from '../roles/roles.js'
const {roster}=roles
function $(s){return document.querySelector(s)}
ready().catch(err=>{console.error(err.stack);$('#intro').textContent='场景载入失败，请在支持 WebGL 2 的浏览器中重新打开。'})
