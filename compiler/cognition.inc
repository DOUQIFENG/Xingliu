  // The project keeps the history, the transient edit, the branches and the
  // ongoing commitments separate. Only the experiment controller appends events.
  function cognition(projectName,history=[]){
    const clone=a=>JSON.parse(JSON.stringify(a));
    const records=clone(history);
    let past=null,present=null,future=null,actor;
    const zero=()=>({project:projectName,goal:'space',revision:0,accepted:0,failed:0,weights:Array(12).fill(0),folds:[],obligations:[],last:null});
    actor=zero();
    function freeze(v){
      if(v&&typeof v==='object'&&!Object.isFrozen(v)){Object.values(v).forEach(freeze);Object.freeze(v);}return v;
    }
    for(const [i,r] of records.entries()){
      if(r.id!==i+1||r.parent!==(i||null)||r.project!==projectName||!r.after||r.after.project!==projectName)throw Error('项目历史不连续或不属于当前项目。');
      freeze(r);actor=r.after;if(r.type==='COMMITTED'||r.type==='REVISED')past=r;
    }
    function append(type,source,payload,next={},why=''){
      const time=Date.now(),id=records.length+1;
      const priorClock=actor.clock||0;
      const delta=type==='EXPERIMENT' ? 1+(payload.impact?.changed.length||0)+(payload.results||[]).filter(t=>!t.ok).length : 1;
      const after={...actor,...next,last:id,revision:id,clock:priorClock+delta};
      const event=freeze(clone({id,type,project:projectName,source,why,parent:id-1||null,before:actor.last,after,
        basis:past?.id||null,cognitiveTime:after.clock,observedAt:present?.time||time,recordedAt:time,...payload}));
      records.push(event);actor=event.after;
      if(type==='COMMITTED'||type==='REVISED')past=event;
      return event;
    }
    function focus(r,impact){
      // The temporal edge between two observations is not a causal edge.
      const relevant=new Set(impact.changed);
      if(!relevant.size)r.issues.forEach(x=>r.nodes.filter(n=>n.file===x.file&&n.line<=x.line).slice(-1).forEach(n=>relevant.add(n.id)));
      const nodes=r.nodes.map(n=>{
        const history=actor.folds.find(f=>f.id===n.id);
        return {id:n.id,kind:n.kind,activation:relevant.has(n.id)?1:0.08,
          support:history?.success||0,opposition:history?.fail||0,observations:history?.seen||0};
      });
      const lookup=new Map(nodes.map(n=>[n.id,n]));
      for(let step=0;step<2;step++){
        const pending=new Map();
        for(const e of r.edges){
          const a=lookup.get(e.from),b=lookup.get(e.to);
          if(!a||!b)continue;
          const w=e.type==='calls'?0.63:e.type==='writes'?0.53:0.41;
          pending.set(a,Math.max(pending.get(a)||0,w*b.activation));
          pending.set(b,Math.max(pending.get(b)||0,w*a.activation));
        }
        for(const [n,a] of pending)n.activation=Math.max(n.activation,a);
      }
      const top=nodes.map(n=>({...n,priority:n.activation+0.2*(n.support+n.opposition)/(n.observations+2)}))
        .sort((a,b)=>b.priority-a.priority).slice(0,18);
      present={time:Date.now(),impact:clone(impact),top};future=null;
      return clone(top);
    }
    function predict(b,r){
      // Shared online model. Its output only schedules experiments, never proofs.
      const old=records.filter(e=>e.type==='EXPERIMENT').slice(-24);
      const experience=old.flatMap(e=>e.results.filter(t=>t.mode===b.mode).map(t=>({...t,id:e.id})));
      const match=experience.filter(a=>a.label===b.label);
      const changed=new Set(present?.impact.affected);
      const f=[1,+!!r.pending.length,+!!r.issues.length,+!!r.ast?.laws?.length,Math.min(1,b.cost.edits/3),
        +(b.mode==='fuse'),+(b.mode==='index'),+(b.mode==='formula'),+(b.mode==='tune'),
        match.filter(t=>!t.ok).length/(1+match.length),experience.filter(t=>t.ok).length/(1+experience.length),
        (b.targets||[]).some(k=>changed.has(k))?1:0];
      const dot=f.reduce((s,x,i)=>s+x*actor.weights[i],0);
      const vector=policyVector(r,b),logit=policyPredict(vector);
      const estimate=1/(1+Math.exp(-dot-Math.max(-1.5,Math.min(1.5,logit))));
      const memory=match.slice(-4).map(t=>({id:t.id,ok:t.ok,why:t.why}));
      return {f,estimate,memory,neural:!!(vector&&initialPolicy),priority:(estimate+0.25)/(1+f[9]+0.06*b.cost.edits)};
    }
    function open(plan,r){
      future=plan.branches.map(b=>({id:b.id,mode:b.mode,label:b.label,...predict(b,r)}));
      const order=future.slice().sort((a,b)=>b.priority-a.priority);
      for(const b of plan.branches){
        const g=future.find(x=>x.id===b.id);b.memory=g.memory;b.prior=g.estimate;b.neural=g.neural;b.confidence=g.estimate;
      }
      return order.map(s=>s.id);
    }
    function record(plan,r,decision){
      const weights=actor.weights.slice(),facts=plan.branches.filter(b=>b.checked);

      for(const t of facts){
        const q=future.find(s=>s.id===t.id);
        q.f.forEach((x,i)=>{weights[i]=Math.max(-5,Math.min(5,weights[i]+0.22*x*(Number(t.ok)-q.estimate)/facts.length));});
      }
      const marks=new Map(actor.folds.map(x=>[x.id,{...x}]));
      for(const x of present.top){
        const m=marks.get(x.id)||{id:x.id,success:0,fail:0,seen:0};
        const involved=facts.filter(b=>(b.targets||[]).includes(x.id)||b.mode==='baseline');
        if(!involved.length)continue;
        m.success=m.success*.94+involved.filter(b=>b.ok).length;
        m.fail=m.fail*.94+involved.filter(b=>!b.ok).length;
        m.seen=m.seen*.94+involved.length;marks.set(x.id,m);
      }
      const results=facts.map(b=>({id:b.id,label:b.label,mode:b.mode,ok:b.ok,why:b.reason||'',predicted:b.prediction,
        conditions:b.assumptions,prior:b.prior,neural:b.neural,verification:b.action,risks:b.risk,removed:b.removed,patches:b.patches,proof:b.proof,
        classification:b.ok?'matched':b.mode==='tune'?'missed_target':'refuted',methodCount:b.methods||0,experiment:b.summary,ms:b.ms,slots:b.intermediate,
        peakBytes:b.peakBytes,sourceFiles:b.patches.map(a=>a.file),counterexample:b.counterexample}));
      // Rejected hypotheses are saved as failures of these experiments. They never
      // become executed project versions and are reconsidered on a new observation.
      append('EXPERIMENT',facts.length?'runtime':'analyzer',{results,decision,impact:present.impact,unknown:true,
        question:plan.question,audit:plan.audit,failures:plan.rejected.slice(0,16),input:r.data,reason:plan.reason||''},
        {weights,folds:[...marks.values()],failed:actor.failed+facts.filter(t=>!t.ok).length},'记录可复现的实验，不改变当前源码');
    }
    function goal(g){
      if(!['speed','space','memory'].includes(g))throw Error('未知优化目标。');
      if(g!==actor.goal)append('GOAL','author',{was:actor.goal},{goal:g},'作者修改比较偏好，验证要求保持不变');
    }
    function relock(r,impact){
      if(!past||JSON.stringify(r.data)===JSON.stringify(past.snapshot))return;
      const last=records.at(-1);
      if(last?.type==='RELOCKED'&&JSON.stringify(last.input)===JSON.stringify(r.data))return;
      append('RELOCKED','editor',{input:r.data,impact,classification:'changed_context',issues:r.issues.slice(0,12),revisionOf:past.id},
        {},'源码或验收条件已变，原结论的适用范围保留在旧版本');
    }
    function submit(snapshot,before,proof,why,obligations,type='COMMITTED'){
      if(!proof.ready)throw Error('缺少复验结果。');
      future=null;
      return append(type,'author+runtime',{snapshot,beforeSnapshot:before,proof,revisionOf:past?.id||null},
        {accepted:actor.accepted+1,obligations},why);
    }
    function answer(question,value,sample,scope){
      append('ANSWERED','author',{question,value,sample,scope,experiment:actor.last}, {},'作者确认 '+sample+'，保留原始分歧以供复查');
    }
    return {focus,open,record,goal,relock,submit,answer,get actor(){return clone(actor);},get past(){return past;},
      get records(){return records.slice();},get fields(){return clone({past:past?.id||null,present,future,actor,reality:records.filter(r=>r.type==='EXPERIMENT').at(-1)?.results||[]});}};
  }
