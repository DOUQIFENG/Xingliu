// Reproducible microbenchmarks on the unchanged 0.2 race. No screenshots, GUI or canvas in timings.
'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
const {performance}=require('node:perf_hooks');
const assert=require('node:assert/strict');
const game=path.join(__dirname,'Aurora.xing'),src=fs.readFileSync(game,'utf8');
const oldpath=path.join(__dirname,'old/engine'),newpath=path.join(__dirname,'../engine');
if(process.argv[2]==='child'){
  const t=performance.now();
  const what=process.argv[3];
  const v=what==='aot'?require(process.argv[4])():require(what==='old'?oldpath:newpath).run(src);
  v.frame(0,{tap:true});
  console.log(performance.now()-t);process.exit(0);
}
const O=require(oldpath),N=require(newpath),raw={};
const median=xs=>xs.slice().sort((a,b)=>a-b)[Math.floor(xs.length/2)];
function timed(name,job,number=31,warm=9){
  const xs=[];
  for(let i=-warm;i<number;i++){
    const a=performance.now();job(i);const b=performance.now();
    if(i>=0)xs.push(b-a);
  }
  raw[name]=xs;
}
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'xingliu-03bench-')),dest=path.join(tmp,'race.cjs');
try{
 const node=(...args)=>execFileSync(process.execPath,args,{encoding:'utf8'});
 node(path.resolve(__dirname,'../xing.js'),'compile',game,dest);
 const kinds=['old','new','aot'];
 for(let n=0;n<11;n++){
    for(let j=0;j<3;j++){
      const k=kinds[(j+n)%3];
      (raw['cold_'+k]??=[]).push(Number(node(__filename,'child',k,dest)));
    }
 }
 for(let i=0;i<11;i++){
    for(const k of i%2?['old','new']:['new','old']){
      const out=path.join(tmp,'test-'+k+'-'+i+'.html');
      const cmd=path.join(__dirname,k==='old'?'old/xing.js':'../xing.js');
      const t=performance.now();node(cmd,'build',game,out);
      (raw['build_'+k]??=[]).push(performance.now()-t);
    }
 }
}finally{fs.rmSync(tmp,{recursive:true,force:true});}
timed('parse_old',()=>O.parse(src));
timed('parse_new',()=>N.parse(src));
timed('compile_full',()=>N.compile(src,{cache:false}));
const edits=Array.from({length:40},(_,i)=>src.replace('\n  速度 = 150','\n  速度 = '+(170+i)));
timed('parse_edit_old',i=>O.parse(edits[i+9]));
timed('compile_edit_full',i=>N.compile(edits[i+9],{cache:false}));
N.compile(src);
const built=[];
timed('compile_edit',i=>{const p=N.compile(edits[i+9]);if(!p.incremental)throw Error('cache missed');built.push(p);});
for(let i=0;i<built.length;i++){
 const probe=N.run(built[i]);probe.frame(0,{tap:true});assert.equal(probe.main.get('速度').value,170+i);
}
N.compile(src);
timed('compile_cached',()=>N.compile(src));
const oldvm=O.run(src),newvm=N.run(src);
assert.equal(newvm.backend,'js');
oldvm.frame(0,{tap:true});newvm.frame(0,{tap:true});
const input={x:176,y:345,down:true};raw.frame_old=[];raw.frame_new=[];
for(let i=0;i<220;i++){
  input.x=(i%75)<35?176:360;
  for(const [name,vm] of (i%2?[['old',oldvm],['new',newvm]]:[['new',newvm],['old',oldvm]])){
    const t=performance.now();vm.frame(1/60,input);const end=performance.now();
    if(i>=61)raw['frame_'+name].push(end-t);
  }
  assert.equal(oldvm.shapes,newvm.shapes);
}
const loop=fs.readFileSync(path.join(__dirname,'loop.xing'),'utf8');
for(const [kind,lang] of [['old',O],['new',N]]){
  const r=lang.run(loop),f=r.main.get('迭代').value;
  timed('loop_'+kind,()=>{r.resetBudget();const x=r.call(f,[10000],{});assert.equal(x,976980);},51,30);
}
const python=execFileSync('python3',[path.join(__dirname,'loop.py'),'10000'],{encoding:'utf8'});
raw.loop_python=python.trim().split('\n').map(line=>{const [v,ns]=line.split(' ').map(Number);assert.equal(v,976980);return ns/1e6;});
const g=N.run(fs.readFileSync(path.join(__dirname,'../examples/极光山口.xing'),'utf8'));
timed('retune',i=>g.tune({转向响应:10+Math.abs(i)%10}),51);
const medians=Object.fromEntries(Object.entries(raw).map(([k,s])=>[k,median(s)]));
const result={version:N.version,edit:'发车() 内的速度，发车后逐次核对',unit:'ms',platform:process.platform,arch:process.arch,node:process.version,python:execFileSync('python3',['--version'],{encoding:'utf8'}).trim(),medians,raw};
console.log(JSON.stringify(result,null,2));
