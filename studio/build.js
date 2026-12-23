'use strict';
const path=require('node:path'),fs=require('node:fs');
const file=p=>path.resolve(__dirname,'..',p),read=p=>fs.readFileSync(file(p),'utf8');
const decisions=['星港突围','三轮派单','逐暮','物理试验场'].map(n=>require('./cli').source(file('teams/'+n)));
const samples=[...require('./scenarios'),...decisions,...require('./examples')];
for(const title of ['星河之心','本地清单','观星社网页','极光山口','菜园账本']){
  const src=read('examples/'+title+'.xing');
  samples.push({name:title,description:'自由编辑程序，添加你希望验证的结果。',files:[{name:title+'.xing',src}],trials:[]});
}
const json=v=>JSON.stringify(v).replace(/</g,'\\u003c');
const map={CSS:read('studio/style.css'),VSTYLE:read('ui/views.css'),CORE:read('engine.js'),HOST:read('ui/host.js'),VIEWS:read('ui/views.js'),
  EXPORT:read('ui/export.js'),APP:read('studio/app.js').replace('/* AUDIT_UI */',()=>read('studio/audit-ui.inc')),SAMPLES:json(samples),CLASSIC:json(read('dist/Xingliu-Classic.html'))};
const html=read('studio/index.html').replace(/\/\*@(\w+)@\*\//g,(_,key)=>{
  if(!map[key]||/<\/script/i.test(map[key]))throw Error(key+' 无法内联');
  return map[key];
});
const out=process.argv[2]||file('dist/Xingliu-0.10.html');
fs.writeFileSync(out,html);
console.log('星流 0.10 · 项目工作台',Buffer.byteLength(html),'bytes');
if(!process.argv[2])fs.writeFileSync(file('index.html'),html);
