  // Native time branches. The parser keeps all new words contextual.
  function readFuture(a,t,wrapper=false) {
    a.i++;
    const horizon=a.expr();
    const byCount=a.t.k==='id'&&a.t.v==='步';
    if(byCount)a.i++;
    const interval=a.eat('step')?a.expr():null;
    const plans=[],rules=[],ranks=[];
    let common=null,watch=null,mode=null;
    const word=()=>a.t.k==='id'?a.t.v:'';
    function clause(){
      const start=a.t,k=word();a.i++;
      if(k==='方案'){
        const name=a.name();
        if(plans.some(b=>b.name===name))syntax(start,'重复的方案「'+name+'」。');
        let body;
        if(a.t.k==='{')body=a.suite();
        else {
          const val=a.eat('=>')?a.expr():ast('call',start,{fn:ast('id',start,{name}),args:[]});
          body=[ast('do',start,{val})];
        }
        plans.push({name,body,t:start});
      }else if(k==='每步'){
        if(common)syntax(start,'每步代码块只能写一次。');
        common=a.suite();
      }else if(k==='始终'||k==='保证'){
        const check=a.expr(),msg=a.eat(',')?a.expr():null;
        rules.push({t:start,always:k==='始终',check,msg});
      }else if(k==='观察'){
        if(watch)syntax(start,'观察只写一次。多个值可以写成记录。');
        watch=a.expr();
      }else if(k==='优先'){
        const sign=a.t;
        if(sign.k!=='id'||!/^最[大小]/u.test(sign.v))syntax(sign,'请写「优先 最大 伤害」或「优先 最小 成本」。');
        a.i++;
        const value=sign.v.length>2?ast('id',sign,{name:sign.v.slice(2)}):a.expr();
        ranks.push({t:start,max:sign.v.startsWith('最大'),value});
      }else if(k==='采用'){
        if(mode)syntax(start,'请只指定一次采用方式。');
        mode=a.name();
        if(!['仅推演','首步','最优未来'].includes(mode))syntax(start,'采用方式可选 仅推演、首步、最优未来。');
      }else syntax(start,'想象未来中需要方案、每步、始终、保证、观察、优先或采用。');
      if(!['nl',';','}'].includes(a.t.k))syntax(a.t,'请把每条推演指令写在单独一行。');
      a.sep();
    }
    const loop=a.loop,func=a.func;
    a.loop=a.func=0;
    a.nl();a.need('{','想象未来后需要 { 方案 … }。');a.sep();
    while(a.t.k!=='}'&&a.t.k!=='eof')clause();
    a.need('}');
    if(wrapper){
      a.sep();
      while(a.t.k!=='}'&&a.t.k!=='eof')clause();
      a.need('}');
    }
    a.loop=loop;a.func=func;
    if(plans.length<1||plans.length>16)syntax(t,'想象未来需要 1 到 16 个方案。');
    if(!ranks.length||ranks.length>8)syntax(t,'请写 1 到 8 条优先条件。');
    if(!mode)syntax(t,'请明确写出「采用 仅推演」「采用 首步」或「采用 最优未来」。');
    return ast('future',t,{horizon,byCount,interval,plans,common,rules,ranks,watch,mode});
  }
  function futureTarget(a,t){
    a.i++;
    const name=a.name(),params=a.eat('(')?a.sequence(')',()=>a.name()):[];
    if(new Set(params).size!==params.length)syntax(t,'目标参数名称重复。');
    a.nl();a.need('{');a.sep();
    const start=a.t;
    if(start.k!=='id'||start.v!=='想象未来')syntax(start,'决策目标内应写一个想象未来。');
    const body=readFuture(a,start,true);
    return ast('bind',t,{name,mutable:false,val:ast('fn',t,{name,params,block:false,body})});
  }
  function interpretFuture(vm,s,e){
    const scope=i=>{const a=new Env(e);a.define('第几步',i,s.t);return a;};
    const evalAt=x=>x?i=>vm.val(x,scope(i)):null,run=b=>b?i=>vm.exec(b,scope(i)):null;
    return simulate(vm,s.t,{
      horizon:()=>vm.val(s.horizon,e),byCount:s.byCount,interval:s.interval?()=>vm.val(s.interval,e):null,
      mode:s.mode,plans:s.plans.map(b=>({name:b.name,run:run(b.body)})),common:run(s.common),
      watch:evalAt(s.watch),rules:s.rules.map(b=>({t:b.t,always:b.always,check:evalAt(b.check),msg:evalAt(b.msg)})),
      ranks:s.ranks.map(b=>({t:b.t,max:b.max,label:b.value.op==='id'?b.value.name:'',value:evalAt(b.value)}))
    });
  }
  const futureRecord=obj=>new Record(new Map(Object.entries(obj)));
  function simulate(vm,t,f){
    if(vm.imagining||vm.checking)fail(t,'想象未来不能嵌套或放在约束检查里。');
    if(vm.viewMode&&!vm.tx&&f.mode!=='仅推演')fail(t,'刷新界面时只能采用 仅推演，请把实际决策放进按钮动作。');
    const read=fn=>{const prev=vm.checking;vm.checking=true;try{return fn();}finally{vm.checking=prev;}};
    const seconds=q=>{
      if(!(q instanceof Q)||!sameDim(q,quantity(1,'秒',t))||q.n<=0)fail(t,'请给出正的时间，例如 3秒 步长 500毫秒，或用 3步。');
      return q.n;
    };
    const horizon=read(f.horizon),dt=f.interval?seconds(read(f.interval)):1;
    const ratio=f.byCount?integer(horizon,t):seconds(horizon)/dt,n=Math.round(ratio);
    if(!Number.isFinite(ratio)||Math.abs(ratio-n)>1e-9||n<1||n>256||n*f.plans.length>1024)
      fail(t,'推演时长须为步长的整数倍，每个方案 1 至 256 步，合计最多 1024 步。');
    finite(vm.base.vars.get('时间').value+n*dt,t);
    const seed=vm.seed,outer=vm.tx,active=vm.active,checking=vm.checking;
    const clock=['时间','time','间隔','dt'].map(k=>vm.base.vars.get(k));
    const saved=clock.map(x=>x.value);
    const out=vm.output.length,size=vm.outSize,tr=vm.trace.length;
    const restore=()=>{
      for(const [slot,prev] of vm.tx)slot.value=prev;
      vm.tx=outer;vm.seed=seed;vm.active=active;vm.checking=checking;
      vm.output.length=out;vm.outSize=size;vm.trace.length=tr;
      clock.forEach((x,i)=>x.value=saved[i]);vm.imagining=false;
    };
    const report=[],tally={n:0};
    let best=null;
    const take=()=>{
      const writes=[];
      for(const [slot,old] of vm.tx)if(!Object.is(old,slot.value))writes.push([slot,slot.value]);
      vm.cost(writes.length+1,t);
      return {writes,seed:vm.seed,out:vm.output.slice(out),size:vm.outSize,trace:vm.trace.slice(tr)};
    };
    function better(scores){
      if(!best)return true;
      for(let i=0;i<scores.length;i++){
        const a=scores[i],b=best.scores[i];
        match(a,b,f.ranks[i].t);
        if(!equals(a,b))return f.ranks[i].max?mag(a)>mag(b):mag(a)<mag(b);
      }
      return false;
    }
    for(const plan of f.plans){
      vm.tx=new Map();vm.imagining=true;
      const trail=[];
      let first=null,violation=null,scores=[],i=0;
      try{
        for(i=1;i<=n;i++){
          vm.cost(5,t);
          clock[0].value=clock[1].value=saved[0]+i*dt;
          clock[2].value=clock[3].value=dt;
          plan.run(i);if(f.common)f.common(i);
          const observation=f.watch?read(()=>f.watch(i)):null;
          if(f.watch){
            const before=tally.n;
            encode(observation,t,tally);vm.cost(tally.n-before,t);
            trail.push(futureRecord({步:i,秒:i*dt,观测:observation}));
          }
          try{vm.validate();}catch(e){
            if(!(e instanceof XingError)||e.kind!=='违反约束')throw e;
            violation={step:i,line:e.line,msg:e.message};
          }
          for(const r of f.rules){
            if(violation||(!r.always&&i!==n))continue;
            if(!truth(read(()=>r.check(i)),r.t)){
              violation={step:i,line:r.t.line,msg:r.msg?string(read(()=>r.msg(i)),r.t):r.always?'未满足过程条件':'未满足终点条件'};
            }
          }
          if(violation)break;
          if(i===1&&f.mode==='首步')first=take();
        }
        if(!violation){
          scores=f.ranks.map(r=>{
            const value=read(()=>r.value(n));if(!numeric(value))expected(value,r.t,'数值评分');
            return value;
          });
          if(better(scores))best={name:plan.name,scores,delta:f.mode==='仅推演'?null:first||take()};
        }
        report.push(futureRecord({名称:plan.name,通过:!violation,评分:scores,轨迹:trail,
          淘汰步:violation?.step??0,行:violation?.line??0,原因:violation?.msg??''}));
      }catch(e){
        if(e instanceof XingError)e.calls.push({name:'方案 '+plan.name+' · 第 '+Math.min(i,n)+' 步',line:t.line});
        throw e;
      }finally{restore();}
    }
    const result=futureRecord({按步:f.byCount,优先级:f.ranks.map((r,j)=>(r.max?'最大':'最小')+' '+(r.label||'指标 '+(j+1))),成功:!!best,方案:best?.name??'',方式:f.mode,评分:best?.scores??[],步数:n,
      每步秒数:dt,已执行步数:best?.delta?(f.mode==='首步'?1:n):0,分支:report});
    if(best?.delta){
      const delta=best.delta;
      const apply=()=>{
        for(const [slot,value] of delta.writes)vm.assign(slot,value,t);
        vm.lastFuture=result;vm.seed=delta.seed;vm.outSize=delta.size;
        vm.output.push(...delta.out);vm.trace.push(...delta.trace);
      };
      if(outer)apply();else vm.transaction(apply,false,t,'决策 '+best.name);
    }else vm.lastFuture=result;
    return result;
  }
