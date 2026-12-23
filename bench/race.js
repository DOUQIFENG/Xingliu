'use strict';
// Same source, same VM. Alternate the timing order and verify both builds after timing.
const {performance}=require('node:perf_hooks'),assert=require('node:assert/strict');
const X=require('../engine'),{source}=require('../studio/cli'),path=require('node:path');
const src=X.studio.link(source(path.join(__dirname,'../teams/逐暮'))).src;
const token='变量 氮气 = 73',warmup=8,pairs=31;
assert.equal(src.split(token).length,2);
assert.equal(X.compile(src).fps,60);
const times={full:[],incremental:[]};
for(let i=0;i<warmup+pairs;i++){
  const target=36.5+i/2,text=src.replace(token,'变量 氮气 = '+target);
  const built=[];
  for(const mode of i%2?['full','incremental']:['incremental','full']){
    const opts=mode==='full'?{cache:false}:undefined;
    const t=performance.now(),p=X.compile(text,opts),ms=performance.now()-t;
    assert.equal(p.backend,'js');
    assert.equal(p.incremental,mode==='incremental');
    if(i>=warmup)times[mode].push(ms);
    built.push(p);
  }
  for(const p of built){
    assert.equal(p.fps,60);
    assert.equal(X.run(p,{seed:1}).main.get('氮气').value,target);
  }
}
const median=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
console.log(JSON.stringify({node:process.version,lines:src.split('\n').length,warmup,pairs,
  fullMedianMs:median(times.full),incrementalMedianMs:median(times.incremental),times},null,2));
