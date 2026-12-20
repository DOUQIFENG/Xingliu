'use strict';
const fs=require('node:fs'),path=require('node:path'),X=require('../engine');
const read=file=>fs.readFileSync(path.resolve(__dirname,'..',file),'utf8');
const pack=v=>JSON.stringify(v).replace(/</g,'\\u003c');
const code=read('examples/极光山口.xing');
const program=X.compile(code,{force:true});
const game=X.run(program,{seed:17});
game.frame(0,{tap:true});
for(let i=0;i<66;i++)game.frame(1/30);
const {program:_,...seed}=game.checkpoint();
if(!seed.constants.every(xs=>Array.isArray(xs)&&xs.every(Number.isFinite)))throw Error('实验快照需要数值列表作为常量');
if(!seed.values.every(v=>typeof v==='boolean'||Number.isFinite(v)))throw Error('此演示仅允许标量状态');
const proof=require('../comparison/check')();
const demo={xl:read('comparison/upgrade.xing'),py:read('comparison/upgrade.py'),proof};
const data={DEMO:pack(demo),RULES:read('lab/rules.html'),RULECSS:read('lab/rules.css'),ENGINE:read('engine.js'),HOST:read('ui/host.js'),OLD:read('bench/old/engine.js'),
  SOURCE:pack(read('bench/Aurora.xing')),PROGRAM:X.factorySource(program),SNAPSHOT:pack(seed),UI:read('lab/app.js')};
const output=read('lab/template.html').replace(/\/\*@([A-Z]+)@\*\//g,(_,k)=>{
  if(!data[k]||/<\/script/i.test(data[k]))throw Error('无法嵌入 '+k);
  return data[k];
});
const out=process.argv[2]||path.resolve(__dirname,'../dist/Xingliu-Lab.html');
fs.mkdirSync(path.dirname(out),{recursive:true});fs.writeFileSync(out,output);
console.log(out,Buffer.byteLength(output),'bytes');
