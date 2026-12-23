  // Project front-end, branch synthesis and experiments. No IO is exposed to a candidate.
  const studio=(()=>{
    const copy=x=>JSON.parse(JSON.stringify(x)),key=x=>JSON.stringify(x);
    const now=()=>globalThis.performance?.now?.()??Date.now();
    const mid=a=>a.slice().sort((a,b)=>a-b)[Math.floor(a.length/2)];
    const uniq=a=>[...new Set(a)];
    const lanes={game:'游戏',app:'软件',web:'网页'};
    function project(value){
      const p=typeof value==='string'?{files:[{name:'主程序.xing',src:value}]}:copy(value);
      if(!Array.isArray(p.files)||!p.files.length||p.files.length>64)throw Error('项目需要 1 到 64 份源文件。');
      const names=new Set();
      for(const f of p.files){
        if(typeof f.src!=='string'||typeof f.name!=='string'||!f.name||names.has(f.name))throw Error('源文件名缺失或重复。');
        names.add(f.name);
      }
      p.name=String(p.name||'我的项目');p.trials??=[];
      if(!Array.isArray(p.trials)||p.trials.length>20)throw Error('请使用不超过 20 个验收场景。');
      if(p.files.reduce((a,b)=>a+b.src.length+1,0)>MAX_SOURCE)throw Error('合并后的项目超过 10 万字符。');
      return p;
    }
    function link(input){
      const data=project(input),lineMap=[];
      const src=data.files.map(({name,src},fileIndex)=>{
        src.split('\n').forEach((_,i)=>lineMap.push({file:name,fileIndex,line:i+1}));return src;
      }).join('\n');
      const at=t=>({...lineMap[Math.min(lineMap.length-1,Math.max(0,(t?.line||1)-1))],col:t?.col||1,global:t?.line||1});
      return {data,src,at};
    }
    function diagnose(input){
      const {data,src,at}=link(input),issues=[],nodes=[],edges=[],pending=[],tests=[];
      const note=(t,message,kind='编写检查',level='error')=>{
        if(issues.length<80)issues.push({...at(t),message,kind,level});
      };
      const report={data,src,issues,nodes,edges,pending,tests,ok:false,passed:0,total:0,at};
      let p;
      try{p=parse(src);}catch(e){note(e,e.message,e.kind);return report;}
      report.ast=p;
      report.goals=p.goals||[];report.fps=p.fps;
      for(const g of report.goals){report.passed+=g.count;report.total+=g.count;}
      const globals=new Map(),constants=new Map(),builtins=builtinNames();
      function make(id,kind,b){
        const loc=at(b.t);
        const n={id,kind,...loc,reads:[],writes:[],calls:[],fingerprint:b.goal?.signature||JSON.stringify(b,(k,v)=>k==='t'?undefined:v)};
        nodes.push(n);return n;
      }
      const declared=new Map();
      for(const b of p.body){
        if(b.op!=='bind'&&b.op!=='param')continue;
        if(globals.has(b.name))note(b.t,'「'+b.name+'」重复声明，第一次在 '+at(globals.get(b.name).t).file+'。');
        globals.set(b.name,b);
        const kind=b.val?.body?.op==='future'?'决策':b.goal?'目标':b.memory?'记忆':b.op==='param'?'参数':b.val.op==='fn'?(b.val.action?'动作':'函数'):'变量';
        declared.set(b,make(b.name,kind,b));
        if(!b.mutable&&b.op==='bind'&&b.val.op==='literal')constants.set(b.name,b.val.v);
        if(synthesis.isHole(b))pending.push(b.name);
      }
      let owner;
      const ref=(n,t,env,type='reads')=>{
        if(env.has(n))return;
        if(globals.has(n)){
          if(!owner[type].includes(n))owner[type].push(n);
          return;
        }
        if(!builtins.has(n)&&n!=='待补')note(t,'找不到「'+n+'」。'+suggest(n,[...env,...globals.keys(),...builtins]));
      };
      const lit=(a,env)=>a.op==='literal'?a.v:a.op==='id'&&!env.has(a.name)?constants.get(a.name):undefined;
      function expr(e,env,piped=0){
        if(!e)return;
        switch(e.op){
          case 'id':ref(e.name,e.t,env);break;
          case 'list':e.items.forEach(q=>expr(q,env));break;
          case 'record':e.items.forEach(([,q])=>expr(q,env));break;
          case 'str':e.parts.forEach(q=>{if(typeof q!=='string')expr(q,env);});break;
          case 'fn':{
            const a=new Set([...env,...e.params]);if(e.block)body(e.body,a,new Set(e.params));else expr(e.body,a);break;
          }
          case 'call':{
            if(e.fn.op==='id'){
              const k=e.fn.name;ref(k,e.fn.t,env,'calls');
              const f=env.has(k)?null:globals.get(k)?.val;
              if(f?.op==='fn'&&f.params.length!==e.args.length+piped)note(e.t,'「'+k+'」需要 '+f.params.length+' 个参数，这里有 '+(e.args.length+piped)+' 个。');
            }else expr(e.fn,env);
            e.args.forEach(q=>expr(q,env));break;
          }
          case 'get':{
            expr(e.x,env);expr(e.key,env);
            const x=e.x.op==='id'&&!env.has(e.x.name)&&!globals.get(e.x.name)?.mutable?globals.get(e.x.name)?.val:e.x;
            const k=lit(e.key,env);
            if(x?.op==='list'&&typeof k==='number'&&(k>=x.items.length||k< -x.items.length))note(e.t,'下标 '+k+' 超过了 '+x.items.length+' 项列表的范围。');
            break;
          }
          case 'bin':{
            expr(e.x,env);expr(e.y,env,+(e.sign==='|>'));
            if(['/','%'].includes(e.sign)&&lit(e.y,env)===0)note(e.t,'这里的除数为 0。');
            const x=lit(e.x,env),y=lit(e.y,env);
            if(['+','-'].includes(e.sign)&&numeric(x)&&numeric(y)&&!sameDim(x,y))note(e.t,'加减运算的单位不匹配。');
            break;
          }
          case 'unary':expr(e.x,env);break;
          case 'future':{
            expr(e.horizon,env);expr(e.interval,env);
            if(e.choice)expr(e.choice.values,env);
            const params=e.choice?['第几步',e.choice.name]:['第几步'];
            const step=new Set([...env,...params]);
            for(const plan of e.plans)body(plan.body,new Set(step),new Set(params));
            if(e.common)body(e.common,new Set(step),new Set(params));
            for(const r of e.rules){expr(r.check,step);expr(r.msg,step);}
            for(const r of e.ranks)expr(r.value,step);
            expr(e.watch,step);break;
          }
          case 'preview':case 'can':expr(e.task,env);expr(e.query,env);break;
        }
      }
      function body(stmts,env=new Set(),local=new Set(),top=false){
        for(const s of stmts){
          if(top)owner=declared.get(s)||make('@启动'+s.t.line+'.'+s.t.col,'启动',s);
          if(s.op==='set'){
            ref(s.name,s.t,env,'writes');
            if(!env.has(s.name)&&globals.has(s.name)&&!globals.get(s.name).mutable)note(s.t,'「'+s.name+'」是只读绑定，无法重新赋值。');
          }
          if(s.op==='bind'&&!top&&s.val.op==='fn')env.add(s.name);
          for(const n of ['val','lo','hi','step','check','a','b','msg'])expr(s[n],env);
          if(s.op==='bind'&&!top){
            if(local.has(s.name))note(s.t,'局部名称「'+s.name+'」重复声明。');
            local.add(s.name);env.add(s.name);
          }
          if(s.op==='while'&&s.check.op==='literal'&&s.check.v===true&&!s.body.some(b=>['return','break'].includes(b.op)))
            note(s.t,'循环条件恒真，请检查跳出条件。','运行风险','warn');
          if(s.body){const a=new Set(env);if(s.op==='for')a.add(s.name);body(s.body,a);}
          if(s.yes){body(s.yes,new Set(env));body(s.no,new Set(env));}
        }
      }
      try{
        body(p.body,new Set(),new Set(),true);
        for(const s of [...p.surfaces,...(p.frame?[p.frame]:[])]){
          owner=make('@'+(lanes[s.kind]||'每帧'),lanes[s.kind]||'每帧',s);
          body(s.body);
        }
        p.rules.forEach((s,i)=>{owner=make('@约束'+i,'约束',s);expr(s.check,new Set());expr(s.msg,new Set());});
        const serial=new Map();
        for(const s of [...p.cases,...p.laws]){
          const k='@'+(s.op==='law'?'保证':'样例')+'·'+s.name;
          const i=serial.get(k)||0;serial.set(k,i+1);owner=make(k+'·'+i,s.op==='law'?'保证':'样例',s);
          ref(s.name,s.t,new Set(),'calls');
        }
        // Preserve the dependency on each acceptance program, including the
        // expectation itself, even when only a scenario changes.
        for(const [i,trial] of data.trials.entries()){
          if(!trial||typeof trial!=='object')continue;
          owner=make('@验收'+(i+1)+'·'+(trial.name||trial.view||'启动'),'验收',trial);
          owner.file='project.json';owner.line=i+1;owner.fileIndex=-1;
          const atEntry=trial.view?['@'+lanes[trial.view]]:nodes.filter(n=>n.id.startsWith('@启动')||n.id==='@每帧').map(n=>n.id);
          const names=[...atEntry,...Object.keys(trial.expect?.memory||{}),...Object.keys(trial.expect?.values||{}),...Object.keys(trial.params||{})];
          for(const a of trial.steps||[])if(a?.select)names.push('@'+lanes[a.select]);
          owner.reads=uniq(names).filter(id=>nodes.some(n=>n.id===id));
        }
        for(const n of nodes)for(const k of ['calls','reads','writes'])for(const to of n[k])edges.push({from:n.id,to,type:k});
        for(const id of pending)note(globals.get(id).t,'「'+id+'」尚未补全，试试推演。','待补');
        if(!pending.length&&(p.cases.length||p.laws.length)){
          const v=ica.check(src);
          for(const row of v.log){
            const n=row.count||1;report.total+=row.total||1;report.passed+=n-(row.ok?0:1);tests.push(row);
            if(!row.ok)note({line:row.line},ica.invoke(row.name,row.args)+' 得到 '+(row.error||row.actual)+(row.law?'，违反保证。':'，预期 '+row.expected+'。'),row.law?'边界反例':'样例冲突');
          }
        }
      }catch(e){note(e,e.message,e.kind);}
      report.ok=!issues.some(x=>x.level==='error');
      return report;
    }
    function impact(old,current){
      const prev=new Map((old?.nodes||[]).map(n=>[n.id,n.fingerprint]));
      const next=new Map(current.nodes.map(n=>[n.id,n.fingerprint]));
      const changed=uniq([...prev.keys(),...next.keys()]).filter(k=>prev.get(k)!==next.get(k));
      const seen=new Set(changed),edges=[...(old?.edges||[]),...current.edges],routes=[];
      for(const id of seen){
        for(const e of edges){
          // A changed writer can also affect readers of its state.
          const other=e.to===id?e.from:e.from===id&&(e.type==='writes'||/^@(保证|样例|验收)/.test(id))?e.to:null;
          if(other&&!seen.has(other)){seen.add(other);routes.push({cause:id,effect:other,relation:e.type});}
        }
      }
      return {changed,affected:[...seen],routes};
    }
    function rewrite(r,edits){
      const c=copy(r.data),patches=[];
      for(const e of edits.slice().sort((a,b)=>b.line-a.line)){
        const loc=r.at(e),f=c.files[loc.fileIndex],lines=f.src.split('\n'),before=lines[loc.line-1];
        const after=e.text;lines[loc.line-1]=after;f.src=lines.join('\n');
        patches.push({file:f.name,line:loc.line,before,after});
      }
      return {candidate:c,patches};
    }
    function changeFormula(r,b,expr){
      const span=synthesis.rangeFor(r.src,b);
      const column=span.offset-r.src.lastIndexOf('\n',span.offset-1)-1;
      const line=r.src.split('\n')[span.line-1];
      return {line:span.line,text:line.slice(0,column)+expr+line.slice(column+span.old.length)};
    }
    /* PORTABLE */
    /* AUDIT */
    function spec(r,previous){
      const p=r.ast,result={targets:[],branches:[],rejected:[],unknown:true,question:null,exhausted:false};
      if(!p)return result;
      const facts=synthesis.facts(p),targets=r.pending.slice();
      if(!targets.length){
        const bad=uniq(r.tests.filter(row=>!row.ok).map(row=>row.name));
        if(bad.length){
          const s=synthesis.slice(p);
          targets.push(...bad.filter(a=>!bad.some(b=>a!==b&&s.affected(b).includes(a))));
        }
      }
      if(!targets.length)return result;
      if(targets.length>4){result.exhausted=true;result.reason='一次最多联合推演四个出错的公式。';return result;}
      const defs=targets.map(n=>p.body.find(b=>b.name===n));
      const filled=rewrite(r,defs.map(b=>changeFormula(r,b,'0')));
      const placeholder=parse(link(filled.candidate).src);
      const model=synthesis.slice(placeholder);
      const choices=[];
      for(const b of defs){
        const rows=facts.filter(a=>a.name===b.name).sort((x,y)=>x.key.localeCompare(y.key)),params=b.val.params;
        result.targets.push(b.name);
        if(rows.length<2){result.reason='请给「'+b.name+'」至少两个不同输入的样例。';return result;}
        const options=[];
        for(const expr of proposals(b,rows,previous)){
          if([...expr.matchAll(/([\p{L}_][\p{L}\d_]*)\s*\(/gu)].some(m=>params.includes(m[1])||model.source.has(m[1])))continue;
          try{
            model.replace(b.name,expr);
            const fail=model.run(rows,true).find(k=>!k.ok);
            if(fail)result.rejected.push({name:b.name,expr,why:fail});
            else options.push(expr);
          }catch(e){result.rejected.push({name:b.name,expr,why:{error:e.message}});}
        }
        choices.push({b,rows,params,options});
      }
      const tried=new Set();
      function join(i,exprs){
        if(i!==choices.length){
          for(const expr of choices[i].options){
            if(tried.size>=48){result.exhausted=true;break;}
            join(i+1,[...exprs,expr]);
          }return;
        }
        if(tried.has(key(exprs)))return;
        tried.add(key(exprs));
        const patch=rewrite(r,exprs.map((s,j)=>changeFormula(r,defs[j],s)));
        result.branches.push({...patch,label:exprs.join('  ·  '),mode:'formula',exprs,ok:true,targets:targets.slice()});
      }
      join(0,[]);
      return result;
    }
    function questionAfterExperiments(r,result){
      const viable=result.branches.filter(b=>b.mode==='formula'&&b.ok&&b.checked);
      if(viable.length<2)return;
      const facts=synthesis.facts(r.ast),model=synthesis.slice(parse(link(viable[0].candidate).src));
      for(const [i,name] of result.targets.entries()){
        const b=r.ast.body.find(b=>b.name===name),params=b.val.params;
        const rows=facts.filter(a=>a.name===name).sort((x,y)=>x.key.localeCompare(y.key));
        const probe=synthesis.points(rows,params.length);
        const candidates=viable.map(c=>{
          model.replace(b.name,c.exprs[i]);return {expr:c.label,forecast:probe.map(v=>{try{return model.call(b.name,v);}catch(_){return null;}})};
        });
        const q=synthesis.discriminate(candidates,probe);
        if(q){
          const gain=1-q.score/viable.length**2;
          const value=gain/(1+0.03*q.args.length+0.001*q.args.reduce((n,v)=>n+Math.abs(v),0));
          if(!result.question||value>result.question.value)result.question={...q,name:b.name,gain,value};
        }
      }
      return result;
    }
    // Only transform pure, single-argument map/filter sums. No user code is
    // substituted into executable JS and no name from another scope is captured.
    function pipeline(r,b){
      const fn=b.val,call=(node,names,n)=>node?.op==='call'&&node.fn.op==='id'&&names.includes(node.fn.name)&&node.args.length===n;
      if(fn?.op!=='fn'||fn.action||fn.block||fn.params.length!==1||!call(fn.body,['求和','sum'],1))return;
      const input=fn.params[0],root=fn.body.args[0];
      const map=call(root,['映射','map'],2)?root:null,base=map?map.args[0]:root;
      const filter=call(base,['筛选','filter'],2)?base:null;
      const first=filter?filter.args[0]:base;
      if((!map&&!filter)||first.op!=='id'||first.name!==input)return;
      const taken=new Set([...fn.params,...r.nodes.map(n=>n.id)]);
      for(const x of [fn.body,map,filter])if(x&&taken.has(x.fn.name))return;
      if(taken.has('长度'))return;
      function local(k){while(taken.has(k))k+='_';taken.add(k);return k;}
      const item=local('本项'),sum=local('累计'),index=local('下标'),length=local('总数');
      function print(e,arg){
        if(e.op==='id'&&e.name===arg)return item;
        if(e.op==='literal'&&typeof e.v==='number')return String(e.v);
        if(e.op==='unary')return '('+e.sign+print(e.x,arg)+')';
        if(e.op==='bin'&&!['|>','..'].includes(e.sign))return '('+print(e.x,arg)+' '+e.sign+' '+print(e.y,arg)+')';
        if(e.op==='call'&&e.fn.op==='id'&&['最大','最小','绝对值','限制','取整','四舍五入','向上','平方根','正弦','余弦'].includes(e.fn.name)&&!taken.has(e.fn.name)&&e.fn.name!==arg)
          return e.fn.name+'('+e.args.map(v=>print(v,arg)).join(', ')+')';
        throw Error('超出纯表达式范围');
      }
      function arrow(node){
        const f=node.args[1];if(f.op!=='fn'||f.block||f.params.length!==1)throw Error('需要单参数表达式');
        return print(f.body,f.params[0]);
      }
      const pred=filter?arrow(filter):'',value=map?arrow(map):item;
      const origin=r.src.split('\n')[b.t.line-1];
      const span=synthesis.rangeFor(r.src,b),post=origin.slice(span.end-r.src.lastIndexOf('\n',span.offset-1)-1);
      const update=sum+' += '+value,step=pred?'如果 '+pred+' { '+update+' }':update;
      const intro='函数 '+b.name+'('+input+') {\n  变量 '+sum+' = 0\n';
      const finish='\n  返回 '+sum+'\n}'+post;
      return [
        intro+'  遍历 '+item+' 在 '+input+' {\n    '+step+'\n  }'+finish,
        intro+'  令 '+length+' = 长度('+input+')\n  变量 '+index+' = 0\n  当 '+index+' < '+length+' {\n    令 '+item+' = '+input+'['+index+']\n    '+step+'\n    '+index+' += 1\n  }'+finish
      ];
    }
    function strategies(r){
      const entries=[{...rewrite(r,[]),mode:'baseline',label:'当前写法',ok:true}];
      const pairs=[];
      for(const b of r.ast.body){
        let edits;
        try{edits=pipeline(r,b);}catch(_){continue;}
        if(edits)pairs.push({name:b.name,line:b.t.line,edits});
      }
      if(pairs.length){
        for(let i=0;i<2;i++){
          entries.push({...rewrite(r,pairs.map(p=>({line:p.line,text:p.edits[i]}))),
            mode:['fuse','index'][i],label:['单次遍历','索引循环'][i],ok:true,targets:pairs.map(p=>p.name)});
        }
      }
      // A parameter exploration is distinct from an equivalent implementation.
      // It needs user-supplied behavioral checks, never an unconstrained speed goal.
      if(r.data.explore?.name){
        const q=r.data.explore,d=r.ast.body.find(b=>b.op==='param'&&b.name===q.name);
        if(!d||d.val.op!=='literal'||typeof d.val.v!=='number')throw Error('待调参数需要是已声明的普通数值参数。');
        const t=d.val.t,line=r.src.split('\n')[t.line-1],k=t.col-1;
        for(const n of uniq(q.values||[]).slice(0,8)){
          if(!Number.isFinite(n)||n===d.val.v)continue;
          const text=line.slice(0,k)+n+line.slice(k+t.end-t.start);
          entries.push({...rewrite(r,[{line:t.line,text}]),mode:'tune',label:q.name+' = '+n,ok:true,targets:[q.name]});
        }
      }
      return entries;
    }
    function imagine(input,previous){
      const r=diagnose(input);
      const unknown={id:'?',state:'PENDING_REALITY',hypothesis:'当前搜索范围之外仍可能有其它实现。',action:'补充边界或场景后重新推演'};
      let plan={branches:[],rejected:[],unknown:true,openAlternative:unknown,targets:[]};
      try{
        if(!r.ast)return {...plan,reason:'请先解决语法问题。'};
        if(r.ok)plan.branches=strategies(r);
        else plan=spec(r,previous);
      }catch(e){plan.reason=e.message;}
      if(!plan.branches.length&&!plan.reason)plan.reason='当前约束下没有找出可验证的候选，请检查反例或补充样例。';
      plan.openAlternative=unknown;
      const workloads={baseline:'保持现有执行方式',fuse:'将筛选、映射和求和合为一次遍历',index:'用下标逐个访问元素，不生成中间列表',formula:'根据已知样例推测函数体',tune:'修改参数后回放相同输入'};
      for(const [j,c] of plan.branches.entries()){
        c.id='F'+(j+1);c.state='PROPOSED';c.hypothesis=workloads[c.mode];
        c.prediction=c.mode==='formula'?'符合已给样例与保证':c.mode==='tune'?'给定回放达到验收要求':'对给定回放保持全部可观察输出';
        c.risk=c.mode==='formula'?'边界之外的规律未知':c.mode==='tune'?'验收范围外的行为可能改变':'数值边界、异常顺序和计算预算可能改变';
        c.falsifier='出现反例、运行失败或与目标结果不符';
        c.assumptions=c.mode==='fuse'||c.mode==='index'?['纯数值列表','无副作用表达式']:['当前源码与测试未改变'];
        c.action='在独立实例中复核声明、输入轨迹和各入口';c.confidence=null;
        c.cost={edits:c.patches.length,scenarios:c.candidate.trials.length};
      }
      return plan;
    }
    function defaults(p){
      return p.surfaces.length?p.surfaces.map(s=>({name:lanes[s.kind]+'启动',view:s.kind,steps:s.kind==='game'?[{tick:1}]:[]})):[{name:'启动',steps:p.frame?[{tick:1}]:[]}];
    }
    function fieldsMatch(actual,expected,what){
      for(const [k,v] of Object.entries(expected||{})){
        const got=actual[k];
        const ok=v&&typeof v==='object'&&!Array.isArray(v)&&('min'in v||'max'in v)?
          typeof got==='number'&&got>=(v.min??-Infinity)&&got<=(v.max??Infinity):key(v)===key(got);
        if(!ok)throw Error(what+'「'+k+'」得到 '+key(got)+'，要求 '+key(v));
      }
    }
    function witnesses(p){
      const trials=p.data.trials,scenarios=defaults(p.ast).concat(trials);
      let actions=0,observations=0;
      if(p.data.explore&&(!Array.isArray(p.data.explore.values)||p.data.explore.values.length>8))throw Error('探索请提供不超过 8 个参数值。');
      for(const s of scenarios){
        if(!s||typeof s!=='object'||!Array.isArray(s.steps||[]))throw Error('场景格式错误。');
        if(s.view&&!p.ast.surfaces.some(v=>v.kind===surfaceNames[s.view]))throw Error('不存在入口 '+s.view);
        if(s.expect){
          for(const k of Object.keys(s.expect)){
            if(!['memory','values','output','contains','shapes','rev'].includes(k))throw Error('未知验收字段 '+k);
            const value=s.expect[k];
            if(['values','memory'].includes(k)){
              if(!value||typeof value!=='object'||Array.isArray(value))throw Error(k+' 需要字段和值。');
              observations+=Object.keys(value).length;
            }else if(k==='contains'){
              if(typeof value!=='string'||!value)throw Error('界面验收需要非空文本。');observations++;
            }else observations++;
          }
        }
        for(const a of s.steps||[]){
          if(!a||typeof a!=='object'||['event','tick','select','undo','redo'].filter(k=>k in a).length!==1||('reject'in a&&(!('event'in a)||typeof a.reject!=='string'||!a.reject)))throw Error('场景中有无法识别的步骤。');
          if('dt'in a&&(!Number.isFinite(a.dt)||a.dt<0))throw Error('帧间隔必须是有限非负数。');
          if('tick'in a&&(!Number.isInteger(a.tick)||a.tick<1||a.tick>240))throw Error('帧数需要在 1 到 240 之间。');
          if(a.reject)observations++;actions+=a.tick||1;
        }
      }
      if(actions>480)throw Error('单次对照最多 480 步。');
      return {scenarios,observations};
    }
    function executable(src,interpreter=false){
      // Validate before timing. Setup and sample verification are separate
      // from the repeated isolated workloads that measure candidate execution.
      const p=interpreter?parse(src):compile(src);
      if(interpreter)ica.assertProgram(p);
      return {...p,cases:[],laws:[],pending:null};
    }
    function playback(program,scenarios,observe=true){
      let intermediate=0,commands=0;
      const traces=[],outcomes=[];
      for(const s of scenarios){
        const changes=[];let frameOps=0;
        const push=(...v)=>{
          if(++commands>500000)throw Error('回放图元过多，请缩短验收轨迹。');
          frameOps++;
          if(observe)changes.push(v);
        };
        const opts={seed:s.seed??17,params:s.params||{},view:s.view,state:s.state,input:s.input,
          draw:{emit:push,clear(){frameOps=0;if(observe)changes.push(['clear']);}},tone:(...v)=>push('sound',v),sound:(...v)=>push('audio3',v)};
        try{
          const v=new Runtime(program,opts);
          const snap=()=>{if(observe)changes.push(['step',v.current?.kind||'',v.snapshot(),v.output.slice(),v.ui,v.rev]);};
          snap();
          for(const a of s.steps||[]){
            if('tick'in a){
              if(!v.animated)throw Error('当前入口不能执行帧回放。');
              for(let k=0;k<a.tick;k++)v.frame(a.dt??1/60,{...a.pointer,taps:k?[]:a.pointer?.taps,tap:!!a.pointer?.tap&&!k});
            }else if('event'in a){
              const id=typeof a.event==='string'?lookup(v.ui,a.event):a.event;
              let failure=null;
              try{v.dispatch(id,a.input);}catch(e){failure=e;}
              if(a.reject){
                if(!failure||failure.kind!=='违反约束'||failure.message!==a.reject)throw Error('预期操作被拒绝，原因应为「'+a.reject+'」。');
                if(observe)changes.push(['reject',failure.message]);
              }else if(failure)throw failure;
            }else if(a.select)v.select(a.select);
            else if(a.undo||a.redo){if(!v.travel(!!a.redo,{}))throw Error('没有可撤销或重做的动作。');if(v.visual)v.render();}
            else throw Error('无效交互步骤。');
            snap();
          }
          const ex=s.expect||{},values=Object.create(null);
          for(const n of Object.keys(ex.values||{}))values[n]=v.main.get(n,{}).value;
          fieldsMatch(v.snapshot(),ex.memory,'记忆');fieldsMatch(values,ex.values,'变量');
          if('output'in ex&&key(ex.output)!==key(v.output))throw Error('输出 '+key(v.output)+' 与预期 '+key(ex.output)+' 不一致。');
          if(ex.contains&&!key(v.ui).includes(ex.contains))throw Error('界面缺少「'+ex.contains+'」。');
          if('shapes'in ex&&v.shapes!==ex.shapes)throw Error('绘图数为 '+v.shapes+'，要求 '+ex.shapes);
          if('rev'in ex&&v.rev!==ex.rev)throw Error('提交次数与预期不符。');
          intermediate+=v.intermediate;
          if(observe){
            const persistent=[...v.main.vars].filter(([,slot])=>slot.mutable&&!(slot.value instanceof Fn))
              .map(([n,slot])=>[n,encode(slot.value,{}, {n:0})]);
            changes.push(['vars',persistent]);
            if(v.lastFuture)changes.push(['decision',encode(v.lastFuture,{},{n:0}),v.seed]);
            traces.push(key(changes));outcomes.push({name:s.name||s.view||'启动',state:v.snapshot(),output:v.output,values,rev:v.rev,shapes:v.shapes});
          }
        }catch(e){throw Error('「'+(s.name||s.view||'启动')+'」'+e.message);}
      }
      return {traces,intermediate,commands,outcomes};
    }
    function lookup(nodes,label){
      const list=[];
      function walk(ns){for(const n of ns||[]){if(n.label===label&&typeof n.id==='number')list.push(n.id);if(n.children)walk(n.children);}}
      walk(nodes);
      if(list.length!==1)throw Error('找不到唯一控件「'+label+'」。');
      return list[0];
    }
    function test(projectData,parallel=true){
      const r=diagnose(projectData);
      if(!r.ok)throw Error(r.issues.find(x=>x.level==='error').message);
      const {scenarios,observations}=witnesses(r),p=executable(r.src);
      const actual=playback(p,scenarios);
      let methods=1;
      if(parallel&&p.backend==='js'){
        const other=playback(executable(r.src,true),scenarios);
        if(key(actual.traces)!==key(other.traces))throw Error('编译与解释的可观察行为不同。');
        methods=2;
      }
      return {r,scenarios,observations,p,actual,methods};
    }
    function benchmark(p,scenarios,count=9){
      const times=[],job=()=>playback(p,scenarios,false);
      job();job();
      for(let i=0;i<count;i++){
        const start=now();job();times.push(now()-start);
      }
      return {ms:mid(times),times};
    }
    function choose(plan,goal){
      const good=plan.branches.filter(b=>b.ok&&b.checked);
      const metric=goal==='memory'?'peakBytes':goal==='speed'?'ms':'intermediate';
      if(!good.length)return {op:'WAIT',why:plan.reason||'没有方案通过全部检查。'};
      if(!good.some(b=>b.proof?.distinctSpecifications))return {op:'WAIT',why:'程序能启动，还需要样例、保证或验收场景来确定结果。'};
      if(plan.exhausted)return {op:'WAIT',why:'分支达到预算上限，请缩小问题。'};
      if(good.some(b=>b.mode==='formula')&&good.length>1)return {op:'QUESTION',why:'有多个公式能通过，请补充真实期望。'};
      const originals=good.find(b=>b.mode==='baseline');
      if(good.some(b=>b[metric]==null)&&good.length>1)return {op:'WAIT',why:'当前环境未提供进程内存测量，请在命令行运行。'};
      good.sort((a,b)=>(a[metric]-b[metric])||(a.patches.length-b.patches.length));
      let best=good[0],why='已通过当前验收。';
      if(originals){
        const margin=goal==='speed'?0.05:goal==='memory'?0.02:0;
        if(best!==originals&&best[metric]>=originals[metric]*(1-margin))best=originals;
        if(best===originals)why='当前实现已通过，没有测得足够的改进。';
        else why=goal==='speed'?'本轮运行中位耗时更低。':goal==='memory'?'独立进程的峰值驻留内存更低。':'筛选和映射生成的中间列表元素更少。';
      }
      return {op:'ANSWER',id:best.id,why,metric};
    }
    function evidence(r,measured){
      const unique=new Map();
      for(const g of r.goals||[]){
        const loc=r.at({line:g.line});
        unique.set(g.signature,{spec:g.signature,kind:'目标',file:loc.file,line:loc.line,scope:g.count,source:'author'});
      }
      for(const t of r.tests){
        const loc=r.at({line:t.line});
        const data=t.law?JSON.stringify(r.ast.laws.find(l=>l.t.line===t.line),(k,v)=>k==='t'?undefined:v):key([t.name,t.args,t.expected]);
        unique.set(data,{spec:data,kind:t.law?'保证':'样例',file:loc.file,line:loc.line,scope:t.total||1,source:'author'});
      }
      for(const t of r.data.trials)if(Object.entries(t.expect||{}).some(([k,v])=>!['memory','values'].includes(k)||Object.keys(v).length)||t.steps?.some(a=>a.reject)){
        const {name,...body}=t;
        unique.set(key(body),{spec:key(body),kind:'场景',name:name||'验收',source:'author'});
      }
      return {sources:[...unique.values()],distinctSpecifications:unique.size,sourceFamilies:unique.size?1:0,
        methods:measured.methods,declaredInputs:r.passed,assertions:measured.observations,scenarios:measured.scenarios.length};
    }
    function session(name,records=[],opts={}){
      const ledger=cognition(name,records);
      let draft=null,last=null,active=null;
      const look=input=>{
        const r=diagnose(input);
        if(r.data.name!==name)throw Error('项目名称与历史不符。');
        const prior=ledger.past?diagnose(ledger.past.snapshot):last;
        const changes=impact(prior,r),top=ledger.focus(r,changes);
        draft=key(r.data);last=r;active=null;
        const old=ledger.past?.snapshot;
        const invalid=!!old&&draft!==key(old);
        return {ok:r.ok,issues:r.issues,goals:r.goals||[],fps:r.fps,nodes:r.nodes.map(({fingerprint,...n})=>n),edges:r.edges,tests:r.tests,
          targets:r.pending,passed:r.passed,total:r.total,changes,top,invalid,previous:ledger.past?.id||null,
          obligations:ledger.actor.obligations};
      };
      function study(input,goal=ledger.actor.goal){
        const initial=now(),observed=look(input),r=last;
        ledger.goal(goal);
        if(observed.invalid)ledger.relock(r,observed.changes);
        const plan=imagine(r.data,ledger.past?.snapshot),order=ledger.open(plan,r);
        const orderWithControl=plan.branches.some(b=>b.mode==='baseline')?uniq(['F1',...order]):order;
        let control=null;
        const start=now(),limit=opts.limit??6500;
        let measured=0;
        for(const id of orderWithControl){
          const b=plan.branches.find(x=>x.id===id);
          if(now()-start>limit||measured>=(opts.maxExperiments||12)){
            plan.exhausted=true;b.ok=false;b.state='PENDING_REALITY';b.reason='本轮预算已用完，本分支未测。';continue;
          }
          measured++;b.checked=true;b.state='SIMULATED';
          try{
            const trial=test(b.candidate);
            b.state='TESTABLE';
            if(b.mode==='baseline')control=trial.actual.traces;
            else if(['index','fuse'].includes(b.mode)&&(!control||key(control)!==key(trial.actual.traces)))throw Error('与原版回放结果不同或原版缺少有效参照。');
            if(b.mode==='tune'&&!trial.observations)throw Error('调参需要可核验的场景目标。');
            const proof=evidence(trial.r,trial);
            b.removed=ledger.actor.obligations.filter(old=>!proof.sources.some(t=>t.spec===old.spec));
            if(!proof.distinctSpecifications&&b.mode!=='baseline')throw Error('缺少作者提供的验收条件，不能推荐改写。');
            const stats=benchmark(trial.p,trial.scenarios,opts.repeats||7);
            Object.assign(b,{...stats,intermediate:trial.actual.intermediate,commands:trial.actual.commands,
              methods:trial.methods,proof,summary:trial.actual.outcomes,passed:trial.r.passed,total:trial.r.total,
              state:'VERIFIED',ok:true,backend:trial.p.backend||'interpreter'});
            if(opts.profile)Object.assign(b,opts.profile(copy(b.candidate)));
          }catch(e){b.reason=e.message;b.state='CONFLICTED';b.ok=false;b.counterexample=e.message;}
        }
        questionAfterExperiments(r,plan);
        let decision=choose(plan,goal);
        if(!plan.exhausted&&plan.branches.some(t=>t.ok&&t.mode==='baseline')){
          plan.audit=audit(r,ledger.past?.snapshot);
          if(plan.audit.finding){
            plan.question=plan.audit.finding.question;
            decision={op:'QUESTION',why:'当前检查全部通过，但另一种算法也符合规则。请确认一个能区分它们的结果。'};
          }
        }
        ledger.record(plan,r,decision);
        const operations=['REMEMBER','IMAGINE',...(measured?['EXPERIMENT','COMPARE']:[]),decision.op];
        const answer={observed,plan,decision,operations,order:orderWithControl,goal,elapsed:now()-initial,actor:ledger.actor};
        active=copy(answer);return copy(answer);
      }
      function answer(input,answer){
        if(!active||draft!==key(project(input)))throw Error('草稿已改变，请重新推演。');
        const q=active.plan.question;
        if(!q||active.decision.op!=='QUESTION'||!Number.isFinite(answer)||Math.abs(answer)>1e12)throw Error('需要有效的数值答案。');
        const work=project(input),fileIndex=active.observed.nodes.find(n=>n.id===q.name).fileIndex;
        const f=work.files[fileIndex],sample='样例 '+ica.invoke(q.name,q.args)+' => '+answer;
        f.src=f.src.trimEnd()+'\n'+sample;
        const ast=parse(link(work).src);synthesis.facts(ast);
        ledger.answer(q,answer,sample,active.plan.audit?.finding?.disagreements||null);
        active=null;
        return {fileIndex,project:work,sample};
      }
      function commit(input,id,reason=''){
        if(!active||draft!==key(project(input)))throw Error('项目或验收条件已变化，请重新推演。');
        if(active.plan.audit?.finding)throw Error('发现尚未解决的行为分歧，请先回答或补充规则。');
        const b=active.plan.branches.find(b=>b.id===id);
        if(!b?.ok||b.state!=='VERIFIED'||active.plan.exhausted)throw Error('方案尚未通过复验。');
        if(b.mode==='formula'&&active.decision.op!=='ANSWER')throw Error('请先解决有歧义的样例。');
        const trial=test(b.candidate);
        if(['index','fuse'].includes(b.mode)&&key(test(input).actual.traces)!==key(trial.actual.traces))throw Error('实际回放与原实现不符，未写入。');
        const proof=evidence(trial.r,trial);
        if(!proof.distinctSpecifications)throw Error('请先添加样例、保证或验收场景，再建立已验证版本。');
        if(b.removed.length&&!String(reason||'').trim())throw Error('已有验收被删除或替换，请注明变更原因后再采用。');
        const proofData={...proof,ready:true,removed:b.removed,branch:id,label:b.label,changes:b.patches,mode:b.mode,
          outcome:trial.actual.outcomes,previousGoal:active.goal,previousExperiment:ledger.actor.last};
        const event=ledger.submit(b.candidate,last.data,proofData,reason||'作者采用并重新验证',proof.sources);
        active=null;last=trial.r;draft=key(b.candidate);
        return {id:event.id,project:copy(b.candidate),proof:copy(proofData)};
      }
      function restore(input,id){
        const record=ledger.records.find(e=>e.id===id&&['COMMITTED','REVISED'].includes(e.type));
        if(!record||project(input).name!==name)throw Error('找不到该项目已验证的版本。');
        const work=copy(record.snapshot),trial=test(work),proof=evidence(trial.r,trial);
        if(!proof.distinctSpecifications)throw Error('旧版本缺少验收。');
        const reason='复验后恢复第 '+id+' 次事件保存的完整项目和当时验收条件';
        const event=ledger.submit(work,project(input),{...proof,ready:true,restoredFrom:id},reason,proof.sources,'REVISED');
        active=null;last=trial.r;draft=key(work);
        return {id:event.id,project:work,restoredFrom:id};
      }
      return {look,study,answer,commit,restore,history:()=>copy(ledger.records),fields:()=>ledger.fields};
    }
    return Object.freeze({snapshots,portable,audit,policyVector,policyPredict,project,link,diagnose,impact,imagine,test,session,playback,executable,benchmark,witnesses,choose});
  })();
