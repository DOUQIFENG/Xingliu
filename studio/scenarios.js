'use strict';
const first=structuredClone(require('./examples')[0]);
first.name='隐藏伤害';
first.demo='audit';
first.description='550 组检查全过。两种扣血方式仍有分歧，你来决定奇数伤害怎么计算。';
first.files[0].src=first.files[0].src.replace('生命 - 伤害','最大(0, 生命 - 伤害 - (伤害 % 2))');
const goals={name:'自动装箱',demo:'goals',description:'给出装箱和摆放要求，星流生成两种算法。点预览，拖动件数滑杆。',files:[
  {name:'装箱目标.xing',src:[
    '# 每箱最多装 12 件，希望使用最少的箱子。',
    '目标 箱数(件数 在 0..240) 最小 0..20 预算 0 => 结果 * 12 >= 件数',
    '',
    '# 单层正方形货架的最短边长。查表最多使用 256 字节。',
    '目标 边长(件数 在 0..240) 最小 0..16 预算 256 => 结果 * 结果 >= 件数',
    '',
    '样例 箱数(37) => 4',
    '样例 边长(37) => 7'
  ].join('\n')},
  {name:'仓库.xing',src:[
    '参数 货量 = 37 取值 0..240',
    '软件 "发货计划" {',
    '  标签("装箱计算")',
    '  标题("今天要发 {货量} 件")',
    '  数值("最少箱数", 箱数(货量))',
    '  数值("正方形货架边长", 边长(货量))',
    '  段落("每箱最多 12 件。拖动下方的货量滑杆，试试 12 件和 13 件。")',
    '}',
    '网页 "仓库看板" {',
    '  标题("发货计划")',
    '  段落("{货量} 件货物，至少需要 {箱数(货量)} 箱。")',
    '}'
  ].join('\n')}],
  trials:[{name:'整箱边界',view:'web',params:{货量:12},expect:{contains:'需要 1 箱'}},{name:'额外一件',view:'web',params:{货量:13},expect:{contains:'需要 2 箱'}}]};
const adaptive={name:'动态画质',demo:'fps',description:'点预览查看实测帧率和画布尺寸。轻触或拖动星光，画布分辨率会随设备表现调整。',files:[
  {name:'动态画质.xing',src:'帧率目标 60\n\n'+require('fs').readFileSync(require('path').join(__dirname,'../examples/星河之心.xing'),'utf8')}],
  trials:[{name:'首帧与轻触',view:'game',steps:[{tick:2,pointer:{x:280,y:212,tap:true}}],expect:{output:[]}}]};
module.exports=[first,goals,adaptive];
