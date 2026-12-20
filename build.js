'use strict';
const fs=require('node:fs'),path=require('node:path');
const read=s=>fs.readFileSync(path.join(__dirname,s),'utf8');
const L=require('./engine');
const samples=[
 ['星港计划','✦','同一份状态，游戏、软件和网页三个入口。'],
 ['本地清单','✓','软件 · 输入、勾掉任务、撤销、重做和存档。'],
 ['观星社网页','↗','网页 · 响应式布局、人数选择和价格试算。'],
 ['接住星光','◆','游戏 · 左右移动，接住下落的星星。'],
 ['你好星流','01','入门 · 修改名字，调节重复次数。'],
 ['星轨花园','◎','动画 · 参数自动生成滑杆，实时改变花形。'],
 ['伤害计算','|>','管道 · 追踪筛选、映射和求和的每一步。'],
 ['技能冷却','ms','物理量 · 自动换算时间、长度与速度。'],
 ['菜园账本','¥','数据 · 记录商品、筛选上架、计算收入。'],
 ['订单汇总','{}','命令行 · 读取 JSON 文件，批量计算和导出。'],
 ['极光山口','↶','赛车 · 跑动中调转向、回退 3 秒、重新试弯。'],
 ['引擎试装','↔','规则 · 一次预演列出全部记忆变更，失败自动回滚。'],
 ['函数工坊','ƒ','进阶 · 中英混写、递归与闭包。']
].map(([name,icon,desc])=>({name,icon,desc,code:read('examples/'+name+'.xing')}));
for(const s of samples){
  const vm=L.run(s.code);
  if(vm.animated)vm.frame();
  for(const v of vm.views){vm.select(v.kind);if(vm.animated)vm.frame();}
}
for(const [name,icon,desc] of [
  ['生命判定','✦','推演 · 用一个边界问题决定受伤后的剩余生命。'],
  ['票价结算','¥','推演 · 根据票价、人数和优惠补全结算函数。'],
  ['装箱纠错','↻','修复 · 更正箱数公式，同时复核运费。'],
  ['奖励封顶','↑','推演 · 给出四个等级的奖励，试出封顶规则。']
]){
  const code=read('drafts/'+name+'.xing'),plan=L.ica.plan(code);
  if(!['ambiguous','ready'].includes(plan.state))throw Error('示例推演失败 '+name);
  samples.push({name,icon,desc,code});
}
const heart=read('examples/星河之心.xing');
const art=L.run(heart);art.frame(0);art.frame(1/30,{tap:true});
samples.push({name:'星河之心',icon:'♡',desc:'动画 · 轻触绽放，拖动星尘，调节心率和色相。',code:heart});
const json=v=>JSON.stringify(v).replace(/</g,'\\u003c');
const data={
 STYLE:read('ui/style.css')+'\n'+read('ui/assist.css'),VIEWCSS:read('ui/views.css'),ENGINE:read('engine.js'),
 HOST:read('ui/host.js'),VIEWS:read('ui/views.js'),EXPORT:read('ui/export.js'),
 NATIVE:read('ui/native.js'),DESKTOP:json({shell:read('desktop/shell.py'),bridge:read('desktop/bridge.js')}),
 APP:read('ui/assist.js')+'\n'+read('ui/app.js'),SAMPLES:json(samples),GUIDE:json(require('./ui/help'))
};
const html=read('ui/index.html').replace(/\/\*@([A-Z]+)@\*\//g,(_,key)=>{
  if(!data[key]||/<\/script/i.test(data[key]))throw Error('无法内联 '+key);
  return data[key];
});
const output=process.argv[2]||'Xingliu-Classic.html';
fs.writeFileSync(output,html);
console.log(output, Buffer.byteLength(html),'bytes',samples.length,'samples');
