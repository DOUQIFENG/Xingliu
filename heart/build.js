'use strict';
const fs=require('node:fs'),path=require('node:path'),X=require('../engine');
const read=p=>fs.readFileSync(path.resolve(__dirname,'..',p),'utf8');
const source=read('examples/星河之心.xing');
const program=X.compile(source,{force:true});
const assets={ENGINE:read('engine.js'),HOST:read('ui/host.js'),COMPILED:X.factorySource(program)};
const html=read('heart/page.html').replace(/\/\*@(\w+)@\*\//g,(_,k)=>{
  if(!assets[k]||/<\/script/i.test(assets[k]))throw Error('内联失败 '+k);
  return assets[k];
});
const file=process.argv[2]||path.resolve(__dirname,'../dist/Xingliu-Heart.html');
fs.writeFileSync(file,html);
console.log(file,Buffer.byteLength(html),'bytes');
