  // A finite integer relation plus an optimization direction, compiled to a
  // callable total function on the declared domain (and nowhere else).
  const planCache=new Map();
  function readGoal(a,t){
    a.i++;
    const name=a.name(),int=()=>{
      const sign=a.eat('-')?-1:1,n=a.need('num','目标需要整数。');
      if(!Number.isSafeInteger(n.v)||n.v>1000000000)syntax(n,'目标边界需要在正负十亿内。');
      return sign*n.v;
    },span=()=>{
      const lo=int();a.need('..','请用 起点..终点 指定整数范围。');const hi=int();
      if(hi<lo)syntax(t,'目标范围写反了。');return [lo,hi];
    };
    a.need('(');
    const inputs=a.sequence(')',()=>{const key=a.name();a.need('in','用「在」注明输入范围。');return {key,span:span()};});
    const vars=inputs.map(x=>x.key);
    if(!inputs.length||inputs.length>3||vars.includes('结果')||new Set(vars).size!==vars.length)
      syntax(t,'目标允许 1 到 3 个不重复的参数，不能用「结果」作为参数名。');
    const direction=a.name();
    if(!['最小','最大','min','max'].includes(direction))syntax(t,'选择「最小」或「最大」的可行结果。');
    const output=span();
    let budget=65536,prefer='空间';
    if(a.t.k==='id'&&a.t.v==='预算'){a.i++;budget=int();if(budget<0)syntax(t,'查表数据预算不能为负数。');}
    if(a.t.k==='id'&&a.t.v==='优先'){a.i++;prefer=a.name();if(!['速度','空间'].includes(prefer))syntax(t,'优先项应为速度或空间。');}
    a.need('=>','请用 => 指定结果需要满足的关系。');a.nl();
    return ast('solve',t,{name,vars,domains:inputs.map(x=>x.span),output,min:['min','最小'].includes(direction),budget,prefer,predicate:a.expr()});
  }
  const goalFingerprint=x=>JSON.stringify(x,(k,v)=>k==='t'?undefined:v);
  const domainSize=g=>g.domains.reduce((a,[l,h])=>a*(h-l+1),1);
  function goalIndex(domains,vars,values,t){
    let k=0;
    for(let i=0;i<domains.length;i++){
      const [l,h]=domains[i],v=values[i];
      if(!Number.isSafeInteger(v)||v<l||v>h)
        fail(t,'目标参数「'+vars[i]+'」超出已验证的整数范围 '+l+'..'+h+'。','扩大输入区间后重新求解。');
      k=k*(h-l+1)+v-l;
    }
    return k;
  }
  // Structural expressions, never user-provided JavaScript.
  function evaluateRule(tree){
    const [op,x,y]=tree;
    if(op==='v')return a=>a[x];
    if(op==='k')return ()=>x;
    const left=evaluateRule(x),right=y?evaluateRule(y):null;
    switch(op){
      case '+':return a=>left(a)+right(a);
      case '-':return a=>left(a)-right(a);
      case '*':return a=>left(a)*right(a);
      case '/':return a=>left(a)/right(a);
      case 'ceil':return a=>Math.ceil(left(a));
      case 'floor':return a=>Math.floor(left(a));
      case 'max':return a=>Math.max(left(a),right(a));
      case 'min':return a=>Math.min(left(a),right(a));
      case 'abs':return a=>Math.abs(left(a));
      default:throw Error('未知目标算子。');
    }
  }
  function showRule(rule,vars){
    const [op,x,y]=rule;
    if(op==='k')return String(x);
    if(op==='v')return vars[x];
    const fn={ceil:'向上',floor:'取整',max:'最大',min:'最小',abs:'绝对值'}[op];
    const a=showRule(x,vars),b=y?showRule(y,vars):'';
    return fn?fn+'('+a+(b?', '+b:'')+')':'('+a+' '+op+' '+b+')';
  }
  function objectiveFunction(plan,t){
    const {vars,name,domains,method}=plan,table=plan.cells?Int32Array.from(plan.cells):null;
    const direct=plan.rule?evaluateRule(plan.rule):null;
    const invoke=args=>{
      const k=goalIndex(domains,vars,args,t);
      if(direct)return direct(args)||0;
      if(method==='table')return table[k];
      let l=0,h=table.length/2-1;
      while(l<h){const m=(l+h)>>1;if(k<=table[m*2])h=m;else l=m+1;}
      return table[2*l+1];
    };
    return new Fn(name,{params:vars,compiled:(...args)=>invoke(args),invokeGoal:invoke});
  }
  function searchRule(g,inputs,outputs,constants){
    const leaves=g.vars.map((_,i)=>['v',i]);
    for(const k of [...constants].slice(0,12))leaves.push(['k',k]);
    const probes=new Set([0,outputs.length-1,Math.floor(outputs.length/2)]),retired=[];
    let tried=0,rule;
    function propose(r){
      if(rule||tried++>=2300)return;
      const run=evaluateRule(r);
      for(const i of probes)if(run(inputs[i])!==outputs[i])return;
      for(let i=0;i<outputs.length;i++)if(run(inputs[i])!==outputs[i]){
        if(probes.size<48)probes.add(i);
        if(retired.length<4)retired.push({formula:showRule(r,g.vars),args:inputs[i],actual:run(inputs[i]),expected:outputs[i]});
        return;
      }
      rule=r;
    }
    for(const a of leaves)propose(a);
    for(const x of leaves)for(const y of leaves){
      if(x[0]==='k'&&y[0]==='k')continue;
      for(const op of ['+','-','*','/','max','min']){
        const node=[op,x,y];propose(node);
        if(op==='/'){propose(['ceil',node]);propose(['floor',node]);}
        if(op==='-')propose(['abs',node]);
        if(['-','+','*'].includes(op)){
          propose(['max',['k',g.output[0]],node]);
          propose(['min',['k',g.output[1]],node]);
        }
      }
    }
    return {rule,tried,retired};
  }
  // A bounded comparison on the current host. Rotate the order after each
  // round and measure the same argument trace in each implementation.
  function measureGoals(pool,inputs,t){
    const clock=()=>globalThis.performance?.now?.()??Date.now();
    const check=pool.map(c=>objectiveFunction(c.plan,t).invokeGoal);
    const times=pool.map(()=>[]);
    const cycles=Math.ceil(4096/inputs.length),n=cycles*inputs.length;
    let total;
    for(let round=0;round<7;round++)for(let ix=0;ix<pool.length;ix++){
      const k=(round+ix)%pool.length,run=check[k];let sum=0;
      const before=clock();
      for(let j=0;j<cycles;j++)for(let i=0;i<inputs.length;i++)sum+=run(inputs[i]);
      const elapsed=clock()-before;
      if(total===undefined)total=sum;
      if(total!==sum)fail(t,'候选的实测输出不一致。');
      if(round>=2)times[k].push(elapsed);
    }
    pool.forEach((c,i)=>{
      const ms=times[i].sort((a,b)=>a-b)[2];c.summary.ns=ms>0?Math.round(ms*1e6/n):null;c.summary.batch=n;
    });
  }
  function compileGoal(g){
    const {vars,name,output,domains,t,budget,prefer}=g,signature=goalFingerprint(g);
    function bind(plan,summary){
      return ast('bind',t,{name,mutable:false,goal:{...summary,signature,line:t.line},
        val:ast('fn',t,{params:vars,name,block:false,body:ast('objective',t,{plan})})});
    }
    if(planCache.has(signature)){
      const [p,s]=JSON.parse(planCache.get(signature));return bind(p,s);
    }
    let count=0,uses=false;
    const constants=new Set([0,1]);
    function check(n){
      if(++count>80)syntax(t,'请缩短目标表达式。');
      if(n.op==='id'&&[...vars,'结果'].includes(n.name)){if(n.name==='结果')uses=true;return;}
      if(n.op==='literal'&&Number.isSafeInteger(n.v)){constants.add(n.v);return;}
      if(n.op==='unary'&&['-','+','!'].includes(n.sign))return check(n.x);
      if(n.op==='bin'&&['+','-','*','/','%','>','>=','<','<=','==','!=','&&','||'].includes(n.sign)){check(n.x);check(n.y);return;}
      syntax(n.t,'目标只能用参数、结果、整数常量、算术、比较和逻辑运算。');
    }
    check(g.predicate);
    if(!uses)syntax(t,'目标需要约束「结果」。');
    const space=domainSize(g)*(output[1]-output[0]+1);
    if(domainSize(g)>4096||space>131072||count*space>1800000)
      syntax(t,'目标过大，请缩小范围。输入最多 4096 组，搜索上限 131072 次，表达式计算量也有上限。');
    const checker=synthesis.slice({body:[],cases:[],laws:[]}),inputs=[],outputs=[],row=[];
    let checks=0;
    function sweep(i){
      if(i<domains.length){
        for(let v=domains[i][0];v<=domains[i][1];v++){row[i]=v;sweep(i+1);}return;
      }
      const [lo,hi]=output;
      for(let value=g.min?lo:hi;g.min?value<=hi:value>=lo;value+=g.min?1:-1){
        checks++;
        if(checker.predicate(vars,row,value,g.predicate)){
          inputs.push(row.slice());outputs.push(value);return;
        }
      }
      fail(t,ica.invoke(name,row)+' 在 '+lo+'..'+hi+' 内无解。','调整目标或扩大候选结果范围。');
    }
    sweep(0);
    const grouped=[];
    for(let i=0;i<outputs.length;i++)if(i===outputs.length-1||outputs[i+1]!==outputs[i])grouped.push(i,outputs[i]);
    const meta={name,vars,domains},pool=[],{rule,tried,retired}=searchRule(g,inputs,outputs,constants);
    function candidate(method,title,cells,formula,cost){
      const plan={...meta,method,cells,rule:formula};
      const fn=objectiveFunction(plan,t);
      let passed=0;
      for(let i=0;i<inputs.length;i++)if(fn.invokeGoal(inputs[i])===outputs[i])passed++;
      const bytes=cells?cells.length*4:0;
      pool.push({plan,summary:{method,title,bytes,cost,passed,feasible:passed===inputs.length&&bytes<=budget}});
    }
    if(rule){
      const cost=n=>['k','v'].includes(n[0])?0:1+cost(n[1])+(n[2]?cost(n[2]):0);
      candidate('formula',showRule(rule,vars),null,rule,cost(rule));
    }
    candidate('table','直接查表',outputs,null,1);
    candidate('runs','分段二分查找',grouped,null,1+Math.ceil(Math.log2(grouped.length/2)));
    const feasible=pool.filter(a=>a.summary.feasible);
    if(!feasible.length)fail(t,'已求解，但候选实现超过查表预算。最少需要 '+Math.min(...pool.map(p=>p.summary.bytes))+' 字节。','提高预算或缩小输入范围。');
    measureGoals(feasible,inputs,t);
    const timed=feasible.every(t=>t.summary.ns>0);
    const ranked=feasible.sort(({summary:a},{summary:b})=>prefer==='速度'?
      (timed?a.ns-b.ns:a.cost-b.cost)||a.bytes-b.bytes:a.bytes-b.bytes||a.cost-b.cost);
    const best=ranked[0],summary={...meta,timed,output,budget,prefer,min:g.min,count:inputs.length,checks,tried,retired,method:best.plan.method,
      title:best.summary.title,plans:pool.map(x=>x.summary),head:inputs.slice(0,4).map((args,i)=>({args,value:outputs[i]}))};
    if(planCache.size>=16)planCache.delete(planCache.keys().next().value);
    planCache.set(signature,JSON.stringify([best.plan,summary]));
    return bind(best.plan,summary);
  }
  function prepareGoals(nodes){
    const raw=nodes.filter(n=>n.op==='solve');
    if(raw.length>8||raw.reduce((s,g)=>s+domainSize(g)*(1+g.output[1]-g.output[0]),0)>262144)
      syntax(raw.at(-1).t,'项目目标过多，请将目标数限制在 8 个以内、搜索量限制在 262144 次以内。');
    return nodes.map(t=>t.op==='solve'?compileGoal(t):t);
  }
