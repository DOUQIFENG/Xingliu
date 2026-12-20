'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const X=require('../engine'),A=X.ica;
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const {execFileSync,spawnSync}=require('node:child_process');
const read=f=>fs.readFileSync(path.join(__dirname,'../drafts',f+'.xing'),'utf8');
const hp=read('生命判定'),invoice=read('票价结算'),boxes=read('装箱纠错');
test('example declaration is part of the parser and is checked before execution',()=>{
 const src='fn f(x)=x+1\nexpect f(-2) => -1\nexpect f(0) => 1\nprint(f(9))';
 assert.equal(X.parse(src).cases.length,2);
 assert.equal(X.run(src).backend,'js');assert.deepEqual(X.run(src).output,['10']);
 const err=src.replace('x+1','x+2');
 for(const fn of [()=>X.compile(err),()=>X.run(err,{backend:'interpreter'}),()=>X.run(X.parse(err))])assert.throws(fn,e=>e.kind==='样例验证'&&e.line===2);
 assert.throws(()=>X.compile('函数 未完成(x)=待补'),/尚未补全/);
});
test('inference question partitions three distinct predictions, supports unknown and requires fresh review',()=>{
 const s=A.session(),r=s.plan(hp);
 assert.equal(r.state,'ambiguous');assert.equal(r.passed.length,3);
 assert.deepEqual(r.question.args,[10,30]);assert.deepEqual(r.question.choices.map(k=>k.value),[-20,0,20]);
 assert.throws(()=>s.apply(hp),/推演/);
 for(const expected of [0,20,-20,7,0]){
   const next=A.addCase(hp,r.name,[10,30],expected),v=s.plan(next);
   if(expected===7){assert.equal(v.state,'unknown');assert.throws(()=>s.apply(next));continue;}
   assert.equal(v.state,'ready');assert.ok(v.reused>0);
   assert.throws(()=>s.apply(next+' '),/变化/);
   const out=s.apply(next);assert.ok(!out.includes('待补'));
   const game=X.run(out);game.dispatch(0);assert.equal(game.snapshot().血量,expected);
   assert.throws(()=>s.apply(next));
 }
});
test('proposal is recomputed after report tampering and cannot overwrite comments or other code',()=>{
 const src='函数 q(a,b) = 待补  # comment\n样例 q(5,2)=>3\n样例 q(0,8)=>-8\n输出(q(10,8))';
 const s=A.session(),r=s.plan(src);assert.equal(r.state,'ready');
 r.patch.text='输出(999)';r.patch.expr='999';
 const out=s.apply(src);assert.equal(out,src.replace('待补','a - b'));assert.deepEqual(X.run(out).output,['2']);
});
test('duplicate evidence does not increase support and conflicting examples are reported at their true line',()=>{
 const one='函数 f(x)=待补\n样例 f(1)=>3';
 const d=A.plan(one+'\n样例 f(1)=>3');
 assert.equal(d.state,'insufficient');assert.equal(d.ignored,1);
 assert.throws(()=>A.plan(one+'\n样例 f(1)=>99'),e=>e.line===3&&/矛盾/.test(e.message));
 assert.throws(()=>A.addCase(one,'f',[1],3),/重复/);
 assert.throws(()=>A.addCase(one,'f',[NaN],0),/有效数字/);
 assert.throws(()=>A.addCase(one,'f',[1,2],0),/数量/);
});
test('the editor checks pure dependencies but does not run unrelated actions, output or initialization',()=>{
 const src='输出(1/0)\n动作 顾客(){输出("不应该执行")}\n'+invoice;
 const p=A.plan(src);assert.equal(p.state,'ready');
 assert.deepEqual(p.affected,['实付','两场总价']);assert.equal(p.patch.log.length,6);
 assert.equal(A.check(p.patch.text).ok,true);
 assert.throws(()=>X.run(p.patch.text),/除数/);
});
test('unsafe/non-numeric example dependencies are never executed',()=>{
 for(const body of ['随机()','输出(x)','f(x)','读取数据()','时间','[x]','x |> 取整()','"x"']){
   assert.throws(()=>A.check('函数 f(x)='+body+'\n样例 f(3)=>3'),/样例|表达式/);
 }
 assert.throws(()=>X.parse('函数 f(x){样例 f(1)=>2}'),/最外层/);
 assert.throws(()=>X.parse('样例 f(1,2,3,4)=>2'),/1 至 3/);
 assert.throws(()=>X.parse('样例 f(1)=>随机()'),/数字/);
});
test('rejected candidates from callers are re-evaluated after a dependent requirement changes',()=>{
 const s=A.session(),r=s.plan(invoice);
 assert.equal(r.state,'ready');
 const bad=invoice.replace('两场总价(1) => 30','两场总价(1) => 31');
 const blocked=s.plan(bad);assert.equal(blocked.state,'unknown');
 assert.ok(blocked.rejected.some(x=>x.why.name==='两场总价'));
 assert.throws(()=>s.apply(invoice));
 assert.equal(s.plan(invoice).state,'ready');
 assert.equal(A.check(s.apply(invoice)).ok,true);
});
test('existing repair shows downstream errors and rechecks all consumers',()=>{
 const r=A.plan(boxes);assert.equal(r.patch.expr,'向上(件数 / 容量)');
 assert.equal(r.previous.length,3);assert.deepEqual(r.affected,['箱数','运费']);
 assert.equal(A.plan(r.patch.text).state,'satisfied');
 assert.equal(X.run(r.patch.text).backend,'js');
 assert.deepEqual(X.run(r.patch.text).output,['每箱可以放 12 件。','25 件需要 3 箱，运费 18 元。']);
});
test('a modified sample cannot bypass verification through the numeric edit cache',()=>{
 const src='变量 t = 31\n函数 f(x)=x+1\n样例 f(5)=>6\n输出(t)';
 const base=X.compile(src);assert.equal(base.backend,'js');assert.equal(X.compile(src),base);
 assert.throws(()=>X.compile(src.replace('=>6','=>7')),/应为/);
 assert.equal(!!X.compile(src.replace('31','32')).incremental,false);
});
test('unseen symbols and different domains share one synthesis engine',()=>{
 const p=A.plan('函数 薪点(参与次数)=待补\n样例 薪点(1)=>15\n样例 薪点(5)=>43\n样例 薪点(10)=>78');
 assert.equal(p.state,'ready');assert.equal(p.patch.expr,'参与次数 * 7 + 8');
 const q=A.plan('fn estimate(dist, speed) = 待补\nexpect estimate(13,2)=>6.5\nexpect estimate(10,4)=>2.5');
 assert.equal(q.patch.expr,'dist / speed');
});
test('CLI does not write unresolved projects, validates a new output, and refuses to overwrite it',()=>{
 const root=path.join(__dirname,'..'),temp=fs.mkdtempSync(path.join(os.tmpdir(),'xl04-'));
 const dest=path.join(temp,'corrected.xing');
 const run=(...args)=>spawnSync(process.execPath,['xing.js',...args],{cwd:root,encoding:'utf8'});
 try{
  assert.equal(run('infer','drafts/生命判定.xing',dest).status,1);assert.equal(fs.existsSync(dest),false);
  assert.equal(run('infer','drafts/装箱纠错.xing',dest).status,0);
  assert.equal(run('infer','drafts/装箱纠错.xing',dest).status,1);
  assert.equal(run('test','drafts/装箱纠错.xing').status,1);
  assert.match(run('test',dest).stdout,/通过 6 \/ 6/);
  const moduleFile=path.join(temp,'out.cjs');
  assert.equal(run('compile',dest,moduleFile).status,0);
  assert.match(execFileSync(process.execPath,['--disallow-code-generation-from-strings',moduleFile],{encoding:'utf8'}),/18 元/);
 }finally{fs.rmSync(temp,{recursive:true,force:true});}
});
test('the three selected formulas satisfy the published disjoint validation grid',()=>{
 const report=JSON.parse(execFileSync(process.execPath,[path.join(__dirname,'../validation/evidence.js')],{encoding:'utf8'}));
 assert.equal(report.total,22842);assert.equal(report.unexplainedAnswer7,'unknown');
});
