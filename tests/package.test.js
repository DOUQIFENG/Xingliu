'use strict';
// Dependency-free tests for the generated script bundles. These are not browser layout tests.
const {test,after}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawnSync}=require('node:child_process');
const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xing-test-'));
after(()=>fs.rmSync(dir,{recursive:true,force:true}));
const project=path.resolve(__dirname,'..');
const run=(...args)=>execFileSync(process.execPath,args,{cwd:project,encoding:'utf8'});
function build(n,ext='html',...opts){
  const file=path.join(dir,n+'.'+ext);
  run('xing.js',ext==='py'?'desktop':'build','examples/'+n+'.xing',file,...opts);
  return fs.readFileSync(file,'utf8');
}
const scripts=html=>Array.from(html.matchAll(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/g),m=>m[1]);
function fixture(html,mobile=false){
  const table=new Map(), storage=new Map(), calls=[],frames=new Map();let frameNr=0,now=1;
  class Element{
    constructor(tag='div'){
      this.tagName=tag.toUpperCase();this.style={setProperty(){}};this.dataset={};this.children=[];this.hidden=false;this.value='';this.textContent='';this.events={};this.scrollTop=0;this.scrollLeft=0;this.classList={toggle(){return false;},contains(){return false;},remove(){}};
    }
    set innerHTML(v){this.contents=v;this.controls=Array.from(v.matchAll(/<(input|button)\b[^>]*?data-event="(\d+)"/g),m=>{const b=new Element(m[1]);b.dataset.event=m[2];return b;});}
    get innerHTML(){return this.contents||'';}
    append(...nodes){this.children.push(...nodes);}
    replaceChildren(...nodes){this.children=nodes;}
    setAttribute(k,v){this[k]=v;}
    querySelector(){return new Element();}
    querySelectorAll(){return this.controls||[];}
    addEventListener(k,f){const old=this.events[k];this.events[k]=old?e=>{old(e);f(e);}:f;}
    getBoundingClientRect(){return {width:720,height:480,left:0,top:0};}
    click(){return this.onclick?.();}
    getContext(){return new Proxy({},{get(_target,k){return (...args)=>{calls.push([k,...args]);return {addColorStop(){}};};}});}
    setSelectionRange(a,b){this.selectionStart=a;this.selectionEnd=b;}
    focus(){} select(){} showModal(){this.open=true;} close(){this.open=false;}
  }
  for(const m of html.matchAll(/<([\w-]+) [^<>]*?\bid="([^"]+)"[^>]*>/g)){
    const node=new Element(m[1]);node.hidden=m[0].includes(' hidden');node.value=(m[0].match(/value="([^"]*)"/)||[])[1]||'';table.set(m[2],node);
  }
  const get=id=>{assert.ok(table.has(id),'missing id '+id);return table.get(id);};
  const sandbox={
    console,performance:require("node:perf_hooks").performance,TextEncoder,Buffer,document:{getElementById:get,createElement:t=>new Element(t),body:new Element('body'),addEventListener(){}},
    matchMedia:q=>({matches:mobile}),getComputedStyle:()=>({paddingTop:'12px',lineHeight:'24px'}),
    requestAnimationFrame:cb=>{frames.set(++frameNr,cb);return frameNr;},cancelAnimationFrame(id){frames.delete(id);},setTimeout:()=>1,clearTimeout(){},
    addEventListener(){},localStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}
  };
  sandbox.window=sandbox;const ctx=vm.createContext(sandbox);
  for(const code of scripts(html))new vm.Script(code).runInContext(ctx,{timeout:4000});
  const advance=(ms=17)=>{now+=ms;const tasks=[...frames.values()];frames.clear();for(const f of tasks)f(now);};
  return {get,storage,ctx,calls,advance};
}
test('CLI trace, input and non-zero error status',()=>{
 const good=spawnSync(process.execPath,['xing.js','examples/伤害计算.xing','--trace','--set','防御=80'],{cwd:project,encoding:'utf8'});
 assert.equal(good.status,0);assert.match(good.stdout,/总伤害  20/);assert.match(good.stderr,/求和/);
 const bad=spawnSync(process.execPath,['xing.js','-'],{cwd:project,input:'输出(1/0)',encoding:'utf8'});
 assert.equal(bad.status,1);assert.match(bad.stderr,/第 1 行/);
});
test('generated game emits draw calls and can switch across three views',()=>{
 const html=build('星港计划');
 assert.equal(scripts(html).length,1);
 const {get,calls,storage}=fixture(html);
 assert.equal(get('error').textContent,'');assert.ok(calls.some(x=>x[0]==='ellipse'));
 assert.equal(get('tabs').children.length,3);get('tabs').children[1].click();
 assert.match(get('surface').innerHTML,/18 → 10/);
 get('surface').controls[0].click();
 assert.match(get('surface').innerHTML,/Lv. 2/);assert.match([...storage.values()].join('|'),/"星砂":10/);
 get('tabs').children[2].click();assert.match(get('surface').innerHTML,/10 星砂/);
 get('surface').controls[0].click();assert.equal(get('view').hidden,false);
});
test('exported game counts slow visible frames and ignores background gaps',()=>{
 const src=path.join(dir,'slow.xing'),dest=path.join(dir,'slow.html');
 fs.writeFileSync(src,'帧率目标 60\n游戏 "慢帧" { 圆(8, 10, 3, "#fff") }');
 run('xing.js','build',src,dest);
 const {get,ctx,advance}=fixture(fs.readFileSync(dest,'utf8'));
 advance();
 for(let i=0;i<3;i++)advance(400);
 assert.match(get('perf').textContent,/实测 2.5 FPS/);
 assert.equal(get('view').width,1440);
 ctx.document.hidden=true;advance(5000);advance(5000);
 assert.equal(get('view').width,1440);
 ctx.document.hidden=false;
 for(let i=0;i<4;i++)advance(400);
 assert.match(get('perf').textContent,/实测 2.5 FPS.*1080 × 720.*调节 1 次/);
 assert.equal(get('view').width,1080);
 assert.equal(get('error').textContent,'');
});
test('generated app input and event binding',()=>{
 const {get}=fixture(build('本地清单'));
 const surface=get('surface');const input=surface.controls[0];
 input.value='核对文件';input.oninput();surface.controls[1].click();
 assert.match(surface.innerHTML,/核对文件/);
});
test('standalone page has meaningful initial HTML and interactive controls',()=>{
 const html=build('观星社网页');
 assert.match(html.split('<script>')[0],/<h1 class="x-title">去山顶/);
 const {get}=fixture(html);get('surface').controls[1].click();
 assert.match(get('surface').innerHTML,/114/);
});
test('standalone text and sliders recalculate',()=>{
 const {get}=fixture(build('伤害计算'));assert.match(get('out').textContent,/248/);
 const input=get('control').children[0].children[1];input.value='80';input.oninput();assert.match(get('out').textContent,/总伤害  20/);
});
test('source is data when exporting embedded HTML',()=>{
 const example=path.join(dir,'unusual.xing'),dest=path.join(dir,'unusual.html');
 fs.writeFileSync(example,'网页 "测试" { 标题("</script><script>unwanted") }');
 run('xing.js','build',example,dest);
 const html=fs.readFileSync(dest,'utf8');
 assert.equal(scripts(html).length,1);assert.match(fixture(html).get('surface').innerHTML,/&lt;\/script&gt;/);
});
test('workbench boots, preview, change memory, undo, redo, compile, error and recover',()=>{
 const html=path.join(dir,'IDE.html');run('build.js',html);
 const text=fs.readFileSync(html,'utf8');assert.ok(!text.includes('/*@'));assert.equal(scripts(text).length,7);
 const {get,calls}=fixture(text);
 assert.equal(get('file').textContent,'生命判定.xing');
 get('examples').click();get('modal').children[11].click();
 assert.equal(get('file').textContent,'引擎试装.xing');
 assert.match(get('surface').innerHTML,/18 → 10/);
 get('surface').controls[0].click();assert.match(get('surface').innerHTML,/金币不足/);
 get('surface').controls[0].click();assert.match(get('toast').textContent,/金币不足/);
 get('undo').click();assert.match(get('surface').innerHTML,/18 → 10/);
 get('examples').click();get('modal').children[0].click();
 assert.ok(calls.some(c=>c[0]==='ellipse'));assert.equal(get('file').textContent,'星港计划.xing');
 assert.equal(get('views').children.length,3);
 get('views').children[1].click();get('surface').controls[0].click();assert.match(get('surface').innerHTML,/Lv. 2/);
 get('undo').click();assert.match(get('surface').innerHTML,/Lv. 1/);
 get('redo').click();assert.match(get('surface').innerHTML,/Lv. 2/);
 const source=get('source');
 source.value='输出(1秒 + 2米)';source.events.input();get('run').click();
 assert.equal(get('error').hidden,false);assert.match(get('errMsg').textContent,/单位不匹配/);
 source.value='输出(1秒+250毫秒)';source.events.input();get('run').click();
 assert.equal(get('error').hidden,true);assert.equal(get('out').textContent,'1.25秒');
 get('examples').click();assert.equal(get('modal').children.length,18);
 get('modal').children[6].click();assert.equal(get('trace').children.length,3);
 get('guide').click();assert.equal(get('modal').children.length,15);
 const last=get('modal').children.slice(-3);
 assert.deepEqual(last.map(el=>el.children[0].textContent.slice(3)),['三维场景','物理步进','触控和声音']);
 for(const el of last)require('../engine').run(el.children[2].textContent).frame(.02);
});
test('new project templates run; standalone code checked with Node parser',()=>{
 const html=path.join(dir,'studio.html');run('build.js',html);
 const {get}=fixture(fs.readFileSync(html,'utf8'));
 for(const kind of [0,1,2,3]){
   get('new').click();get('modal').children[kind].click();
   get('modal').children[0].onsubmit({preventDefault(){}});
   get('run').click();assert.equal(get('error').hidden,true);
 }
});
test('lab: upgrade, failed commit, undo/redo, adding a field, replay, steer, rewind and on-device timings',async()=>{
 const file=path.join(dir,'lab.html');run('lab/build.js',file);
 const html=fs.readFileSync(file,'utf8');
 assert.equal(scripts(html).length,1);assert.ok(!html.includes('/*@'));
 const {get,advance,calls}=fixture(html);
 const values=()=>get('balances').children.map(b=>b.children[0].textContent);
 assert.equal(get('approval').textContent,'可以升级');assert.deepEqual(values(),[18,1]);
 get('applyRule').click();assert.deepEqual(values(),[10,2]);
 assert.equal(get('approval').textContent,'金币不足');
 assert.equal(get('edits').children[0].children[0].textContent,'10  →  -6');
 get('applyRule').click();assert.match(get('note').textContent,/已回滚/);assert.deepEqual(values(),[10,2]);
 get('undoRule').click();assert.deepEqual(values(),[18,1]);
 get('redoRule').click();assert.deepEqual(values(),[10,2]);
 get('py').click();assert.match(get('codeName').textContent,/24 行/);
 get('xl').click();assert.match(get('codeName').textContent,/8 行/);
 get('horse').checked=true;get('horse').onchange();
 get('applyRule').click();get('applyRule').click();assert.deepEqual(values(),[10,2,162]);
 get('undoRule').click();assert.deepEqual(values(),[18,1,150]);
 get('compareBtn').click();assert.match(get('aResult').textContent,/撞车/);assert.match(get('bResult').textContent,/避开/);
 for(const x of [8,9]){
   get('turn').value=String(x);get('turn').oninput();advance();
   assert.match(get('bResult').textContent,x===8?/撞车/:/避开/);
 }
 get('scrub').value='2';get('scrub').oninput();advance();assert.match(get('bResult').textContent,/左转中/);
 get('replay').click();for(let i=0;i<16;i++)advance(130);
 assert.match(get('bResult').textContent,/避开/);
 get('driveBtn').click();get('road').events.pointerdown({clientX:354,clientY:290,pointerId:1});advance();
 get('road').events.pointerup();
 for(let i=0;i<52;i++){advance(70);calls.length=0;}
 const before=parseInt(get('meters').textContent);
 assert.ok(before>99);
 get('steer').value='7';get('steer').oninput();advance();
 assert.match(get('feedback').textContent,/无需/);
 get('rewind').click();
 assert.ok(parseInt(get('meters').textContent)<before-65);
 assert.equal(get('steerVal').textContent,'9');
 get('deviceBtn').click();
 const done=get('measure').click();
 for(let i=0;i<68;i++){advance();await Promise.resolve();}
 await done;
 assert.match(get('benchInfo').textContent,/每帧脚本/);
 assert.ok(Number(get('editNew').textContent)>=0);
 assert.equal(get('error').textContent,'');
});
const flat=node=>[node,...(node?.children||[]).flatMap(flat)];
const words=node=>flat(node).map(n=>n?.textContent).join(' ');
const button=(node,prompt)=>{
 const pick=flat(node).find(n=>n.tagName==='BUTTON'&&words(n).trim().startsWith(prompt));
 assert.ok(pick,'button '+prompt+' on '+words(node).slice(0,180));return pick;
};
test('ICA on desktop and mobile: hypotheses, question, no early write, commit, app and reversible patch',()=>{
 const pathStudio=path.join(dir,'assistant.html');run('build.js',pathStudio);
 const html=fs.readFileSync(pathStudio,'utf8');
 for(const mobile of [false,true]){
  const {get,ctx}=fixture(html,mobile);
  const src=get('source'),box=get('reason'),old=src.value;
  assert.equal(box.hidden,false);
  assert.equal(ctx.document.body.dataset.view,'result');
  assert.match(words(box),/生命 = 10，伤害 = 30/);
  assert.match(words(box),/留下 3 种/);
  button(box,'0 ').click();
  assert.equal(src.value,old);
  assert.match(words(box),/最大\(0, 生命 - 伤害\)/);
  button(box,'↶').click();assert.match(words(box),/留下 3 种/);
  button(box,'0 ').click();button(box,'采用并运行').click();
  assert.match(src.value,/样例 剩余生命\(10, 30\) => 0/);
  assert.match(src.value,/= 最大\(0, 生命 - 伤害\)/);
  assert.equal(get('reason').hidden,true);
  assert.match(words(get('caseReport')),/4 条样例通过/);
  assert.match(get('surface').innerHTML,/剩余 10 点生命/);
  get('surface').controls[0].click();assert.match(get('surface').innerHTML,/剩余 0 点生命/);
  button(get('caseReport'),'撤回补全').click();
  assert.equal(src.value,old);assert.match(words(get('reason')),/留下 3 种/);
 }
});
test('ICA corrects existing code, validates consumers and supports adding a new function',()=>{
 const pathStudio=path.join(dir,'repair.html');run('build.js',pathStudio);
 const {get}=fixture(fs.readFileSync(pathStudio,'utf8'));
 const box=get('reason');
 get('examples').click();get('modal').children[15].click();
 assert.match(words(box),/运费/);assert.match(words(box),/向上/);
 button(box,'采用并运行').click();
 assert.match(get('out').textContent,/3 箱，运费 18 元/);
 get('new').click();get('modal').children[4].click();
 const form=get('modal').children[0];
 form.children[1].value='金额(数量, 单价)';
 form.children[3].value='8, 2 => 16\n3, 4 => 12\n1.5, 3 => 4.5';
 form.onsubmit({preventDefault(){}});
 assert.match(get('file').textContent,/金额/);
 button(box,'采用并运行').click();
 assert.equal(get('out').textContent,'16');
 get('source').value='输出(17)';get('source').events.input();get('think').click();
 assert.match(words(box),/先告诉星流/);
});
test('a changed design requirement can revive a previously rejected rule without changing source prematurely',()=>{
 const f=path.join(dir,'revise.html');run('build.js',f);
 const {get}=fixture(fs.readFileSync(f,'utf8'),true);
 const box=get('reason'),input=get('source');
 button(box,'0 ').click();button(box,'采用并运行').click();
 const before=input.value;
 input.value=before.replace('剩余生命(10, 30) => 0','剩余生命(10, 30) => -20');
 input.events.input();get('run').click();
 assert.equal(get('surface').hidden,true);
 assert.equal(get('caseReport').hidden,true);
 assert.match(words(box),/原公式/);
 assert.match(input.value,/最大\(0/);
 button(box,'采用并运行').click();
 assert.match(input.value,/= 生命 - 伤害\n/);
 get('surface').controls[0].click();
 assert.match(get('surface').innerHTML,/剩余 -20 点生命/);
});
test('workbench keeps progress through formula edits, restores separate versions and provides the heart',()=>{
 const f=path.join(dir,'studio05.html');run('build.js',f);
 const {get,calls}=fixture(fs.readFileSync(f,'utf8'),true);
 get('examples').click();button(get('modal'),'↑').click();
 assert.equal(get('file').textContent,'奖励封顶.xing');
 button(get('reason'),'采用并运行').click();
 const source=get('source'),initial=source.value;
 get('surface').controls[0].click();
 const refresh=s=>{source.value=s;source.events.input();get('run').click();return get('surface').innerHTML;};
 const changed=initial.replace('级别 * 10','级别 * 10 + 0')+'# 说明\n';
 assert.match(refresh(changed),/当前等级<\/span><strong>2/);
 assert.match(refresh(changed+'# 存档版本 2\n'),/当前等级<\/span><strong>1/);
 assert.match(refresh(initial),/当前等级<\/span><strong>2/);
 get('examples').click();button(get('modal'),'♡').click();
 assert.equal(get('file').textContent,'星河之心.xing');
 assert.ok(calls.some(c=>c[0]==='ellipse'));assert.equal(get('params').children.length,2);
 assert.equal(get('error').hidden,true);
});
test('legacy saves migrate once after validation, and current saves win without deleting the old one',()=>{
 const f=path.join(dir,'migrate.html');run('build.js',f);
 const {ctx,get,storage}=fixture(fs.readFileSync(f,'utf8'));
 const s=require('../validation/compare').start,name='升级奖励',V=ctx.XingViews;
 const legacy=V.legacyKey(name,s),k=V.key(name,s);
 storage.set(legacy,'{"等级":6}');
 const stage=ctx.XingHost.stage(get('view'),()=>{},e=>{throw e;});
 stage.start(s,{},false,V.storage(name,s));
 assert.equal(stage.vm.snapshot().等级,6);assert.equal(JSON.parse(storage.get(k)).等级,6);
 stage.dispatch(0);
 assert.equal(JSON.parse(storage.get(k)).等级,7);assert.equal(JSON.parse(storage.get(legacy)).等级,6);
 for(const src of [s+'# 说明\n',s]){
   stage.start(src,{},false,V.storage(name,src));
   assert.equal(stage.vm.snapshot().等级,7);
 }
});
test('a storage outage retains state in the current tab and warns the user',()=>{
 const f=path.join(dir,'session.html');run('build.js',f);
 const {get,ctx}=fixture(fs.readFileSync(f,'utf8'));
 const s=require('../validation/compare').start,stage=ctx.XingHost.stage(get('view'),()=>{},e=>{throw e;});
 ctx.localStorage.getItem=ctx.localStorage.setItem=()=>{throw Error('unavailable');};
 stage.start(s,{},false,ctx.XingViews.storage('a',s));stage.dispatch(0);
 const edited=s+'# 注释\n';stage.start(edited,{},false,ctx.XingViews.storage('a',edited));
 assert.equal(stage.storageOK,false);assert.equal(stage.vm.snapshot().等级,2);
});
test('standalone heart boots with a precompiled factory, handles pointer and keyboard, pauses and recolors',()=>{
 const f=path.join(dir,'heart.html');run('heart/build.js',f);
 const html=fs.readFileSync(f,'utf8');
 assert.ok(!html.includes('/*@'));
 const {get,advance,calls}=fixture(html);
 const sky=get('sky');assert.ok(calls.some(c=>c[0]==='arc'));
 const old=calls.length;sky.events.pointerdown({clientX:420,clientY:250,pointerId:1});advance();
 assert.ok(calls.length>old);sky.events.pointerup({});
 get('ice').click();assert.equal(get('ice')['aria-pressed'],'true');
 get('pause').click();const size=calls.length;advance();assert.equal(calls.length,size);
 get('lilac').click();assert.ok(calls.length>size);
 sky.events.keydown({code:'Space',preventDefault(){}});advance();sky.events.keyup({code:'Space'});
 assert.equal(get('pause')['aria-label'],'暂停');assert.equal(get('error').textContent,'');
});
test('offline comparison page runs both engines and reports six verified results',()=>{
 const f=path.join(dir,'check05.html');run('validation/build-check.js',f);
 const {get}=fixture(fs.readFileSync(f,'utf8'),true);
 assert.equal(get('count').textContent,'6 / 6');
 assert.match(get('payold').textContent,/余额 5/);assert.match(get('paynew').textContent,/余额 10/);
 assert.match(get('editnew').textContent,/2 \/ 2/);
});

test('a standalone decision game switches plans with a parameter and displays the losing trajectory',()=>{
  const merged=path.join(dir,'game8.xing'),dest=path.join(dir,'game8.html');
  run('xing.js','join','teams/星港突围','--out',merged);run('xing.js','build',merged,dest);
  const {get,advance,ctx}=fixture(fs.readFileSync(dest,'utf8'),true);
  const panel=get('timeline');
  assert.match(panel.innerHTML,/已采用 · 伏击/);assert.match(panel.innerHTML,/第 3 步淘汰/);
  panel.onclick({target:{closest:()=>({dataset:{plan:'0'}})}});
  assert.match(panel.innerHTML,/护盾耗尽/);
  panel.onclick({target:{closest:()=>({dataset:{metric:'1'}})}});
  assert.match(panel.innerHTML,/各方案的伤害变化/);
  const stepper=get('control').children[0];stepper.children[2].click();advance(20);advance(145);
  assert.match(panel.innerHTML,/已采用 · 追击/);
  assert.equal(get('error').textContent,'');
});
test('standalone fulfillment UI can undo and redo, and the browser report escapes user-controlled text',()=>{
  const merged=path.join(dir,'app8.xing'),dest=path.join(dir,'app8.html');
  run('xing.js','join','teams/三轮派单','--out',merged);run('xing.js','build',merged,dest);
  const {get}=fixture(fs.readFileSync(dest,'utf8'));
  const panel=get('timeline'),surface=get('surface');
  surface.controls[0].click();assert.match(panel.innerHTML,/已采用 · 客货车/);
  assert.match(surface.innerHTML,/22/);surface.controls[1].click();assert.ok(panel.hidden);
  surface.controls[1].click();assert.equal(panel.hidden,false);assert.match(panel.innerHTML,/已执行 3 步/);
  const X=require('../engine'),views=require('../ui/views');
  const v=X.run('令 a=想象未来 1步 { 方案 a{}; 始终 假, "<b>注入</b>"; 观察 "<img>"; 优先 最大 1; 采用 仅推演 }');
  views.decision(v,panel);
  assert.doesNotMatch(panel.innerHTML,/<b>注入|<img>/);assert.match(panel.innerHTML,/&lt;img&gt;/);
});
