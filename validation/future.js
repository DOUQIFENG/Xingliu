'use strict';
// Timings are local measurements, separate from reproducible language checks.
const X=require('../engine'), assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const root=path.join(__dirname,'..');
const code=fs.readFileSync(path.join(root,'teams','星港突围','战术.xing'),'utf8');
const bench=(work,n)=>{
  for(let i=0;i<60;i++)work(i);
  const samples=[];
  for(let j=0;j<7;j++){
    const begin=performance.now();
    for(let k=0;k<n;k++)work(k);
    samples.push((performance.now()-begin)*1000/n);
  }
  return +samples.sort((a,b)=>a-b)[3].toFixed(3);
};
const program=X.compile(code,{force:true});assert.equal(program.backend,'js');
const game=X.run(program,{seed:17}),life=game.main.vars.get('生命'),damage=game.main.vars.get('伤害');
const play=game.main.vars.get('舰长决策').value;
const freshCompile=bench(()=>X.compile(code,{cache:false}),240);
const hotCompile=bench(()=>X.compile(code),2400);
const inProcess=bench(i=>{
  life.value=1+i%12;damage.value=0;game.resetBudget();
  game.call(play,[],{});
},2400);
const results=spawnSync('python3',['-B','bridge/verify.py','--bench'],{cwd:root,encoding:'utf8',timeout:60000});
assert.equal(results.status,0,results.stderr);
const data=JSON.parse(results.stdout);
const python=spawnSync('python3',['--version'],{encoding:'utf8'}).stdout.trim();
const report={runtime:{node:process.version,python,architecture:process.arch},...data,
  node_microseconds:{compile_without_cache:freshCompile,compile_identical_source:hotCompile,warm_decision:inProcess}};
console.log(JSON.stringify(report,null,2));
