'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const X=require('../engine'),V=require('../ui/views'),A=X.ica;
const fs=require('node:fs'),path=require('node:path');
const data=require('../validation/compare'),helpers=require('../bench/edits'),six=require('../validation/six');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
test('the same six cases fail in the archived 0.4 and pass in 0.5',()=>{
 const old=six(require('../bench/v04/engine'),require('../bench/v04/views'),data,helpers);
 const current=six(X,V,data,helpers);
 assert.equal(old.length,6);assert.equal(current.length,6);
 for(let i=0;i<6;i++){
   assert.doesNotMatch(old[i].text,/未完成/);
   assert.equal(old[i].ok,false);assert.equal(current[i].ok,true,current[i].text);
 }
});
function store(action,limit=1){
 return X.run('记忆 金币 = 10\n记忆 背包 = 1\n变量 日志=0\n动作 扣款(){金币 -= 5;日志+=1;输出("支付");返回 1}\n动作 收货(n){背包+=n}\n约束 背包<='+limit+',"背包已满"\n软件 "店铺" {数值("金币",金币);按钮("买",'+action+')}');
}
test('actions encompass evaluated arguments, pipe input, arity errors and later argument failures',()=>{
 for(const [expr,msg] of [['收货(扣款())',/背包已满/],['扣款() |> 收货()',/背包已满/],['扣款() |> 收货',/背包已满/],['收货(扣款(),1)',/需要/],['收货(扣款(),1/0)',/除数/]]){
   const v=store(expr),prior=v.snapshot();
   assert.throws(()=>v.dispatch(0),msg);assert.deepEqual(v.snapshot(),prior);
   assert.equal(v.main.get('日志').value,0);assert.deepEqual(v.output,[]);
   assert.equal(v.ui[0].value,'10');assert.equal(v.rev,0);assert.equal(v.undoStack.length,0);
   assert.equal(v.tx,null);assert.equal(v.stack,0);
 }
});
test('successful nested orders form exactly one undo and redo unit',()=>{
 for(const expr of ['收货(扣款())','扣款() |> 收货()']){
   const v=store(expr,2);v.dispatch(0);
   assert.deepEqual({...v.snapshot()},{金币:5,背包:2});
   assert.equal(v.rev,1);assert.equal(v.undoStack.length,1);
   assert.equal(v.undoStack[0].name,'收货');assert.equal(v.undoStack[0].changes.length,2);
   v.travel(false,{});assert.deepEqual({...v.snapshot()},{金币:10,背包:1});
   v.travel(true,{});assert.deepEqual({...v.snapshot()},{金币:5,背包:2});
 }
});
test('an inner temporary violation may be fixed by the outer action, like preview',()=>{
 const v=X.run('记忆 n=1\n约束 n>=0,"低"\n动作 借(){n-=2;返回 3}\n动作 还(k){n+=k}\n令 报告=预演(还(借()))\n输出(报告.可执行,n)\n还(借())\n输出(n)');
 assert.deepEqual(v.output,['真 1','2']);assert.equal(v.rev,1);
 assert.throws(()=>X.run('记忆 n=1\n动作 写(k){n=k}\n软件 "a" {写(1)}'),/不能直接执行动作/);
});
test('closures freeze which slot they read while sharing writes to that slot',()=>{
 const src='函数 外层() {变量 次数=2; 令 f=[x=>x*次数]; 次数=5; 返回 f[0]}\n输出(外层()(7))';
 for(const backend of ['js','interpreter']){
   const v=X.run(src,{backend});assert.equal(v.backend,backend);assert.deepEqual(v.output,['35']);
 }
 const shadow='令 k=2\n函数 外层(){令 f=[x=>x*k]; 令 k=5; 返回 f[0]}\n输出(外层()(7))';
 for(const code of [shadow,shadow+'\n记忆 x=0'])assert.deepEqual(X.run(code).output,['14']);
 assert.deepEqual(X.run('函数 外层(){函数 阶乘(n){如果 n<2 {返回 1};返回 n*阶乘(n-1)};返回 阶乘(5)}\n输出(外层())').output,['120']);
 assert.deepEqual(X.run('函数 a(n)=b(n)\n函数 b(n)=n+1\n输出(a(5))',{backend:'interpreter'}).output,['6']);
});
test('view callbacks follow the same lexical visibility as formula closures',()=>{
 const v=X.run('令 倍率=2\n记忆 奖励=0\n动作 加(x){奖励+=x}\n软件 "页" {按钮("加分",加(倍率));令 倍率=3}');
 v.dispatch(0);assert.equal(v.snapshot().奖励,2);
});
test('transitive failures choose the root across reordered examples and unchanged callers',()=>{
 const h='函数 包数(a,b)=取整(a/b)\n函数 车数(x)=包数(x,4)\n函数 价格(x)=车数(x)*5\n';
 const rows=['样例 价格(5)=>10','样例 车数(9)=>3','样例 包数(7,4)=>2','样例 包数(4,4)=>1','样例 包数(0,8)=>0','样例 包数(1,4)=>1'];
 for(let i=0;i<rows.length;i++){
   rows.push(rows.shift());const r=A.plan(h+rows.join('\n'));
   assert.equal(r.name,'包数');assert.deepEqual(r.affected,['包数','车数','价格']);
   assert.equal(r.patch.expr,'向上(a / b)');assert.equal(r.patch.log.length,6);
 }
});
test('independent broken formulas cannot be silently repaired with one patch',()=>{
 const r=A.plan('函数 a(x)=x+1\n函数 b(y)=y-2\n样例 b(3)=>6\n样例 b(4)=>8\n样例 a(3)=>6\n样例 a(4)=>8');
 assert.equal(r.state,'unknown');assert.ok(!r.patch);assert.match(r.diagnosis,/独立/);
});
test('capped inference covers all 24 sample orders and checks unseen levels',()=>{
 const src=data.reward.split('\n'),examples=src.filter(s=>s.startsWith('样例'));
 function* permutations(rows){
   if(!rows.length)yield [];
   for(const [i,x] of rows.entries())for(const rest of permutations(rows.filter((_,n)=>n!==i)))yield [x,...rest];
 }
 let n=0;
 for(const perm of permutations(examples)){
   const r=A.plan([src[0],...perm].join('\n'));n++;
   assert.equal(r.patch.expr,'最小(50, 级别 * 10)');
   const v=X.run(r.patch.text);
   for(let x=0;x<=100;x++)assert.equal(v.call(v.main.get('奖励').value,[x],{}),Math.min(50,x*10));
 }
 assert.equal(n,24);
});
test('affine composition learns nonzero offsets, floors and negative slopes for unrelated symbols',()=>{
 for(const [rule,inputs] of [[x=>Math.min(37,7*x+2),[10,0,1,4,7]],[x=>Math.max(3,24-4*x),[12,1,8,3,2]],[x=>Math.min(30,Math.max(2,3*x+5)),[-2,0,4,7,15]]]){
   const src='函数 容积(格数)=待补\n'+inputs.map(x=>'样例 容积('+x+')=>'+rule(x)).join('\n');
   const r=A.plan(src);assert.equal(r.state,'ready',JSON.stringify(r.passed));
   const vm=X.run(r.patch.text);
   for(let x=-7;x<=50;x++)assert.equal(vm.call(vm.main.get('容积').value,[x],{}),rule(x));
 }
});
test('save identity is stable through edits but separates projects, fields, versions and dimensions',()=>{
 const key=(src,name='a')=>V.key(name,src);
 assert.equal(key(data.start),key(data.start.replace('级别 * 10','级别 * 10 + 0')+'# 备注\n'));
 assert.equal(key('记忆 m = 4秒\n记忆 v=1'),key('记忆 v=20\n记忆 m=300毫秒'));
 assert.notEqual(key('记忆 m = 4秒'),key('记忆 m = 4米'));
 assert.notEqual(key('记忆 m=1'),key('记忆 m="1"'));
 assert.notEqual(key('记忆 m=1'),key('记忆 n=1'));
 assert.notEqual(key(data.start),key(data.start,'b'));
 assert.notEqual(key(data.start),key(data.start+'# 存档版本 2\n'));
 assert.notEqual(key('记忆 m={等级:1}'),key('记忆 m={等级:"1"}'));
 assert.equal(V.legacyKey('升级奖励',data.start),require('../bench/v04/views').key('升级奖励',data.start));
});
test('numeric pooling handles repeated literals, strings, changing widths and source columns',()=>{
 const s='函数 试算(x) = (x + 12) * 12\n输出("答案 {试算(12)}")';
 const a=X.compile(s),b=X.compile(s.replace('+ 12','+ 102.5'));
 const c=X.compile(s.replace('+ 12','+ 102.5').replace('* 12','* 2'));
 const d=X.compile(s.replace('+ 12','+ 102.5').replace('* 12','* 2').replace('(12)','(1)'));
 for(const p of [b,c,d])assert.ok(p.incremental);
 assert.deepEqual([a,b,c,d].map(p=>X.run(p).output[0]),['答案 288','答案 1374','答案 229','答案 207']);
 assert.deepEqual(X.run(Function('return '+X.factorySource(d))()).output,['答案 207']);
 const bad='函数 f(x) = 12 + 3 / x\n输出(f(0))';
 X.compile(bad);const next=bad.replace('12','1234.5');
 const p=X.compile(next);assert.ok(p.incremental);
 assert.throws(()=>X.run(p),e=>e.line===1&&e.col===next.indexOf('/')+1);
});
test('structural edits, units and sample checks cannot be skipped by incremental compile',()=>{
 const s='函数 f(x)=x*13\n输出(f(7))';X.compile(s);
 const p=X.compile(s.replace('13','1+3'));assert.equal(p.incremental,false);assert.deepEqual(X.run(p).output,['10']);
 X.compile(s);assert.equal(X.compile(s.replace('13','13米')).incremental,false);
 X.compile(s);assert.throws(()=>X.compile(s.replace('13','13e+')));
 const z=s+'\n样例 f(7)=>91';X.compile(z);assert.throws(()=>X.compile(z.replace('13','14')),/应为/);
});
test('the heart renders identical drawing commands in both modes on a drag, a burst and release',()=>{
 const s=read('examples/星河之心.xing');
 const state=backend=>{
   const ops=[];const v=X.run(s,{backend,draw:{clear(){ops.length=0;},emit:(k,a)=>ops.push([k,...a])}});
   assert.equal(v.backend,backend);return {v,ops};
 };
 const a=state('js'),b=state('interpreter');
 for(const pointer of [{},{x:630,y:200,tap:true,down:true},{x:550,y:323,down:true},{}]){
   for(const g of [a,b])g.v.frame(1/30,pointer);
   assert.deepEqual(a.ops,b.ops);assert.ok(a.ops.length>2000&&a.ops.length<4000);
 }
 assert.ok(a.v.main.get('横移').value>0);assert.ok(a.v.main.get('爆发').value>0);
 a.v.tune({色相:200,心率:100});a.v.frame(0);assert.notDeepEqual(a.ops,b.ops);
 for(let i=0;i<16;i++)a.v.frame(.1);
 assert.equal(a.v.main.get('爆发').value,0);
});

test('a recursive local lambda remains callable, while an outer homonym remains visible',()=>{
 const recursive='函数 外层(){令 f=n=>{如果 n<2 {返回 1};返回 n*f(n-1)};返回 f(5)}\n输出(外层())';
 const outer='函数 f(x)=x*2\n函数 g(){令 f=x=>f(x)+1;返回 f(4)}\n输出(g())';
 assert.deepEqual(X.run(recursive).output,['120']);assert.deepEqual(X.run(outer).output,['9']);
});
