'use strict';
const fs=require('node:fs'),path=require('node:path'),DATA=require('./compare'),measure=require('../bench/edits.json');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
const headers=[
 ['pay','购买失败会扣钱吗','背包已满，收货和扣款应一起撤销。检查存档、界面和撤销记录。'],
 ['scope','计分规则会变吗','创建计分函数后再声明同名的局部倍率。三种写法都应得 20 分。'],
 ['order','颠倒样例会改错地方吗','箱数算错会影响运费。交换样例顺序，检查能否找到同一个修正。'],
 ['cap','能从样例推断奖励上限吗','只给 1、2、3、8 级的奖励。用没给出的 4、5、6、99 级检验推演结果。'],
 ['save','加一行注释还在原等级吗','升到 2 级，添加一行注释后运行，再删掉注释运行。三次都应为 2 级。'],
 ['edit','改到真正生效的数字了吗','分别修改发车函数和转向公式。检查发车速度以及向左转 1/60 秒后的车道。']
];
const cards=headers.map(([k,title,body],i)=>'<article><h2><span>0'+(i+1)+'</span>'+title+'</h2><p class="intro">'+body+'</p><div class="line"><b>0.4</b><span id="'+k+'old">等待运行</span></div><div class="line new" id="'+k+'row"><b>0.5</b><span id="'+k+'new">等待运行</span></div><details><summary>'+(k==='edit'?'查看修改位置':'查看测试代码')+'</summary><pre id="'+k+'code"></pre></details></article>').join('\n');
const table=Object.entries({full:'完整编译',launch:'修改发车速度',steer:'修改转向系数'}).map(([key,title])=>'<tr><td>'+title+'</td>'+measure.tests[key].map((r,i)=>'<td id="'+key+i+'">'+r.median.toFixed(3)+' ms</td>').join('')+'</tr>').join('');
const scripts=[read('bench/v04/engine.js'),read('bench/v04/views.js'),'const before={X:globalThis.Xingliu,V:globalThis.XingViews};',read('engine.js'),read('ui/views.js'),'(()=>{\nconst DATA='+JSON.stringify(DATA).replace(/</g,'\\u003c')+';\n'+read('bench/edits.js')+'\n'+read('validation/six.js')+'\n'+read('validation/check-ui.js')+'\n})();'];
if(scripts.some(s=>/<\/script/i.test(s)))throw Error('bad script');
const html=read('validation/check.html').replace('@@CARDS@@',()=>cards).replace('@@ENV@@',measure.platform+' '+measure.arch+' · Node.js '+measure.node).replace('@@TABLE@@',()=>table).replace('@@SCRIPTS@@',()=>scripts.map(s=>'<script>'+s+'</script>').join('\n'));
const file=process.argv[2]||path.resolve(__dirname,'../dist/Xingliu-0.5-Check.html');
fs.writeFileSync(file,html);console.log(file,Buffer.byteLength(html),'bytes');
