'use strict';
const fs=require('node:fs'),path=require('node:path');
const p=path.join(__dirname,'..','engine.js');
let text=fs.readFileSync(p,'utf8');
for(const name of ['DYNAMICS','GAME','FUTURE','OBJECTIVE','CONTRACTS','ICA','EMITTER','POLICY','CONTROLLER','COGNITION','STUDIO']){
  const a='  /* --- '+name+' --- */',b='  /* --- END '+name+' --- */';
  const i=text.indexOf(a),j=text.indexOf(b);
  if(i<0||j<=i)throw Error('缺少源码标记 '+name);
  const code=fs.readFileSync(path.join(__dirname,name.toLowerCase()+'.inc'),'utf8');
  const linked=code.replace('    /* AUDIT */',()=>fs.readFileSync(path.join(__dirname,'audit.inc'),'utf8')).replace('    /* PORTABLE */',()=>fs.readFileSync(path.join(__dirname,'portable.inc'),'utf8'));
  text=text.slice(0,i+a.length)+'\n'+linked+text.slice(j);
}
fs.writeFileSync(p,text);

const host=path.join(__dirname,'..','ui','host.js');
let source=fs.readFileSync(host,'utf8');
for(const name of ['space','sound']){
  const a='  /* --- '+name+' --- */',b='  /* --- END '+name+' --- */';
  const i=source.indexOf(a),j=source.indexOf(b);
  if(i<0||j<=i)throw Error('缺少宿主标记 '+name);
  source=source.slice(0,i+a.length)+'\n'+fs.readFileSync(path.join(__dirname,'..','ui',name+'.inc'),'utf8')+source.slice(j);
}
fs.writeFileSync(host,source);
