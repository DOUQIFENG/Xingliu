  // The fast backend emits JavaScript for plain scripts and single-surface games.
  // All names of executable identifiers come from a counter. User text is JSON data.
  const jsonCode = value => JSON.stringify(value).replace(/</g,'\\u003c').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
  class Compatibility extends Error {}
  const compiledCache = new Map();
  class Emitter {
    constructor(program) {
      this.program=program;this.next=0;this.globals=new Map();this.builtins=new Map();
      this.bindings=[];this.locals=new Map();this.pos=new Map();this.top=false;this.fnDepth=0;this.numbers=[];this.sites=[];
    }
    ident(){return 'x'+this.next++;}
    skip(msg){throw new Compatibility(msg);}
    at(t) {
      const index=t.line*131072+t.col;
      let i=this.pos.get(index);
      if(i===undefined){i=this.pos.size;this.pos.set(index,i);}
      return 'P['+i+']';
    }
    location(t){return '{line:'+t.line+',col:'+t.col+'}';}
    ref(name,t){
      if(this.locals.has(name))return this.locals.get(name);
      if(this.globals.has(name))return this.globals.get(name);
      if(!builtinNames().has(name))this.skip('名称在运行时解析');
      if(!this.builtins.has(name))this.builtins.set(name,this.ident());
      return {js:this.builtins.get(name)+'.value',mutable:false};
    }
    local(name,mutable){
      const id=this.ident(),boxed=mutable&&this.program.hasFuture;
      this.locals.set(name,{js:boxed?id+'.value':id,slot:boxed?id:null,mutable,depth:this.fnDepth});return id;
    }
    future(e){
      const point=this.at(e.t),outer=this.locals;
      const horizon=this.expression(e.horizon),interval=e.interval?'()=>('+this.expression(e.interval)+')':'null';
      const choice=e.choice?'{t:'+this.at(e.choice.t)+',values:()=>('+this.expression(e.choice.values)+')}':'null';
      this.locals=new Map(outer);
      const step=this.local('第几步',false);
      const params=e.choice?['第几步',e.choice.name]:['第几步'];
      const i=e.choice?'('+step+','+this.local(e.choice.name,false)+')':step;
      const block=b=>b?i+'=>{'+this.block(b,false,new Set(params))+'}':'null';
      const evalAt=x=>x?i+'=>('+this.expression(x)+')':'null';
      const plans=e.plans.map(b=>'{name:'+jsonCode(b.name)+',run:'+block(b.body)+'}');
      const rules=e.rules.map(b=>'{t:'+this.at(b.t)+',always:'+b.always+',check:'+evalAt(b.check)+',msg:'+evalAt(b.msg)+'}');
      const ranks=e.ranks.map(b=>'{t:'+this.at(b.t)+',max:'+b.max+',label:'+jsonCode(b.value.op==='id'?b.value.name:'')+',value:'+evalAt(b.value)+'}');
      const extra=',common:'+block(e.common)+',watch:'+evalAt(e.watch);
      this.locals=outer;
      return 'H.simulate(V,'+point+',{horizon:()=>('+horizon+'),byCount:'+e.byCount+',interval:'+interval+
        ',choice:'+choice+',mode:'+jsonCode(e.mode)+',plans:['+plans.join(',')+'],rules:['+rules.join(',')+'],ranks:['+ranks.join(',')+']'+extra+'})';
    }
    expression(e){
      const t=['str','get','call','unary','bin'].includes(e.op)?this.at(e.t):null,v=x=>this.expression(x);
      switch(e.op){
        case 'literal':
          // A slot is bound to a source token, never to a value. Equal numbers at
          // different sites must remain independently editable.
          if(typeof e.v==='number'&&e.t.k==='num'){
            this.sites.push(e.t);
            return 'K['+(this.numbers.push(e.v)-1)+']';
          }
          if(e.v instanceof Q)return 'H.q('+[e.v.n,jsonCode(e.v.d),jsonCode(e.v.u)].join(',')+')';
          return jsonCode(e.v);
        case 'id':return this.ref(e.name,e.t).js;
        case 'list':
          if(e.items.length>MAX_LIST)this.skip('超长列表');
          return '['+e.items.map(v).join(',')+']';
        case 'str':
          if(e.parts.length===1)return jsonCode(e.parts[0]);
          return 'H.string(V,['+e.parts.map(x=>typeof x==='string'?jsonCode(x):'H.show('+v(x)+','+t+')').join(',')+'],'+t+')';
        case 'get':return 'H.get(V,'+v(e.x)+','+v(e.key)+','+t+')';
        case 'record':return 'H.record(['+e.items.map(([k,a])=>'['+jsonCode(k)+','+v(a)+']').join(',')+'])';
        case 'future':return this.future(e);
        case 'fn':return this.fn(e);
        case 'call':return 'V.call('+v(e.fn)+',['+e.args.map(v).join(',')+'],'+t+')';
        case 'unary':
          if(e.sign==='!')return '(!H.truth('+v(e.x)+','+t+'))';
          return 'H.unary('+v(e.x)+','+(e.sign==='-')+','+t+')';
        case 'bin':{
          const op=e.sign;
          if(op==='|>')this.skip('管道追踪');
          const a=v(e.x),b=v(e.y);
          if(op==='&&'||op==='||')return '(H.truth('+a+','+t+')'+op+'H.truth('+b+','+t+'))';
          return this.binary(op,a,b,t);
        }
        default:this.skip('事务或预演表达式');
      }
    }
    binary(op,a,b,t){
      const m={'+':'add','-':'sub','*':'mul','/':'div','%':'rem','<':'lt','<=':'lte','>':'gt','>=':'gte','==':'eq','!=':'ne'};
      if(own(m,op))return 'H.'+m[op]+'('+a+','+b+','+t+',V)';
      return 'H.bin('+jsonCode(op)+','+a+','+b+','+t+',V)';
    }
    fn(fn){
      if(fn.body?.op==='objective')return 'H.objective('+jsonCode(fn.body.plan)+','+this.at(fn.t)+')';
      if(fn.action)this.skip('动作事务');
      this.fnDepth++;
      const old=this.locals;this.locals=new Map(old);
      const ids=fn.params.map(n=>this.local(n,false));
      const expr=fn.block?this.block(fn.body,false,new Set(fn.params))+'return null;':'return '+this.expression(fn.body)+';';
      this.locals=old;this.fnDepth--;
      return 'H.fn('+jsonCode(fn.name)+','+jsonCode(fn.params)+',('+ids.join(',')+')=>{'+expr+'})';
    }
    block(body,top=false,used=new Set()){
      const old=this.locals;this.locals=new Map(old);
      let s='';
      for(const b of body){
        const t=this.at(b.t);
        s+='V.cost(1,'+t+');';
        switch(b.op){
          case 'param':case 'bind':{
            if(used.has(b.name)||b.memory)this.skip('重复声明或持久状态');
            used.add(b.name);
            if(!top&&b.val.op==='fn')this.skip('块内命名闭包');
            const value=this.expression(b.val);
            if(top){
              const slot=this.globals.get(b.name);
              let x=value;
              if(b.op==='param')x='H.param(V,'+jsonCode(b.name)+','+[value,this.expression(b.lo),this.expression(b.hi),b.step?this.expression(b.step):'1',t].join(',')+')';
              s+=slot.id+'=H.bind(V,'+jsonCode(b.name)+','+x+','+(!!b.mutable)+','+t+');';
            }else{
              const id=this.local(b.name,!!b.mutable);
              if(b.mutable&&this.program.hasFuture)s+='const '+id+'={value:'+value+'};';
              else s+=(b.mutable?'let ':'const ')+id+'='+value+';';
            }
            break;
          }
          case 'set':{
            const r=this.ref(b.name,b.t);
            if(!r.mutable)this.skip('只读赋值');
            if((this.program.frame||this.program.surfaces.length)&&!r.id&&r.depth!==this.fnDepth)
              this.skip('局部变量可能被闭包跨帧修改');
            const rhs=this.expression(b.val),dst=r.id?r.id+'.value':r.js;
            if(this.program.hasFuture){
              const temp=this.ident();s+='const '+temp+'='+rhs+';';
              s+='V.assign('+(r.id||r.slot)+','+(b.sign==='='?temp:this.binary(b.sign[0],r.js,temp,t))+','+t+');';
            }else if(b.sign==='=')s+=dst+'='+rhs+';';
            else{
              const temp=this.ident();s+='const '+temp+'='+rhs+';';
              s+=dst+'='+this.binary(b.sign[0],r.js,temp,t)+';';
            }
            break;
          }
          case 'do':s+=this.expression(b.val)+';';break;
          case 'return':s+='return '+(b.val?this.expression(b.val):'null')+';';break;
          case 'break':s+='break;';break;
          case 'continue':s+='continue;';break;
          case 'if':s+='if(H.truth('+this.expression(b.check)+','+t+')){'+this.block(b.yes)+'}'+(b.no.length?'else{'+this.block(b.no)+'}':'');break;
          case 'while':s+='while(H.truth('+this.expression(b.check)+','+t+')){V.cost(3,'+t+');'+this.block(b.body)+'}';break;
          case 'for':{
            const loop=b.check,seq=this.ident(),index=this.ident(),value=this.ident();
            let prefix;
            if(loop.op==='bin'&&loop.sign==='..'){
              const first=this.expression(loop.x),end=this.expression(loop.y);
              prefix='{const '+seq+'=H.range(V,'+first+','+end+','+this.at(loop.t)+');for(let '+index+'=0;'+index+'<'+seq+'.size;'+index+'++){const '+value+'='+seq+'.start+'+index+'*'+seq+'.step;';
            }else{
              prefix='{const '+seq+'=H.seq(V,'+this.expression(loop)+','+t+');for(let '+index+'=0;'+index+'<'+seq+'.length;'+index+'++){const '+value+'='+seq+'['+index+'];';
            }
            const saved=this.locals;this.locals=new Map(saved);
            this.locals.set(b.name,{js:value,mutable:false});
            s+=prefix+'V.cost(2,'+t+');'+this.block(b.body,false,new Set([b.name]))+'}}';
            this.locals=saved;break;
          }
          default:this.skip('界面事件语句');
        }
      }
      this.locals=old;return s;
    }
    generate(){
      const p=this.program;
      if(p.rules.length||p.surfaces.some(x=>x.kind!=='game'))this.skip('界面或约束使用兼容执行器');
      for(const b of p.body){
        if(b.op!=='bind'&&b.op!=='param')continue;
        if(this.globals.has(b.name)||builtinNames().has(b.name))this.skip('遮蔽或重复的全局名称');
        if(b.memory||b.val.action)this.skip('记忆或动作使用事务执行器');
        const id=this.ident();
        const r={id,js:'H.read('+id+','+jsonCode(b.name)+','+this.at(b.t)+')',mutable:!!b.mutable};
        this.globals.set(b.name,r);
      }
      const init=this.block(p.body,true);
      const frame=p.frame||p.surfaces[0];
      const tick=frame?'()=>{'+this.block(frame.body)+'}':'null';
      const gl=[...this.globals.values()].map(r=>r.id);
      const slots=Array.from(this.builtins,([name,id])=>'const '+id+'=V.base.vars.get('+jsonCode(name)+');').join('');
      return 'function(V,H){"use strict";'+slots+(gl.length?'let '+gl.join(',')+';':'')+init+'return '+tick+';}';
    }
  }
  let builtins;
  function builtinNames(){
    if(!builtins){
      const mock={points:Runtime.prototype.points,base:new Env(),width:720,height:480,totalTime:0,frameCount:0};
      install(mock);Runtime.prototype.input.call(mock,0,{});
      builtins=new Set(mock.base.vars.keys());
    }
    return builtins;
  }
  const isNumPair=(a,b)=>typeof a==='number'&&typeof b==='number';
  const fastHelpers={
    simulate,objective:objectiveFunction,
    bin:binary,truth,pos:(line,col)=>({line,col}),q:(n,d,u)=>new Q(n,d,u),
    fn:(name,params,compiled)=>new Fn(name,{params,compiled}),
    bind(vm,name,value,mut,t){vm.main.define(name,value,t,mut);return vm.main.vars.get(name);},
    read(slot,name,t){if(!slot)fail(t,'找不到「'+name+'」。','请先定义它。');return slot.value;},
    param(vm,name,init,min,max,step,t){
      for(const n of [init,min,max,step])number(n,t);
      if(min>=max||step<=0||step>max-min||init<min||init>max||!Number.isFinite((max-min)/step))fail(t,'参数的取值范围或步长无效。');
      const raw=vm.opts.params&&own(vm.opts.params,name)?vm.opts.params[name]:init;
      const value=Number.isFinite(raw)?Math.max(min,Math.min(max,raw)):init;
      vm.parameters.push({name,min,max,step,init,value,line:t.line});return value;
    },
    range(vm,start,end,t){
      integer(start,t);integer(end,t);
      const size=Math.abs(end-start)+1;listLimit(size,t);vm.cost(size*2,t);
      return {start,size,step:start<=end?1:-1};
    },
    seq(vm,v,t){const xs=sequence(v,t);vm.cost(xs.length,t);return xs;},
    unary(a,negative,t){if(!numeric(a))expected(a,t,'数字或带单位的数');return negative?typed(a,-mag(a),t):a;},
    get(vm,x,k,t){
      if(x instanceof Record){
        string(k,t);
        if(!x.fields.has(k))fail(t,'没有字段「'+k+'」。',suggest(k,x.fields.keys()));
        return x.fields.get(k);
      }
      if(typeof x==='string')vm.cost(x.length,t);
      const a=sequence(x,t);integer(k,t);if(k>=a.length||k< -a.length)fail(t,'下标 '+k+' 越界了。','共 '+a.length+' 项，从 0 开始。');
      return a[k<0?a.length+k:k];
    },
    record:xs=>new Record(new Map(xs)),show:(x,t)=>display(x,MAX_TEXT,t),
    string(vm,parts,t){let s='';for(const p of parts)s=textLimit(s+p,t);return vm.text(s,t);},
    add:(a,b,t,v)=>isNumPair(a,b)?finite(a+b,t):binary('+',a,b,t,v),
    sub:(a,b,t,v)=>isNumPair(a,b)?finite(a-b,t):binary('-',a,b,t,v),
    mul:(a,b,t,v)=>isNumPair(a,b)?finite(a*b,t):binary('*',a,b,t,v),
    div:(a,b,t,v)=>isNumPair(a,b)&&b!==0?finite(a/b,t):binary('/',a,b,t,v),
    rem:(a,b,t,v)=>isNumPair(a,b)&&b!==0?a%b:binary('%',a,b,t,v),
    lt:(a,b,t,v)=>isNumPair(a,b)?a<b:binary('<',a,b,t,v),
    gt:(a,b,t,v)=>isNumPair(a,b)?a>b:binary('>',a,b,t,v),
    lte:(a,b,t,v)=>isNumPair(a,b)?a<=b:binary('<=',a,b,t,v),
    gte:(a,b,t,v)=>isNumPair(a,b)?a>=b:binary('>=',a,b,t,v),
    eq:equals,ne:(a,b)=>!equals(a,b)
  };
  function artifact(p,code,factory){
    return {fps:p.fps,goals:p.goals,body:[],surfaces:p.surfaces.map(s=>({name:s.name,kind:s.kind,body:[]})),rules:[],frame:p.frame?{body:[]}:null,
      backend:'js',code,factory};
  }
  let lastTemplate;
  function makeTemplate(program,src){
    const writer=new Emitter(program),body=writer.generate();
    const positions=Array.from(writer.pos.keys(),k=>({line:Math.floor(k/131072),col:k%131072}));
    const maker=Function('K','P','"use strict";return ('+body+');');
    const lines=[0];
    for(let i=src.indexOf('\n');i>=0;i=src.indexOf('\n',i+1))lines.push(i+1);
    const sites=writer.sites.map(t=>{
      const start=lines[t.line-1]+t.col-1;
      return {start,end:start+t.end-t.start,line:t.line};
    });
    return {fps:program.fps,goals:program.goals,src,body,maker,sites,positions,numbers:writer.numbers,surfaces:program.surfaces.map(s=>({name:s.name,kind:s.kind})),frame:!!program.frame};
  }
  function fromTemplate(t,incremental){
    const result=artifact(t,null,t.maker(t.numbers,t.positions));
    // Export is optional. Keep each revision independent, serialize on demand.
    Object.defineProperty(result,'code',{enumerable:true,get(){
      return '(function(K,P){return ('+t.body+');})('+jsonCode(t.numbers)+','+jsonCode(t.positions)+')';
    }});
    result.incremental=incremental;
    return result;
  }
  function editNumber(src,t){
    if(!t||src.length>MAX_SOURCE||!t.sites.length)return;
    const prev=t.src,delta=src.length-prev.length;
    let i=0;
    while(i<prev.length&&src[i]===prev[i])i++;
    const k=t.sites.findIndex(x=>x.start<=i&&i<=x.end);
    if(k<0)return;
    const {start,end}=t.sites[k],next=end+delta;
    if(next<=start||src.slice(next)!==prev.slice(end))return;
    const raw=src.slice(start,next);
    if(!/^[0-9]+(?:\.[0-9]+)?$/.test(raw)||!Number.isFinite(+raw))return;
    // A plain decimal may be followed by punctuation, including a closing
    // parenthesis. Refuse ambiguous boundaries, unit changes and non-numeric edits.
    if(/^(?:[0-9eE]|\.[0-9])/.test(prev.slice(end)))return;
    const numbers=t.numbers.slice();numbers[k]=+raw;
    if(!delta)return {...t,src,numbers};
    const line=t.sites[k].line,col=start-prev.lastIndexOf('\n',start-1);
    const positions=t.positions.map(p=>p.line===line&&p.col>col?{line,col:p.col+delta}:p);
    const sites=t.sites.map(s=>s.start<start?s:
      {...s,start:s.start===start?start:s.start+delta,end:s.end+delta});
    return {...t,src,numbers,sites,positions};
  }
  function compile(src,options={}){
    if(typeof src!=='string')throw new TypeError('compile 接收星流源代码文本。');
    const cached=options.cache!==false&&!options.force;
    if(cached&&compiledCache.has(src)){
      const entry=compiledCache.get(src);lastTemplate=entry.template;return entry.program;
    }
    let template=cached&&editNumber(src,lastTemplate);
    let p;
    if(template)p=fromTemplate(template,true);
    else{
      p=parse(src,cached);
      // FPS is already validated by parse() and is not emitted as an editable
      // numeric slot. Only declarations with executable checks block reuse.
      const checked=p.goals?.length>0||p.cases.length>0||p.laws.length>0||!!p.pending;
      if(checked)ica.assertProgram(p);
      try{
        template=makeTemplate(p,src);
        p=fromTemplate(template,false);
        if(checked)template=null; // a new edit must re-check all declared examples
      }catch(err){
        if(options.force||(!(err instanceof Compatibility)&&!(err instanceof EvalError)&&!(err instanceof RangeError)))throw err;
        p.backend='interpreter';p.reason=err.message;template=null;
      }
    }
    if(cached){
      lastTemplate=template;
      if(compiledCache.size>=5)compiledCache.delete(compiledCache.keys().next().value);
      compiledCache.set(src,{program:p,template});
    }
    return p;
  }
  function factorySource(program){
    if(!program.factory)return null;
    return '{fps:'+(program.fps||0)+',body:[],surfaces:'+jsonCode(program.surfaces)+',rules:[],frame:'+jsonCode(program.frame)+',backend:"js",factory:('+program.code+')}';
  }
