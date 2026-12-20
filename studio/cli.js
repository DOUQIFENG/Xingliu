'use strict';
const fs=require('node:fs'),path=require('node:path'),S=require('../engine').studio;
const {execFileSync}=require('node:child_process');
const read=file=>fs.readFileSync(file,'utf8').replace(/^\uFEFF/,'');
function source(file){
 if(fs.statSync(file).isDirectory()){
   const config=path.join(file,'project.json');
   const p=fs.existsSync(config)?JSON.parse(read(config)):{name:path.basename(path.resolve(file))};
   const order=p.files||fs.readdirSync(file).filter(f=>f.endsWith('.xing')).sort();
   p.files=order.map(name=>{
     if(typeof name!=='string'||path.basename(name)!==name||!name.endsWith('.xing'))throw Error('项目清单中只能填写同目录的 .xing 文件名。');
     return {name,src:read(path.join(file,name))};
   });
   return S.project(p);
 }
 return S.project(file.endsWith('.json')?JSON.parse(read(file)):{name:path.basename(file),files:[{name:path.basename(file),src:read(file)}]});
}
function profile(data){
 const memory=[];
 for(let i=0;i<3;i++)memory.push(JSON.parse(execFileSync(process.execPath,['--expose-gc',path.join(__dirname,'worker.cjs')],{input:JSON.stringify(data),encoding:'utf8',timeout:20000})));
 const peakBytes=memory.map(r=>r.peakBytes).sort((a,b)=>a-b)[1];
 return {peakBytes,memory};
}
function run(argv){
 const [cmd,file,...rest]=argv;
 if(!file)throw Error('请提供项目目录、项目 JSON 或星流源文件。');
 const option=k=>{const i=rest.indexOf(k);if(i<0)return null;if(!rest[i+1]||rest[i+1].startsWith('--'))throw Error(k+' 缺少值。');return rest[i+1];};
 const dest=option('--out'),log=option('--history'),goal=option('--goal')||'space';
 const write=(p,text)=>fs.writeFileSync(p,text,{flag:'wx'});
 let state,prior='',lastCount=0;
 function examine(){
   const p=source(file),input=JSON.stringify(p);
   if(prior===input)return;
   if(cmd==='export-test'){
     if(!dest)throw Error('请指定 .py、.mjs 或 .json 输出文件。');
     const report=S.session(p.name).study(p);
     if(!report.plan.branches.some(b=>b.mode==='baseline'&&b.ok)||report.plan.question||report.plan.exhausted)
       throw Error('请先解决行为分歧并复验当前实现。');
     const name=option('--name'),spec=S.snapshots(p).find(t=>t.name===name);
     if(!spec)throw Error('请用 --name 选择包含目标、保证或样例的函数。');
     const fmt={'.py':'py','.mjs':'js','.json':'json'}[path.extname(dest)];
     write(dest,S.portable(spec,fmt));console.log(spec.rows.length+' 条用例已导出。');return;
   }
   if(cmd==='join'){if(!dest)throw Error('请用 --out 指定新的 .xing 文件。');S.test(p);write(dest,S.link(p).src);return;}
   if(!state){
     const events=log&&fs.existsSync(log)?read(log).split('\n').filter(Boolean).map(line=>JSON.parse(line)):[];
     state=S.session(p.name,events,{profile:rest.includes('--quick')?null:profile,limit:60000,repeats:11});lastCount=events.length;
   }
   if(cmd==='lint'){
     const r=state.look(p);console.log(JSON.stringify(r,null,2));if(!r.ok)process.exitCode=1;return;
   }
   const r=state.study(p,goal);prior=input;
   const result={project:p.name,goal,goals:r.observed.goals,fps:r.observed.fps,ok:r.observed.ok,issues:r.observed.issues,changes:r.observed.changes,
     decision:r.decision,unknown:true,question:r.plan.question,audit:r.plan.audit,exhausted:r.plan.exhausted,elapsed:r.elapsed,
     branches:r.plan.branches.map(({candidate,...info})=>info)};
   if(cmd==='optimize'&&dest){
     if(!r.decision.id)throw Error('没有可采用的唯一建议，未创建文件。');
     if(!dest.endsWith('.json'))throw Error('新版本请使用 .json 文件。');
     if(JSON.stringify(source(file))!==input)throw Error('文件刚刚变化，已拒绝使用旧结果。');
     const saved=state.commit(p,r.decision.id,option("--reason"));
     write(dest,JSON.stringify(saved.project,null,2)+'\n');result.output=dest;
   }
   if(log){
     const events=state.history();
     if(fs.existsSync(log)&&read(log).split('\n').filter(Boolean).length!==lastCount)throw Error('历史文件已改变，请重新载入。');
     if(events.length>lastCount)fs.appendFileSync(log,events.slice(lastCount).map(e=>JSON.stringify(e)).join('\n')+'\n');
     lastCount=events.length;
   }
   console.log(JSON.stringify(result,null,cmd==='watch'?0:2));
 }
 examine();
 if(cmd==='watch')return setInterval(()=>{try{examine();}catch(e){console.error(e.message);}},600);
}
module.exports={run,profile,source};
