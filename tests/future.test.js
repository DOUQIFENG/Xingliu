'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const X=require('../engine'), S=X.studio, {source}=require('../studio/cli');
const path=require('node:path'),fs=require('node:fs'),vm=require('node:vm');
const {spawnSync}=require('node:child_process');
const root=path.join(__dirname,'..');
const team=n=>source(path.join(root,'teams',n));
const value=(v,n)=>v.main.vars.get(n).value;
const battle=S.link(team('星港突围')).src,orders=S.link(team('三轮派单')).src;
const sample=`变量 x = 0
变量 y = 0
令 结果 = 想象未来 3秒 步长 1秒 {
  方案 白 { x += 4; 输出("白{第几步}") }
  方案 青 { x += 3; 输出("青{第几步}") }
  每步 { y+=1 }
  始终 x<=10, "超限"
  优先 最大 x
  观察 {值:x,次:y,时间点:时间,间距:间隔}
  采用 首步
}
输出(x, y, 时间, 间隔, 结果.方案)`;
function compare(src,opts={}){
  const c=X.compile(src,{force:true}),a=X.run(c,opts),b=X.run(src,{...opts,backend:'interpreter'});
  assert.equal(c.backend,'js');assert.deepEqual(a.output,b.output);assert.deepEqual(a.decision(),b.decision());
  assert.equal(a.seed,b.seed);return a;
}
const fixed={seed:13};
test('first step keeps only its write set, logs and clock, terminal mode commits the entire plan',()=>{
 const a=compare(sample,fixed),d=a.decision();
 assert.deepEqual(a.output,['青1','3 1 0 0 青']);assert.equal(d.分支[0].淘汰步,3);
 assert.equal(d.分支[0].行,7);assert.equal(d.分支[0].原因,'超限');
 assert.deepEqual(d.分支[1].轨迹[2].观测,{值:9,次:3,时间点:3,间距:1});
 assert.equal(d.已执行步数,1);
 assert.deepEqual(compare(sample.replace('首步','最优未来'),fixed).output,['青1','青2','青3','9 3 0 0 青']);
 const v=compare(sample.replace('首步','仅推演'),fixed);
 assert.equal(v.decision().已执行步数,0);assert.deepEqual(v.output,['0 0 0 0 青']);
});
test('intermediate rule rejects an unsafe prefix, terminal rule permits recovery',()=>{
 const src=`变量 x=1
令 d=想象未来 2步 {
  方案 恢复 { 如果 第几步==1 {x=-1} 否则 {x=5} }
  始终 x>0
  优先 最大 x
  采用 最优未来
}
输出(x,d.成功)`;
 const v=compare(src,fixed);assert.deepEqual(v.output,['1 假']);assert.equal(v.decision().分支[0].淘汰步,1);
 assert.deepEqual(compare(src.replace('始终','保证'),fixed).output,['5 真']);
});
test('seconds support milliseconds, shared imaginary time never speeds up the real frame',()=>{
 const v=compare(sample.replace('3秒 步长 1秒','1500毫秒 步长 0.5秒'),fixed);
 assert.deepEqual(v.decision().分支[1].轨迹.at(-1).观测,{值:9,次:3,时间点:1.5,间距:.5});
 assert.equal(v.totalTime,0);
});
test('lexicographic min/max, stable ties, compact decision form and unit scores',()=>{
 const src=`变量 a=0
变量 b=0米
函数 左() {a=2;b=10厘米}
函数 右() {a=2;b=1米}
目标 决策(步数){
  想象未来 步数 步 {方案 右;方案 左}
  保证 a>0
  优先 最大a
  优先 最小 b
  采用 首步
}
输出(决策(2).方案,b)`;
 assert.deepEqual(compare(src,fixed).output,['左 10厘米']);
 assert.deepEqual(compare(src.replace('10厘米','1米'),fixed).output,['右 1米']);
 assert.throws(()=>X.run(src.replace('10厘米','1秒')),/单位不匹配/);
});
test('rejected random branches do not consume a real draw, all branches start at the same seed',()=>{
 const src=`变量 y=0
令 d=想象未来 3步 {
  方案 甲 { y=随机() }
  方案 乙 { y=随机() }
  观察 y
  优先 最大 y
  采用 首步
}
输出(y,随机())`;
 const v=compare(src,fixed),a=X.run('输出(随机(),随机())',fixed);
 assert.deepEqual(v.output,a.output);assert.equal(v.seed,a.seed);
 assert.deepEqual(v.decision().分支[0].轨迹,v.decision().分支[1].轨迹);
 assert.equal(compare(src.replace('首步','仅推演').replace('输出(y,随机())',''),fixed).seed,13);
});
test('changes inside helper functions, local slots, closures and lists are isolated',()=>{
 const src=`变量 状态=[1]
函数 改(量){ 状态=状态+[量] }
函数 计算(){
   变量 次数=0
   令 d=想象未来 2步 {
      方案 大 { 改(10); 次数+=10 }
      方案 小 { 改(2); 次数+=2 }
      优先 最小 次数
      观察 {当前:状态,累计:次数}
      采用 首步
   }
   返回 次数
}
输出(计算(),状态)`;
 assert.deepEqual(compare(src,fixed).output,['2 [1, 2]']);
 const closures=`函数 新建(){
   变量 x = 0
   返回 n=>{x+=n;返回 x}
 }
 令 加 = 新建()
 变量 数 = 0
 令 d=想象未来 2步 {方案 大{数=加(5)};方案 小{数=加(1)};优先 最小 数;采用 首步}
 输出(加(0),数)`;
 assert.deepEqual(compare(closures,fixed).output,['1 1']);
});
test('failed outer action rolls back memory, random seed, report and output',()=>{
 const v=X.run(`记忆 n=0
约束 n < 10, "限额"
动作 点(){
  令 d=想象未来 2步 {方案 甲{n+=1;输出(随机())};优先 最大 n;采用 首步}
  n=50
}
软件 "页" {按钮("点",点())}`,fixed);
 assert.throws(()=>v.dispatch(0),/限额/);assert.equal(v.rev,0);assert.equal(v.seed,13);assert.equal(v.lastFuture,null);
 assert.equal(v.snapshot().n,0);assert.deepEqual(v.output,[]);
});
test('runtime errors, nested forecasts, observations with writes and side effects cannot escape',()=>{
 for(const [stmt,pattern] of [
   ['发声(440,0.1)',/发声/],['圆(0,0,2,"#fff")',/绘图/],['输出(1/0)',/除数/],
   ['令 inner=想象未来 1步 {方案 a{};优先 最大 x;采用 首步}',/不能嵌套/],
   ['当 真 {x+=1}',/运算上限/]]){
   const v=X.run(`变量 x=1
   游戏 "a" { 令 d=想象未来 1步 {方案 甲{x+=1};方案 乙{x=8;${stmt}};优先 最大 x;采用 首步} }`,{...fixed,budget:3000});
   assert.throws(()=>v.frame(),pattern);assert.equal(value(v,'x'),1);assert.equal(v.lastFuture,null);assert.equal(v.tx,null);
 }
 assert.throws(()=>X.run('变量 n=0\n函数 偷写(){n=1;返回 1}\n令 d=想象未来 1步 {方案 a{};观察 偷写();优先 最大 n;采用 首步}'),/不能修改/);
});
test('missing modes and invalid sizes are diagnosed, symbols in branches are checked by the workbench',()=>{
 for(const [src,error] of [
  [sample.replace('采用 首步',''),/采用/],[sample.replace('方案 青','方案 白'),/重复/],
  [sample.replace('3秒','3米'),/时间/],[sample.replace('1秒','700毫秒'),/整数倍/],
  [sample.replace('3秒','300秒'),/256/],[sample.replace('优先 最大 x',''),/优先/],
  [sample.replace('优先 最大 x','优先 最大 真'),/评分/]
 ])assert.throws(()=>X.run(src),error);
 assert.match(S.diagnose(sample.replace('观察 {值:x','观察 {值:未定义')).issues[0].message,/未定义/);
 assert.ok(S.diagnose(sample).edges.some(k=>k.to==='x'&&k.type==='writes'));
});
test('compiled battle preserves history, fork, edits and precompiled factory output',()=>{
 const p=X.compile(battle,{force:true}),v=X.run(p,{...fixed,history:200});
 const snap=v.checkpoint(),d=v.decision();assert.equal(d.方案,'伏击');
 const clone=v.fork();clone.frame(.03,{tap:true});
 assert.equal(value(v,'回合'),1);assert.equal(value(clone,'回合'),2);
 v.frame(.03,{tap:true});assert.equal(value(v,'回合'),2);v.restore(snap);
 assert.deepEqual(v.decision(),d);assert.equal(value(v,'回合'),1);
 v.frame(.05);v.frame(.05,{tap:true});assert.ok(v.rewind(.05)>0);assert.equal(value(v,'回合'),1);
 const q=new vm.Script('('+X.factorySource(p)+')').runInNewContext({});
 assert.equal(X.run(q,fixed).decision().方案,'伏击');
 const before=X.compile(battle),after=X.compile(battle.replace('生命 -= 2','生命 -= 1'));
 assert.equal(after.incremental,true);assert.equal(X.run(after).decision().方案,'追击');assert.equal(X.run(before).decision().方案,'伏击');
});
test('store commits only once, undo and redo restore state and last decision across views',()=>{
 const a=X.run(orders);a.dispatch(0);const saved=a.decision();
 assert.equal(a.rev,1);assert.equal(saved.方案,'客货车');assert.equal(a.snapshot().总运费,10);
 a.dispatch(1);assert.equal(a.snapshot().库存,30);assert.equal(a.decision(),null);
 a.dispatch(1);assert.equal(a.snapshot().库存,22);assert.deepEqual(a.decision(),saved);
 a.select('web');assert.match(JSON.stringify(a.ui),/已发出 8 件/);
 assert.equal(S.test(team('星港突围')).methods,2);assert.equal(S.test(team('三轮派单')).actual.outcomes.length,7);
});
test('an invalid Python request does not poison its session; decision and shipment domains match Python',()=>{
 const script=`from bridge.xingliu import Xingliu
with Xingliu("teams/星港突围/战术.xing") as s:
    try: s.decide(初始生命=13)
    except ValueError: pass
    else: raise AssertionError()
    assert s.decide(初始生命=7)["方案"]=="追击"
    assert s.decide_many([])==[]
    try: s.decide_many([{}]*65)
    except ValueError: pass
    else: raise AssertionError()`;
 const args={encoding:'utf8',cwd:root,timeout:30000};
 const probe=spawnSync('python3',['-B','-c',script],args);
 assert.equal(probe.status,0,probe.stderr);
 const check=spawnSync('python3',['-B','bridge/verify.py'],args);
 assert.equal(check.status,0,check.stderr);assert.equal(JSON.parse(check.stdout).fulfillment.cases,558);
});
