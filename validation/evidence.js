// Small executable audit. The oracle for each domain is separate from the inference
// engine. No evaluation row becomes input to the grammar or to the probe chooser.
'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const X=require('../engine'),A=X.ica;
const read=f=>fs.readFileSync(path.join(__dirname,'../drafts/'+f+'.xing'),'utf8');
const start=read('生命判定'),session=A.session();
const first=session.plan(start),{name,question}=first;
const alternatives=[];
for(const choice of question.choices){
  const revised=A.addCase(start,name,question.args,choice.value),plan=session.plan(revised);
  assert.equal(plan.state,'ready');
  const code=session.apply(revised),vm=X.run(code);
  vm.dispatch(0);
  assert.equal(vm.snapshot().血量,choice.value);
  alternatives.push({input:question.args,result:choice.value,expression:plan.patch.expr,verified:plan.patch.log.length});
}
const none=session.plan(A.addCase(start,name,question.args,7));assert.equal(none.state,'unknown');
const shots=[
 {file:'生命判定',src:A.addCase(start,name,question.args,0),fn:name,range:[101,151],oracle:(hp,attack)=>Math.max(0,hp-attack)},
 {file:'票价结算',src:read('票价结算'),fn:'实付',range:[26,11,16],oracle:(cost,count,off)=>Math.max(0,cost*count-off)},
 {file:'装箱纠错',src:read('装箱纠错'),fn:'箱数',range:[121,25],oracle:(items,cap)=>Math.ceil(items/cap),offsets:[0,1]}
];
function validate({file,src,fn,range,offsets=[],oracle}){
  const local=A.session(),plan=local.plan(src);
  assert.equal(plan.state,'ready');
  const program=local.apply(src),vm=X.run(program);
  const seen=new Set(plan.rows.filter(r=>r.name===fn).map(r=>JSON.stringify(r.args)));
  let matched=0,excluded=0;
  const evaluate=args=>{
    if(args.length<range.length){
      const i=args.length;
      for(let j=0;j<range[i];j++)evaluate([...args,(offsets[i]||0)+j]);
    }else if(seen.has(JSON.stringify(args)))excluded++;
    else{
      vm.resetBudget();
      const actual=vm.call(vm.main.get(fn).value,args,{});
      assert.equal(actual,oracle(...args),file+' '+args);
      matched++;
    }
  };
  evaluate([]);
  return {file,fn,expression:plan.patch.expr,domain:range.map((n,i)=>[offsets[i]||0,(offsets[i]||0)+n-1]),excluded,matched,previousFailures:plan.previous.length,affected:plan.affected};
}
const checked=shots.map(validate);
console.log(JSON.stringify({version:X.version,engine:process.version,firstPass:{tried:first.tested,match:first.passed.map(c=>c.expr),bestQuestion:question.args},alternatives,unexplainedAnswer7:none.state,checked,total:checked.reduce((t,r)=>t+r.matched,0)},null,2));
