'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),cp=require('node:child_process');
const S=require('../engine').studio,all=require('../studio/scenarios');
const work=path.join(__dirname,'../interop');
fs.mkdirSync(work,{recursive:true});
const src=structuredClone(all[0]),s=S.session(src.name);
const initial=s.study(src),f=initial.plan.audit.finding;
assert.equal(initial.decision.op,'QUESTION');
const first=s.answer(src,1),candidate=s.study(first.project),saved=s.commit(first.project,candidate.decision.id),spec=S.snapshots(saved.project)[0];
fs.writeFileSync(path.join(work,'check_xingliu.py'),S.portable(spec,'py'));
fs.writeFileSync(path.join(work,'check_xingliu.mjs'),S.portable(spec,'js'));
fs.writeFileSync(path.join(work,'battle.py'),'def damage(life, hit):\n    return max(0, life-hit)\n\ndef odd_bonus(life, hit):\n    return max(0, life-hit-hit%2)\n');
fs.writeFileSync(path.join(work,'battle.mjs'),'export const damage = (life, hit) => Math.max(0, life - hit);\nexport const odd_bonus = (life, hit) => Math.max(0, life - hit - hit % 2);\n');
const report={given:{passed:initial.observed.passed,declared:initial.observed.total,scenarios:initial.plan.branches[0].proof.scenarios},
 audit:{function:f.name,checked:f.total,different:f.disagreements,question:f.question.args,answers:f.question.choices.map(e=>e.value)},
 authorAnswer:first.sample,acceptedRule:saved.proof.changes[0].after,after:saved.proof.declaredInputs,uniqueCases:spec.rows.length,external:[]};
for(const [lang,command,args] of [['python','python3',['check_xingliu.py','battle']],['js',process.execPath,['check_xingliu.mjs','./battle.mjs']]]){
 for(const func of ['damage','odd_bonus']){
   const o=cp.spawnSync(command,[...args,func],{cwd:work,encoding:'utf8',env:{...process.env,PYTHONDONTWRITEBYTECODE:'1'}});
   const bad=func==='odd_bonus';
   assert.equal(o.status,bad?1:0);
   if(bad)assert.match(o.stderr,/100\/548 mismatches/);else assert.match(o.stdout,/PASS 548/);
   report.external.push({lang,func,mismatches:bad?Number(o.stderr.match(/(\d+)\/548 mismatches/)[1]):0,total:548});
 }
}
const r=S.session(all[1].name).study(all[1]);
report.goals=r.observed.goals.map(({name,count,method,title,plans})=>({name,count,method,title,plans:plans.map(({title,method,bytes,passed,feasible})=>({title,method,bytes,passed,feasible}))}));
fs.writeFileSync(path.join(__dirname,'upgrade-results.json'),JSON.stringify(report,null,2)+'\n');
console.log(report.external);
