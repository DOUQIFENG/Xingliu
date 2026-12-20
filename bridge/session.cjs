'use strict';
// JSON lines over private pipes. Load one trusted program, isolate every request.
const X=require('../engine'), {source}=require('../studio/cli'), readline=require('node:readline');
const send=x=>process.stdout.write(JSON.stringify(x)+'\n');
let program,code;
const error=e=>({error:e instanceof X.XingError&&code?e.format(code):String(e.message||e)});
function execute(request){
  const {params={},state={},input,seed=17,view,event,fields=[]}=request;
  if(!Number.isInteger(seed)||seed<0||seed>4294967295)throw Error('随机种子应为 0 至 4294967295 的整数。');
  if(!params||typeof params!=='object'||Array.isArray(params)||!state||typeof state!=='object'||Array.isArray(state))
    throw Error('参数和存档需要使用对象。');
  if(!Array.isArray(fields)||fields.length>100||fields.some(x=>typeof x!=='string'))throw Error('fields 最多指定 100 个名称。');
  const vm=X.run(program,{seed,params,state,input:input===undefined?undefined:JSON.stringify(input),view});
  for(const [name,value] of Object.entries(params)){
    const option=vm.parameters.find(p=>p.name===name);
    if(!option||!Number.isFinite(value)||option.value!==value)throw Error('未知参数或超出范围「'+name+'」。');
  }
  for(const name of Object.keys(state))if(!vm.memory.has(name))throw Error('找不到记忆「'+name+'」。');
  if(event!==undefined){
    if(!vm.visual||typeof event!=='string')throw Error('需要软件或网页中的按钮名称。');
    const ids=[];
    const collect=nodes=>nodes.forEach(e=>{
      if(['button','secondary'].includes(e.kind)&&e.label===event)ids.push(e.id);
      if(e.children)collect(e.children);
    });
    collect(vm.ui);
    if(ids.length!==1)throw Error('找不到唯一按钮「'+event+'」。');
    vm.dispatch(ids[0]);
  }
  const values=Object.fromEntries(fields.map(k=>{
    const slot=vm.main.vars.get(k);
    if(!slot||slot.value!==null&&!['number','string','boolean'].includes(typeof slot.value))throw Error('只能读取已有的全局标量「'+k+'」。');
    return [k,slot.value];
  }));
  return {decision:vm.decision(),values,state:vm.snapshot(),output:vm.output,rev:vm.rev,seed:vm.seed};
}
try{
  code=X.studio.link(source(process.argv[2])).src;
  program=X.compile(code);send({version:X.version,backend:program.backend});
  const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity});
  lines.on('line',s=>{
    try{
      if(s.length>1000000)throw Error('请求过长。');
      const request=JSON.parse(s);
      if(!Array.isArray(request.batch)){send(execute(request));return;}
      if(request.batch.length>64)throw Error('批量决策每次最多 64 组。');
      const decisions=[];
      let chars=0;
      for(const params of request.batch){
        const d=execute({params}).decision;
        if(!d)throw Error('此程序没有在初始化时执行决策。');
        if((chars+=JSON.stringify(d).length)>2000000)throw Error('结果过大，请减小批量。');
        decisions.push(d);
      }
      send({decisions});
    }catch(e){send(error(e));}
  });
}catch(e){send(error(e));process.exitCode=1;}
