  // Find likely productive experiments, never decide acceptance. The input
  // adapter uses operator counts from syntax alone. No test outcome, author
  // name, project title, issue text, patch order or branch label is encoded.
  function policyVector(r,b){
    if(!r.ast?.laws?.length||b.mode!=='formula'||b.patches.length!==1)return null;
    const file=b.patches[0],f=r.nodes.find(n=>n.file===file.file&&n.line===file.line&&n.kind==='函数');
    if(!f)return null;
    const laws=r.ast.laws.filter(x=>x.name===f.id);
    if(!laws.length)return null;
    let expr;
    try{expr=parse(file.after).body[0].val.body;}catch{return null;}
    const terminals=['最大','最小','绝对值','限制','向上','取整','四舍五入','+','-','*','/','%','<','<=','>','>=','==','!=','&&','||','zero','positive','literal','other'];
    const bag=arr=>{
      const out=Array(terminals.length).fill(0);
      function walk(x){
        if(!x)return;
        let t;
        if(x.op==='call'){t=x.fn.name;x.args.forEach(walk);}
        else if(x.op==='literal')t=x.v===0?'zero':x.v>0?'positive':'literal';
        else if(x.op==='bin'||x.op==='unary'){t=x.sign;walk(x.x);walk(x.y);}
        else return;
        const i=terminals.includes(t)?terminals.indexOf(t):terminals.length-1;out[i]=Math.min(1,out[i]+.5);
      }
      arr.forEach(walk);return out;
    };
    return [...bag(laws.map(l=>l.predicate)),...bag([expr])];
  }
  function policyPredict(f){
    if(!f||!initialPolicy)return 0;
    const {enc,concept,now,fork,step,read}=initialPolicy;
    const mul=(x,W,z=null)=>W.map((w,i)=>Math.tanh(w.reduce((sum,v,j)=>sum+v*x[j],z?z[i]:0)));
    const x=mul([...f,1],enc),c=mul(x,concept),p=mul(c,now,x);
    let u=mul(p,fork,c);
    for(let t=0;t<3;t++)u=mul(u,step,p);
    return read.reduce((acc,w,j)=>acc+w*u[j],0);
  }
