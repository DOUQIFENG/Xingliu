  // Bounded universal checks. Ranges are inclusive. Predicates bind only the
  // parameters of the tested pure function and its result, in an isolated VM.
  function lawChecks(p,model,stop=false){
    const rows=[];
    let planned=0;
    const invalid=(t,msg)=>{throw new XingError(msg,t,'保证只能读取函数形参、结果和纯数值运算。','保证验证');};
    for(const law of p.laws||[]){
      const {name,t,args,predicate}=law,params=model.source.get(name).val.params;
      if(params.includes('结果'))invalid(t,'请为「'+name+'」中的形参「结果」改名。');
      const size=args.reduce((n,[lo,hi])=>n*(hi-lo+1),1);
      if((planned+=size)>4096)invalid(t,'一个项目的保证最多展开 4096 组整数输入，请缩小区间。');
      let nodes=0,readsResult=false;
      const okMath=['最大','最小','限制','向上','取整','四舍五入','绝对值','平方根','正弦','余弦','max','min','clamp','ceil','floor','round','abs','sqrt','sin','cos'];
      function verify(e){
        if(++nodes>128)invalid(e.t,'保证的判断式过长。');
        if(e.op==='literal'&&['number','boolean'].includes(typeof e.v))return;
        if(e.op==='id'&&(e.name==='结果'||params.includes(e.name))){if(e.name==='结果')readsResult=true;return;}
        if(e.op==='unary')return verify(e.x);
        if(e.op==='bin'&&!['|>','..'].includes(e.sign)){verify(e.x);verify(e.y);return;}
        if(e.op==='call'&&e.fn.op==='id'&&okMath.includes(e.fn.name)&&!params.includes(e.fn.name)&&!model.source.has(e.fn.name)){
          e.args.forEach(verify);return;
        }
        invalid(e.t,'保证中出现了不可验证的表达式。');
      }
      verify(predicate);
      if(!readsResult)invalid(t,'保证中需要使用「结果」。');
      const row={name,line:t.line,law:true,expected:true,ok:true,count:0,total:size,args:[],key:'law@'+t.line+':'+rows.length};
      const values=args.map(a=>a[0]);
      function explore(i){
        if(i<args.length){
          for(let n=args[i][0];n<=args[i][1]&&row.ok;n++){values[i]=n;explore(i+1);}
          return;
        }
        row.count++;
        try{
          row.actual=model.call(name,values);
          row.ok=model.predicate(params,values,row.actual,predicate);
        }catch(e){row.ok=false;row.error=e.message;}
        row.args=values.slice();
      }
      explore(0);rows.push(row);
      if(!row.ok&&stop)break;
    }
    return rows;
  }
