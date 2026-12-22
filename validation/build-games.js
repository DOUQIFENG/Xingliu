'use strict';
// The workbench and the command-line exporter consume the same language projects.
const fs=require('node:fs'),path=require('node:path'),X=require('../engine');
const {source}=require('../studio/cli'),publish=require('../ui/export');
const file=p=>path.resolve(__dirname,'..',p),read=p=>fs.readFileSync(file(p),'utf8');
const assets={engine:read('engine.js'),host:read('ui/host.js'),views:read('ui/views.js'),css:read('ui/views.css')};
for(const [name,target] of [['逐暮','Duskline'],['物理试验场','Physics']]){
  const project=source(file('teams/'+name)),src=X.studio.link(project).src;
  const compiled=X.compile(src,{force:true});
  const first=X.run(compiled,{seed:9}).frame(0);
  if(!first.scene3||!first.faces3||!first.rewindable)throw Error('缺少 3D 游戏入口 '+name);
  const html=publish(name,src,{},assets);
  fs.writeFileSync(file('dist/'+target+'.html'),html);
  console.log(name,Buffer.byteLength(html),'bytes · 首帧',first.faces3,'个三角形');
}
