'use strict';
// Exercise the actual game state machine and physics without rendering.
// Follow the assisted vehicle for an entire race. Every 1.7 s, branch a copy
// to open the live forecast. The original race must not absorb any of its input.
const a=require('node:assert/strict'),path=require('node:path'),X=require('../engine');
const {source}=require('../studio/cli');
const program=X.compile(X.studio.link(source(path.resolve(__dirname,'../teams/逐暮'))).src,{force:true});
const read=(v,k)=>v.main.get(k).value,tap=(v,x,y)=>v.frame(.016,{tap:true,x,y});
let trials=0;
for(let circuit=0;circuit<3;circuit++){
  const v=X.run(program,{seed:4});
  for(let i=0;i<circuit;i++)tap(v,88,220);
  tap(v,550,416);
  let count=0,valid=0;
  for(let j=0;j<2000&&!read(v,'结束');j++){
    v.frame(.1);
    if(j%17!==0||read(v,'界面')!==2)continue;
    const b=v.fork(),cars=read(v,'车队'),tick=v.fixedTicks;
    b.frame(.1,{tap:true,x:650,y:100});
    if(read(b,'结束'))continue;
    a.equal(read(b,'界面'),5);
    const d=b.decision();
    a.equal(d.分支.length,4);a.equal(d.步数,100);a.equal(d.已执行步数,0);
    a.equal(d.成功,d.分支.some(r=>r.通过));
    for(const r of d.分支)a.equal(r.轨迹.length,r.通过?100:r.淘汰步);
    a.equal(v.fixedTicks,tick);a.equal(read(v,'车队'),cars);a.equal(v.marks.size,0);
    a.equal(b.marks.size,1);
    count++;if(d.成功)valid++;
  }
  a.equal(read(v,'成功完赛'),true);a.ok(count>=30);trials+=count;
  console.log(read(v,'路线名')[circuit],count,'forecasts,',valid,'with feasible options');
}
console.log('Verified',trials,'live previews');
