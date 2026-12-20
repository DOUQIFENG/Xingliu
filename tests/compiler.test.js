'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {join}=require('node:path'),fs=require('node:fs'),os=require('node:os');
const {execFileSync}=require('node:child_process');
const New=require('../engine'), Old=require('../bench/old/engine');
const src=fs.readFileSync(join(__dirname,'../bench/Aurora.xing'),'utf8');
const tuned=fs.readFileSync(join(__dirname,'../examples/极光山口.xing'),'utf8');
function observe(X,src){
  let ops=[],tone=[];
  const vm=X.run(src,{draw:{clear:()=>{ops=[];tone=[];},emit:(kind,args)=>ops.push([kind,...args])},tone:(...args)=>tone.push(args)});
  return {vm, tick(dt,keys){
    vm.frame(dt,keys);
    return {commands:JSON.stringify(ops),sounds:JSON.stringify(tone),state:[...vm.main.vars].filter(([,v])=>v.mutable).map(([k,v])=>[k,v.value])};
  }};
}
test('unchanged game: every command, sound and variable agrees for a 372-frame replay',()=>{
 const a=observe(Old,src), b=observe(New,src);
 assert.equal(b.vm.backend,'js');
 const changes=new Map([[1,-1],[79,0],[125,1],[164,0],[203,-1],[238,1],[274,0],[306,1],[337,0]]);
 let lane=0,commands=0;
 for(let i=0;i<372;i++){
    if(changes.has(i))lane=changes.get(i);
    const p={x:360+184*lane,y:350,tap:i===0,down:true};
    const before=a.tick(1/30,p),after=b.tick(1/30,p);
    assert.equal(after.commands,before.commands,'all drawing commands at frame '+i);
    assert.equal(after.sounds,before.sounds);assert.deepEqual(after.state,before.state);commands+=a.vm.shapes;
 }
 assert.equal(b.vm.main.get('电芯').value,9);assert.equal(Math.floor(b.vm.main.get('里程').value),657);
 console.log('Frame inputs 372, matched commands',commands);
});
test('branch from same state, reproduce hit or collect without changing parent',()=>{
 const v=New.run(tuned,{seed:17});v.frame(0,{tap:true});
 for(let i=0;i<66;i++)v.frame(1/30);
 const before=v.checkpoint(),a=v.fork({转向响应:2}),b=v.fork({转向响应:13});
 for(let i=0;i<14;i++)for(const g of [a,b])g.frame(1/30,{down:true,x:150});
 assert.equal(a.main.get('护甲').value,2);assert.equal(b.main.get('护甲').value,3);
 assert.equal(a.main.get('电芯').value,0);assert.equal(b.main.get('电芯').value,1);
 assert.deepEqual(before,v.checkpoint());
});
test('tuning values is atomic, bounded, preserves play state, no dynamic compilation',()=>{
 const g=New.run(tuned);g.frame(.01,{tap:true});g.frame(.016);const x=g.main.get('里程').value,p=g.program;
 assert.throws(()=>g.tune({转向响应:16,加速增量:101}),/范围/);assert.equal(g.main.get('转向响应').value,13);
 g.tune({转向响应:5});assert.equal(g.main.get('转向响应').value,5);assert.equal(g.main.get('里程').value,x);assert.equal(p,g.program);
});
test('rewind replays exact frame and random state; no duplicate sounds',()=>{
 const s='变量 n=0\n变量 x=0\n游戏 "test"{ n+=1;x=随机();如果 点击 {发声(200,0.1)};圆(x,100,2,"#fff") }';
 let sound=0;const v=New.run(s,{history:240,seed:7123,tone:()=>sound++});let saved,final;
 for(let i=1;i<=150;i++){v.frame(1/30,{tap:i===60});if(i===60)saved=v.checkpoint();}
 final=v.checkpoint();assert.ok(Math.abs(v.rewind(3)-3)<1e-8);
 assert.deepEqual(v.checkpoint(),saved);assert.equal(sound,1);
 for(let i=0;i<90;i++)v.frame(1/30);
 assert.deepEqual(v.checkpoint(),final);
});
test('same-source cache and one edit preserve updated location and output',()=>{
 const a=New.compile(src);
 assert.equal(New.compile(src),a);
 const b=New.compile(src.replace('速度 = 150','速度 = 151'));
 assert.notEqual(a,b);assert.equal(New.run(b).main.get('速度').value,151);
 assert.throws(()=>New.compile(src.replace('速度 = 150','速度 = )')),e=>e.line===7);
});
test('the optimized path retains descending ranges, bounds, recursion and closure capture',()=>{
 const s='变量 a=[]\n遍历 i 在 4..1 {a=追加(a,x=>i+x)}\n输出(a[0](1),a[-1](0))';
 assert.equal(New.run(s).backend,'js');assert.deepEqual(New.run(s).output,['5 1']);
 assert.throws(()=>New.run('当 真 { }',{budget:60}),/运算上限/);
 assert.throws(()=>New.run('遍历 i 在 1..20000 {}'),/列表/);
 assert.throws(()=>New.run('输出(0/0)'),/除数/);
 assert.throws(()=>New.run('函数 f()=f()\nf()'),/100/);
 assert.throws(()=>New.run('输出(1秒+1米)'),/单位/);
});
test('generated text stays data and a standalone module starts with code generation disabled',()=>{
 const s='输出("a</script><script>oops")';
 assert.ok(!New.factorySource(New.compile(s)).includes('</script>'));
 const tmp=fs.mkdtempSync(join(os.tmpdir(),'xingliu-03-'));
 try{
  const src=join(tmp,'input.xing'),bin=join(tmp,'output.cjs');
  fs.writeFileSync(src,s);
  execFileSync(process.execPath,[join(__dirname,'..','xing.js'),'compile',src,bin]);
  assert.equal(execFileSync(process.execPath,['--disallow-code-generation-from-strings',bin],{encoding:'utf8'}).trim(),'a</script><script>oops');
 }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('transaction and multi-entry examples stay on interpreter',()=>{
 for(const s of ['记忆 x=0\n动作 增(){x+=1}\n增()','软件 "x" {标题("hi")}','输出([1,2] |> 求和())'])assert.equal(New.run(s).backend,'interpreter');
});
test('numeric edit reuses a factory, changes no prior output, exports correctly and falls back for structural edits',()=>{
 const a='变量 甲 = 18\n变量 乙 = 7\n输出(甲+乙)';
 const p=New.compile(a);
 const b=New.compile(a.replace('18','123.45'));
 assert.ok(b.incremental);assert.deepEqual(New.run(p).output,['25']);
 assert.deepEqual(New.run(b).output,['130.45']);
 const c=New.compile(a.replace('18','123.45').replace('7','19'));
 assert.ok(c.incremental);assert.deepEqual(New.run(c).output,['142.45']);
 const exported=Function('return '+New.factorySource(c))();
 assert.deepEqual(New.run(exported).output,['142.45']);
 const d=New.compile(a.replace('18','123.45').replace('7','12 + 7'));
 assert.equal(d.incremental,false);assert.deepEqual(New.run(d).output,['142.45']);
 assert.throws(()=>New.compile(a.replace('18','12a')));
});
test('fork preserves identity of immutable data and avoids sharing mutable closures',()=>{
 const v=New.run('令 base=[1,2]\n变量 x=base\n每帧 { 输出(x==base) }');
 const child=v.fork();child.frame();assert.deepEqual(child.output,['真']);
 const g=New.run('函数 make(){变量 n=0;返回 ()=>{n+=1;返回 n}}\n令 count=make()\n每帧{输出(count())}');
 assert.equal(g.rewindable,false);g.frame();assert.deepEqual(g.output,['1']);g.frame();assert.deepEqual(g.output,['2']);
});
