// Optional offline capture. The standalone HTML and the editor need no canvas package.
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {createCanvas}=require('@napi-rs/canvas');
const X=require('../engine');require('../ui/host');
const src=fs.readFileSync(path.join(__dirname,'../examples/星河之心.xing'),'utf8');
const canvas=createCanvas(1440,960);
const draw=globalThis.XingHost.renderer(canvas);
const vm=X.run(src,{seed:17,draw});
console.error({setup:vm.budget,backend:vm.backend,rewind:vm.rewindable});
async function run(){
 const video=process.argv[2]==='video',at=Number(process.argv[3]||0);
 if(!video){
   vm.frame(0);
   for(let i=1;i<=Math.round(at*30);i++)vm.frame(1/30);
   fs.writeFileSync(process.argv[2]||'heart.png',canvas.toBuffer('image/png'));
 }else{
   const fps=30;
   for(let i=0;i<fps*10;i++){
     const t=i/fps;
     vm.frame(i?1/fps:0,{x:360+174*Math.sin((t-3)*3),y:197,tap:i===90||i===218,down:i>=90&&i<153});
     if(!process.stdout.write(canvas.data()))await new Promise(resolve=>process.stdout.once('drain',resolve));
   }
 }
 console.error({budget:vm.budget,shapes:vm.shapes});
}
run().catch(e=>{console.error(e);process.exitCode=1;});
