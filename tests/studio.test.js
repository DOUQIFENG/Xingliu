'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os'),cp=require('node:child_process');
const X=require('../engine'),S=X.studio,examples=require('../studio/examples');
const sample=i=>structuredClone(examples[i]),build=p=>S.session(p.name,[],{repeats:3,limit:20000});
test('guarantees use inclusive integer ranges, isolate predicates and reject unbounded claims',()=>{
 const src='函数 HP(x,y) = 最大(0,x-y)\n保证 HP(0..20,0..25) => 结果 >= 0 且 结果 <= x';
 a.equal(S.diagnose(src).passed,546);a.equal(X.ica.check(src).log[0].count,546);
 const bad=src.replace('最大(0,x-y)','x-y');a.equal(S.diagnose(bad).issues[0].line,2);a.throws(()=>X.run(bad));
 for(const text of [src.replace('0..25','1..0'),src.replace('0..25','0..5000'),src.replace('结果 >= 0','输出(结果)'),src.replaceAll('结果','x'),src.replace('0..20','1.5..3')])a.equal(S.diagnose(text).ok,false);
});
test('static checks use source maps and do not execute arbitrary initializers',()=>{
 const p=S.project({files:[{name:'a.xing',src:'函数 动(数) = 数*2\n输出(3)'},{name:'b.xing',src:'令 数组=[1,2]\n输出(数组[3])\n输出(动(3,4))\n输出(14/0)\n输出(未知)'}]});
 const t=build(p).look(p);a.ok(t.issues.length>=4);a.equal(t.issues[0].file,'b.xing');a.equal(t.issues[0].line,2);
 a.equal(S.diagnose('输出(12 + 5)').ok,true);
});
test('a real counterexample, a three-surface replay and immutable versions are separate',()=>{
 const p=sample(0),s=build(p),r=s.study(p);a.equal(s.fields().past,null);a.equal(s.fields().reality.length,3);
 a.equal(r.decision.id,'F2');a.equal(r.plan.openAlternative.state,'PENDING_REALITY');
 const b=r.plan.branches[1];a.equal(b.passed,550);a.equal(b.proof.scenarios,6);a.equal(r.order[0],'F2');a.ok(b.neural);
 a.match(r.plan.branches[0].counterexample,/0, 1/);a.throws(()=>s.commit(p,'F1'));b.candidate.files[0].src='输出(0)';
 const z=s.commit(p,'F2');a.match(z.project.files[0].src,/最大/);a.equal(z.proof.outcome.at(-1).state['护甲'],0);
 const log=s.history();log[1].snapshot.files=[];a.equal(s.history()[1].snapshot.files.length,3);
 a.throws(()=>s.commit(p,'F2'));a.equal(s.fields().past,z.id);a.equal(s.fields().future,null);
 const r2=s.study(p);a.ok(r2.observed.changes.affected.includes('@游戏'));a.ok(r2.observed.changes.affected.includes('@网页'));a.ok(r2.observed.changes.affected.includes('@软件'));
 a.ok(r2.observed.changes.affected.some(n=>n.includes('游戏碰撞')));a.equal(s.history()[2].type,'RELOCKED');
 a.ok(r2.plan.branches[0].memory.length);a.ok(r2.actor.weights.some(q=>q!==0));
 const again=S.session(p.name,s.history());a.equal(again.restore(p,z.id).id,5);a.equal(again.history().at(-1).type,'REVISED');a.throws(()=>S.session('分离',s.history()));
});
test('changed drafts, old results and weakened tests cannot silently commit',()=>{
 const p=sample(0),s=build(p);s.study(p);const o=structuredClone(p);o.trials.pop();a.throws(()=>s.commit(o,'F2'),/已变化/);
 const v=s.commit(p,'F2');v.project.trials.pop();
 const r=s.study(v.project);a.equal(r.plan.branches[0].removed.length,1);
 a.throws(()=>s.commit(v.project,'F1'),/原因/);s.commit(v.project,'F1','新版去掉一个场景');a.equal(s.history().at(-1).proof.removed.length,1);
});
test('unmeasured, ambiguous and unasserted alternatives stay uncommitted',()=>{
 const p=sample(3),s=build(p),r=s.study(p);a.equal(r.decision.op,'QUESTION');a.deepEqual(r.plan.question.args,[10,30]);a.ok(r.plan.question.gain>0);a.throws(()=>s.commit(p,'F1'));
 p.files[1].src+='\n样例 结余(10, 30) => 0';const known=s.study(p);a.equal(known.decision.op,'ANSWER');
 const v=s.commit(p,known.decision.id);a.equal(v.proof.changes.length,2);a.equal(v.proof.outcome[0].output[0],'40');
 const u=sample(0),t=S.session(u.name,[],{maxExperiments:1}),k=t.study(u);a.equal(k.decision.op,'WAIT');a.throws(()=>t.commit(u,'F2'));
 const x=S.project('输出(1)'),y=build(x);a.equal(y.study(x).decision.op,'WAIT');a.throws(()=>y.commit(x,'F1'));
});
test('rearranged loops compare all traces before being eligible',()=>{
 const p=sample(1),s=build(p),r=s.study(p);a.deepEqual(r.plan.branches.map(b=>b.intermediate),[2016,0,0]);a.equal(r.decision.id,'F2');
 for(const b of r.plan.branches){a.equal(b.methods,2);a.equal(b.times.length,3);a.equal(b.summary[0].output[0],'250500');}
 a.equal(s.study(p,'memory').decision.op,'WAIT');
 const src=p.files[0].src.replace('x * 2','x * 随机()');a.ok(S.imagine(src).branches.length<=1);
});
test('tuning measures motion across 60 frames, never assumes a parameter is correct',()=>{
 const p=sample(2),s=build(p),r=s.study(p);a.equal(r.plan.branches.filter(b=>b.ok).length,1);
 const out=s.commit(p,r.decision.id);a.match(out.project.files[0].src,/航速 = 100/);
 a.ok(Math.abs(out.proof.outcome.at(-1).values['位置']-100)<1e-6);
 const q=sample(2);q.trials[0].expect.values['位置']={min:240,max:260};a.equal(build(q).study(q).decision.op,'WAIT');
});
test('repeating descriptions cannot promote a single author to independent sources',()=>{
 const p=S.project('函数 x(n)=n*2\n样例 x(2) => 4\n样例 x(2) => 4');
 const b=build(p).study(p).plan.branches[0];a.equal(b.proof.distinctSpecifications,1);a.equal(b.proof.sourceFamilies,1);
});
test('CLI snapshots can be resumed and refuse overwriting an existing target',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'xl-6-'));
 try{
 const out=path.join(dir,'output.json'),journal=path.join(dir,'log.jsonl'),root=path.resolve(__dirname,'..');
 const run=(...args)=>cp.spawnSync(process.execPath,['xing.js',...args,'--quick','--history',journal],{encoding:'utf8',cwd:root});
 const r=run('optimize','teams/集市结算','--out',out);a.equal(r.status,0,r.stderr);a.equal(JSON.parse(r.stdout).decision.id,'F2');
 const orig=fs.readFileSync(out,'utf8');a.notEqual(run('optimize',out,'--out',out).status,0);a.equal(fs.readFileSync(out,'utf8'),orig);
 a.equal(run('study',out).status,0);const events=fs.readFileSync(journal,'utf8').trim().split('\n').map(t=>JSON.parse(t));
 a.equal(events[1].type,'COMMITTED');a.equal(events.at(-1).parent,events.length-1);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
test('quantized export reproduces the neural scheduler on the held out programs',()=>{
 const tasks=JSON.parse(cp.execFileSync(process.execPath,[path.resolve(__dirname,'../research/tasks.js')],{encoding:'utf8'}));
 let correct=0;
 for(const group of tasks.filter(t=>t.split==='test')){
    const votes=group.data.map(t=>S.policyPredict(t.x));correct+=group.data[votes.indexOf(Math.max(...votes))].y;
 }
 a.equal(correct,require('../research/compact.json').holdout.top1);
});
