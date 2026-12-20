'use strict';
const fs=require('node:fs'),path=require('node:path'),X=require('../engine');
const {execFileSync}=require('node:child_process');
const folder=path.resolve(__dirname,'..'),dist=path.join(folder,'dist');
fs.mkdirSync(dist,{recursive:true});
for(const [name,label] of [['生命判定','生命补全'],['票价结算','票价补全'],['装箱纠错','装箱修正'],['奖励封顶','奖励补全']]){
  let code=fs.readFileSync(path.join(folder,'drafts',name+'.xing'),'utf8');
  const session=X.ica.session(),r=session.plan(code);
  if(name==='生命判定'){
    // The demo explicitly specifies a zero lower bound. The interactive editor never defaults to it.
    code=X.ica.addCase(code,r.name,r.question.args,0);
    session.plan(code);
  }
  const result=session.apply(code),file=path.join(dist,label+'.xing');
  fs.writeFileSync(file,result);
  if(!X.ica.check(result).ok)throw Error('样例失败 '+name);
  console.log(name,' → ',label+'.xing');
}
