'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
function screen(){
  const frames=[],calls=[],events={},labels=[],queue=new Map(),elements=new Map();
  let nr=0,now=5;
  const drawing={scale(){},fillRect(){},beginPath(){},moveTo(){},lineTo(){},arc(){},closePath(){},fill(){},stroke(){},
    fillText(label){labels.push(label);},createLinearGradient(){return {addColorStop(){}};},createRadialGradient(){return {addColorStop(){}};},
    createImageData(x,y){return {data:new Uint8ClampedArray(x*y*4)};},
    putImageData(frame){frames.push(frame.data);},drawImage(){calls.push('present');}};
  class Elem{
    constructor(){this.style={};this.classList={toggle:(k,v)=>{this[k]=v;}};this.textContent='';this.events={};}
    getContext(type){return type==='2d'?drawing:null;}
    addEventListener(k,f){this.events[k]=f;}
    focus(){this.events.focus?.();}setPointerCapture(){}
    getBoundingClientRect(){return {width:360,height:240,top:10,left:5};}
    replaceChildren(){}
  }
  const get=id=>{if(!elements.has(id))elements.set(id,new Elem());return elements.get(id);};
  const doc={body:new Elem(),getElementById:get,createElement:()=>new Elem(),addEventListener:(k,f)=>{events[k]=f;}};
  const ctx=vm.createContext({document:doc,console,setTimeout,clearTimeout,performance,
    requestAnimationFrame(cb){queue.set(++nr,cb);return nr;},cancelAnimationFrame(n){queue.delete(n);}});
  const advance=(ms=20)=>{now+=ms;const qs=Array.from(queue.values());queue.clear();for(const f of qs)f(now);};
  const pointer=(type,pointerId,x=0,y=0)=>get('view').events['pointer'+type]({pointerId,clientX:5+x*.5,clientY:10+y*.5});
  const launch=name=>{
    const html=read('dist/'+name+'.html'),scripts=[...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
    a.equal(scripts.length,1);a.doesNotMatch(html,/<script src=/i);
    vm.runInContext(scripts[0][1],ctx,{timeout:6000});
    a.equal(get('error').textContent,'');a.equal(doc.body.immersive,true);
  };
  return {doc,ctx,frames,calls,labels,get,launch,advance,pointer,events};
}
test('offline exported Duskline starts with software depth, quick phone tap enters starting grid',()=>{
  const s=screen();s.launch('Duskline');
  a.ok(s.labels.includes('逐暮'));a.ok(s.frames[0].includes(255));
  a.equal(s.calls.length,1);s.pointer('down',41,550,410);s.pointer('up',41);s.advance();s.advance();
  a.equal(s.get('error').textContent,'');a.ok(s.labels.includes('3'));a.equal(s.calls.length,3);
});
test('offline exported physics example runs and handles rotated touch coordinates',()=>{
  const s=screen();s.launch('Physics');a.ok(s.labels.includes('三条未来'));
  s.pointer('down',7,536,432);s.advance();s.pointer('up',7);s.advance(45);
  a.equal(s.get('error').textContent,'');a.ok(s.labels.some(l=>l.includes('第 1 步')));
});
test('software z buffer orders intersecting triangles, clips behind-camera vertices, and respects local transforms',()=>{
  const s=screen();vm.runInContext(read('ui/host.js'),s.ctx);
  const r=s.ctx.XingHost.renderer(s.get('view'));r.resize(.75);
  const cam={f:[0,0,1],r:[1,0,0],u:[0,1,0],eye:[0,0,0],focal:240};
  const far=[[-3,-3,5],[3,-3,5],[0,3,5]];
  const near=[[-1,-1,0],[1,-1,0],[0,1,0]];
  const draw=order=>{
    r.clear();r.emit('scene3',[cam,'#000000','#000000',5000]);
    const back=()=>r.emit('mesh3',[far,[0,1,2],'#0000ff',1]);
    if(order)back();
    r.emit('push3',[[0,0,2],[0,0,0],[1,1,1]]);
    r.emit('mesh3',[near,[0,1,2],'#ff0000',1]);r.emit('pop3',[]);
    if(!order)back();
    r.emit('mesh3',[[[-1,.2,-1],[-2,-2,2],[-2,2,2]],[0,1,2],'#00ff00',1]);r.finish();
    const image=s.frames.at(-1),i=(540*180+270)*4;
    a.ok(image[i]>251&&image[i+2]===0&&image[i+3]===255);
    a.ok(image.some((b,i)=>i%4===1&&b>250));
  };
  draw(true);draw(false);
});
test('two independent pointer captures, cancellation and focus loss release held controls',()=>{
 const s=screen();vm.runInContext(read('engine.js')+'\n'+read('ui/host.js'),s.ctx);
 const stage=s.ctx.XingHost.stage(s.get('view'),()=>{},e=>{throw e;});
 stage.start('每帧 { 输出(长度(触点()),触区(5,5,99,99),触区(600,0,100,100)) }');
 s.pointer('down',5,27,55);s.pointer('down',8,634,69);s.advance();
 a.equal(stage.vm.output[0],'2 真 真');
 s.pointer('cancel',8);s.advance();a.equal(stage.vm.output[0],'1 真 假');
 s.get('view').events.blur();s.advance();a.equal(stage.vm.output[0],'0 假 假');
});
test('named audio reuses a voice, pans and releases it; fades effects and noise on pause',()=>{
 const s=screen();vm.runInContext(read('ui/host.js'),s.ctx);
 const voices=[],log=[];
 const param=()=>({value:0,setTargetAtTime(v){log.push(v);},setValueAtTime(){},cancelScheduledValues(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){}});
 const node=()=>({connect(){},disconnect(){}});
 const voice=()=>{const v={...node(),stop(t){v.ended=t;},start(){},frequency:param(),playbackRate:param()};voices.push(v);return v;};
 const audio={currentTime:2,state:'running',sampleRate:8000,createGain:()=>({...node(),gain:param()}),
   createStereoPanner:()=>({...node(),pan:param()}),createOscillator:voice,createBufferSource:voice,
   createBuffer:()=>({getChannelData:()=>new Float32Array(8000)})};
 const m=s.ctx.XingHost.mixer(audio);
 for(const hz of [220,332]){m.play('track','引擎',hz,hz,0,'sawtooth',.2,.8);m.end();}
 a.equal(voices.length,1);a.ok(log.includes(332)&&log.includes(.8));a.equal(voices[0].ended,undefined);
 m.end();a.ok(voices[0].ended>2);
 m.play('effect','',400,49,.3,'noise',.31,0);
 a.ok(voices[1].ended>2.2);m.quiet();a.ok(voices[1].ended<2.1);
});
test('a phone-sized export previews, scrubs, tests and compares real results after a quick tap',()=>{
  const s=screen();s.launch('Duskline');
  const touch=(x,y)=>{s.pointer('down',8,x,y);s.pointer('up',8);s.advance();s.advance();};
  a.ok(s.labels.includes('预判练习'));touch(351,419);
  a.ok(s.labels.includes('选择驾驶方案'));touch(177,437);a.ok(s.labels.includes('0.5 秒'));
  touch(421,86);touch(565,430);
  for(let k=0;k<22;k++)s.advance(66);
  a.equal(s.get('error').textContent,'');a.ok(s.labels.includes('发生碰撞'));
  touch(247,347);s.advance();
  a.ok(s.labels.some(s=>/实跑.*碰撞 1 次/.test(s)));
});
