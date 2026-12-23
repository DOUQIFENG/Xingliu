'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),path=require('node:path');
const X=require('../engine'),{source}=require('../studio/cli');
const team=n=>X.studio.link(source(path.resolve(__dirname,'..','teams',n))).src;
const val=(v,k)=>v.main.get(k).value,tap=(v,x,y)=>v.frame(.016,{x,y,tap:true});
const alternatives=`变量 x=0
令 货=[{名称:"小车",量:2,价:3},{名称:"小车",量:2,价:1},{名称:"大车",量:4,价:1},{名称:"小车",量:2,价:1}]
令 车="原值"
令 d=想象未来 3步 {
  候选 车 在 货 { x+=车.量 }
  每步 { 输出(车.价,第几步) }
  始终 x<10,"超载"
  保证 车.价>0
  观察 {已送:x,花费:第几步*车.价}
  优先 最大 x
  优先 最小 车.价
  采用 首步
}
输出(d.候选.量,d.序号,x,车)`;
function compare(src){
  const v=X.run(X.compile(src,{force:true}),{seed:73}),w=X.run(src,{backend:'interpreter',seed:73});
  a.deepEqual(v.decision(),w.decision());a.deepEqual(v.output,w.output);a.equal(v.seed,w.seed);return v;
}
test('list branches bind data in all clauses, preserve the outer name and explain ties and secondary scores',()=>{
  const v=compare(alternatives),d=v.decision();
  a.deepEqual(v.output,['1 1','2 1 2 原值']);
  a.deepEqual(d.候选,{名称:'小车',量:2,价:1});a.equal(d.序号,1);
  a.equal(d.分支[0].分歧项,2);a.match(d.分支[0].判定,/需要更小/);
  a.equal(d.分支[2].判定,'超载');a.equal(d.分支[2].淘汰步,3);
  a.match(d.分支[3].判定,/同分/);a.equal(new Set(d.分支.map(b=>b.名称)).size,4);
  a.deepEqual(d.分支[1].轨迹[2].观测,{已送:6,花费:3});
  a.equal(X.studio.diagnose(alternatives).ok,true);
});
const small=`变量 n=0
令 r=想象未来 2步 {
  候选 量 在 0..2
  每步 { n+=量 }
  始终 n<=3,"达到上限"
  优先 最大 n
  采用 最优未来
}
输出(r.候选,r.序号,n)`;
test('bodyless candidates support a computed range, zero, and no viable plan',()=>{
  a.deepEqual(compare(small).output,['1 1 2']);
  const none=compare(small.replace('n<=3','n<0'));
  a.equal(none.decision().候选,null);a.equal(none.decision().序号,-1);a.equal(val(none,'n'),0);
  a.equal(compare(small.replace('n<=3','n==0')).decision().候选,0);
  a.equal(compare(small.replace('0..2','0..63')).decision().分支.length,64);
  a.equal(compare(small.replace('0..2','[0,2,1]')).decision().序号,2);
});
test('candidate source is read-only, data-only and bounded, and cannot mix with declared plans',()=>{
  for(const [src,rx] of [
    [small.replace('0..2','[]'),/1 到 64/],[small.replace('0..2','0..64'),/1 到 64/],
    [small.replace('0..2','[随机()]'),/随机/],[small.replace('0..2','[文本]'),/函数/],
    [small.replace('n+=量','量=0'),/只读|不能修改|赋值|变量/],
    [small.replace('0..2','0..63').replace('2步','17步'),/1024/],
    [small.replace('每步','方案 其它 {}\n  每步'),/混用/],
    [small.replace('候选 量','候选 第几步'),/第几步/],
    [small.replace('0..2','数据()').replace('令 r=', '函数 数据(){n=1;返回 [1]}\n令 r='),/修改变量/]
  ])for(const opts of [{},{backend:'interpreter'}])a.throws(()=>X.run(src,opts),rx);
});
test('a wrong unit in a non-leading preference cannot be silently compared',()=>{
  const src=small.replace('0..2','[1米,2秒]').replace('n+=量','n+=1').replace('优先 最大 n','优先 最大 n\n  优先 最大 量');
  a.throws(()=>X.run(src),/单位不匹配/);
});
test('an explicit host budget applies inside list branches, and unused work stays isolated',()=>{
  const src='每帧 {\n'+small+'\n}';
  a.throws(()=>X.run(src,{budget:15}).frame(.01),/运算上限/);
  const v=X.run(src).frame(.01);a.ok(v.budget<250000&&v.budget>249000);a.equal(v.choiceBudget,0);
});
const clocks=`参数 增量 = 2 取值 1..6
变量 步=0
变量 值=0
变量 成绩=空
函数 推(){步+=增量;值=随机()}
游戏 "返回" {
  成绩=回溯数据()
  如果 指针X==1 { 保存时刻("起点") }
  如果 指针X==2 { 保存时刻("中途") }
  如果 指针X==3 { 回到时刻("起点",{累计:步,距离:3米}) }
  定步更新(10毫秒,推)
}`;
test('a mark records the end of a frame, including physics remainder, parameters, RNG and isolated return value',()=>{
  const v=X.run(clocks,{seed:149,history:20});
  v.frame(.017,{x:1});const first=v.checkpoint(),b=v.fork();
  a.equal(val(v,'步'),2);v.tune({增量:5}).frame(.023,{x:2});
  a.equal(val(v,'步'),17);a.equal(v.marks.size,2);a.equal(b.marks.size,1);
  v.frame(.01,{x:3});a.equal(v.history.length,0);a.equal(v.marks.size,1);
  a.deepEqual([val(v,'步'),v.fixedRest,v.fixedTicks,v.seed,v.totalTime,v.frameCount,val(v,'增量')],[2,first.fixedRest,1,first.seed,.017,1,2]);
  const copy=v.fork();v.frame(.003);copy.frame(.003);b.frame(.003);
  a.equal(val(v,'步'),4);a.equal(val(v,'值'),val(b,'值'));a.equal(val(b,'成绩'),null);
  for(const w of [v,copy])a.equal(val(w,'成绩').fields.get('累计'),17);
  v.frame(.01);a.equal(val(v,'成绩'),null);
  v.restore(first);a.equal(v.returnData,null);a.equal(val(v,'成绩'),null);
});
test('missing marks, invalid times, failed frames, oversize messages, speculative and fixed-step requests',()=>{
  const frame=body=>X.run('每帧 { '+body+' }');
  a.deepEqual(frame('输出(已有时刻("甲"),回到时刻("甲"))').frame(.01).output,['假 假']);
  const v=frame('保存时刻("甲");保存时刻("乙")');a.throws(()=>v.frame(.01),/一帧/);a.equal(v.marks.size,0);
  const bad=frame('保存时刻("甲");输出(1/0)');a.throws(()=>bad.frame(.01));a.equal(bad.marks.size,0);
  a.throws(()=>frame('保存时刻("  ")').frame(.01),/时刻名/);
  const many=frame('保存时刻(文本(指针X))');for(let i=1;i<=8;i++)many.frame(0,{x:i});
  many.frame(0,{x:8});a.throws(()=>many.frame(0,{x:9}),/最多保留/);
  const big=frame('如果 已有时刻("甲") { 回到时刻("甲",1..1024) } 否则 { 保存时刻("甲") }');
  a.throws(()=>big.frame(0).frame(0),/1024/);
  a.throws(()=>frame(small.replace('n+=量','保存时刻("无效")')).frame(.01),/预演/);
  a.throws(()=>X.run(clocks.replace('步+=增量','保存时刻("步内")')).frame(.01),/定步更新/);
  a.deepEqual(X.run('每帧 { 输出(支持时刻()) }',{backend:'interpreter'}).frame(.02).output,['假']);
});
test('numeric edit with FPS keeps the compiled path, rechecks changes of the FPS itself and declarative guards',()=>{
  const src='帧率目标 60\n变量 距离值=1.5\n每帧 { 输出(距离值) }';
  const before=X.compile(src),after=X.compile(src.replace('1.5','12.25'));
  a.equal(after.incremental,true);a.equal(after.fps,60);a.deepEqual(X.run(after).frame(0).output,['12.25']);
  a.deepEqual(X.run(before).frame(0).output,['1.5']);
  a.equal(X.compile(src.replace('60','30')).fps,30);a.throws(()=>X.compile(src.replace('60','130')),/帧率目标/);
  const checked='帧率目标 60\n函数 倍(x)=x*2\n样例 倍(4)=>8\n每帧 { 输出(倍(2)) }';
  X.compile(checked);a.throws(()=>X.compile(checked.replace('x*2','x*3')),/应为 8，实际为 12/);
});
test('Duskline records all four actual one-second runs without leaking position, time or opponents into retries',()=>{
  const v=X.run(team('逐暮'),{history:360,seed:7});
  tap(v,325,422);a.equal(val(v,'界面'),5);
  const cars=val(v,'车队'),decision=v.decision();
  a.equal(decision.序号,1);a.deepEqual(decision.分支.map(p=>p.通过),[false,true,false,true]);
  tap(v,177,439);a.equal(val(v,'预览步'),50);
  for(const i of [0,1,2,3]){
    tap(v,476,84+i*68);tap(v,560,422);
    for(let k=0;k<50;k++)v.frame(.02);
    a.equal(val(v,'界面'),6);a.equal(v.fixedTicks,100);a.equal(val(v,'碰撞次数'),[1,0,1,0][i]);
    const measured=val(v,'里程')-50;tap(v,184,339);v.frame(.02);
    a.equal(val(v,'车队'),cars);a.equal(val(v,'里程'),50);a.equal(val(v,'车速'),40);
    a.equal(v.fixedTicks,0);a.equal(val(v,'碰撞次数'),0);a.equal(val(v,'界面'),5);
    a.equal(val(v,'实测表')[i].fields.get('行程'),Math.round(measured*10)/10);
    a.equal(val(v,'实测表').filter(Boolean).length,i+1);
  }
  a.equal(v.track,360);a.deepEqual(v.decision(),decision);
  tap(v,407,431);a.equal(val(v,'界面'),0);
});
test('Duskline handles the interpreted path and live race resume',()=>{
  const src=team('逐暮'),interpreted=X.run(src,{backend:'interpreter'});
  tap(interpreted,316,410);a.equal(val(interpreted,'待选'),1);a.equal(val(interpreted,'存过'),false);
  const v=X.run(src,{seed:2});tap(v,550,422);for(let j=0;j<49;j++)v.frame(.1);
  tap(v,652,102);a.equal(val(v,'界面'),5);const time=v.fixedTime;
  tap(v,550,425);for(let j=0;j<11;j++)v.frame(.1);
  a.equal(val(v,'界面'),6);tap(v,510,346);v.frame(.03);
  a.equal(val(v,'界面'),2);a.ok(v.fixedTime>time+1);
});
test('dispatch accepts a new vehicle as data, explains the decision on the web and rolls back atomically',()=>{
  const src=team('三轮派单').replace('令 车型 = [','令 车型 = [{名称:"合送",运力:9,单价:3},');
  const v=X.run(src);v.dispatch(0);
  a.equal(v.decision().候选.名称,'合送');a.equal(v.snapshot().总运费,3);
  v.select('web');a.match(JSON.stringify(v.ui),/需要更小/);
  v.select('app');v.dispatch(1);a.equal(v.snapshot().库存,30);a.equal(v.snapshot().订单,0);
});
