// Shared by the command line and the offline self-test. Collect raw sample pairs
// in alternating order. Program execution and assertions are outside the timer.
'use strict';
function editRace(src,kind,value){
  const [before,after]=kind==='launch'?['\n  速度 = 150','\n  速度 = '+value]:
    kind==='steer'?['秒数 * 13','秒数 * '+value]:['变量 速度 = 150','变量 速度 = '+value];
  if(src.split(before).length!==2)throw Error('赛车源码中的测试位置不唯一');
  return src.replace(before,after);
}
function drive(X,p,turn=true){
  const vm=X.run(p,{seed:17});
  vm.frame(0,{tap:true});
  const speed=vm.main.get('速度').value;
  if(turn)vm.frame(1/60,{down:true,x:150,y:350});
  return {speed,lane:vm.main.get('车道').value};
}
const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)];
async function measureEdits(A,B,src,step=null){
  const engines=[A,B],n=31,warm=10;
  const report={versions:engines.map(x=>x.version),n,warm,unit:'ms',tests:{}};
  for(const kind of ['full','launch','steer']){
    const records=engines.map(X=>({version:X.version,hits:0,verified:0,times:[]}));
    for(const X of engines){
      if(X.compile(src).backend!=='js')throw Error('当前环境不能启用 JavaScript 编译。');
    }
    for(let i=0;i<warm+n;i++){
      const value=i+(kind==='launch'?151:14);
      const input=kind==='full'?src:editRace(src,kind,value);
      const jobs=i%2?[1,0]:[0,1];
      const checked=[];
      for(const ix of jobs){
        const X=engines[ix],r=records[ix];
        const options=kind==='full'?{cache:false}:undefined;
        const t=performance.now(),p=X.compile(input,options),elapsed=performance.now()-t;
        if(p.backend!=='js')throw Error('执行方式变化，停止测速。');
        if(i>=warm){
          r.times.push(elapsed);
          if(p.incremental)r.hits++;
        }
        checked.push([X,p,r]);
      }
      if(kind!=='full')for(const [X,p,r] of checked){
        const {speed,lane}=drive(X,p,kind==='steer');
        if(speed!==(kind==='launch'?value:150)||kind==='steer'&&Math.abs(lane+value/60)>1e-10)
          throw Error(X.version+' 的第 '+(i+1)+' 次改动没有按预期改变赛车。');
        if(i>=warm)r.verified++;
      }
      if(step&&(i%2===0||i===warm+n-1))await step(kind,i+1,n+warm);
    }
    for(const r of records)r.median=median(r.times);
    report.tests[kind]=records;
  }
  return report;
}
if(typeof module==='object'&&module.exports){
  module.exports={editRace,drive,measureEdits};
  if(require.main===module){
    const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
    const A=require('./v04/engine'),B=require('../engine');
    const src=fs.readFileSync(path.join(__dirname,'Aurora.xing'),'utf8');
    measureEdits(A,B,src).then(output=>{
      const meta={node:process.version,platform:process.platform,arch:process.arch,cpu:os.cpus()[0]?.model};
      console.log(JSON.stringify({...meta,...output},null,2));
    }).catch(e=>{console.error(e);process.exitCode=1;});
  }
}
