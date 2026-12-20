/* 星流 Xingliu 0.2.0 | independent lexer, parser and interpreter | no dependencies */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Xingliu = factory();
})(globalThis, function () {
  'use strict';
  const VERSION = '0.2.0';
  const own = (obj,k) => Object.prototype.hasOwnProperty.call(obj,k);
  const MAX_LIST = 12000, MAX_TEXT = 64000, MAX_SOURCE = 100000;
  class XingError extends Error {
    constructor(message, at={}, hint='', kind='运行错误') {
      super(message); this.name='XingError'; this.line=at.line||1; this.col=at.col||1;
      this.hint=hint; this.kind=kind; this.calls=[];
    }
    format(src) {
      let code = src.split(/\r?\n/)[this.line-1] || '';
      const gap = code.slice(0, this.col-1).replace(/[^\x00-\xff]/g,'  ').replace(/[^\t]/g,' ');
      return this.kind+' · 第 '+this.line+' 行，第 '+this.col+' 列\n'+code+'\n'+gap+'^\n'+
        this.message+(this.hint?'\n提示　'+this.hint:'')+this.calls.map(c=>'\n  在 '+c.name+'，第 '+c.line+' 行').join('');
    }
  }
  function fail(t,msg,hint) { throw new XingError(msg,t,hint); }
  function syntax(t,msg,hint) { throw new XingError(msg,t,hint,'语法错误'); }
  function guard(t,msg) { throw new XingError(msg,t,'请缩小数据或循环次数，检查是否出现了无限递归。','超出限制'); }
  function safeError(e,at) {
    return e instanceof XingError ? e : new XingError(e instanceof RangeError?'表达式或调用嵌套太深。':'执行被中断。'+String(e.message||e),at);
  }
  const words=new Map();
  for (const line of [
    'memory 记忆','action 动作','rule 约束','game 游戏','app 软件','web 网页',
    'card 卡片','row 横排','columns 分栏','preview 预演','can 可行',
    'button 按钮','secondary 次按钮','input 输入','switchTo 切换',
    'let 令 设','var 变量 可变','fn 函数','if 如果','else 否则','for 遍历','in 在','while 当',
    'return 返回','true 真','false 假','nil 空 null','param 参数','from 取值','step 步长','frame 每帧',
    '&& 且 and','|| 或 or','! 非 not','break 跳出','continue 继续'
  ]) { const row=line.split(' '); for (const x of row) words.set(x,row[0]); }
  const punct={'（':'(','）':')','，':',','。':'.','：':':','；':';','［':'[','］':']','【':'[','】':']',
    '｛':'{','｝':'}','＝':'=','＋':'+','－':'-','×':'*','÷':'/','％':'%','！':'!','＞':'>','＜':'<',
    '｜':'|','≥':'>=','≤':'<=','≠':'!=','→':'=>','▷':'|>','＃':'#','～':'..'};
  const norm=x=>punct[x]||x;
  const quotes={'"':'"',"'":"'","“":"”","‘":"’"};
  const alpha=x=>!!x && /[_\p{L}]/u.test(x), digit=x=>!!x && /[0-9]/.test(x);
  // Retain original offsets for editor highlighting and errors in interpolated expressions.
  function lex(src, line=1, col=1, depth=0, paint=false) {
    if (src.length>MAX_SOURCE) guard({},'源代码超过 '+MAX_SOURCE+' 个字符。');
    if (depth>18) guard({line,col},'字符串嵌套太深。');
    const all=[]; let i=0;
    const peek=(n=0)=>src[i+n];
    const advance=()=>{const v=src[i++];if(v==='\n'){line++;col=1}else col++;return v};
    const pos=()=>({start:i,line,col});
    const add=(a,k,v)=>all.push({...a,k,v,end:i});
    while (i<src.length) {
      const a=pos(), ch=peek(), c=norm(ch);
      if (/\s/u.test(ch)) { advance(); if (ch==='\n' && all.at(-1)?.k!=='nl') add(a,'nl'); continue; }
      if (c==='#' || (c==='/' && peek(1)==='/')) {
        while(i<src.length && peek()!=='\n') advance();
        if(paint) add(a,'comment'); continue;
      }
      if (digit(ch)) {
        while(digit(peek())) advance();
        if (peek()==='.' && digit(peek(1))) {advance();while(digit(peek())) advance();}
        if ((peek()==='e'||peek()==='E') && (digit(peek(1))||'+-'.includes(peek(1)))) {
          advance(); if(peek()==='+'||peek()==='-') advance();while(digit(peek())) advance();
        }
        let val=Number(src.slice(a.start,i));
        if(!Number.isFinite(val) && !paint)syntax(a,'数字超出范围或写法不完整。');
        add(a,'num',val);continue;
      }
      if(alpha(ch)) {
        advance(); while(alpha(peek())||digit(peek()))advance();
        const id=src.slice(a.start,i);
        add(a,words.get(id)||'id',id);continue;
      }
      if(own(quotes,ch)) {
        const close=quotes[advance()]; let acc='', parts=[];
        while(i<src.length && peek()!==close && peek()!=='\n') {
          if(peek()==='\\') {
            const b=pos();advance();
            const q=advance(); const escapes={n:'\n',t:'\t',r:'\r','\\':'\\','"':'"',"'":"'",'{':'{','}':'}','”':'”','’':'’'};
            if(!own(escapes,q)&&!paint) syntax(b,'无法识别这个转义字符。','换行写成 \\n，大括号写成 \\{，反斜杠写成 \\\\。');
            acc+=escapes[q]||'';continue;
          }
          if(peek()==='{' && !paint) {
            parts.push(acc);acc='';advance(); const s=pos();
            let nests=1,endQuote=null;
            while(i<src.length && peek()!=='\n' && nests) {
              const x=advance();
              if(endQuote){if(x==='\\')advance();else if(x===endQuote)endQuote=null;}
              else if(own(quotes,x))endQuote=quotes[x];
              else if(x==='{')nests++;else if(x==='}')nests--;
            }
            if(nests)syntax(s,'字符串里的表达式缺少右大括号。','写成 "得分 {分数}"，显示普通左大括号时写 \\{。');
            const p=new Parser(lex(src.slice(s.start,i-1),s.line,s.col,depth+1));
            const expr=p.expr(); p.need('eof','花括号中只能放一个表达式。');
            parts.push(expr);continue;
          }
          acc+=advance();
        }
        if(peek()!==close){if(!paint)syntax(a,'字符串还没结束。','补上 '+close+'，或用 \\n 表示换行。');}
        else advance();
        parts.push(acc);add(a,'str',parts);continue;
      }
      const pair=c+norm(peek(1));
      if(['==','!=','<=','>=','&&','||','=>','|>','..','+=','-=','*=','/=','**'].includes(pair)){
        advance();advance();add(a,pair);continue;
      }
      advance();
      if ('()[]{},.:;=+-*/%!<>^'.includes(c)||['>=','<=','!=','=>','|>','..'].includes(c))add(a,c);
      else if(!paint)syntax(a,'不认识符号「'+ch+'」。',ch==='|'?'数据管道写成 |>。':'检查符号是否完整，文字需要放在引号里。');
    }
    add(pos(),'eof');return all;
  }
  const precedence={'|>':1,'||':2,'&&':3,'==':4,'!=':4,'<':5,'>':5,'<=':5,'>=':5,'..':6,'+':7,'-':7,'*':8,'/':8,'%':8,'**':10,'^':10};
  const ast=(op,t,args={})=>({op,t,...args});
  class Parser {
    constructor(tokens){this.a=tokens;this.i=0;this.loop=0;this.func=0;this.level=0;}
    get t(){return this.a[this.i];}
    eat(k){if(this.t.k===k)return this.a[this.i++];}
    need(k,msg,hint){const t=this.eat(k);if(!t)syntax(this.t,msg||'这里需要「'+k+'」。',hint);return t;}
    name(){return this.need('id','这里需要一个名称。','使用中文、字母或下划线开头，避开关键字。').v;}
    nl(){while(this.eat('nl')){}}
    sep(){while(this.eat('nl')||this.eat(';')){}}
    sequence(end,read) {
      const xs=[];this.nl();
      if(!this.eat(end))while(true){
        xs.push(read());this.nl();
        if(this.eat(end))break;
        this.need(',','这里需要逗号或「'+end+'」。','检查是否漏了逗号或右括号。');this.nl();
        if(this.eat(end))break;
      }
      return xs;
    }
    suite(top=false) {
      const start=this.t;
      if(!top)this.need('{','这里需要 { 开始一个代码块。');
      const body=[];this.sep();
      while(this.t.k!=='eof' && this.t.k!=='}'){
        body.push(this.statement(top));
        if(!['eof','}','nl',';'].includes(this.t.k))syntax(this.t,'这条语句还没写完。','每行写一条语句，或用分号分隔。检查是否漏了运算符。');
        this.sep();
      }
      if(!top){if(!this.eat('}'))syntax(start,'从这里开始的代码块缺少 }。');}
      else this.need('eof','多出了一个右大括号。');
      return body;
    }
    fn(t,name,params,expression){
      if(new Set(params).size!==params.length)syntax(t,'参数名称重复了。');
      const old=this.loop;this.loop=0;this.func++;this.nl();
      const block=!expression||this.t.k==='{';
      const body=block?this.suite():this.expr();
      this.func--;this.loop=old;
      return ast('fn',t,{name,params,block,body});
    }
    statement(top) {
      const t=this.t,k=t.k;
      if(['game','app','web','row','card','columns'].includes(k)){
        this.i++;
        if(['game','app','web'].includes(k)){
          if(!top)syntax(t,'入口需要定义在最外层。');
          const title=this.need('str','请在入口后写一个标题，例如 软件 "清单"。').v;
          if(title.length!==1)syntax(t,'入口名称需要使用固定文本。');
          this.nl();return ast('surface',t,{kind:k,name:title[0],body:this.suite()});
        }
        this.nl();return ast('group',t,{kind:k,body:this.suite()});
      }
      if(this.eat('rule')){
        if(!top)syntax(t,'约束需要写在最外层。');
        const check=this.expr();this.need(',','条件后用逗号隔开提示语。');
        return ast('rule',t,{check,msg:this.expr()});
      }
      if(this.eat('button')||this.eat('secondary')||this.eat('input')||this.eat('switchTo')){
        this.need('(');this.nl();const a=this.expr();this.need(',');this.nl();
        const b=this.expr();this.nl();this.need(')');
        if(k==='input'&&a.op!=='id')syntax(t,'输入的第一项需要是一个变量名。');
        return ast('event',t,{kind:k,a,b});
      }
      if(this.eat('let')||this.eat('var')||this.eat('param')||this.eat('memory')){
        if(k==='memory'&&!top)syntax(t,'记忆只能在最外层定义。');
        if(k==='param'&&!top)syntax(t,'可调参数需要写在程序最外层。');
        const name=this.name();this.need('=','请用 = 设置初始值。');this.nl(); const val=this.expr();
        if(k!=='param')return ast('bind',t,{name,val,mutable:k==='var'||k==='memory',memory:k==='memory'});
        this.need('from','参数缺少取值范围。','例如 参数 速度 = 5 取值 1..10');
        const lo=this.expr(7);this.need('..','上下限之间请写 ..');const hi=this.expr(7);
        const step=this.eat('step')?this.expr():null;
        return ast('param',t,{name,val,lo,hi,step});
      }
      if(this.eat('fn')||this.eat('action')){
        if(k==='action'&&!top)syntax(t,'动作需要在最外层定义。');
        const name=this.name(); this.need('(');
        const params=this.sequence(')',()=>this.name()); this.nl();
        const expr=!!(this.eat('=')||this.eat('=>'));
        const val=this.fn(t,name,params,expr);val.action=k==='action';return ast('bind',t,{name,val,mutable:false});
      }
      if(this.eat('if')){
        const check=this.expr();this.nl();const yes=this.suite();let no=[];
        const prev=this.i;this.nl();
        if(this.eat('else')){this.nl();no=this.t.k==='if'?[this.statement(false)]:this.suite();}
        else this.i=prev;
        return ast('if',t,{check,yes,no});
      }
      if(this.eat('for')||this.eat('while')){
        let name;
        if(k==='for'){name=this.name();this.need('in','遍历变量后缺少「在」。','例如 遍历 i 在 1..5 { 输出(i) }');}
        const check=this.expr();this.nl();this.loop++;
        const body=this.suite();this.loop--;
        return ast(k,t,{name,check,body});
      }
      if(this.eat('break')||this.eat('continue')){
        if(!this.loop)syntax(t,'这条语句只能在循环中使用。');return ast(k,t);
      }
      if(this.eat('return')){
        if(!this.func)syntax(t,'返回只能写在函数里。');
        return ast(k,t,{val:['nl',';','}','eof'].includes(this.t.k)?null:this.expr()});
      }
      if(this.eat('frame')){
        if(!top)syntax(t,'每帧代码块需要写在程序最外层。');
        this.nl();return ast(k,t,{body:this.suite()});
      }
      if(k==='id' && ['=','+=','-=','*=','/='].includes(this.a[this.i+1].k)){
        const name=this.name(),sign=this.a[this.i++].k;this.nl();
        return ast('set',t,{name,sign,val:this.expr()});
      }
      return ast('do',t,{val:this.expr()});
    }
    expr(min=1){
      if(++this.level>150)guard(this.t,'表达式嵌套太深。');
      let x=this.atom();
      while(true){
        if(this.t.k==='nl' && this.a[this.i+1]?.k==='|>')this.nl();
        const t=this.t,op=t.k;
        if(this.eat('(')){x=ast('call',t,{fn:x,args:this.sequence(')',()=>this.expr())});continue;}
        if(this.eat('[')){const key=this.expr();this.need(']');x=ast('get',t,{x,key});continue;}
        if(this.eat('.')){const key=this.name();x=ast('get',t,{x,key:ast('literal',t,{v:key})});continue;}
        const rank=precedence[op]||0;if(rank<min)break;
        this.i++;this.nl(); const y=this.expr(rank+(rank===10?0:1));
        x=ast('bin',t,{x,y,sign:op});
      }
      this.level--;return x;
    }
    atom() {
      const t=this.t, k=t.k;
      if(this.eat('preview')||this.eat('can')){
        this.need('(');const task=this.expr();let query;
        if(k==='preview'){this.need(',','预演需要动作和希望看到的结果。');this.nl();query=this.expr();}
        this.need(')');return ast(k,t,{task,query});
      }
      if(this.eat('num')){
        if(this.t.k==='id'&&own(units,this.t.v))return ast('literal',t,{v:quantity(t.v,this.name(),t)});
        return ast('literal',t,{v:t.v});
      }
      if(this.eat('str'))return ast('str',t,{parts:t.v});
      if(this.eat('true')||this.eat('false')||this.eat('nil'))return ast('literal',t,{v:k==='nil'?null:k==='true'});
      if(this.eat('id')){
        if(this.eat('=>'))return this.fn(t,'匿名函数',[t.v],true);
        return ast('id',t,{name:t.v});
      }
      if(this.eat('-')||this.eat('+')||this.eat('!')){this.nl();return ast('unary',t,{sign:k,x:this.expr(9)});}
      if(this.eat('(')){
        const save=this.i;
        while(this.t.k==='id'||this.t.k===','||this.t.k==='nl')this.i++;
        const arrow=this.t.k===')' && this.a[this.i+1]?.k==='=>';this.i=save;
        if(arrow){const names=this.sequence(')',()=>this.name());this.need('=>');return this.fn(t,'匿名函数',names,true);}
        this.nl();const x=this.expr();this.nl();this.need(')','缺少右括号 )。');return x;
      }
      if(this.eat('['))return ast('list',t,{items:this.sequence(']',()=>this.expr())});
      if(this.eat('{')){
        const keys=new Set();
        const items=this.sequence('}',()=>{
          const key=this.name();if(keys.has(key))syntax(t,'字段「'+key+'」重复了。');keys.add(key);
          this.need(':','记录的字段后需要冒号。');this.nl();return [key,this.expr()];
        });
        return ast('record',t,{items});
      }
      syntax(t,'这里需要一个值或表达式。','检查运算符两侧是否都有值，括号是否配对。');
    }
  }
  function parse(src) {
    try {
      const body=new Parser(lex(src)).suite(true);
      const frames=body.filter(s=>s.op==='frame');
      if(frames.length>1)syntax(frames[1].t,'只允许一个每帧代码块。','把绘图和更新逻辑写在同一个每帧块里。');
      const surfaces=body.filter(s=>s.op==='surface');
      if(frames.length&&surfaces.length)syntax(frames[0].t,'有多个入口时，请把每帧块改成 游戏 "标题" { ... }。');
      const seen=new Set();
      for(const s of surfaces){if(seen.has(s.kind))syntax(s.t,'同一个入口只能定义一次。');seen.add(s.kind);}
      return {body:body.filter(s=>!['frame','surface','rule'].includes(s.op)),rules:body.filter(s=>s.op==='rule'),surfaces,frame:frames[0]||null};
    } catch(e){throw safeError(e);}
  }

  // Quantities store base magnitudes and exponents for metres, seconds and radians.
  const units=Object.create(null);
  function unit(names,scale,d){for(const name of names.split(' ')) units[name]={scale,d};}
  unit('毫米 mm',.001,[1,0,0]);unit('厘米 cm',.01,[1,0,0]);unit('米 m',1,[1,0,0]);unit('千米 公里 km',1000,[1,0,0]);
  unit('毫秒 ms',.001,[0,1,0]);unit('秒 s',1,[0,1,0]);unit('分钟 min',60,[0,1,0]);unit('小时 h',3600,[0,1,0]);
  unit('度 deg',Math.PI/180,[0,0,1]);unit('弧度 rad',1,[0,0,1]);
  function finite(n,t){if(!Number.isFinite(n))fail(t,'计算结果超出了有效数字范围。','检查函数输入、除数或数值大小。');return n;}
  class Q {
    constructor(n,d,u=''){this.n=n;this.d=d;this.u=u;}
    get label(){
      if(this.u)return this.u;
      const num=[],den=[];
      this.d.forEach((x,i)=>{if(x)(x>0?num:den).push(['米','秒','弧度'][i]+(Math.abs(x)===1?'':'^'+Math.abs(x)));});
      return num.join('·')+(den.length?'/'+(den.length>1?'('+den.join('·')+')':den[0]):'');
    }
    get value(){return this.n/(this.u?units[this.u].scale:1);}
  }
  function quantity(v,u,t){
    if(!own(units,u))fail(t,'未知单位「'+u+'」。','例如 米、厘米、秒、毫秒、分钟、度。');
    return new Q(finite(v*units[u].scale,t),units[u].d,u);
  }
  const dim=x=>x instanceof Q?x.d:[0,0,0], mag=x=>x instanceof Q?x.n:x;
  const numeric=x=>typeof x==='number'||x instanceof Q;
  const sameDim=(a,b)=>dim(a).every((n,i)=>n===dim(b)[i]);
  function typed(x,n,t){finite(n,t);return x instanceof Q?new Q(n,x.d,x.u):n;}
  const label=x=>x instanceof Q?x.label:'无单位';
  function match(a,b,t){
    if(!sameDim(a,b))fail(t,'单位不匹配，左边是「'+label(a)+'」，右边是「'+label(b)+'」。','只有同类量才能相加、相减或比较，例如 1秒 + 250毫秒。');
  }
  class Fn {constructor(name,props){this.name=name;Object.assign(this,props);}}
  class Record {constructor(fields){this.fields=fields;}}
  function kind(x){return x===null?'空':x instanceof Fn?'函数':x instanceof Record?'记录':Array.isArray(x)?'列表':
    x instanceof Q?'带单位的数':({string:'文本',number:'数字',boolean:'布尔值'})[typeof x]||'未知值';}
  function expected(x,t,type){fail(t,'需要'+type+'，这里收到的是'+kind(x)+'。');}
  function number(x,t){if(typeof x!=='number')expected(x,t,'无单位的数字');return x;}
  function integer(x,t){if(!Number.isSafeInteger(number(x,t)))fail(t,'这里需要安全范围内的整数。');return x;}
  function truth(x,t){if(typeof x!=='boolean')fail(t,'条件必须是真或假。','请写出比较式，例如 分数 > 0。');return x;}
  function string(x,t){if(typeof x!=='string')expected(x,t,'文本');return x;}
  function list(x,t){if(!Array.isArray(x))expected(x,t,'列表');return x;}
  function sequence(x,t){return typeof x==='string'?Array.from(x):list(x,t);}
  function textLimit(s,t){if(s.length>MAX_TEXT)guard(t,'一段文字太长了。');return s;}
  function listLimit(len,t){if(len>MAX_LIST)guard(t,'列表最多容纳 '+MAX_LIST+' 项。');}
  function showNumber(n){return String(+n.toPrecision(13));}
  function display(x,limit=MAX_TEXT,t={},clip=false){
    let out='',left=limit;
    const push=s=>{if(left<0)return;out+=s.slice(0,left);left-=s.length;};
    function write(v,lvl){
      if(left<0)return;
      if(lvl>48)guard(t,'数据嵌套太深。');
      if(v===null)push('空');
      else if(v instanceof Fn)push('〈函数 '+v.name+'〉');
      else if(v instanceof Q)push(showNumber(v.value)+v.label);
      else if(typeof v==='number')push(showNumber(v));
      else if(typeof v==='boolean')push(v?'真':'假');
      else if(typeof v==='string')push(lvl?JSON.stringify(v):v);
      else if(Array.isArray(v)){
        push('[');for(let i=0;i<v.length&&left>=0;i++){if(i)push(', ');write(v[i],lvl+1);}push(']');
      }else if(v instanceof Record){
        push('{');let n=0;
        for(const [k,b] of v.fields){if(left<0)break;if(n++)push(', ');push(k+': ');write(b,lvl+1);}push('}');
      }
    }
    write(x,0);
    if(left<0){if(clip)return out+'…'; guard(t,'要显示的内容太长了。');}return out;
  }
  function equals(a,b) {
    if(a instanceof Q && b instanceof Q)return sameDim(a,b) && (a.n===b.n||Math.abs(a.n-b.n)<=Number.EPSILON*4*Math.max(Math.abs(a.n),Math.abs(b.n)));
    return a===b;
  }
  function binary(op,a,b,t,vm){
    if(op==='=='||op==='!=')return equals(a,b)===(op==='==');
    if(op==='..'){
      integer(a,t);integer(b,t);
      const size=Math.abs(a-b)+1;listLimit(size,t);vm.cost(size,t);
      return Array.from({length:size},(_,i)=>a+(a>b?-i:i));
    }
    if(op==='+'&&typeof a==='string'&&typeof b==='string')return vm.text(a+b,t);
    if(op==='+'&&Array.isArray(a)&&Array.isArray(b)){const len=a.length+b.length;listLimit(len,t);vm.cost(len,t);return a.concat(b);}
    if(!numeric(a)||!numeric(b)){
      fail(t,kind(a)+'和'+kind(b)+'不能用「'+op+'」运算。',op==='+'?'拼接文字时可以写成 "分数 {分数}"。':'请检查两边的类型。');
    }
    const x=mag(a),y=mag(b);
    if(['+','-','%','<','>','<=','>='].includes(op))match(a,b,t);
    if((op==='/'||op==='%')&&y===0)fail(t,'除数不能是 0。','先用「如果 除数 != 0」检查，再执行运算。');
    switch(op){
      case '+':return typed(a,x+y,t);case '-':return typed(a,x-y,t);case '%':return typed(a,x%y,t);
      case '<':return x<y;case '>':return x>y;case '<=':return x<=y;case '>=':return x>=y;
      case '^':case '**':return finite(number(a,t)**number(b,t),t);
      case '*':case '/':{
        const v=finite(op==='*'?x*y:x/y,t);
        if(!(b instanceof Q))return typed(a,v,t);
        if(!(a instanceof Q)&&op==='*')return typed(b,v,t);
        const d=dim(a).map((p,i)=>p+(op==='*'?1:-1)*dim(b)[i]);
        if(d.some(x=>Math.abs(x)>16))guard(t,'单位的指数太大了。');
        return d.some(Boolean)?new Q(v,d):v;
      }
      default:fail(t,'未知运算。');
    }
  }
  function distance(a,b){
    if(Math.abs(a.length-b.length)>2||a.length>64)return 99;
    let prev=Array.from({length:b.length+1},(_,i)=>i);
    for(let i=1;i<=a.length;i++){
      const next=[i];
      for(let j=1;j<=b.length;j++)next[j]=Math.min(next[j-1]+1,prev[j]+1,prev[j-1]+(a[i-1]!==b[j-1]?1:0));
      prev=next;
    }
    return prev[b.length];
  }
  function suggest(name,options){
    let best=3,choice;
    for(const key of options){
      const score=distance(name,key);
      if(score<best){best=score;choice=key;}
    }
    return best<=(name.length<4?1:2)?'你是不是想写「'+choice+'」？':'检查拼写，确认名称已经定义。';
  }
  class Env {
    constructor(parent=null){this.parent=parent;this.vars=new Map();}
    define(name,value,t,mutable=false){
      if(this.vars.has(name))fail(t,'「'+name+'」在这里已经定义过了。','换一个名称，或用名称 = 新值来更新已声明的变量。');
      this.vars.set(name,{value,mutable});
    }
    get(name,t){
      for(let e=this;e;e=e.parent)if(e.vars.has(name))return e.vars.get(name);
      const pool=[];for(let e=this;e;e=e.parent)for(const k of e.vars.keys())pool.push(k);
      fail(t,'找不到「'+name+'」。',suggest(name,pool));
    }
  }

  // Values have no mutable interior. A transaction records each written slot only once.
  function encode(x,t,count,l=0){
    if(++count.n>30000||l>48)guard(t,'记忆数据太大或嵌套太深。');
    if(typeof x==='string'){count.chars=(count.chars||0)+x.length;if(count.chars>400000)guard(t,'记忆文本过长。');return x;}
    if(typeof x==='number'||typeof x==='boolean'||x===null)return x;
    if(x instanceof Q)return {q:x.n,d:x.d,u:x.u};
    if(Array.isArray(x))return x.map(x=>encode(x,t,count,l+1));
    if(x instanceof Record)return {r:Array.from(x.fields,([k,v])=>[k,encode(v,t,count,l+1)])};
    fail(t,'记忆不能保存函数。','可以保存数字、文本、布尔值、带单位的数、列表和记录。');
  }
  function decode(x,t,count,l=0){
    if(++count.n>30000||l>48)guard(t,'存档数据太大或嵌套太深。');
    if(typeof x==='string')return textLimit(x,t);
    if(Number.isFinite(x)||typeof x==='boolean'||x===null)return x;
    if(Array.isArray(x)){listLimit(x.length,t);return x.map(x=>decode(x,t,count,l+1));}
    if(x&&typeof x==='object'){
      if(Array.isArray(x.r)&&x.r.every(z=>Array.isArray(z)&&z.length===2&&typeof z[0]==='string')){
        return new Record(new Map(x.r.map(([k,v])=>[k,decode(v,t,count,l+1)])));
      }
      if(Number.isFinite(x.q)&&Array.isArray(x.d)&&x.d.length===3&&x.d.every(v=>Number.isInteger(v)&&Math.abs(v)<=16)
        &&(x.u===''||(typeof x.u==='string'&&own(units,x.u)&&units[x.u].d.every((v,i)=>v===x.d[i]))))return new Q(x.q,x.d,x.u);
    }
    fail(t,'存档格式无效。');
  }
  const surfaceNames={'游戏':'game','软件':'app','网页':'web','game':'game','app':'app','web':'web'};
  class Runtime {
    constructor(program,opts={}){
      this.program=program;this.opts=opts;
      this.base=new Env();this.main=new Env(this.base);
      this.draw=opts.draw||null;this.width=720;this.height=480;
      this.memory=new Map();this.undoStack=[];this.redoStack=[];this.tx=null;this.checking=false;
      this.ui=null;this.views=program.surfaces.map(s=>({kind:s.kind,name:s.name}));this.current=null;this.nodes=null;this.events=[];
      this.viewMode=false;this.rev=0;this.parameters=[];this.output=[];this.trace=[];this.frameCount=0;
      this.stack=0;this.totalTime=0;this.drawing=false;this.active={line:1,col:1};
      this.resetBudget();install(this);
      this.input(0,{});
      this.protect(()=>{this.exec(program.body,this.main);this.validate();});
      this.startOutput=this.output.slice();this.startTrace=this.trace.slice();this.startSize=this.outSize;
      if(this.views.length)this.select(opts.view||this.views[0].kind);
    }
    snapshot(t=this.active){
      const obj=Object.create(null),count={n:0};
      for(const [name,slot] of this.memory)obj[name]=encode(slot.value,t,count);
      if(this.tx)this.cost(count.n,t);
      return obj;
    }
    assign(slot,v,t){
      if(this.checking)fail(t,'检查约束或查询预演结果时不能修改变量。');
      if(this.viewMode&&!this.tx)fail(t,'界面刷新时不能修改变量。','请将修改放入按钮触发的动作里。');
      if(slot.memory){
        if(!this.tx)fail(t,'请在动作中修改记忆「'+slot.memory+'」。','例如 动作 增加() { '+slot.memory+' += 1 }');
        if(kind(slot.initial)!==kind(v)||(numeric(v)&&!sameDim(slot.initial,v)))fail(t,'记忆「'+slot.memory+'」不能改变类型或量纲。');
      }
      if(this.tx&&!this.tx.has(slot))this.tx.set(slot,slot.value);
      slot.value=v;
    }
    validate(){
      const old=this.checking;this.checking=true;
      try{
        for(const r of this.program.rules){
          if(!truth(this.val(r.check,this.main),r.t)){
            throw new XingError(string(this.val(r.msg,this.main),r.t),r.t,'操作没有生效。检查条件后再试。','违反约束');
          }
        }
      } finally {this.checking=old;}
    }
    transaction(job,sandbox,t,name){
      if(this.tx)fail(t,'不能在一个事务中开启另一个独立事务。');
      const writes=new Map();this.tx=writes;
      const n=this.output.length,len=this.outSize,trace=this.trace.length;
      let commit=false;
      try{
        const answer=job();
        if(!sandbox)this.validate();
        const changes=[];
        for(const [slot,prev] of writes)if(slot.memory&&!equals(slot.value,prev))changes.push({slot,prev,next:slot.value});
        if(changes.length){
          this.snapshot(t);
          if(!sandbox){
            this.undoStack.push({name,changes});
            if(this.undoStack.length>80)this.undoStack.shift();
            this.redoStack.length=0;this.rev++;
          }
        }
        commit=!sandbox;return answer;
      }finally{
        if(!commit){
          for(const [s,old] of writes)s.value=old;
          this.output.length=n;this.outSize=len;this.trace.length=trace;
        }
        this.tx=null;
      }
    }
    travel(redo,t){
      if(this.tx||this.viewMode||this.checking)fail(t,'这里不能执行撤销或重做。');
      const from=redo?this.redoStack:this.undoStack,to=redo?this.undoStack:this.redoStack;
      const change=from.at(-1);if(!change)return false;
      for(const c of change.changes)c.slot.value=redo?c.next:c.prev;
      try{this.validate();}catch(e){for(const c of change.changes)c.slot.value=redo?c.prev:c.next;throw e;}
      from.pop();to.push(change);this.rev++;return true;
    }
    select(kind){
      const target=this.program.surfaces.find(s=>s.kind===surfaceNames[kind]);
      if(!target)fail(this.active,'这个程序没有「'+kind+'」入口。');
      this.current=target;this.ui=null;this.events=[];this.frameCount=0;this.totalTime=0;this.input(0,{});
      this.drawing=false;if(this.visual)this.render();
      return this;
    }
    render(){
      if(!this.visual)return;
      this.resetBudget();this.outSize=this.startSize;this.output=this.startOutput.slice();this.trace=this.startTrace.slice();
      this.ui=[];this.events=[];this.nodes=this.ui;this.viewMode=true;this.widgets=0;this.uiChars=0;
      try{this.protect(()=>this.exec(this.current.body,new Env(this.main)));}
      finally{this.nodes=null;this.viewMode=false;}
      return this.ui;
    }
    widget(node,t){
      if(!this.viewMode||this.tx||this.checking)fail(t,'界面组件只能放在软件或网页入口中。');
      this.uiChars+=(node.label?.length||0)+(node.value?.length||0)+(node.placeholder?.length||0)+(node.url?.length||0);
      if(this.uiChars>400000)guard(t,'界面文本太长。');
      if(++this.widgets>1500)guard(t,'一个界面最多可显示 1500 个组件。');this.nodes.push(node);
    }
    eventNode(s,e){
      const id=this.events.length,kind=s.kind,t=s.t;
      const a=this.val(s.a,e);
      const node={kind,id,label:string(a,t)};
      if(kind==='input'){
        const slot=e.get(s.a.name,t);
        if(!slot.mutable||slot.memory)fail(t,'输入框需要绑定普通文本变量。','用 变量 草稿 = "" 接收文字，再用动作保存。');
        node.placeholder=string(this.val(s.b,e),t);
        this.events.push(value=>{this.assign(slot,textLimit(string(value,t),t),t);});
      }else if(kind==='switchTo'){
        const target=string(this.val(s.b,e),t);
        if(!this.views.some(v=>v.kind===surfaceNames[target]))fail(t,'找不到入口「'+target+'」。');
        node.target=surfaceNames[target];this.events.push(()=>this.select(target));
      }else this.events.push(()=>this.val(s.b,e));
      this.widget(node,t);
    }
    dispatch(id,value){
      if(!Number.isInteger(id)||!this.events[id])fail(this.active,'找不到这个界面事件。');
      this.resetBudget();
      const before=this.current;
      this.protect(()=>this.events[id](value));
      if(this.current===before&&value===undefined)this.render();
      return this;
    }
    get animated(){return !!this.program.frame||this.current?.kind==='game';}
    get visual(){return this.current?.kind==='app'||this.current?.kind==='web';}
    resetBudget(){this.budget=this.opts.budget||250000;this.bytes=2500000;this.outSize=0;this.shapes=0;this.tones=0;}
    protect(run){try{return run();}catch(e){throw safeError(e,this.active);}}
    cost(n,t){this.budget-=n;if(this.budget<0)guard(t,'这次执行超过了运算上限。');}
    text(str,t){this.bytes-=str.length;if(this.bytes<0)guard(t,'这次生成的文字太多了。');return textLimit(str,t);}
    log(str,t){
      if(this.output.length>=500||(this.outSize+=str.length)>MAX_TEXT)guard(t,'控制台输出太多了。');
      this.output.push(str);
    }
    input(dt,p) {
      this.keys=p.keys;
      const vals={'时间 time':this.totalTime,'间隔 dt':dt,'指针X pointerX':Number.isFinite(p.x)?p.x:360,
        '指针Y pointerY':Number.isFinite(p.y)?p.y:240,'按下 pressed':!!p.down,'点击 tapped':!!p.tap,
        '宽 width':this.width,'高 height':this.height,'帧数 frameCount':this.frameCount};
      for(const [names,value] of Object.entries(vals))for(const name of names.split(' '))this.base.vars.set(name,{value,mutable:false});
    }
    frame(dt=1/60,p={}){
      if(!this.animated)return this;
      this.resetBudget();this.output=this.startOutput.slice();this.outSize=this.startSize;this.trace=this.startTrace.slice();
      this.totalTime+=Math.max(0,Math.min(.1,dt));this.frameCount++;this.input(Math.max(0,Math.min(.1,dt)),p);
      if(this.draw?.clear)this.draw.clear();
      this.protect(()=>this.exec((this.current||this.program.frame).body,new Env(this.main)));
      return this;
    }
    exec(body,e){
      for(const s of body){
        const t=s.t;this.cost(1,t);this.active=t;
        switch(s.op){
          case 'bind':{
            let value=this.val(s.val,e);
            if(s.memory&&this.opts.state&&own(this.opts.state,s.name)){
              const loaded=decode(this.opts.state[s.name],t,{n:0});
              if(kind(value)!==kind(loaded)||(numeric(value)&&!sameDim(value,loaded)))fail(t,'记忆「'+s.name+'」与初始类型不符。','请清除该程序的存档或还原之前的定义。');
              value=loaded;
            }
            e.define(s.name,value,t,s.mutable);
            if(s.memory){
              const slot=e.get(s.name,t);slot.memory=s.name;slot.initial=value;this.memory.set(s.name,slot);
              encode(value,t,{n:0});
            }break;
          }
          case 'group':{
            const node={kind:s.kind,children:[]};this.widget(node,t);const old=this.nodes;this.nodes=node.children;
            try{this.exec(s.body,new Env(e));}finally{this.nodes=old;}break;
          }
          case 'event':this.eventNode(s,e);break;
          case 'set':{
            const slot=e.get(s.name,t);
            if(!slot.mutable)fail(t,'「'+s.name+'」是只读的。','需要重新赋值时，在定义它的那一行用「变量 '+s.name+' = ...」。');
            const v=this.val(s.val,e);
            this.assign(slot,s.sign==='='?v:binary(s.sign[0],slot.value,v,t,this),t);break;
          }
          case 'param':{
            const init=number(this.val(s.val,e),t),min=number(this.val(s.lo,e),t),max=number(this.val(s.hi,e),t);
            const step=s.step?number(this.val(s.step,e),t):1;
            if(min>=max||step<=0||step>max-min||init<min||init>max||!Number.isFinite((max-min)/step))fail(t,'参数的取值范围或步长无效。','初值需在上下限内，步长需大于 0 且不超过区间长度。');
            const raw=this.opts.params && own(this.opts.params,s.name)?this.opts.params[s.name]:init;
            const v=Number.isFinite(raw)?Math.max(min,Math.min(max,raw)):init;
            this.parameters.push({name:s.name,min,max,step,init,value:v,line:t.line});e.define(s.name,v,t);break;
          }
          case 'do':this.val(s.val,e);break;
          case 'if':{
            const r=this.exec(truth(this.val(s.check,e),t)?s.yes:s.no,new Env(e));if(r)return r;break;
          }
          case 'for':case 'while':{
            const seq=s.op==='for'?sequence(this.val(s.check,e),t):null;
            if(seq)this.cost(seq.length,t);
            let i=0;
            while(seq?i<seq.length:truth(this.val(s.check,e),t)){
              this.cost(2,t);const child=new Env(e);
              if(seq)child.define(s.name,seq[i++],t);
              const r=this.exec(s.body,child);if(r?.type==='break')break;if(r?.type==='return')return r;
            }break;
          }
          case 'return':return {type:'return',value:s.val?this.val(s.val,e):null};
          case 'break':case 'continue':return {type:s.op};
        }
      }
    }
    call(fn,args,t){
      if(!(fn instanceof Fn))fail(t,kind(fn)+'不能当作函数调用。');
      this.cost(2,t);
      if(++this.stack>100)guard(t,'函数调用超过 100 层。');
      try {
        const a=fn.native?fn.min:fn.params.length,b=fn.native?fn.max:a;
        if(args.length<a||args.length>b)fail(t,'「'+fn.name+'」需要 '+(a===b?a:a+' 到 '+b)+' 个参数，收到了 '+args.length+' 个。','管道会自动传入第一个参数。');
        if(fn.native)return fn.native(args,t);
        if(fn.action && (this.checking||this.viewMode&&!this.tx))fail(t,'这里不能直接执行动作。','把动作放在按钮的第二项里，或者用预演查看结果。');
        if(fn.action&&!this.tx)return this.transaction(()=>this.invoke(fn,args,t),false,t,fn.name);
        return this.invoke(fn,args,t);
      } catch(err){
        if(!fn.native && err instanceof XingError && err.calls.length<5)err.calls.push({name:fn.name,line:t.line});
        throw err;
      }finally{this.stack--;}
    }
    invoke(fn,args,t){
        const child=new Env(fn.env);
        fn.params.forEach((p,i)=>child.define(p,args[i],t));
        return fn.block?(this.exec(fn.body,child)?.value??null):this.val(fn.body,child);
    }
    val(s,e){
      const t=s.t;this.active=t;this.cost(1,t);
      switch(s.op){
        case 'literal':return s.v;
        case 'preview':case 'can':{
          if(this.tx||this.checking)fail(t,'预演和可行不能嵌套在动作、约束或另一次预演里。');
          try{
            return this.transaction(()=>{
              this.val(s.task,e);this.validate();
              this.checking=true;
              try{return s.op==='can'?true:this.val(s.query,e);}finally{this.checking=false;}
            },true,t,'预演');
          }catch(err){if(s.op==='can'&&err.kind==='违反约束')return false;throw err;}
        }
        case 'id':return e.get(s.name,t).value;
        case 'fn':return new Fn(s.name,{...s,env:e});
        case 'list':listLimit(s.items.length,t);return s.items.map(i=>this.val(i,e));
        case 'record':return new Record(new Map(s.items.map(([k,v])=>[k,this.val(v,e)])));
        case 'str':{
          if(s.parts.length===1)return s.parts[0];
          let buf='';
          for(const p of s.parts)buf=textLimit(buf+(typeof p==='string'?p:display(this.val(p,e),MAX_TEXT,t)),t);
          return this.text(buf,t);
        }
        case 'get':{
          const x=this.val(s.x,e),key=this.val(s.key,e);
          if(x instanceof Record){
            string(key,t);
            if(!x.fields.has(key))fail(t,'没有字段「'+key+'」。',suggest(key,x.fields.keys()));
            return x.fields.get(key);
          }
          if(typeof x==='string')this.cost(x.length,t);
          const arr=sequence(x,t);integer(key,t);
          if(key>=arr.length||key< -arr.length)fail(t,'下标 '+key+' 越界了。',arr.length?'共 '+arr.length+' 项，从 0 数到 '+(arr.length-1)+'。最后一项也可写 [-1]。':'这里没有任何元素。');
          return arr.at(key);
        }
        case 'call':return this.call(this.val(s.fn,e),s.args.map(a=>this.val(a,e)),t);
        case 'unary':{
          const x=this.val(s.x,e);if(s.sign==='!')return !truth(x,t);
          if(!numeric(x))expected(x,t,'数字或带单位的数');
          return s.sign==='-'?typed(x,-mag(x),t):x;
        }
        case 'bin':{
          const a=this.val(s.x,e),op=s.sign;
          if(op==='&&')return truth(a,t)&&truth(this.val(s.y,e),t);
          if(op==='||')return truth(a,t)||truth(this.val(s.y,e),t);
          if(op==='|>'){
            const dest=s.y,call=dest.op==='call',fn=this.val(call?dest.fn:dest,e);
            const args=call?dest.args.map(x=>this.val(x,e)):[];
            const b=this.call(fn,[a,...args],t);
            if(this.trace.length<60)this.trace.push({line:t.line,name:fn.name,before:display(a,160,t,true),after:display(b,160,t,true)});
            return b;
          }
          return binary(op,a,this.val(s.y,e),t,this);
        }
      }
    }
  }
  function readJSON(text,t){
    string(text,t);textLimit(text,t);
    let obj,count=0;
    try{obj=JSON.parse(text);}catch(_){fail(t,'JSON 格式有误。','字段和文字请使用英文双引号，末尾不要加逗号。');}
    function from(value,depth){
      if(++count>30000||depth>48)guard(t,'JSON 数据太大或嵌套过深。');
      if(typeof value==='number')return finite(value,t);
      if(!value||typeof value!=='object')return value;
      if(Array.isArray(value)){listLimit(value.length,t);return value.map(x=>from(x,depth+1));}
      return new Record(new Map(Object.entries(value).map(([k,v])=>[k,from(v,depth+1)])));
    }
    return from(obj,0);
  }
  function writeJSON(value,t){
    let n=0,chars=0;
    function to(x,depth){
      if(++n>30000||depth>48)guard(t,'要导出的数据太大或嵌套过深。');
      if(typeof x==='string')chars+=x.length;
      if(chars>MAX_TEXT)guard(t,'JSON 文本太长。');
      if(x instanceof Q||x instanceof Fn)fail(t,'JSON 不支持带单位的数或函数。','可以先用 文本(...) 或 数字(...) 转换物理量。');
      if(x instanceof Record){
        const pairs=Array.from(x.fields,([k,v])=>{chars+=k.length;return [k,to(v,depth+1)];});
        return Object.fromEntries(pairs);
      }
      return Array.isArray(x)?x.map(v=>to(v,depth+1)):x;
    }
    return textLimit(JSON.stringify(to(value,0)),t);
  }
  function install(vm) {
    const def=(names,min,func,max=min)=>{
      for(const name of names.split(' '))vm.base.define(name,new Fn(name,{min,max,native:func}),{});
    };
    for(const name of ['圆周率','PI','π'])vm.base.define(name,Math.PI,{});
    def('按键 keyDown',1,([s],t)=>{
      const key=string(s,t);
      const names=new Map([['左','ArrowLeft'],['右','ArrowRight'],['上','ArrowUp'],['下','ArrowDown'],['空格','Space']]);
      return !!vm.keys?.has(names.get(key)||key);
    });
    def('发声 tone',2,([hz,duration,volume=.22],t)=>{
      if(vm.tx||vm.checking||vm.viewMode)fail(t,'发声请写在游戏或每帧逻辑中，不能放进动作。');
      if(duration instanceof Q){match(duration,quantity(1,'秒',t),t);duration=duration.n;}
      number(hz,t);number(duration,t);number(volume,t);
      if(hz<30||hz>8000||duration<.01||duration>2||volume<0||volume>1)fail(t,'发声的频率范围是 30..8000，时长为 0.01..2 秒，音量为 0..1。');
      if(++vm.tones>8)guard(t,'一帧最多播放 8 个音。');
      if(vm.opts.tone)vm.opts.tone(hz,duration,volume);return null;
    },3);
    def('撤销 undo',0,(_,t)=>vm.travel(false,t));
    def('重做 redo',0,(_,t)=>vm.travel(true,t));
    def('可撤销 canUndo',0,()=>vm.undoStack.length>0);
    def('可重做 canRedo',0,()=>vm.redoStack.length>0);
    def('移除 removeAt',2,([xs,i],t)=>{
      list(xs,t);integer(i,t);vm.cost(xs.length,t);
      if(i<0||i>=xs.length)fail(t,'要移除的下标越界了。');
      return xs.slice(0,i).concat(xs.slice(i+1));
    });
    def('替换 replaceAt',3,([xs,i,v],t)=>{
      list(xs,t);integer(i,t);vm.cost(xs.length,t);
      if(i<0||i>=xs.length)fail(t,'要替换的下标越界了。');
      const out=xs.slice();out[i]=v;return out;
    });
    def('去空格 trim',1,([s],t)=>string(s,t).trim());
    for(const [names,kind] of [['标题 title','title'],['小标题 heading','heading'],['段落 paragraph','paragraph'],['标签 badge','badge']]){
      def(names,1,([label],t)=>{vm.widget({kind,label:string(label,t)},t);return null;});
    }
    def('数值 stat',2,([label,v],t)=>{vm.widget({kind:'stat',label:string(label,t),value:display(v,1000,t,true)},t);return null;});
    def('进度 progress',2,([v,m],t)=>{if(number(m,t)<=0)fail(t,'进度最大值需要大于 0。');vm.widget({kind:'progress',value:number(v,t),max:m},t);return null;});
    def('链接 link',2,([label,url],t)=>{
      if(!/^(?:https?:\/\/[^\s]+|#[\w-]+)$/i.test(string(url,t)))fail(t,'链接需要以 https://、http:// 或 # 开头。');
      vm.widget({kind:'link',label:string(label,t),url},t);return null;
    });
    def('读JSON parseJSON',1,([s],t)=>{vm.cost(string(s,t).length,t);return readJSON(s,t);});
    def('写JSON toJSON',1,([v],t)=>vm.text(writeJSON(v,t),t));
    def('外部数据 inputData',0,([fallback=null],t)=>{
      if(vm.opts.input===undefined)return fallback;
      if(!own(vm,'inputJSON'))vm.inputJSON=readJSON(vm.opts.input,t);
      return vm.inputJSON;
    },1);
    def('输出 print',0,(xs,t)=>{vm.log(xs.map(x=>display(x,MAX_TEXT,t)).join(' '),t);return null;},32);
    def('断言 assert',1,([test,msg],t)=>{if(!truth(test,t))fail(t,'断言失败'+(msg===undefined?'。':'，'+string(msg,t)));return null;},2);
    def('文本 str',1,([x],t)=>vm.text(display(x,MAX_TEXT,t),t));
    def('类型 type',1,([x])=>kind(x));
    def('数字 number',1,([x],t)=>{
      if(typeof x==='number')return x;
      if(x instanceof Q)return x.value;
      if(typeof x==='string'&&x.trim()!==''&&Number.isFinite(Number(x)))return Number(x);
      fail(t,'无法转换成数字。','请检查文本中是否有非数字字符。');
    });
    def('换算 to',2,([x,u],t)=>{
      const ref=quantity(1,string(u,t),t);if(!(x instanceof Q))expected(x,t,'带单位的数');match(x,ref,t);
      finite(x.n/units[u].scale,t);return new Q(x.n,x.d,u);
    });
    def('长度 len',1,([x],t)=>{if(x instanceof Record)return x.fields.size;if(typeof x==='string')vm.cost(x.length,t);return sequence(x,t).length;});
    def('追加 append',2,([xs,v],t)=>{list(xs,t);listLimit(xs.length+1,t);vm.cost(xs.length,t);return [...xs,v];});
    def('翻转 reverse',1,([xs],t)=>{list(xs,t);vm.cost(xs.length,t);return xs.slice().reverse();});
    def('连接 join',1,([xs,sep=''],t)=>{
      list(xs,t);string(sep,t);vm.cost(xs.length,t);
      let out='';for(let i=0;i<xs.length;i++)out=textLimit(out+(i?sep:'')+display(xs[i],MAX_TEXT,t),t);
      return vm.text(out,t);
    },2);
    def('拆分 split',2,([s,sep],t)=>{
      string(s,t);string(sep,t);vm.cost(s.length,t);
      const result=sep?s.split(sep):Array.from(s);listLimit(result.length,t);return result;
    });
    def('包含 contains',2,([xs,v],t)=>{if(typeof xs==='string'){vm.cost(xs.length,t);return xs.includes(string(v,t));}
      list(xs,t);vm.cost(xs.length,t);return xs.some(x=>equals(x,v));});
    def('映射 map',2,([xs,f],t)=>{list(xs,t);if(!(f instanceof Fn))expected(f,t,'函数');return xs.map(x=>vm.call(f,[x],t));});
    def('筛选 filter',2,([xs,f],t)=>{list(xs,t);if(!(f instanceof Fn))expected(f,t,'函数');return xs.filter(x=>truth(vm.call(f,[x],t),t));});
    def('折叠 reduce',3,([xs,start,f],t)=>{list(xs,t);if(!(f instanceof Fn))expected(f,t,'函数');return xs.reduce((a,b)=>vm.call(f,[a,b],t),start);});
    def('排序 sort',1,([xs],t)=>{
      list(xs,t);vm.cost(xs.length*4,t);
      for(const x of xs){if(!numeric(x))expected(x,t,'数字');match(x,xs[0],t);}
      return xs.slice().sort((a,b)=>mag(a)-mag(b));
    });
    const total=(xs,t)=>{
      list(xs,t);vm.cost(xs.length,t);
      if(!xs.length)return 0;
      if(!numeric(xs[0]))expected(xs[0],t,'数字或带单位的数');
      return xs.reduce((a,b)=>binary('+',a,b,t,vm));
    };
    def('求和 sum',1,([xs],t)=>total(xs,t));
    def('平均 mean',1,([xs],t)=>{if(!list(xs,t).length)fail(t,'空列表没有平均值。');return binary('/',total(xs,t),xs.length,t,vm);});
    for(const [names,op] of [['最大 max','>'],['最小 min','<']]){
      def(names,1,(xs,t)=>{
        if(xs.length===1&&Array.isArray(xs[0]))xs=xs[0];
        if(!xs.length)fail(t,'这里至少需要一个值。');
        if(!numeric(xs[0]))expected(xs[0],t,'数字或带单位的数');
        vm.cost(xs.length,t);return xs.reduce((a,b)=>binary(op,a,b,t,vm)?a:b);
      },64);
    }
    for(const [names,f] of [['取整 floor',Math.floor],['向上 ceil',Math.ceil],['四舍五入 round',Math.round],['绝对值 abs',Math.abs],['平方根 sqrt',Math.sqrt]]) {
      def(names,1,([x],t)=>finite(f(number(x,t)),t));
    }
    for(const [names,f] of [['正弦 sin',Math.sin],['余弦 cos',Math.cos],['正切 tan',Math.tan]]){
      def(names,1,([x],t)=>{
        if(x instanceof Q)match(x,quantity(1,'度',t),t);else number(x,t);
        return finite(f(mag(x)),t);
      });
    }
    def('距离 dist',4,([x,y,a,b],t)=>finite(Math.hypot(number(x,t)-number(a,t),number(y,t)-number(b,t)),t));
    def('限制 clamp',3,([x,lo,hi],t)=>{if(number(lo,t)>number(hi,t))fail(t,'下限不能大于上限。');return Math.max(lo,Math.min(hi,number(x,t)));});
    def('随机 random',0,([a=0,b=1],t)=>{if(vm.tx||vm.checking)fail(t,'动作和约束中不能随机取值。','先在外部生成随机数，再作为参数传入。');return finite(number(a,t)+Math.random()*(number(b,t)-a),t);},2);
    def('采样 noise',1,([seed],t)=>{const n=Math.sin(number(seed,t)*12.9898)*43758.5453;return finite(n-Math.floor(n),t);});
    def('色彩 hsl',3,([h,s,l,a=1],t)=>{
      [h,s,l,a].forEach(x=>number(x,t));
      if(s<0||s>100||l<0||l>100||a<0||a>1)fail(t,'饱和度与亮度应在 0..100 之间，透明度在 0..1 之间。');
      return 'hsla('+h%360+','+s+'%,'+l+'%,'+a+')';
    },4);
    // Renderer-independent drawing commands. A host can supply a canvas or record a frame.
    const shapes=[
      ['背景 background','c'],['渐变 gradient','cc'],['圆 circle','nnpc'],
      ['光晕 glow','nnpc'],['星芒 star','nnpc','n'],['圆环 ring','nnpc','p'],
      ['线 line','nnnnc','p'],['椭圆 ellipse','nnppac','p'],['矩形 rect','nnppc','p'],
      ['文字 text','snnpc','s'],['多边形 polygon','lc'],['折线 path','lc','p']
    ];
    for(const [names,req,opt=''] of shapes){
      const name=names.split(' ')[1];
      def(names,req.length,(args,t)=>{
        if(vm.tx||vm.viewMode||vm.checking)fail(t,'绘图只能放在画面逻辑中。');
        if(++vm.shapes>4000)guard(t,'一帧最多绘制 4000 次。');
        for(let i=0;i<args.length;i++){
          const x=args[i],type=(req+opt)[i];
          if(type==='c'){
            if(typeof x!=='string'||x.length>100||!(/^(?:#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})|hsla\([0-9e+.,%\-]+\)|transparent)$/i.test(x)))
              fail(t,'颜色格式不正确。','可以写 "#71edcd" 或 色彩(165, 80, 65)。');
          }else if(type==='s'){
            string(x,t);if(i===5&&!['left','center','right','居中','左','右'].includes(x))fail(t,'文字对齐方式应为「左」「居中」或「右」。');
          }else if(type==='l'){
            list(x,t);vm.cost(x.length*2,t);
            for(const pt of x){if(!Array.isArray(pt)||pt.length!==2)fail(t,'顶点写成 [横坐标, 纵坐标]。');number(pt[0],t);number(pt[1],t);}
          }else if(type==='a'&&x instanceof Q){match(x,quantity(1,'度',t),t);args[i]=x.n;}
          else {number(x,t);if(type==='p'&&x<0)fail(t,'半径、宽度和字号不能为负数。');}
        }
        vm.drawing=true;if(vm.draw)vm.draw.emit(name,args);return null;
      },req.length+opt.length);
    }
  }
  function run(src,options){return new Runtime(typeof src==='string'?parse(src):src,options);}
  return {version:VERSION,parse,run,Runtime,XingError,display,highlight:src=>lex(src,1,1,0,true),unitNames:Object.keys(units)};
});
