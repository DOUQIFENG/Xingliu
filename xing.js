#!/usr/bin/env node
'use strict';
const fs=require('node:fs');
const path=require('node:path');
const L=require('./engine');
const html=require('./ui/export');
const read=f=>fs.readFileSync(f,'utf8');
const help='星流 '+L.version+'\n  node xing.js run 文件.xing [--trace] [--set 名称=数值] [--input 数据.json]\n  node xing.js check 文件.xing\n  node xing.js test 文件.xing\n  node xing.js infer 文件.xing [补全副本.xing]\n  node xing.js build 文件.xing [输出.html] [--view 游戏|软件|网页] [--set 名称=数值]\n  node xing.js compile 文件.xing [程序.cjs]\n  node xing.js desktop 文件.xing [输出.py]\n  node xing.js lint|study|watch 项目 [--goal space|speed|memory] [--history 事件.jsonl] [--quick]\n  node xing.js optimize 项目 --out 新项目.json\n  node xing.js join 项目 --out 合并.xing\n  node xing.js export-test 项目 --name 函数名 --out check_xingliu.py\n  node xing.js -  从标准输入执行\n';
function main(argv){
  if(!argv.length||['--help','-h'].includes(argv[0])){console.log(help);return;}
  if(argv[0]==='--version'){console.log(L.version);return;}
  if(['lint','study','watch','optimize','join','export-test'].includes(argv[0]))return require('./studio/cli').run(argv);
  let command=['run','check','test','infer','build','desktop','compile'].includes(argv[0])?argv.shift():'run';
  const file=argv.shift();if(!file)throw Error(help);
  const params=Object.create(null);let trace=false,dest,view,inputPath;
  while(argv.length){
    const arg=argv.shift();
    if(arg==='--set'){
      const pair=(argv.shift()||'').match(/^([^=]+)=(.+)$/u);
      if(!pair||!Number.isFinite(+pair[2]))throw Error('--set 后请写 名称=数值');
      params[pair[1]]=+pair[2];
    }else if(arg==='--input'){inputPath=argv.shift();if(!inputPath||command!=='run')throw Error('--input 只用于运行模式，需要 JSON 文件名或 -。');}
    else if(arg==='--view'){view=argv.shift();if(!view)throw Error('需要指定一个入口。');}else if(arg==='--trace')trace=true;
    else if(['build','desktop','compile','infer'].includes(command)&&!dest&&!arg.startsWith('-'))dest=arg;
    else throw Error('无法识别参数 '+arg+'\n'+help);
  }
  const src=read(file==='-'?0:file).replace(/^\uFEFF/,'');
  try{
    if(command==='check'){L.parse(src);console.log('语法检查通过');return;}
    if(command==='test'){
      const report=L.ica.check(src);
      if(!report.log.length)throw Error('没有找到数值样例。');
      for(const row of report.log)console.log((row.ok?'通过':'失败')+(row.law?' 范围验证 '+row.count+'/'+row.total:'')+'  L'+row.line+'  '+L.ica.invoke(row.name,row.args)+'  预期 '+row.expected+'  实际 '+(row.error||row.actual));
      console.log('通过 '+report.log.filter(x=>x.ok).length+' / '+report.log.length+'，去重 '+report.ignored+' 条');
      if(!report.ok)process.exitCode=1;
      return;
    }
    if(command==='infer'){
      if(inputPath||view||Object.keys(params).length)throw Error('推演只接收源文件和可选的输出副本名。');
      const state=L.ica.session(),r=state.plan(src);
      const {patch,...rest}=r;
      console.log(JSON.stringify({...rest,proposed:patch?.expr},null,2));
      if(dest){
        if(!/\.xing$/i.test(dest))throw Error('补全副本请使用 .xing 后缀。');
        if(!patch)throw Error('没有可采用的唯一候选，未写入文件。');
        fs.writeFileSync(dest,state.apply(src),{flag:'wx'});
      }
      return;
    }
    const program=L.compile(src);
    if(command==='compile'){
      if(!program.factory)throw Error('此程序需要兼容解释器，不能生成独立 JS。'+program.reason);
      dest=dest||path.parse(file).name+'.cjs';
      if(!/\.cjs$/i.test(dest))throw Error('请使用 .cjs 后缀。');
      const js=read(path.join(__dirname,'engine.js'))+'\nconst L=module.exports;const program='+L.factorySource(program)+';\n'+
        'module.exports=(options={})=>L.run(program,options);\n'+
        'if(require.main===module){const game=module.exports();if(game.animated)game.frame(0);for(const line of game.output)console.log(line);}\n';
      fs.writeFileSync(dest,js,{flag:'wx'});console.log('已预编译 '+dest);return;
    }
    if(inputPath==='-'&&file==='-')throw Error('源程序和数据不能同时使用标准输入。');
    if(view&&!program.surfaces.length)throw Error('当前程序没有命名入口。');
    const input=inputPath?read(inputPath==='-'?0:inputPath).replace(/^\uFEFF/,''):undefined;
    const vm=command==='run'||Object.keys(params).length?L.run(program,{params,view,input}):null;
    if(command==='run'&&vm.animated)vm.frame(0);
    for(const k of Object.keys(params))if(!vm.parameters.some(p=>p.name===k))throw Error('没有可调参数「'+k+'」。');
    if(command==='desktop'){
      const base=path.parse(file).name;
      dest=dest||base+'.py';
      if(!/\.py$/i.test(dest))throw Error('桌面程序的输出路径应以 .py 结尾。');
      const result=require('./ui/native')(base,src,params,{engine:read(path.join(__dirname,'engine.js')),bridge:read(path.join(__dirname,'desktop/bridge.js')),shell:read(path.join(__dirname,'desktop/shell.py'))});
      fs.writeFileSync(dest,result,{flag:'wx'});console.log('已生成 '+dest);return;
    }
    if(command==='build'){
      const base=path.parse(file).name;
      dest=dest||base+'.html';
      if(!/\.html?$/i.test(dest))throw Error('输出路径应以 .html 结尾。');
      const result=html(base,src,params,{engine:read(path.join(__dirname,'engine.js')),host:read(path.join(__dirname,'ui/host.js')),views:read(path.join(__dirname,'ui/views.js')),css:read(path.join(__dirname,'ui/views.css'))},view);
      fs.writeFileSync(dest,result,{flag:'wx'});
      console.log('已生成 '+dest);return;
    }
    if(trace&&vm.lastFuture)console.error(JSON.stringify(vm.decision(),null,2));
    if(trace)console.error('执行方式 '+(vm.backend==='js'?'编译为 JavaScript':'解释执行 · '+program.reason));
    for(const s of vm.output)console.log(s);
    if(trace)for(const p of vm.trace)console.error('第 '+p.line+' 行 · '+p.name+'  '+p.before+' → '+p.after);
    if(vm.visual)console.log(require('./ui/views').markup(vm.ui));
    if(vm.drawing||vm.animated)console.error('绘图程序已执行首帧。使用 build 生成可交互的 HTML 文件。');
  }catch(err){if(err instanceof L.XingError){console.error(err.format(src));process.exitCode=1;}else throw err;}
}
try{main(process.argv.slice(2));}catch(err){console.error(err.code==='EEXIST'?'输出文件已存在，请提供新的文件名。':err.message);process.exitCode=1;}
