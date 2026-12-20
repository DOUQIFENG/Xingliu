  // ICA Zero-inspired example-driven programming. No hosted model or network.
  // Source examples, candidate predictions, test reports and edits are separate data.
  let synthesis;
  const ica=(()=>{
    const safeMath=new Set('最大 max 最小 min 限制 clamp 取整 floor 向上 ceil 四舍五入 round 绝对值 abs 平方根 sqrt 正弦 sin 余弦 cos'.split(' '));
    const fmt=n=>String(n);
    const invoke=(name,args)=>name+'('+args.map(String).join(', ')+')';
    const same=(x,y)=>Number.isFinite(x)&&Number.isFinite(y)&&Math.abs(x-y)<=1e-9;
    const isHole=b=>b?.val?.op==='fn'&&!b.val.block&&b.val.body?.op==='id'&&b.val.body.name==='待补';
    const issue=(t,msg,hint='')=>{throw new XingError(msg,t,hint,'样例验证');};
    function facts(p){
      const unique=new Map(),rows=[];
      if(p.cases.length>64)issue(p.cases[64].t,'每次最多核对 64 条样例。');
      for(const item of p.cases){
        const {name,args,expected,t}=item,key=JSON.stringify([name,...args]);
        if(unique.has(key)){
          const earlier=unique.get(key);
          if(earlier.expected!==expected)issue(t,'同一输入出现矛盾。第 '+earlier.line+' 行要求 '+earlier.expected+'，第 '+t.line+' 行要求 '+expected+'。','请先更正预期。重复输入不能给候选增加支持。');
          continue;
        }
        const entry={name,args,expected,line:t.line,key};
        rows.push(entry);unique.set(key,entry);
      }
      return rows;
    }
    // Build an isolated executable closure of the exact declarations under test.
    // No startup statements, application events, memory, IO or arbitrary callbacks.
    function slice(p,target=null){
      const source=new Map(),picked=new Set(),visiting=new Set(),graph=new Map(),duplicate=new Set();
      for(const b of p.body)if(b.name&&(b.op==='bind'||b.op==='param')){
        if(source.has(b.name))duplicate.add(b.name);source.set(b.name,b);
      }
      function need(name,t){
        const b=source.get(name);
        if(!b||duplicate.has(name)||b.op!=='bind'||b.mutable||b.val.op!=='fn'||b.val.block||b.val.action||builtinNames().has(name))
          issue(t,'「'+name+'」需要是一个独立的数值表达式函数。','样例仅检查无副作用的公式，例如 函数 总价(单价, 件数) = 单价 * 件数。');
        if(visiting.has(name))issue(t,'样例暂不支持递归依赖「'+name+'」。');
        if(picked.has(name))return;
        if(visiting.size>=12)issue(t,'样例的函数依赖层数过多。');
        const deps=new Set();graph.set(name,deps);visiting.add(name);
        const vars=new Set(b.val.params);
        function walk(e){
          switch(e.op){
            case 'objective':return;
            case 'literal':if(typeof e.v==='number')return;break;
            case 'id':if(vars.has(e.name))return;
              if(e.name==='待补')issue(e.t,'「'+name+'」尚未补全。','点击推演，或自己补上函数体。');
              break;
            case 'unary':if(['+','-'].includes(e.sign))return walk(e.x);break;
            case 'bin':if(['+','-','*','/','%','**','^'].includes(e.sign)){walk(e.x);walk(e.y);return;}break;
            case 'call':
              if(e.fn.op!=='id'||vars.has(e.fn.name))break;
              if(!safeMath.has(e.fn.name)){deps.add(e.fn.name);need(e.fn.name,e.t);}
              else if(source.has(e.fn.name))issue(e.t,'样例不能使用被遮蔽的内置函数。');
              for(const arg of e.args)walk(arg);return;
          }
          issue(e.t,'样例函数只能使用数值、参数、算术和可验证的纯函数。','把状态修改和绘制留在调用公式的动作或入口中。');
        }
        if(name!==target)walk(b.val.body);
        picked.add(name);visiting.delete(name);
      }
      for(const row of [...p.cases,...(p.laws||[])]){
        need(row.name,row.t);
        if(source.get(row.name).val.params.length!==row.args.length)issue(row.t,'「'+row.name+'」的样例参数个数不符。');
      }
      const body=p.body.filter(b=>b.op==='bind'&&picked.has(b.name));
      const vm=new Runtime({body,surfaces:[],rules:[],frame:null},{budget:50000,seed:1});
      const slots=new Map([...picked].map(k=>[k,vm.main.get(k).value]));
      function replace(name,expr){
        const parser=new Parser(lex(expr));
        const node=parser.expr();parser.need('eof');
        // Fn instances are copies. Only this temporary runtime changes.
        slots.get(name).body=node;
      }
      const call=(name,args)=>{
        vm.resetBudget();vm.budget=4096;
        const n=vm.call(slots.get(name),args,{});
        if(typeof n!=='number'||!Number.isFinite(n))issue({},'样例函数必须返回有限数字。');
        return n;
      };
      const run=(rows,short=false)=>{
        const log=[];
        for(const r of rows){
          let actual=null,error='';
          try{actual=call(r.name,r.args);}catch(e){error=e.message;}
          const ok=!error&&same(actual,r.expected);
          log.push({...r,actual,error,ok});
          if(short&&!ok)break;
        }
        return log;
      };
      const affected=name=>{
        const set=new Set([name]);
        do{const prev=set.size;for(const [n,deps] of graph)if([...deps].some(k=>set.has(k)))set.add(n);
          if(prev===set.size)break;
        }while(true);
        return [name,...[...source.keys()].filter(k=>k!==name&&set.has(k))];
      };
      const predicate=(params,values,result,expr)=>{
        const env=new Env(vm.base);
        params.forEach((n,i)=>env.define(n,values[i],expr.t));env.define('结果',result,expr.t);
        vm.resetBudget();vm.budget=4096;
        return truth(vm.val(expr,env),expr.t);
      };
      return {run,replace,call,affected,source,predicate};
    }
    function checkProgram(p){
      const missing=p.body.find(isHole);
      if(missing)issue(missing.t,'「'+missing.name+'」尚未补全。','为函数填写样例并推演，或自己补全这行公式。');
      const rows=facts(p),s=slice(p),log=[...s.run(rows),...lawChecks(p,s)];
      return {ok:log.every(r=>r.ok),log,ignored:p.cases.length-rows.length};
    }
    function assertProgram(p){
      const report=checkProgram(p),bad=report.log.find(r=>!r.ok);
      if(bad?.law)issue({line:bad.line},invoke(bad.name,bad.args)+' 违反保证，得到 '+(bad.error||fmt(bad.actual))+'。','请检查函数及其输入边界。');
      if(bad)issue({line:bad.line},invoke(bad.name,bad.args)+' 应为 '+fmt(bad.expected)+'，实际为 '+(bad.error||fmt(bad.actual))+'。','核对公式或样例。点击推演查看能通过全部样例的替代写法。');
      return report;
    }
    const check=src=>checkProgram(parse(src));
    // Bounded expression grammar. Candidates depend on the parameter symbols and
    // observed values. No function names, project names or expected answers are special.
    function grammar(vars,rows){
      const set=new Set(),put=x=>set.add(x),diff=x=>{
        put(x);put('最大(0, '+x+')');put('最大(1, '+x+')');put('绝对值('+x+')');
      };
      for(const a of vars)put(a);
      const [a,b,c]=vars;
      if(vars.length===1){
        for(const x of ['-'+a,a+' * '+a,'绝对值('+a+')','取整('+a+')','四舍五入('+a+')','平方根('+a+')'])put(x);
        for(const k of [0,1,10,100,...new Set(rows.map(r=>r.expected))].slice(0,14)){
          put('最小('+k+', '+a+')');put('最大('+k+', '+a+')');
        }
        // Estimate a line from each adjacent pair in input order. An unclipped
        // region of an affine function is contiguous. Infer limits from observed
        // extrema only if a point actually crosses them. The interpreter then
        // tests each surviving expression again on the entire dependency graph.
        const low=Math.min(...rows.map(r=>r.expected)),high=Math.max(...rows.map(r=>r.expected));
        for(let i=1;i<rows.length;i++){
          const r=rows[i-1],s=rows[i],x=r.args[0],dx=s.args[0]-x;
          const slope=(s.expected-r.expected)/dx,offset=r.expected-x*slope;
          if(![slope,offset].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e9))continue;
          let value=slope===0?fmt(offset):slope===1?a:slope===-1?'-'+a:a+' * '+fmt(slope);
          if(slope!==0&&Math.abs(offset)>1e-10)value+=' '+(offset<0?'-':'+')+' '+fmt(Math.abs(offset));
          const ys=rows.map(q=>slope*q.args[0]+offset);
          if(i===1||ys.every((y,j)=>same(y,rows[j].expected)))put(value);
          if(!slope||low===high||rows.length<3||!ys.every(Number.isFinite))continue;
          const upper=ys.some(y=>y>high+1e-9),lower=ys.some(y=>y<low-1e-9);
          if(!upper&&!lower)continue;
          if(!ys.every((y,j)=>same(Math.min(high,Math.max(low,y)),rows[j].expected)))continue;
          if(upper&&lower)put('限制('+value+', '+low+', '+high+')');
          else if(upper)put('最小('+high+', '+value+')');
          else put('最大('+low+', '+value+')');
        }
      }
      if(vars.length===2){
        put(a+' + '+b);put(a+' * '+b);
        for(const op of ['最大','最小'])put(op+'('+a+', '+b+')');
        for(const [x,y] of [[a,b],[b,a]]){
          const exp=x+' - '+y;
          put(exp);put('最大(0, '+exp+')');put('最大(1, '+exp+')');
          const div=x+' / '+y;
          for(const m of ['取整','向上','四舍五入'])put(m+'('+div+')');
          put(div);put(x+' % '+y);put(x+' * (1 - '+y+' / 100)');
        }
        put('绝对值('+a+' - '+b+')');
        put('('+a+' + '+b+') / 2');put(a+' * '+b+' / 100');
        put('取整('+a+' * '+b+')');put('四舍五入('+a+' * '+b+')');
      }
      if(vars.length===3){
        put(a+' + '+b+' + '+c);put(a+' * '+b+' * '+c);
        for(let i=0;i<3;i++){
          const x=vars[i],[y,z]=vars.filter((_,j)=>j!==i);
          diff(y+' * '+z+' - '+x);diff(y+' + '+z+' - '+x);
          diff(x+' - '+y+' - '+z);
          put(y+' * '+z+' + '+x);put('('+y+' + '+z+') * '+x);
          put(y+' * '+z+' * (1 - '+x+' / 100)');
          for(const [m,n] of [[y,z],[z,y]]){
            put('限制('+x+', '+m+', '+n+')');
            put('('+m+' - '+n+') * '+x);put('最大(0, '+m+' - '+n+') * '+x);
            put(x+' + '+m+' * '+n+' / 100');
          }
        }
      }
      return [...set].slice(0,96);
    }
    function points(rows,count){
      const proposals=[],seen=new Set(rows.map(r=>JSON.stringify(r.args)));
      const put=args=>{
        const key=JSON.stringify(args);
        if(!seen.has(key)&&args.every(x=>Number.isFinite(x)&&Math.abs(x)<=1e12)){
          proposals.push(args);seen.add(key);
        }
      };
      const columns=Array.from({length:count},(_,i)=>rows.map(r=>r.args[i]));
      const low=columns.map(a=>Math.min(...a)),high=columns.map(a=>Math.max(...a));
      put(low.map((x,i)=>i%2?high[i]:x));put(high.map((x,i)=>i%2?low[i]:x));
      put(low);put(high);
      const first=rows[0].args;
      for(let i=0;i<count;i++){
        for(const x of [0,1,2,3,5,10,11,100,low[i],high[i],high[i]+1,Math.floor((low[i]+high[i])/2)]){
          const args=first.slice();args[i]=x;put(args);
        }
      }
      for(let i=1;i<=8;i++)put(first.map((_,j)=>i+j));
      put(first.map((_,j)=>1.25+j));put(first.map((_,j)=>1.7+j));
      return proposals.slice(0,48);
    }
    // Select a question minimizing the expected number of remaining hypotheses
    // under uniform candidate weights. Never promote a predicted label to evidence.
    function discriminate(candidates,probe){
      let best=null;
      for(let i=0;i<probe.length;i++){
        const groups=new Map();
        for(const cand of candidates){
          const y=cand.forecast[i];
          if(!Number.isFinite(y))break;
          const key=[...groups.keys()].find(z=>same(z,y))??y;
          if(!groups.has(key))groups.set(key,[]);
          groups.get(key).push(cand.expr);
        }
        const choices=[...groups].map(([value,exprs])=>({value,exprs}));
        if(choices.length<2||choices.reduce((k,c)=>k+c.exprs.length,0)!==candidates.length)continue;
        const score=choices.reduce((k,c)=>k+c.exprs.length**2,0);
        if(!best||score<best.score)best={args:probe[i],choices,score};
      }
      return best;
    }
    function rangeFor(src,b){
      const line=b.t.line,all=src.split('\n'),s=all[line-1];
      const tokens=lex(s,line,1,0,true).filter(t=>!['eof','comment'].includes(t.k));
      const k=tokens.findIndex(t=>t.k==='='||t.k==='=>');
      if(!tokens.length||tokens[0].k!=='fn'||tokens[0].col!==b.t.col||k<0||!tokens[k+1]||tokens.some(t=>t.k===';')||b.val.body.t.line!==line)
        issue(b.t,'自动修改只支持独占一行的表达式函数。','例如 函数 剩余(生命, 伤害) = 待补');
      const before=tokens[k+1].start,after=tokens.at(-1).end;
      const test=new Parser(lex(s.slice(before,after)));
      test.expr();test.need('eof');
      const start=all.slice(0,line-1).reduce((n,x)=>n+x.length+1,0);
      const offset=start+before,end=start+after;
      return {line,offset,end,old:src.slice(offset,end)};
    }
    // All answers are authored by a person. Insert new evidence in a draft, not the editor.
    function addCase(src,name,args,y){
      if(!Array.isArray(args)||args.length<1||args.length>3||![y,...args].every(n=>Number.isFinite(n)&&Math.abs(n)<=1e12))
        issue({},'请填写有效数字，每个数字的绝对值不能超过一万亿。');
      const p=parse(src),ownRows=p.cases.filter(r=>r.name===name);
      if(!ownRows.length)issue({},'当前没有这个函数的样例。');
      if(args.length!==ownRows[0].args.length)issue({},'输入数量不符。');
      const last=ownRows.at(-1),code='样例 '+invoke(name,args)+' => '+String(y);
      // Append after the source so multiline sample declarations are never split.
      const text=src+(src.endsWith('\n')?'':'\n')+code+'\n';
      const count=facts(p).length;
      if(facts(parse(text)).length<=count)issue(last.t,'这个输入已有相同样例，不重复计入。');
      return text;
    }
    function solve(src,opts={},memo=null){
      const p=parse(src),rows=facts(p),ignored=p.cases.length-rows.length;
      if(!rows.length){
        if(p.laws?.length){const report=checkProgram(p);if(report.ok)return {state:'satisfied',rows,ignored,log:report.log};assertProgram(p);}
        return {state:'empty',rows,ignored};
      }
      const named=[...new Set(rows.map(r=>r.name))];
      const holes=p.body.filter(isHole);
      if(holes.length>1)issue(holes[1].t,'一次推演请只留下一个待补函数。');
      if(holes.length&&!named.includes(holes[0].name))issue(holes[0].t,'请给「'+holes[0].name+'」写两条不同输入的样例。');
      let target=opts.target||holes[0]?.name,baseline,diagnosis="";
      if(!holes.length){
        const original=slice(p),log=[...original.run(rows),...lawChecks(p,original)];
        baseline={ok:log.every(r=>r.ok),log};
        if(baseline.ok&&!target)return {state:'satisfied',rows,ignored,log};
        if(!target){
          // A single change can affect only the target and its transitive callers.
          // In an acyclic graph, if one failed declaration can repair every failure,
          // it is the unique upstream one. Break other ties by declaration order.
          const failed=new Set(log.filter(r=>!r.ok).map(r=>r.name));
          const ranked=[...original.source.keys()].filter(k=>failed.has(k))
            .map(name=>({name,reach:original.affected(name).filter(k=>failed.has(k))}))
            .sort((a,b)=>b.reach.length-a.reach.length);
          const first=ranked[0];target=first.name;
          if(first.reach.length<failed.size)diagnosis='有多处独立失败，修改一个公式无法同时修复。请分别检查 '+ranked.map(x=>x.name).join('、')+'。';
          else if(first.reach.length>1)diagnosis='「'+first.reach.slice(1).join('、')+'」依赖「'+target+'」。先修正「'+target+'」，再复核全部样例。';
        }
      }
      if(!named.includes(target))issue({},'没有“'+target+'”的数值样例。');
      const model=slice(p,target),b=model.source.get(target),range=rangeFor(src,b);
      const params=b.val.params,selected=rows.filter(r=>r.name===target).sort((a,b)=>{
        for(let i=0;i<a.args.length;i++)if(a.args[i]!==b.args[i])return a.args[i]-b.args[i];
        return 0;
      });
      if([target,...params].some(n=>n.length>96))issue(b.t,'自动补全仅支持名称在 96 个字符以内的函数和参数。');
      const affected=model.affected(target);
      const report={name:target,params,range,rows,ignored,affected,diagnosis,
        previous:baseline?.log.filter(r=>!r.ok)||[],tested:0,reused:0,passed:[],rejected:[],unknown:true};
      if(selected.length<2)return {...report,state:'insufficient'};
      const exprs=grammar(params,selected),probe=points(selected,params.length);
      // A counterexample may be reused only for the exact same parameter tuple,
      // expression and directly observed I/O. Never reuse results for a caller.
      const context=JSON.stringify([VERSION,target,params]);
      const memoKey=(expr,r)=>JSON.stringify([context,expr,r.args,r.expected]);
      const candidates=[];
      const ordered=[...selected,...rows.filter(r=>r.name!==target)];
      for(const expr of exprs){
        // Generated built-ins are never allowed to resolve to a project declaration.
        if([...expr.matchAll(/([\p{L}_][\p{L}\d_]*)\s*\(/gu)].some(m=>params.includes(m[1])||model.source.has(m[1])))continue;
        report.tested++;
        if(memo){
          const old=selected.find(r=>memo.has(memoKey(expr,r)));
          if(old){
            const saved=memo.get(memoKey(expr,old));
            report.rejected.push({expr,why:{...old,...saved},recalled:true});report.reused++;continue;
          }
        }
        model.replace(target,expr);
        const result=model.run(ordered,true);
        if(result.every(r=>r.ok))result.push(...lawChecks(p,model,true));
        const why=result.find(r=>!r.ok);
        if(why){
          report.rejected.push({expr,why,recalled:false});
          if(memo&&!why.law&&why.name===target&&!why.error){
            if(memo.size>=1024)memo.delete(memo.keys().next().value);
            memo.set(memoKey(expr,why),{actual:why.actual,error:'',ok:false});
          }
          continue;
        }
        const forecast=probe.map(args=>{try{return model.call(target,args);}catch(_){return null;}});
        candidates.push({expr,forecast});
        report.passed.push({expr,log:result});
      }
      report.question=candidates.length>1?discriminate(candidates,probe):null;
      report.state=!candidates.length?'unknown':candidates.length===1?'ready':'ambiguous';
      if(report.state==='ready'){
        const expr=candidates[0].expr;
        const text=src.slice(0,range.offset)+expr+src.slice(range.end);
        const checked=assertProgram(parse(text));
        report.patch={expr,text,log:checked.log};
      }
      return report;
    }
    function session(){
      const rejected=new Map();
      let state=null;
      function plan(src,opts={}){
        state=null;
        const r=solve(src,opts,rejected);
        if(r.patch)state={base:src,expr:r.patch.expr,name:r.name};
        return r;
      }
      function apply(src){
        const saved=state;
        if(!saved||saved.base!==src)issue({},'代码或样例已变化，请重新推演。');
        // Recompute from source without the error cache before a commit.
        const next=solve(src,{target:saved.name});
        if(next.state!=='ready'||next.patch.expr!==saved.expr)issue({},'复核结果变化，未写入代码。');
        assertProgram(parse(next.patch.text));
        compile(next.patch.text,{cache:false});
        state=null;
        return next.patch.text;
      }
      return {plan,apply,clear(){state=null;rejected.clear();}};
    }
    synthesis={facts,slice,grammar,rangeFor,points,discriminate,isHole};
    return Object.freeze({check,assertProgram,plan:solve,session,addCase,invoke,fmt});
  })();
