'use strict';
const X=require('../engine'),assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
const fs=require('node:fs'),path=require('node:path');
const src=fs.readFileSync(path.join(__dirname,'upgrade.xing'),'utf8');
function run(steps){
  const vm=X.run(src),result=[];
  for(const name of steps){
    vm.resetBudget();
    let reason='',v=null;
    try{v=vm.call(vm.main.get(name).value,[],{});}
    catch(e){if(e.kind!=='违反约束')throw e;reason=e.message;}
    if(name==='试装'){
      const f=v.fields;
      v=[f.get('可执行'),f.get('原因'),f.get('变更').map(item=>['字段','原值','新值'].map(k=>item.fields.get(k)))];
    }
    const s=vm.snapshot();
    result.push([name,[s.金币,s.等级],name==='试装'?v:null,reason,!!vm.undoStack.length,!!vm.redoStack.length]);
  }
  return result;
}
function check(){
  const demo=['试装','升级','升级','撤销','重做'];
  const names=['试装','升级','撤销','重做'],all=[];
  function seq(prefix){
    if(prefix.length===5)all.push(prefix);
    else for(const name of names)seq(prefix.concat(name));
  }
  seq([]);
  const py=JSON.parse(execFileSync('python3',['-B',path.join(__dirname,'replay.py')],{input:JSON.stringify(all),encoding:'utf8',maxBuffer:8e6}));
  for(let i=0;i<all.length;i++)assert.deepEqual(run(all[i]),py[i],all[i].join(' '));
  const pick=all.findIndex(a=>a.join()===demo.join());
  return {n:all.length,steps:all.length*5,trace:py[pick]};
}
module.exports=check;
if(require.main===module)console.log(JSON.stringify(check(),null,2));
