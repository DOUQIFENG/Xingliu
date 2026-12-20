    // Find two implementations satisfying the same finite observations. A
    // disagreement is a question, not a proof that either result is wrong.
    function casesToProbe(rows,b,r){
      const domains=r.ast.laws.filter(t=>t.name===b.name).map(l=>l.args);
      if(!domains.length)return {domain:null,points:synthesis.points(rows,b.val.params.length).filter(v=>v.every(Number.isSafeInteger)).slice(0,160)};
      const all=new Map();
      for(const d of domains){
        const v=[];
        function add(i){
          if(i===d.length){all.set(key(v),v.slice());return;}
          for(let n=d[i][0];n<=d[i][1];n++){v[i]=n;add(i+1);}
        }
        add(0);
      }
      return {domain:domains.length===1?domains[0]:null,points:[...all.values()]};
    }
    function priorFormula(p,b){
      if(!p)return;
      try{
        const old=link(p).src,prev=parse(old).body.find(d=>d.op==='bind'&&d.name===b.name&&d.val.op==='fn'&&key(d.val.params)===key(b.val.params));
        if(prev&&!synthesis.isHole(prev))return synthesis.rangeFor(old,prev).old;
      }catch{}
    }
    function simplify(b){
      // Delete a subtree even in formulas absent from the enumerator.
      const parts=new Set(),params=b.val.params;
      function code(n,omit){
        if(n===omit[0])return code(omit[1],[]);
        if(n.op==='literal')return String(n.v);
        if(n.op==='id')return n.name;
        if(n.op==='call')return n.fn.name+'('+n.args.map(x=>code(x,omit)).join(', ')+')';
        if(n.op==='unary')return n.sign+'('+code(n.x,omit)+')';
        if(n.op==='bin')return '('+code(n.x,omit)+' '+n.sign+' '+code(n.y,omit)+')';
        throw Error();
      }
      function walk(n){
        if(parts.size>=18)return;
        if(n.op==='bin'){
          for(const child of [n.x,n.y])if(child.op!=='literal')parts.add(code(b.val.body,[n,child]));
          walk(n.x);walk(n.y);
        }
        if(n.op==='call')n.args.forEach(walk);
      }
      try{walk(b.val.body);}catch{}
      return [...parts];
    }
    function structure(s){
      const expr=new Parser(lex(s));const node=expr.expr();expr.need('eof');
      return JSON.stringify(node,(k,v)=>k==='t'?undefined:v);
    }
    function proposals(b,rows,old){
      const prev=priorFormula(old,b),seen=new Set(),out=[];
      for(const s of [prev,...synthesis.grammar(b.val.params,rows),...simplify(b)].filter(Boolean)){
        try{
          if(s===prev)synthesis.slice(parse('函数 '+b.name+'('+b.val.params.join(', ')+') = '+s+'\n样例 '+b.name+'('+rows[0].args.join(', ')+') => 0'));
          const id=structure(s);
          if(!seen.has(id)){seen.add(id);out.push(s);}
        }catch{}
      }
      return out;
    }
    function audit(r,old){
      const report={checked:0,compared:0,skipped:0,coverage:[],finding:null};
      if(!r.ok||!r.ast.cases.length)return report;
      const facts=synthesis.facts(r.ast);
      const clean=synthesis.slice(r.ast);
      let attempts=0,work=0;
      const bound=()=>attempts>=36||work>=48000;
      for(const [name,b] of clean.source){
        const rows=facts.filter(d=>d.name===name);
        if(rows.length<2||b.val?.op!=='fn'||b.val.body.op==='objective')continue;
        if(report.checked>=6||bound()){report.skipped++;continue;}
        let current;
        try{current=synthesis.rangeFor(r.src,b).old;}catch{report.skipped++;continue;}
        const {domain,points}=casesToProbe(rows,b,r);
        if(!points.length)continue;
        report.checked++;
        const evaluate=(m,v)=>{try{return m.call(name,v);}catch{return null;}};
        const original=points.map(v=>evaluate(clean,v));
        const model=synthesis.slice(r.ast),alternates=[],names=b.val.params;
        const currentNorm=structure(current);
        let matching=0;
        for(const expr of proposals(b,rows,old)){
          if(bound()||alternates.length>=5){report.skipped++;break;}
          if(structure(expr)===currentNorm)continue;
          if([...expr.matchAll(/([\p{L}_][\p{L}\d_]*)\s*\(/gu)].some(m=>names.includes(m[1])||model.source.has(m[1])))continue;
          try{
            model.replace(name,expr);
            if(model.run(facts,true).some(t=>!t.ok))continue;
            attempts++;work+=points.length;
            const next=points.map(v=>evaluate(model,v));
            const differs=next.map((v,i)=>v!==null&&original[i]!==null&&Math.abs(original[i]-v)>1e-9);
            if(!differs.some(Boolean))continue;
            if(alternates.some(c=>JSON.stringify(c.outputs)===JSON.stringify(next)))continue;
            const variant=rewrite(r,[changeFormula(r,b,expr)]);
            const verified=test(variant.candidate);
            if(!verified.r.ok)continue;
            matching++;
            alternates.push({expr,outputs:next,differs,from:expr===priorFormula(old,b)?'历史版本':'规则搜索'});
          }catch{}
        }
        report.coverage.push({name,inputs:points.length,alternatives:matching});
        if(!alternates.length)continue;
        report.compared+=alternates.length;
        const diffs=[],traces=[{expr:current,outputs:original},...alternates];
        let best=null;
        for(let i=0;i<points.length;i++){
          const output=traces.map(t=>t.outputs[i]);
          if(output.some(n=>n==null))continue;
          const distinct=new Set(output);if(distinct.size<2)continue;
          const args=points[i],cost=args.reduce((s,n)=>s+Math.abs(n),0);
          const gain=1-[...distinct].reduce((sum,n)=>sum+output.filter(z=>n===z).length**2,0)/output.length**2;
          const score=gain/(1+cost*.001);
          const pair={args,before:original[i],other:output.find(n=>n!==original[i]),at:i};
          diffs.push(pair);
          if(!best||score>best.score)best={score,gain,args,index:i,output};
        }
        if(!best)continue;
        const choices=[...new Set(best.output)].map(value=>({value,exprs:traces.filter(t=>t.outputs[best.index]===value).map(t=>t.expr)}));
        const score=best.score*Math.log2(2+diffs.length);
        if(!report.finding||score>report.finding.score)report.finding={score,domain,name,parameters:names,
          current,alternatives:alternates.map(a=>({expr:a.expr,from:a.from})),total:points.length,disagreements:diffs.length,
          examples:diffs.slice(0,5),pairs:domain&&points.length<=1024&&alternates.length===1?diffs.map(t=>[t.at,t.before,t.other]):null,mask:domain&&domain.length<=2?points.map((a,i)=>alternates.some(t=>t.differs[i])?'1':'0').join(''):null,
          question:{name,args:best.args,choices,gain:best.gain,probe:true}};
      }
      return report;
    }
