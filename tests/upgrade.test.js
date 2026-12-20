'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path'),cp=require('node:child_process');
const X=require('../engine'),S=X.studio,samples=require('../studio/scenarios'),sample=i=>structuredClone(samples[i]);
function repair(answer=1){
 const p=sample(0),s=S.session(p.name),r=s.study(p);
 const q=s.answer(p,answer),second=s.study(q.project);
 assert.equal(second.decision.op,'ANSWER');const saved=s.commit(q.project,second.decision.id);
 return {saved,log:s.history(),second,r};
}
test('active audit detects all 100 hidden differences even after 550 checks and 6 replays',()=>{
 const p=sample(0),s=S.session(p.name),r=s.study(p),f=r.plan.audit.finding;
 assert.equal(r.observed.passed,550);assert.equal(r.plan.branches[0].proof.scenarios,6);
 assert.deepEqual(r.plan.question.args,[2,1]);assert.equal(r.decision.op,'QUESTION');
 assert.equal(f.total,546);assert.equal(f.disagreements,100);assert.equal(f.mask.split('1').length-1,100);
 assert.throws(()=>s.commit(p,'F1'),/分歧/);const next=sample(0);next.files[0].src+='\n# revision';
 assert.throws(()=>s.answer(next,0),/改变/);assert.throws(()=>s.answer(p,NaN));
});
test('opposite answers preserve the stated design, record a reason and can be rechecked',()=>{
 for(const choice of [0,1]){
   const {saved,log}=repair(choice);
   assert.equal(saved.proof.declaredInputs,551);
   assert.equal(log[1].type,'ANSWERED');assert.equal(log[1].value,choice);
   assert.equal(saved.proof.changes.length,choice);
   const again=S.session(saved.project.name,log).study(saved.project);assert.equal(again.decision.op,'ANSWER');
   const outputs=S.snapshots(saved.project)[0].rows;assert.equal(outputs.length,548);
   const failed=outputs.filter(([[x,y],v])=>v!==Math.max(0,x-y));assert.equal(failed.length,choice?0:100);
 }
});
test('different project and unrelated symbols reveal drift in apparently valid code',()=>{
 const p=S.project('函数 净值(a, b) = 最大(0, a - b + (b % 3))\n样例 净值(15,6) => 9\n样例 净值(8,3) => 5\n样例 净值(9,9) => 0\n保证 净值(0..17,0..16) => 结果>=0 且 结果<=a');
 const r=S.session(p.name).study(p);assert.ok(r.plan.audit.finding?.disagreements>0);assert.equal(r.plan.question.name,'净值');
});
test('compiler generates executable goals and validates every point against an independent answer',()=>{
 const p=sample(1),r=S.session(p.name).study(p),g=r.observed.goals;
 assert.equal(r.decision.op,'ANSWER');assert.equal(g[0].method,'formula');assert.equal(g[1].method,'runs');
 assert.equal(g[1].plans.find(p=>p.method==='runs').bytes,136);assert.ok(!g[0].plans[1].feasible);
 const model=S.snapshots(p);for(const [[v],y] of model[0].rows)assert.equal(y,Math.ceil(v/12));
 for(const [[v],y] of model[1].rows)assert.equal(y,Math.ceil(Math.sqrt(v)));
 const text=p.files[0].src+'\n输出(箱数(37))\n输出(边长(37))';
 for(const mode of ['js','interpreter'])assert.deepEqual(X.run(text,{backend:mode}).output,['4','7']);
 const bundle=X.compile(text,{force:true});assert.equal(bundle.backend,'js');
 assert.deepEqual(X.run(Function('return ('+X.factorySource(bundle)+')')()).output,['4','7']);
});
test('negative domains, min and max, multiple inputs, multiple strategies and a changed constraint',()=>{
 const text='目标 余数(x 在 -3..3, y 在 0..8) 最大 -9..10 优先 速度 => 结果 <= y 且 结果 <= x * x\n输出(余数(-3,7))';
 for(const mode of ['js','interpreter'])assert.deepEqual(X.run(text,{backend:mode}).output,['7']);
 assert.equal(X.run(text.replace('x * x','x + 4')).output[0],'1');
 const p=S.project(text);for(const [[x,y],v] of S.snapshots(p)[0].rows)assert.equal(v,Math.min(y,x*x));
 const g=X.parse(text).goals[0];assert.equal(g.plans.find(m=>m.method===g.method).passed,63);
 assert.throws(()=>X.run(text.replace('余数(-3,7)','余数(-4,7)')),/超出/);
});
test('impossible, unsafe and over-budget requests produce diagnostic failures',()=>{
 for(const [rule,err] of [
 ['目标 f(x 在 0..5) 最小 0..2 => 结果 >= x',/f\(3\).*无解/],
 ['目标 f(x 在 0..5) 最小 0..4 => 输出(结果)',/只能/],
 ['目标 f(x 在 0..5000) 最大 0..10 => 结果 <= x',/过大/],
 ['目标 f(x 在 0..60) 最小 0..10 预算 0 => 结果*结果 >= x',/预算/],
 ['目标 f(x 在 0..5) 最大 0..10 => 结果 + x',/布尔|条件/],
 ['帧率目标 60\n输出(1)',/需要游戏/]
 ])assert.throws(()=>X.compile(rule),err);
});
test('dynamic resolution responds to sustained frame times and ignores long suspension',()=>{
 require('../ui/host');
 const q=globalThis.XingHost.adaptive(60);
 for(let i=0;i<48;i++)q.observe(1/30);
 assert.equal(q.report().scale,1.5);q.observe(1.25);assert.equal(q.report().switches,1);
 for(let i=0;i<96;i++)q.observe(1/60);
 assert.equal(q.report().scale,2);assert.equal(q.report().switches,2);
 for(let i=0;i<18*24;i++)q.observe(1/22);assert.equal(q.report().scale,.75);
 const src='帧率目标 60\n游戏 "test" {\n 圆(20, 10, 4, "#ffffff")\n}';
 const pg=X.compile(src);assert.equal(pg.fps,60);assert.equal(X.run(src,{backend:'interpreter'}).program.fps,60);
 assert.equal(X.compile(src.replace('60','45')).fps,45);
 assert.match(X.factorySource(pg),/fps:60/);
});
test('exported Python and JavaScript tests detect exactly the same hundred regressions',()=>{
 const model=S.snapshots(repair().saved.project)[0],dir=fs.mkdtempSync(path.join(os.tmpdir(),'xingliu-interop-'));
 try{
   const write=(n,t)=>fs.writeFileSync(path.join(dir,n),t);
   write('check_xingliu.py',S.portable(model,'py'));write('check_xingliu.mjs',S.portable(model,'js'));
   write('battle.py','def good(a,b):return max(0,a-b)\ndef bug(a,b):return max(0,a-b-b%2)\n');
   write('battle.mjs','export const good=(a,b)=>Math.max(0,a-b);export const bug=(a,b)=>Math.max(0,a-b-b%2);');
   for(const [runtime,file,mod] of [['python3','check_xingliu.py','battle'],[process.execPath,'check_xingliu.mjs','./battle.mjs']]){
     for(const fn of ['good','bug']){
       const r=cp.spawnSync(runtime,[file,mod,fn],{cwd:dir,encoding:'utf8'});
       if(fn==='good'){assert.equal(r.status,0,r.stderr);assert.match(r.stdout,/PASS 548/);}
       else {assert.notEqual(r.status,0);assert.match(r.stderr,/100\/548 mismatches/);}
     }
   }
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
