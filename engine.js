/* 星流 Xingliu 0.10.0 | independent lexer, parser and interpreter | no dependencies */
(function (root, factory) {
  'use strict';
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Xingliu = factory();
})(globalThis, function () {
  'use strict';
  const VERSION = '0.10.0';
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
  const alpha=x=>{
    if(!x)return false;
    const k=x.charCodeAt(0);
    if(k<128)return k===95||(k>=65&&k<=90)||(k>=97&&k<=122);
    return (k>=19968&&k<=40959)||/\p{L}/u.test(x);
  };
  const digit=x=>x!==undefined&&x>='0'&&x<='9';
  // Retain original offsets for editor highlighting and errors in interpolated expressions.
  function lex(src, line=1, col=1, depth=0, paint=false) {
    if (src.length>MAX_SOURCE) guard({},'源代码超过 '+MAX_SOURCE+' 个字符。');
    if (depth>18) guard({line,col},'字符串嵌套太深。');
    const all=[]; let i=0;
    const peek=(n=0)=>src[i+n];
    const advance=()=>{const v=src[i++];if(v==='\n'){line++;col=1}else col++;return v};
    const pos=()=>({start:i,line,col});
    const add=(a,k,v)=>{a.k=k;a.v=v;a.end=i;all.push(a);};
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
      if(k==='id'&&['目标','goal'].includes(t.v)&&this.a[this.i+1]?.k==='id'){
        if(!top)syntax(t,'目标只能放在顶层。');
        let j=this.i+2;
        if(this.a[j]?.k==='('){
          j++;while(['id',',','nl'].includes(this.a[j]?.k))j++;
          if(this.a[j]?.k===')')j++;
        }
        while(this.a[j]?.k==='nl')j++;
        if(this.a[j]?.k==='{')return futureTarget(this,t);
        return readGoal(this,t);
      }
      if(k==='id'&&['帧率目标','targetFPS'].includes(t.v)&&this.a[this.i+1]?.k==='num'){
        this.i++;const fps=this.need('num').v;
        if(!top||!Number.isInteger(fps)||fps<15||fps>120)syntax(t,'帧率目标需要是顶层的 15 到 120 间整数。');
        return ast('fps',t,{fps});
      }
      if(k==='id'&&['保证','ensure'].includes(t.v)&&this.a[this.i+1]?.k==='id'){
        if(!top)syntax(t,'保证只能写在程序最外层。');
        this.i++;const name=this.name();this.need('(');
        const integer=()=>{
          const a=this.t,sign=this.eat('-')?-1:1,n=sign*this.need('num','请提供整数范围。').v;
          if(!Number.isSafeInteger(n)||Math.abs(n)>1e12)syntax(a,'保证的边界需要是绝对值不超过一万亿的整数。');
          return n;
        };
        const args=this.sequence(')',()=>{
          const lo=integer(),hi=this.eat('..')?integer():lo;
          if(hi<lo)syntax(t,'保证的上界不能小于下界。');return [lo,hi];
        });
        if(!args.length||args.length>3)syntax(t,'保证支持 1 至 3 个参数。');
        this.need('=>','请在区间后用 => 写出关于「结果」的条件。');this.nl();
        return ast('law',t,{name,args,predicate:this.expr()});
      }
      if(k==='id'&&['样例','expect'].includes(t.v)&&this.a[this.i+1]?.k==='id'){
        if(!top)syntax(t,'样例只能写在程序最外层。');
        this.i++;
        const name=this.name();
        const readNum=()=>{
          const sign=this.eat('-')?-1:1;
          const n=sign*this.need('num','样例需要具体的数字。').v;
          if(Math.abs(n)>1e12)syntax(t,'样例数值绝对值不能超过一万亿。');
          return n;
        };
        this.need('(');const args=this.sequence(')',readNum);
        if(args.length<1||args.length>3)syntax(t,'样例支持 1 至 3 个数值参数。');
        this.need('=>','样例在输入后使用 => 连接预期结果。');
        const expected=readNum();
        if(this.t.k!=='nl'&&this.t.k!=='eof'&&this.t.k!==';')syntax(t,'样例的预期结果只能是一个数字。');
        return ast('example',t,{name,args,expected});
      }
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
      if(k==='id'&&t.v==='想象未来'&&['num','id','('].includes(this.a[this.i+1]?.k))return readFuture(this,t);
      if(this.eat('preview')||this.eat('can')){
        this.need('(');const task=this.expr();let query;
        if(k==='preview'&&this.eat(',')){this.nl();query=this.expr();}
        if(k==='preview'&&!query&&task.op!=='call')syntax(t,'单参数预演需要动作调用。','试写 预演(升级())。');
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
  // Cache complete top-level functions for edits that leave their line positions intact.
  // A split across a nested function is harmless: if a fragment fails parsing, use
  // the authoritative whole-file parser to preserve grammar and diagnostics.
  let fragments=new Map();
  function parseBody(src,reuse){
    if(!reuse||src.length<1500||src.length>MAX_SOURCE)return new Parser(lex(src)).suite(true);
    const starts=[0];
    for(const m of src.matchAll(/^(?:函数|fn|游戏|game|每帧|frame|软件|app|网页|web)[ \t{]/gmu))if(m.index)starts.push(m.index);
    if(starts.length<3||starts.length>500)return new Parser(lex(src)).suite(true);
    starts.push(src.length);
    const next=new Map(),out=[];
    let line=1;
    try{
      for(let i=0;i<starts.length-1;i++){
        const code=src.slice(starts[i],starts[i+1]);
        const prev=fragments.get(line);
        const part=prev&&prev.code===code?prev:{code,body:new Parser(lex(code,line)).suite(true),lines:code.split('\n').length-1};
        next.set(line,part);out.push(...part.body);line+=part.lines;
      }
      fragments=next;return out;
    }catch(_){return new Parser(lex(src)).suite(true);}
  }
  function parse(src,reuse=false) {
    try {
      const items=prepareGoals(parseBody(src,reuse)),settings=items.filter(b=>b.op==='fps');
      if(settings.length>1)syntax(settings[1].t,'一个项目只能声明一次帧率目标。');
      const body=items.filter(b=>b.op!=='fps');
      const frames=body.filter(s=>s.op==='frame');
      if(frames.length>1)syntax(frames[1].t,'只允许一个每帧代码块。','把绘图和更新逻辑写在同一个每帧块里。');
      const surfaces=body.filter(s=>s.op==='surface');
      if(frames.length&&surfaces.length)syntax(frames[0].t,'有多个入口时，请把每帧块改成 游戏 "标题" { ... }。');
      const seen=new Set();
      for(const s of surfaces){if(seen.has(s.kind))syntax(s.t,'同一个入口只能定义一次。');seen.add(s.kind);}
      if(settings.length&&!frames.length&&!surfaces.some(s=>s.kind==='game'))syntax(settings[0].t,'帧率目标需要游戏或每帧入口。');
      return {hasFuture:src.includes('想象未来'),fps:settings[0]?.fps,goals:body.filter(b=>b.goal).map(b=>b.goal),pending:body.find(s=>s.op==='bind'&&s.val.op==='fn'&&!s.val.block&&s.val.body.op==='id'&&s.val.body.name==='待补')?.name,laws:body.filter(s=>s.op==='law'),cases:body.filter(s=>s.op==='example'),body:body.filter(s=>!['frame','surface','rule','example','law'].includes(s.op)),rules:body.filter(s=>s.op==='rule'),surfaces,frame:frames[0]||null};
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
    // Freeze lexical visibility at the definition, but share the slots themselves.
    // The module scope stays live so module-level functions can call one another.
    capture(root){
      if(this===root)return this;
      const env=new Env(root);
      for(let scope=this;scope&&scope!==root;scope=scope.parent)
        for(const [k,slot] of scope.vars)if(!env.vars.has(k))env.vars.set(k,slot);
      return env;
    }
    findSlot(name){
      for(let e=this;e;e=e.parent)if(e.vars.has(name))return e.vars.get(name);
    }
    get(name,t){
      const slot=this.findSlot(name);if(slot)return slot;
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
      if(program.cases?.length||program.laws?.length||program.pending)ica.assertProgram(program);
      this.program=program;this.opts=opts;
      this.base=new Env();this.main=new Env(this.base);
      this.draw=opts.draw||null;this.width=720;this.height=480;
      this.lastFuture=null;this.imagining=false;
      this.memory=new Map();this.undoStack=[];this.redoStack=[];this.tx=null;this.checking=false;
      this.ui=null;this.views=program.surfaces.map(s=>({kind:s.kind,name:s.name}));this.current=null;this.nodes=null;this.events=[];
      this.viewMode=false;this.rev=0;this.parameters=[];this.output=[];this.trace=[];this.frameCount=0;
      this.marks=new Map();this.returnData=null;this.snapshotWeights=new WeakMap();this.pendingMark=null;this.pendingJump=null;
      this.fixedTime=this.fixedRest=this.fixedTicks=0;this.inFrame=this.fixedBusy=this.fixedUsed=false;
      this.stack=0;this.totalTime=0;this.drawing=false;this.active={line:1,col:1};
      this.resetBudget();install(this);
      this.input(0,{});
      this.seed=(opts.seed??((Math.random()*4294967296)>>>0))>>>0;
      this.initialSeed=this.seed;
      this.intermediate=0;
      this.backend=program.backend||'interpreter';
      this.protect(()=>{
        if(program.factory)this.tick=program.factory(this,fastHelpers);
        else {this.exec(program.body,this.main);this.validate();}
      });
      this.startOutput=this.output.slice();this.startTrace=this.trace.slice();this.startSize=this.outSize;
      if(this.views.length)this.select(opts.view||this.views[0].kind);
      this.history=[];this.rewindable=!!(this.animated&&this.tick);
      this.track=this.rewindable?Math.max(0,Math.min(600,Math.floor(opts.history||0))):0;
      this.dynamic=[...this.main.vars.entries()].filter(([,s])=>s.mutable);
      if(this.rewindable){
        // Share immutable data between forks, including list identity. Functions
        // must stay bound to the child runtime, so do not copy their JS closures.
        const params=new Set(this.parameters.map(p=>p.name));
        this.stable=[...this.main.vars.entries()].filter(([k,s])=>!s.mutable&&!params.has(k)&&!(s.value instanceof Fn));
        this.constants=this.stable.map(([,s])=>s.value);
        const tally={n:0};
        try{for(const c of this.constants)encode(c,{},tally);}
        catch(e){this.historyError=e.message;this.track=0;this.rewindable=false;}
      }
    }
    decision(){
      const copy=x=>x instanceof Q?display(x):x instanceof Record?Object.fromEntries(Array.from(x.fields,([k,v])=>[k,copy(v)])):
        Array.isArray(x)?x.map(copy):x;
      return copy(this.lastFuture);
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
      const seed=this.seed,future=this.lastFuture;
      let commit=false;
      try{
        const answer=job();
        if(!sandbox)this.validate();
        const changes=[];
        for(const [slot,prev] of writes)if(slot.memory&&!equals(slot.value,prev))changes.push({slot,prev,next:slot.value});
        if(changes.length){
          this.snapshot(t);
          if(!sandbox){
            this.undoStack.push({name,changes,seed,seedAfter:this.seed,future,futureAfter:this.lastFuture});
            if(this.undoStack.length>80)this.undoStack.shift();
            this.redoStack.length=0;this.rev++;
          }
        }
        commit=!sandbox;return answer;
      }finally{
        if(!commit){
          for(const [s,old] of writes)s.value=old;
          this.output.length=n;this.outSize=len;this.trace.length=trace;this.seed=seed;this.lastFuture=future;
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
      if(change.seed!==change.seedAfter)this.seed=redo?change.seedAfter:change.seed;
      this.lastFuture=redo?change.futureAfter:change.future;
      from.pop();to.push(change);this.rev++;return true;
    }
    select(kind){
      const target=this.program.surfaces.find(s=>s.kind===surfaceNames[kind]);
      if(!target)fail(this.active,'这个程序没有「'+kind+'」入口。');
      this.marks=new Map();this.returnData=null;
      this.current=target;this.ui=null;this.events=[];this.frameCount=0;this.totalTime=this.fixedTime=this.fixedRest=this.fixedTicks=0;this.input(0,{});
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
      }else{
        const env=e.capture(this.main);
        this.events.push(()=>this.val(s.b,env));
      }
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
    random(){
      this.seed=(Math.imul(this.seed,1664525)+1013904223)>>>0;
      return this.seed/4294967296;
    }
    tune(map){
      if(!this.rewindable)fail({},'实时调参需要编译后的单入口游戏。');
      const pending=[];
      for(const [k,v] of Object.entries(map)){
        const param=this.parameters.find(p=>p.name===k);
        if(!param||!Number.isFinite(v)||v<param.min||v>param.max)fail({},'参数「'+k+'」不存在或超出取值范围。');
        pending.push([param,v]);
      }
      for(const [p,v] of pending){p.value=v;this.main.vars.get(p.name).value=v;}
      return this;
    }
    // Immutable game values can be counted without building an encoded copy.
    // Reuse the measured weight when a large top-level value is unchanged.
    measureState(values){
      let n=0,chars=0;
      const cache=this.snapshotWeights;
      function walk(x,depth){
        if(++n>30000||depth>48)guard({},'记忆数据太大或嵌套太深。');
        if(typeof x==='string'){chars+=x.length;if(chars>400000)guard({},'记忆文本过长。');}
        else if(x instanceof Record){for(const v of x.fields.values())walk(v,depth+1);}
        else if(Array.isArray(x)){for(const v of x)walk(v,depth+1);}
        else if(x!==null&&typeof x!=='number'&&typeof x!=='boolean'&&!(x instanceof Q))fail({},'记忆不能保存函数。');
      }
      for(const value of values){
        if(!Array.isArray(value)&&!(value instanceof Record)){walk(value,0);continue;}
        const weight=cache.get(value);
        if(weight){
          n+=weight.n;chars+=weight.chars;
          if(n>30000)guard({},'记忆数据太大或嵌套太深。');
          if(chars>400000)guard({},'记忆文本过长。');
        }else{
          const a=n,b=chars;
          walk(value,0);
          if(n-a>64)cache.set(value,{n:n-a,chars:chars-b});
        }
      }
    }
    checkpoint(includeMarks=true){
      if(!this.rewindable)fail({},'当前程序不能建立帧快照。');
      const values=this.dynamic.map(([,s])=>s.value);
      this.measureState(values);
      return {returnData:includeMarks?this.returnData:null,marks:includeMarks?this.marks:null,fixedTime:this.fixedTime,fixedRest:this.fixedRest,fixedTicks:this.fixedTicks,future:this.lastFuture,program:this.program,constants:this.constants,time:this.totalTime,frame:this.frameCount,seed:this.seed,values,
        params:Object.fromEntries(this.parameters.map(p=>[p.name,p.value]))};
    }
    restore(s){
      if(!this.rewindable||s.program!==this.program)fail({},'快照必须属于同一次编译的程序。');
      this.tune(s.params);
      if(this.constants!==s.constants){
        this.constants=s.constants;this.stable.forEach(([,slot],i)=>slot.value=s.constants[i]);
      }
      this.dynamic.forEach(([,slot],i)=>slot.value=s.values[i]);
      this.marks=s.marks||new Map();this.returnData=s.returnData??null;this.pendingMark=this.pendingJump=null;
      this.undoStack.length=this.redoStack.length=0;
      this.fixedTime=s.fixedTime;this.fixedRest=s.fixedRest;this.fixedTicks=s.fixedTicks;
      this.totalTime=s.time;this.frameCount=s.frame;this.seed=s.seed;this.lastFuture=s.future||null;
      this.input(0,{});this.history.length=0;
      return this;
    }
    fork(params={},options={}){
      const snap=this.checkpoint();
      const other=new Runtime(this.program,{...this.opts,draw:null,tone:null,sound:null,history:0,...options,seed:this.opts.seed??this.initialSeed});
      return other.restore(snap).tune(params);
    }
    rewind(seconds){
      if(!Number.isFinite(seconds)||seconds<=0||!this.history.length)return 0;
      const target=this.totalTime-seconds;
      let i=this.history.length-1;
      while(i>0&&this.history[i].before.time+this.history[i].dt>target+1e-8)i--;
      const previous=this.history.slice(0,i),entry=this.history[i],end=this.totalTime;
      this.restore(entry.before);this.history=previous;
      this.muted=true;
      try{this.frame(entry.dt,entry.pointer);}finally{this.muted=false;}
      return Math.max(0,end-this.totalTime);
    }
    get animated(){return !!this.program.frame||this.current?.kind==='game';}
    get visual(){return this.current?.kind==='app'||this.current?.kind==='web';}
    resetBudget(){this.budget=this.opts.budget||250000;this.choiceBudget=0;this.bytes=2500000;this.outSize=0;this.shapes=0;this.tones=0;}
    protect(run){try{return run();}catch(e){throw safeError(e,this.active);}}
    cost(n,t){this.budget-=n;if(this.budget<0)guard(t,'这次执行超过了运算上限。');}
    text(str,t){this.bytes-=str.length;if(this.bytes<0)guard(t,'这次生成的文字太多了。');return textLimit(str,t);}
    log(str,t){
      if(this.checking)fail(t,'只读条件中不能输出。');
      if(this.output.length>=500||(this.outSize+=str.length)>MAX_TEXT)guard(t,'控制台输出太多了。');
      this.output.push(str);
    }
    points(p,key,flag){
      const normalize=(v,i)=>({id:Number.isSafeInteger(v?.id)?v.id:i,x:Number.isFinite(v?.x)?v.x:360,y:Number.isFinite(v?.y)?v.y:240});
      return Array.isArray(p[key])?p[key].slice(0,10).map(normalize):p[flag]?[normalize(p,0)]:[];
    }
    input(dt,p) {
      this.touches=this.points(p,'touches','down');this.taps=this.points(p,'taps','tap');
      this.keys=p.keys;
      const vals={'时间 time':this.totalTime,'间隔 dt':dt,'指针X pointerX':Number.isFinite(p.x)?p.x:360,
        '指针Y pointerY':Number.isFinite(p.y)?p.y:240,'按下 pressed':!!p.down,'点击 tapped':!!p.tap,
        '宽 width':this.width,'高 height':this.height,'帧数 frameCount':this.frameCount};
      for(const [names,value] of Object.entries(vals))for(const name of names.split(' ')){
        const field=this.base.vars.get(name);
        if(field)field.value=value;else this.base.vars.set(name,{value,mutable:false});
      }
    }
    frame(dt=1/60,p={}){
      if(!this.animated)return this;
      if(this.track){
        try{
          const before=this.checkpoint(),pointer={x:p.x,y:p.y,tap:!!p.tap,down:!!p.down,keys:new Set(p.keys||[]),
            touches:this.points(p,'touches','down'),taps:this.points(p,'taps','tap')};
          this.history.push({before,pointer,dt:Math.max(0,Math.min(.1,dt))});
          if(this.history.length>this.track)this.history.shift();
        }catch(err){this.track=0;this.history.length=0;this.historyError=err.message;}
      }
      this.resetBudget();this.output=this.startOutput.slice();this.outSize=this.startSize;this.trace=this.startTrace.slice();
      // Bounded extra work for sampled trajectories. A caller's limit always wins.
      this.choiceBudget=this.opts.budget?0:850000;
      this.totalTime+=Math.max(0,Math.min(.1,dt));this.frameCount++;this.input(Math.max(0,Math.min(.1,dt)),p);
      if(this.draw?.clear)this.draw.clear();
      this.pendingMark=this.pendingJump=null;
      this.fixedUsed=false;this.inFrame=true;this.scene3=null;this.overlay3=this.backdrop3=false;
      this.depth3=this.faces3=this.sounds3=0;
      try{
        this.protect(()=>this.tick?this.tick():this.exec((this.current||this.program.frame).body,new Env(this.main)));
        if(this.depth3)fail(this.active,'局部坐标缺少 退出局部()。');
        this.draw?.finish?.();
        // One command, one completed frame. A failed frame never changes marks.
        this.returnData=null;
        if(this.pendingMark!==null){
          const next=new Map(this.marks);
          next.set(this.pendingMark,this.checkpoint(false));this.marks=next;
        }else if(this.pendingJump!==null){
          const {name,data}=this.pendingJump;
          const snap=this.marks.get(name);
          const past=new Map([...this.marks].filter(([,s])=>s.frame<=snap.frame));
          this.restore(snap);this.marks=past;this.returnData=data;
        }
      }finally{this.inFrame=false;this.choiceBudget=0;}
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
            // Keep local recursion. An anonymous initializer uses an outer
            // binding if one was already visible under this name.
            if(e!==this.main&&s.val.op==='fn'&&(s.val.name===s.name||!value.env.findSlot(s.name)))
              value.env.vars.set(s.name,e.vars.get(s.name));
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
    guardAction(fn,t){
      if(fn?.action&&(this.checking||this.viewMode&&!this.tx))fail(t,'这里不能直接执行动作。','把动作放在按钮的第二项里，或者用预演查看结果。');
    }
    // At a source call, arguments are part of the outer action, including pipe input.
    callExpr(fn,getArgs,t){
      this.guardAction(fn,t);
      const execute=()=>this.call(fn,getArgs(),t);
      return fn?.action&&!this.tx?this.transaction(execute,false,t,fn.name):execute();
    }
    call(fn,args,t){
      if(!(fn instanceof Fn))fail(t,kind(fn)+'不能当作函数调用。');
      this.cost(2,t);
      if(++this.stack>100)guard(t,'函数调用超过 100 层。');
      try {
        const a=fn.native?fn.min:fn.params.length,b=fn.native?fn.max:a;
        if(args.length<a||args.length>b)fail(t,'「'+fn.name+'」需要 '+(a===b?a:a+' 到 '+b)+' 个参数，收到了 '+args.length+' 个。','管道会自动传入第一个参数。');
        if(fn.native)return fn.native(args,t);
        this.guardAction(fn,t);
        if(fn.action&&!this.tx)return this.transaction(()=>this.invoke(fn,args,t),false,t,fn.name);
        return this.invoke(fn,args,t);
      } catch(err){
        if(!fn.native && err instanceof XingError && err.calls.length<5)err.calls.push({name:fn.name,line:t.line});
        throw err;
      }finally{this.stack--;}
    }
    invoke(fn,args,t){
        if(fn.compiled)return fn.compiled(...args);
        const child=new Env(fn.env);
        fn.params.forEach((p,i)=>child.define(p,args[i],t));
        return fn.block?(this.exec(fn.body,child)?.value??null):this.val(fn.body,child);
    }
    val(s,e){
      const t=s.t;this.active=t;this.cost(1,t);
      switch(s.op){
        case 'literal':return s.v;
        case 'future':return interpretFuture(this,s,e);
        case 'preview':case 'can':{
          if(this.tx||this.checking)fail(t,'预演和可行不能嵌套在动作、约束或另一次预演里。');
          try{
            return this.transaction(()=>{
              // With no explicit query, inspect the actual write set of a single action.
              if(s.op==='preview'&&!s.query){
                const fn=this.val(s.task.fn,e);
                if(!(fn instanceof Fn)||!fn.action)fail(t,'单参数预演需要动作调用。');
                this.call(fn,s.task.args.map(x=>this.val(x,e)),s.task.t);
                let ok=true,reason='';
                try{this.validate();}
                catch(error){
                  if(!(error instanceof XingError)||error.kind!=='违反约束')throw error;
                  ok=false;reason=error.message;
                }
                const changes=[];
                for(const [slot,before] of this.tx){
                  if(!slot.memory||equals(before,slot.value))continue;
                  changes.push(new Record(new Map([['字段',slot.memory],['原值',before],['新值',slot.value]])));
                }
                listLimit(changes.length,t);this.cost(changes.length,t);
                return new Record(new Map([['可执行',ok],['原因',reason],['变更',changes]]));
              }
              this.val(s.task,e);this.validate();
              this.checking=true;
              try{return s.op==='can'?true:this.val(s.query,e);}finally{this.checking=false;}
            },true,t,'预演');
          }catch(err){if(s.op==='can'&&err.kind==='违反约束')return false;throw err;}
        }
        case 'id':return e.get(s.name,t).value;
        case 'fn':if(s.body?.op==='objective')return objectiveFunction(s.body.plan,s.t);return new Fn(s.name,{...s,env:e.capture(this.main)});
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
        case 'call':return this.callExpr(this.val(s.fn,e),()=>s.args.map(a=>this.val(a,e)),t);
        case 'unary':{
          const x=this.val(s.x,e);if(s.sign==='!')return !truth(x,t);
          if(!numeric(x))expected(x,t,'数字或带单位的数');
          return s.sign==='-'?typed(x,-mag(x),t):x;
        }
        case 'bin':{
          const op=s.sign;
          if(op==='|>'){
            const dest=s.y,call=dest.op==='call',fn=this.val(call?dest.fn:dest,e);
            let a;
            const b=this.callExpr(fn,()=>{
              a=this.val(s.x,e);
              return call?[a,...dest.args.map(x=>this.val(x,e))]:[a];
            },t);
            if(this.trace.length<60)this.trace.push({line:t.line,name:fn.name,before:display(a,160,t,true),after:display(b,160,t,true)});
            return b;
          }
          const a=this.val(s.x,e);
          if(op==='&&')return truth(a,t)&&truth(this.val(s.y,e),t);
          if(op==='||')return truth(a,t)||truth(this.val(s.y,e),t);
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
    installDynamics(vm,def);installGame(vm,def);
    for(const name of ['圆周率','PI','π'])vm.base.define(name,Math.PI,{});
    def('最近决策 lastDecision',0,()=>vm.lastFuture);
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
      if(!vm.muted&&vm.opts.tone)vm.opts.tone(hz,duration,volume);return null;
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
    def('映射 map',2,([xs,f],t)=>{list(xs,t);if(!(f instanceof Fn))expected(f,t,'函数');const result=xs.map(x=>vm.call(f,[x],t));vm.intermediate+=result.length;return result;});
    def('筛选 filter',2,([xs,f],t)=>{list(xs,t);if(!(f instanceof Fn))expected(f,t,'函数');const result=xs.filter(x=>truth(vm.call(f,[x],t),t));vm.intermediate+=result.length;return result;});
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
    def('随机 random',0,([a=0,b=1],t)=>{if((vm.tx&&!vm.imagining)||vm.checking)fail(t,'动作和约束中不能随机取值。','先用独立语句生成随机数，再把变量传给动作。');return finite(number(a,t)+vm.random()*(number(b,t)-a),t);},2);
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
        if(vm.scene3)vm.overlay3=true;
        vm.drawing=true;if(vm.draw)vm.draw.emit(name,args);return null;
      },req.length+opt.length);
    }
  }
  /* --- DYNAMICS --- */
  // Translation-only rigid bodies. Bodies use ordinary immutable Xingliu records,
  // so an imagined future needs neither a parallel engine nor special snapshots.
  const add3=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]];
  const sub3=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]];
  const scale3=(a,k)=>[a[0]*k,a[1]*k,a[2]*k];
  const dot3=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
  const cross3=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const norm3=a=>Math.hypot(...a);
  const clamp3=(x,l,h)=>Math.max(l,Math.min(h,x));
  function vec3(x,t){
    if(!Array.isArray(x)||x.length!==3||!x.every(v=>Number.isFinite(v)&&Math.abs(v)<=1e12))
      fail(t,'三维向量应为 [x, y, z]，每个数的绝对值不超过 1 万亿。');
    return x;
  }
  function unit3(a,t){
    const d=norm3(a);if(d<1e-12)fail(t,'方向向量不能为零。');return scale3(a,1/d);
  }
  function range3(x,a,b,t){
    if(!Number.isFinite(x)||x<a||x>b)fail(t,'参数需要是 '+a+' 到 '+b+' 之间的数。');return x;
  }
  function gameSeconds(x,t){
    if(x instanceof Q){match(x,quantity(1,'秒',t),t);return x.n;}
    return number(x,t);
  }
  function installDynamics(vm,def){
    for(const [label,fn] of [['向量加 add3',add3],['向量减 sub3',sub3],['点乘 dot3',dot3],['叉乘 cross3',cross3]]){
      def(label,2,([a,b],t)=>fn(vec3(a,t),vec3(b,t)));
    }
    def('向量长 length3',1,([v],t)=>norm3(vec3(v,t)));
    def('单位向量 normalize3',1,([v],t)=>unit3(vec3(v,t),t));
    def('向量缩放 scale3',2,([v,s],t)=>vec3(scale3(vec3(v,t),number(s,t)),t));
    def('轮胎余力 tireGrip',2,([grip,long],t)=>{
      range3(grip,0,1e10,t);number(long,t);return Math.sqrt(Math.max(0,grip*grip-long*long));
    });
    def('定步更新 fixedStep',2,([period,fn],t)=>{
      if(vm.tx||vm.viewMode||vm.checking||!vm.inFrame||vm.fixedBusy||vm.fixedUsed)
        fail(t,'每帧只能执行一次定步更新，不能嵌套或放入预演。');
      if(!(fn instanceof Fn)||fn.native||fn.params.length||fn.action)fail(t,'定步更新需要一个无参函数。');
      const dt=range3(gameSeconds(period,t),.001,1,t);
      const old=['时间','time','间隔','dt','帧数','frameCount'].map(n=>vm.base.vars.get(n)),save=old.map(v=>v.value);
      vm.fixedUsed=vm.fixedBusy=true;
      vm.fixedRest+=save[2];let steps=0;
      try{
        while(vm.fixedRest+1e-10>=dt){
          vm.cost(5,t);vm.fixedRest=Math.max(0,vm.fixedRest-dt);vm.fixedTime+=dt;vm.fixedTicks++;steps++;
          old[0].value=old[1].value=vm.fixedTime;old[2].value=old[3].value=dt;
          old[4].value=old[5].value=vm.fixedTicks;
          vm.call(fn,[],t);
        }
      }finally{vm.fixedBusy=false;old.forEach((s,i)=>s.value=save[i]);}
      return steps;
    });
    def('重置定步 resetFixed',0,(_,t)=>{
      if(vm.tx||vm.checking||vm.viewMode||vm.fixedBusy)fail(t,'不能在预演、界面或定步函数内重置时钟。');
      vm.fixedTicks=vm.fixedRest=vm.fixedTime=0;return null;
    });
    function create(pos,vel,size,mass,bounce,mu,sensor,t){
      const p=vec3(pos,t),v=vec3(vel,t);
      if(typeof size==='number')range3(size,1e-6,1e9,t);
      else vec3(size,t).forEach(k=>range3(k,1e-6,1e9,t));
      range3(mass,0,1e10,t);if(mass>0&&mass<1e-8)fail(t,'质量过小。');
      return {p,v:mass?v:[0,0,0],size,w:mass?1/mass:0,mass,e:range3(bounce,0,1,t),mu:range3(mu,0,5,t),sensor:truth(sensor,t)};
    }
    function load(v,t){
      if(!(v instanceof Record))fail(t,'请传入刚体记录。');
      const f=v.fields;
      return create(f.get('位置'),f.get('速度'),f.get('尺寸'),f.get('质量'),f.get('弹性'),f.get('摩擦'),f.get('感应'),t);
    }
    function store(a,t){
      return futureRecord({位置:vec3(a.p,t),速度:vec3(a.v,t),尺寸:a.size,质量:a.mass,弹性:a.e,摩擦:a.mu,感应:a.sensor});
    }
    def('刚体 body3',4,([p,v,s,m,e=.3,mu=.45,trigger=false],t)=>store(create(p,v,s,m,e,mu,trigger,t),t),7);
    function boxSphere(a,b){
      const r=b.size,d=sub3(b.p,a.p),h=scale3(a.size,.5);
      const delta=d.map((n,i)=>n-clamp3(n,-h[i],h[i])),l=norm3(delta);
      if(l>r+1e-9)return null;
      if(l>1e-9)return {n:scale3(delta,1/l),depth:Math.max(0,r-l)};
      const gap=h.map((x,i)=>x-Math.abs(d[i])),k=gap.indexOf(Math.min(...gap)),n=[0,0,0];
      n[k]=d[k]<0?-1:1;return {n,depth:r+gap[k]};
    }
    function contact(a,b){
      const A=Array.isArray(a.size),B=Array.isArray(b.size);
      if(A&&!B)return boxSphere(a,b);
      if(!A&&B){const c=boxSphere(b,a);if(c)c.n=scale3(c.n,-1);return c;}
      const d=sub3(b.p,a.p);
      if(A){
        const overlap=d.map((n,i)=>(a.size[i]+b.size[i])*.5-Math.abs(n)),depth=Math.min(...overlap);
        if(depth< -1e-9)return null;
        const k=overlap.indexOf(depth),n=[0,0,0];n[k]=d[k]<0?-1:1;
        return {n,depth:Math.max(0,depth)};
      }
      const r=a.size+b.size,l=norm3(d);
      return l>r+1e-9?null:{n:l>1e-9?scale3(d,1/l):[1,0,0],depth:Math.max(0,r-l)};
    }
    def('发生碰撞 overlaps3',2,([a,b],t)=>!!contact(load(a,t),load(b,t)));
    def('施加冲量 impulse3',2,([v,j],t)=>{
      const a=load(v,t);a.v=add3(a.v,scale3(vec3(j,t),a.w));return store(a,t);
    });
    def('施力 force3',3,([v,f,dt],t)=>{
      const a=load(v,t);a.v=add3(a.v,scale3(vec3(f,t),a.w*range3(gameSeconds(dt,t),0,1,t)));return store(a,t);
    });
    function solve(a,b,c){
      const w=a.w+b.w;if(!w||a.sensor||b.sensor)return 0;
      const n=c.n;
      if(c.depth>0){
        a.p=sub3(a.p,scale3(n,c.depth*a.w/w));b.p=add3(b.p,scale3(n,c.depth*b.w/w));
      }
      const dv=sub3(b.v,a.v),normal=dot3(n,dv);
      if(normal>=0)return 0;
      const bounce=Math.min(a.e,b.e),j=-(1+(normal<-.2?bounce:0))*normal/w;
      const tangent=sub3(dv,scale3(n,normal)),speed=norm3(tangent);
      const friction=speed>1e-10?Math.min(speed/w,j*Math.sqrt(a.mu*b.mu))/speed:0;
      const impulse=sub3(scale3(n,j),scale3(tangent,friction));
      a.v=sub3(a.v,scale3(impulse,a.w));b.v=add3(b.v,scale3(impulse,b.w));return j;
    }
    def('物理步进 physics3',2,([items,duration,g=[0,-9.81,0],sub=2,drag=0],t)=>{
      list(items,t);if(items.length>128)guard(t,'单个物理世界最多 128 个刚体。');
      const dt=range3(gameSeconds(duration,t),0,.5,t);vec3(g,t);range3(integer(sub,t),1,32,t);range3(drag,0,100,t);
      const bs=items.map(o=>load(o,t)),events=new Map(),h=dt/sub,decay=Math.exp(-drag*h);
      vm.cost(sub*(bs.length*6+bs.length*bs.length*2),t);
      for(let k=0;k<sub;k++){
        for(const a of bs)if(a.w){
          a.v=scale3(add3(a.v,scale3(g,h)),decay);a.p=add3(a.p,scale3(a.v,h));
        }
        for(let pass=0;pass<3;pass++)for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){
          const a=bs[i],b=bs[j];if(!a.w&&!b.w)continue;
          const c=contact(a,b);if(!c)continue;
          const impulse=dt?solve(a,b,c):0,key=i*128+j;
          const prev=events.get(key);
          if(!prev||prev.fields.get('冲量')<impulse)events.set(key,futureRecord({甲:i,乙:j,法线:c.n,深度:c.depth,冲量:impulse,感应:a.sensor||b.sensor}));
        }
      }
      return futureRecord({物体:bs.map(x=>store(x,t)),碰撞:[...events.values()]});
    },5);
    def('射线检测 raycast3',3,([items,origin,dir,limit=1e9],t)=>{
      vec3(origin,t);const d=unit3(vec3(dir,t),t);range3(limit,0,1e12,t);vm.cost(12*list(items,t).length,t);
      let best=null;
      for(let i=0;i<items.length;i++){
        const a=load(items[i],t),o=sub3(origin,a.p);
        let near=0,far=limit;
        if(typeof a.size==='number'){
          const b=dot3(o,d),s=b*b-dot3(o,o)+a.size*a.size;if(s<0)continue;
          const q=Math.sqrt(s);near=Math.max(0,-b-q);far=Math.min(limit,-b+q);
        }else for(let k=0;k<3;k++){
          const r=a.size[k]*.5;
          if(Math.abs(d[k])<1e-12){if(Math.abs(o[k])>r){far=-1;break;}continue;}
          const l=(-r-o[k])/d[k],h=(r-o[k])/d[k];
          near=Math.max(near,Math.min(l,h));far=Math.min(far,Math.max(l,h));
        }
        if(near>far||(best&&near>=limit))continue;
        limit=near;best=futureRecord({编号:i,距离:near,位置:add3(origin,scale3(d,near))});
      }
      return best;
    },4);
  }
  /* --- END DYNAMICS --- */
  /* --- GAME --- */
  // Host-independent protocol. Only confirmed frames are allowed to emit effects.
  function installGame(vm,def){
    const zero=[0,0,0];
    const label=(name,t)=>{
      if(!string(name,t).trim()||name.length>64)fail(t,'时刻名需要 1 到 64 个字符。');
      return name;
    };
    def('支持时刻 canMarkTime',0,()=>!!vm.rewindable);
    def('已有时刻 hasMoment',1,([name],t)=>vm.marks.has(label(name,t)));
    def('回溯数据 returnData',0,()=>vm.returnData);
    function request(name,t,save,data=null){
      visible(t);label(name,t);
      if(vm.fixedBusy)fail(t,'请在定步更新结束后操作时刻。');
      if(!vm.rewindable)fail(t,'时刻需要能建立快照的单入口游戏，请先判断 支持时刻()。');
      if(vm.pendingMark!==null||vm.pendingJump!==null)fail(t,'一帧只能保存或返回一个时刻。');
      if(save){
        if(!vm.marks.has(name)&&vm.marks.size>=8)guard(t,'最多保留 8 个命名时刻。重用同名时刻可以更新它。');
        vm.pendingMark=name;
      }else{
        if(!vm.marks.has(name))return false;
        const count={n:0};
        encode(data,t,count);
        if(count.n>1024||count.chars>16384)guard(t,'回溯数据最多 1024 个值和 16384 个字符。');
        vm.cost(count.n,t);vm.pendingJump={name,data};
      }
      return true;
    }
    def('保存时刻 markTime',1,([name],t)=>request(name,t,true));
    def('回到时刻 returnTo',1,([name,data],t)=>request(name,t,false,data),2);
    function visible(t){
      if(vm.tx||vm.checking||vm.viewMode||!vm.inFrame)fail(t,'三维绘图、时刻、游戏按钮和声音只能放在游戏或每帧逻辑中，不能放进预演。');
    }
    function color(x,t){
      if(!/^#[\da-f]{6}$/i.test(string(x,t)))fail(t,'三维颜色使用六位十六进制，例如 "#ff815d"。');
      return x;
    }
    function emit(name,args,t,triangles=0){
      visible(t);
      if(!vm.scene3||vm.overlay3)fail(t,'请先用 场景3D 设置相机，并把二维界面画在三维场景之后。');
      if(++vm.shapes>4000||(vm.faces3+=triangles)>48000)guard(t,'每帧最多 4000 次绘图、48000 个三角形。');
      vm.cost(triangles,t);vm.drawing=true;vm.draw?.emit(name,args);return null;
    }
    def('场景3D scene3',3,([eye,aim,fov,top='#112750',haze='#fbd4ad',distance=300],t)=>{
      visible(t);if(vm.scene3)fail(t,'每帧只能定义一次场景3D。');
      const f=unit3(sub3(vec3(aim,t),vec3(eye,t)),t),r=unit3(cross3(Math.abs(f[1])>.99999?[0,0,-1]:[0,1,0],f),t);
      const focal=240/Math.tan(range3(fov,10,150,t)*Math.PI/360);
      vm.scene3={eye,f,r,u:cross3(f,r),focal};
      return emit('scene3',[vm.scene3,color(top,t),color(haze,t),range3(distance,1,5000,t)],t);
    },6);
    def('远景结束 endBackdrop3',0,(_,t)=>{
      visible(t);
      if(vm.depth3||vm.backdrop3)fail(t,'远景结束需在根坐标下调用，每帧至多一次。');
      vm.backdrop3=true;return emit('backdrop3',[],t);
    });
    def('投影3D project3',1,([v],t)=>{
      const c=vm.scene3;if(!c)fail(t,'需要先设置场景3D。');
      const d=sub3(vec3(v,t),c.eye),z=dot3(d,c.f);
      return z<.1?null:[360+c.focal*dot3(d,c.r)/z,240-c.focal*dot3(d,c.u)/z,z];
    });
    def('光源3D light3',1,([v,col='#ffffff',ambient=.45,power=.65],t)=>
      emit('light3',[unit3(vec3(v,t),t),color(col,t),range3(ambient,0,2,t),range3(power,0,4,t)],t),4);
    def('日轮3D sun3',3,([v,r,col],t)=>emit('sun3',[unit3(vec3(v,t),t),range3(r,1,400,t),color(col,t)],t));
    function sizes(s,t){vec3(s,t).forEach(n=>range3(n,1e-6,1e6,t));return s;}
    def('进入局部 push3',1,([p,r=zero,s=[1,1,1]],t)=>{
      if(++vm.depth3>32)guard(t,'局部坐标嵌套最多 32 层。');
      return emit('push3',[vec3(p,t),vec3(r,t),sizes(s,t)],t);
    },3);
    def('退出局部 pop3',0,(_,t)=>{
      if(!vm.depth3)fail(t,'没有可退出的局部坐标。');
      vm.depth3--;return emit('pop3',[],t);
    });
    const intensity=(k,t)=>range3(k,0,1,t);
    def('方块3D box3',3,([p,s,c,r=zero,e=0],t)=>emit('box3',[vec3(p,t),sizes(s,t),color(c,t),vec3(r,t),intensity(e,t)],t,12),5);
    def('球体3D sphere3',3,([p,d,c,e=0],t)=>{
      const s=range3(d,1e-6,1e6,t);
      return emit('sphere3',[vec3(p,t),[s,s,s],color(c,t),zero,intensity(e,t)],t,168);
    },4);
    def('圆柱3D cylinder3',4,([p,d,h,c,r=zero,e=0],t)=>{
      return emit('cylinder3',[vec3(p,t),sizes([d,h,d],t),color(c,t),vec3(r,t),intensity(e,t)],t,48);
    },6);
    def('四边形3D face3',5,([a,b,c,d,col,e=0],t)=>
      emit('face3',[[a,b,c,d].map(x=>vec3(x,t)),color(col,t),intensity(e,t)],t,2),6);
    def('网格3D mesh3',3,([v,f,col,e=0],t)=>{
      if(list(v,t).length<3||!list(f,t).length||f.length%3)fail(t,'网格需要顶点和每三个一组的三角形下标。');
      vm.cost(v.length*3+f.length,t);v.forEach(a=>vec3(a,t));f.forEach(i=>range3(integer(i,t),0,v.length-1,t));
      return emit('mesh3',[v,f,color(col,t),intensity(e,t)],t,f.length/3);
    },4);
    function hits(points,x,y,w,h,t){
      number(x,t);number(y,t);range3(w,0,1e6,t);range3(h,0,1e6,t);
      return points.some(p=>p.x>=x&&p.x<x+w&&p.y>=y&&p.y<y+h);
    }
    def('触区 heldIn',4,([x,y,w,h],t)=>hits(vm.touches,x,y,w,h,t));
    def('点中 tappedIn',4,([x,y,w,h],t)=>hits(vm.taps,x,y,w,h,t));
    def('触点 touches',0,()=>vm.touches.map(p=>futureRecord({编号:p.id,横:p.x,纵:p.y})));
    def('摇杆 stick',3,([x,y,r],t)=>{
      number(x,t);number(y,t);range3(r,.01,1e6,t);
      for(const p of vm.touches){
        const a=(p.x-x)/r,b=(p.y-y)/r,d=Math.hypot(a,b);
        if(d<=1.6)return [a/Math.max(1,d),b/Math.max(1,d)];
      }
      return [0,0];
    });
    def('游戏按钮 gameButton',5,([title,x,y,w,h,bg='#26495e',ink='#ffffff',fs=18],t)=>{
      visible(t);string(title,t);range3(fs,1,256,t);
      const hit=hits(vm.taps,x,y,w,h,t);
      const paint=(name,args)=>vm.call(vm.base.vars.get(name).value,args,t);
      paint('矩形',[x,y,w,h,bg,Math.min(w/2,h/2,10)]);
      if(hits(vm.touches,x,y,w,h,t))paint('矩形',[x,y,w,h,'#ffffff25',Math.min(w/2,h/2,10)]);
      paint('文字',[title,x+w/2,y+h/2,fs,ink]);return hit;
    },8);
    const waves=new Map([['正弦','sine'],['方波','square'],['三角','triangle'],['锯齿','sawtooth'],['噪声','noise']]);
    function sound(kind,id,hz,end,len,wave,gain,pan,t){
      visible(t);const type=waves.get(wave)||wave;
      if(![...waves.values()].includes(type))fail(t,'声音波形应为正弦、方波、三角、锯齿或噪声。');
      range3(hz,16,16000,t);range3(end,16,16000,t);range3(gain,0,1,t);range3(pan,-1,1,t);
      if(string(id,t).length>80||++vm.sounds3>24)guard(t,'音轨名称最多 80 字，每帧最多 24 次声音指令。');
      if(!vm.muted)vm.opts.sound?.(kind,id,hz,end,len,type,gain,pan);return null;
    }
    def('音轨 trackSound',2,([id,hz,wave='正弦',gain=.2,pan=0],t)=>sound('track',id,hz,hz,0,wave,gain,pan,t),5);
    def('音效 soundEffect',3,([hz,end,dt,wave='正弦',gain=.32,pan=0],t)=>sound('effect','',hz,end,range3(gameSeconds(dt,t),.01,5,t),wave,gain,pan,t),6);
    def('乐段 sequenceSound',3,([id,notes,tempo,wave='三角',gain=.2,pan=0,clock=vm.totalTime],t)=>{
      range3(tempo,16,800,t);range3(clock,0,1e10,t);
      if(!list(notes,t).length||notes.length>512)fail(t,'乐段需要 1 至 512 个频率，休止写 0。');
      vm.cost(notes.length,t);for(const note of notes)if(note!==0)range3(note,16,16000,t);
      const beat=clock*tempo/60,n=notes[Math.floor(beat)%notes.length];
      return sound('track',id,n||220,n||220,0,wave,range3(gain,0,1,t)*(n?Math.min(1,5*(1-beat%1)):0),pan,t);
    },7);
  }
  /* --- END GAME --- */
  /* --- FUTURE --- */
  // Native time branches. The parser keeps all new words contextual.
  function readFuture(a,t,wrapper=false) {
    a.i++;
    const horizon=a.expr();
    const byCount=a.t.k==='id'&&a.t.v==='步';
    if(byCount)a.i++;
    const interval=a.eat('step')?a.expr():null;
    const plans=[],rules=[],ranks=[];
    let common=null,watch=null,mode=null,choice=null;
    const word=()=>a.t.k==='id'?a.t.v:'';
    function clause(){
      const start=a.t,k=word();a.i++;
      if(k==='候选'){
        if(choice||plans.length)syntax(start,'同一轮推演请使用一个候选列表，或分别写多个方案。');
        const name=a.name();
        if(name==='第几步')syntax(start,'候选变量不能叫「第几步」。');
        a.need('in','候选变量后面需要「在」和列表。');
        const values=a.expr();
        choice={name,values,t:start};
        plans.push({name,body:a.t.k==='{'?a.suite():[],t:start});
      }else if(k==='方案'){
        if(choice)syntax(start,'候选列表不能与固定方案混用。');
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
      }else syntax(start,'想象未来中需要候选、方案、每步、始终、保证、观察、优先或采用。');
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
    return ast('future',t,{horizon,byCount,interval,choice,plans,common,rules,ranks,watch,mode});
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
    const scope=(i,item)=>{
      const a=new Env(e);a.define('第几步',i,s.t);
      if(s.choice)a.define(s.choice.name,item,s.choice.t);
      return a;
    };
    const evalAt=x=>x?(i,c)=>vm.val(x,scope(i,c)):null,run=b=>b?(i,c)=>vm.exec(b,scope(i,c)):null;
    return simulate(vm,s.t,{
      horizon:()=>vm.val(s.horizon,e),byCount:s.byCount,interval:s.interval?()=>vm.val(s.interval,e):null,
      choice:s.choice?{t:s.choice.t,values:()=>vm.val(s.choice.values,e)}:null,
      mode:s.mode,plans:s.plans.map(b=>({name:b.name,run:run(b.body)})),common:run(s.common),
      watch:evalAt(s.watch),rules:s.rules.map(b=>({t:b.t,always:b.always,check:evalAt(b.check),msg:evalAt(b.msg)})),
      ranks:s.ranks.map(b=>({t:b.t,max:b.max,label:b.value.op==='id'?b.value.name:'',value:evalAt(b.value)}))
    });
  }
  const futureRecord=obj=>new Record(new Map(Object.entries(obj)));
  // Evaluate the candidate source once in the enclosing lexical scope.
  // The selected data is an ordinary Xingliu value, never a host callback.
  function expandChoices(vm,f,read){
    if(!f.choice)return f.plans;
    const {t,values}=f.choice,items=list(read(values),t);
    if(!items.length||items.length>64)fail(t,'候选需要 1 到 64 项。');
    const names=new Set(),tally={n:0};
    const plans=items.map((value,index)=>{
      encode(value,t,tally);
      let label=value instanceof Record?value.fields.get('名称'):value;
      if(typeof label!=='string'&&typeof label!=='number')label=f.plans[0].name+' '+(index+1);
      let name=String(label).slice(0,72).trim()||'候选 '+(index+1);
      while(names.has(name))name+='#'+(index+1);
      names.add(name);
      return {name,value,index,run:f.plans[0].run};
    });
    vm.cost(tally.n,t);return plans;
  }
  function simulate(vm,t,f){
    if(vm.imagining||vm.checking)fail(t,'想象未来不能嵌套或放在约束检查里。');
    if(vm.viewMode&&!vm.tx&&f.mode!=='仅推演')fail(t,'刷新界面时只能采用 仅推演，请把实际决策放进按钮动作。');
    const read=fn=>{const prev=vm.checking;vm.checking=true;try{return fn();}finally{vm.checking=prev;}};
    const seconds=q=>{
      if(!(q instanceof Q)||!sameDim(q,quantity(1,'秒',t))||q.n<=0)fail(t,'请给出正的时间，例如 3秒 步长 500毫秒，或用 3步。');
      return q.n;
    };
    const horizon=read(f.horizon),dt=f.interval?seconds(read(f.interval)):1;
    const plans=expandChoices(vm,f,read);
    const ratio=f.byCount?integer(horizon,t):seconds(horizon)/dt,n=Math.round(ratio);
    if(!Number.isFinite(ratio)||Math.abs(ratio-n)>1e-9||n<1||n>256||n*plans.length>1024)
      fail(t,'推演时长须为步长的整数倍，每个方案 1 至 256 步，合计最多 1024 步。');
    finite(vm.base.vars.get('时间').value+n*dt,t);
    const extra=f.choice?Math.min(vm.choiceBudget,n*plans.length*2200):0;
    if(!extra)return runPlans(vm,t,f,read,n,plans,dt);
    // Only the branches may consume this allowance. Preserve the frame's
    // remaining ordinary budget on success, early rejection and exceptions.
    const before=vm.budget;
    vm.budget+=extra;
    try{return runPlans(vm,t,f,read,n,plans,dt);}
    finally{
      const used=Math.min(extra,before+extra-vm.budget);
      vm.budget-=extra-used;vm.choiceBudget-=used;
    }
  }
  function runPlans(vm,t,f,read,n,plans,dt){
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
    for(const plan of plans){
      vm.tx=new Map();vm.imagining=true;
      const trail=[];
      let first=null,violation=null,scores=[],i=0;
      try{
        for(i=1;i<=n;i++){
          vm.cost(5,t);
          clock[0].value=clock[1].value=saved[0]+i*dt;
          clock[2].value=clock[3].value=dt;
          plan.run(i,plan.value);if(f.common)f.common(i,plan.value);
          const observation=f.watch?read(()=>f.watch(i,plan.value)):null;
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
            if(!truth(read(()=>r.check(i,plan.value)),r.t)){
              violation={step:i,line:r.t.line,msg:r.msg?string(read(()=>r.msg(i,plan.value)),r.t):r.always?'未满足过程条件':'未满足终点条件'};
            }
          }
          if(violation)break;
          if(i===1&&f.mode==='首步')first=take();
        }
        if(!violation){
          scores=f.ranks.map(r=>{
            const value=read(()=>r.value(n,plan.value));if(!numeric(value))expected(value,r.t,'数值评分');
            return value;
          });
          if(better(scores))best={name:plan.name,choice:plan.value,index:report.length,scores,delta:f.mode==='仅推演'?null:first||take()};
        }
        report.push(futureRecord({名称:plan.name,...(f.choice?{候选:plan.value}:{}),通过:!violation,评分:scores,轨迹:trail,
          淘汰步:violation?.step??0,行:violation?.line??0,原因:violation?.msg??''}));
      }catch(e){
        if(e instanceof XingError)e.calls.push({name:'方案 '+plan.name+' · 第 '+Math.min(i,n)+' 步',line:t.line});
        throw e;
      }finally{restore();}
    }
    // Compare lexicographically with the winner, without rerunning plans.
    if(f.choice)for(let i=0;i<report.length;i++){
      const row=report[i].fields;
      let reason=row.get('原因'),priority=0;
      if(row.get('通过')){
        const scores=row.get('评分'),j=scores.findIndex((x,k)=>!equals(x,best.scores[k]));
        if(i===best.index)reason='选中';
        else if(j<0)reason='同分，按列表顺序选择';
        else{
          priority=j+1;
          reason='第 '+priority+' 项优先条件，'+(f.ranks[j].max?'需要更大':'需要更小')+
            '（'+display(scores[j])+' 对 '+display(best.scores[j])+'）';
        }
      }
      row.set('判定',reason);row.set('分歧项',priority);
    }
    const selected=f.choice?{候选:best?.choice??null,序号:best?.index??-1}:{};
    const result=futureRecord({...selected,按步:f.byCount,优先级:f.ranks.map((r,j)=>(r.max?'最大':'最小')+' '+(r.label||'指标 '+(j+1))),成功:!!best,方案:best?.name??'',方式:f.mode,评分:best?.scores??[],步数:n,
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
  /* --- END FUTURE --- */
  /* --- OBJECTIVE --- */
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
  /* --- END OBJECTIVE --- */
  /* --- CONTRACTS --- */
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
  /* --- END CONTRACTS --- */
  /* --- ICA --- */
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
  /* --- END ICA --- */
  /* --- EMITTER --- */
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
  /* --- END EMITTER --- */
  function run(src,options){return new Runtime(typeof src==='string'?(options?.backend==='interpreter'?parse(src):compile(src)):src,options);}
  // Save identity is independent of line numbers, whitespace and executable code.
  // For computed defaults whose type is unknown, keep the location-free expression.
  function storageIdentity(name,src,program){
    const p=program||parse(src);
    const epoch=src.match(/^[ \t]*[#＃][ \t]*存档版本[ \t]+([0-9]{1,9})[ \t]*\r?$/m)?.[1]||'1';
    function shape(v){
      if(v.op==='literal')return v.v instanceof Q?['quantity',v.v.d]:v.v===null?'null':typeof v.v;
      if(v.op==='str')return 'string';
      if(v.op==='unary'&&v.sign!=='!')return shape(v.x);
      if(v.op==='list'){
        const types=new Map();
        for(const x of v.items){const type=shape(x);types.set(JSON.stringify(type),type);}
        return ['list',[...types].sort(byName).map(([,type])=>type)];
      }
      if(v.op==='record')return ['record',v.items.map(([n,x])=>[n,shape(x)]).sort(byName)];
      return ['expr',JSON.stringify(v,(k,x)=>k==='t'?undefined:x)];
    }
    const byName=([a],[b])=>a<b?-1:a>b?1:0;
    const fields=p.body.filter(b=>b.memory).map(b=>[b.name,shape(b.val)]).sort(byName);
    return JSON.stringify([name,epoch,fields]);
  }
  /* --- POLICY --- */
  const initialPolicy={"enc":[[0.0493754,0.0698644,-0.1819574,-0.0917085,0.038146,0.2110096,0.1297929,-0.1676462,0.1072973,-0.0864898,-0.0257879,-0.0325831,-0.1023049,-0.0252362,-0.2057704,-0.3796303,-0.0388978,0.1475699,0.1085207,-0.0767482,-0.2234278,-0.141897,-0.2277719,-0.1473895,-0.2309913,0.0917142,-0.1226079,0.0738642,0.13073,0.1818493,0.1177732,0.1079766,-0.2705965,-0.055923,-0.1567628,0.2162362,0.0536136,0.0013347,0.0393346,-0.0683613,-0.0957166,0.1727103,-0.0915358,-0.0110417,0.0669383,-0.0554622,0.081553,0.0511965,-0.0123798],[-0.0616598,0.1463234,0.3310074,-0.1337503,0.1459413,0.1443623,0.0342915,0.0573209,-0.0423133,0.1382661,-0.0514969,0.181412,0.0395581,-0.3397752,-0.0541114,-0.0246549,-0.1156087,0.0159998,0.1360447,0.097022,-0.0267125,-0.0352469,-0.1100821,0.0608598,-0.1249142,-0.2612795,0.0254306,-0.2320685,-0.3370063,0.0962234,0.0906387,0.0249809,-0.1855571,-0.249309,0.176529,-0.0507691,-0.1048888,-0.091179,-0.1814199,0.186514,-0.0140556,-0.2264549,0.1376495,-0.1264828,0.1595693,-0.055751,-0.0969046,0.1710154,0.1854179],[-0.5365568,0.239245,-0.0885848,-0.1594226,-0.2166651,-0.0619204,0.2321007,0.4029981,0.2671493,-0.1606734,0.1147464,0.2934666,0.0672298,-0.0782071,0.2863972,0.0007098,-0.1321938,-0.0342405,-0.1195432,-0.0910918,-0.0474609,0.1494739,0.3789252,0.0540393,-0.303061,0.0433558,-0.0779787,0.1681448,-0.3421667,0.1672574,-0.2856225,-0.2205679,0.0288229,0.0149154,-0.130882,0.0475169,0.1359883,-0.0331571,-0.0168508,-0.0892279,0.0142358,0.1151486,0.0459885,0.0776419,-0.2178167,-0.0027818,0.2453159,0.1868605,-0.0601268],[-0.1919366,0.1124585,-0.1960436,0.3593354,-0.0403729,0.0025413,-0.1366199,0.3224564,0.1786563,-0.168482,-0.0838735,-0.2107026,0.031181,0.082018,0.0078973,0.0198373,0.1634694,-0.162377,-0.0094964,-0.0076249,-0.19385,0.2010861,0.2403939,0.0905057,-0.3720289,0.0434146,-0.2105017,-0.1481109,-0.0232841,0.1058954,0.1244624,0.1162558,0.2794198,-0.0192787,0.0552131,0.0503516,-0.0853347,0.053534,0.2496561,0.0578653,0.1480971,-0.0573437,0.00992,-0.0734965,-0.4614596,-0.1517719,0.1920671,0.0536804,0.2564402],[0.0054556,0.1248971,0.5979745,-0.3049549,-0.1301216,-0.0023477,-0.0719762,0.0550013,0.0195133,0.020823,0.1230907,0.0514168,-0.1709852,-0.022546,0.1069402,0.3668719,-0.0334691,0.1223516,-0.0292747,0.1214193,-0.0545735,0.1538644,0.0114667,0.173202,0.0290387,0.037111,0.5921223,-0.0611991,-0.0479666,-0.0063824,0.0873674,-0.1413994,-0.1951803,0.1546962,0.0300205,0.1548178,0.07465,-0.0348909,-0.01819,0.2851484,0.081984,0.0200616,-0.0998465,-0.0972358,0.010059,-0.0324197,-0.1524195,0.030248,-0.0807659],[-0.1476898,0.1768552,-0.253261,-0.1939165,-0.177365,-0.071574,-0.2044026,-0.1104774,-0.2465859,-0.0707613,0.0741529,0.1558686,0.0464199,0.1449858,0.0385568,-0.0244697,0.0443552,-0.2022232,-0.2493075,-0.1729124,0.2873078,0.0933225,-0.0904766,-0.0677666,0.0621141,0.1501434,-0.3816241,-0.0158532,0.0734984,0.1243858,0.0064951,-0.0265467,0.2778102,-0.3200735,0.0233112,-0.1016291,0.0702223,0.1427319,-0.2937834,-0.0007457,-0.1662661,0.1260104,0.1552597,-0.3148569,0.0098995,0.2518646,-0.3507481,0.1713447,-0.0937212],[-0.1825178,-0.0480696,0.2256127,0.1741159,-0.012025,0.0132851,0.253895,0.2681338,0.3789296,0.123643,0.0566722,-0.0620239,-0.0638684,-0.2124607,-0.2807737,0.0844582,0.0549634,0.0335315,0.0251957,0.1625533,-0.2241519,-0.0835802,-0.1250529,-0.1361066,-0.2140734,-0.2856782,0.0599913,-0.2796182,-0.1634338,-0.2670729,0.0385871,-0.1380747,0.3456453,-0.140721,0.1181498,-0.0446287,-0.2502319,-0.1025827,0.1067381,-0.1825041,-0.1906898,-0.0319755,-0.047618,-0.1135644,-0.5264273,0.0878172,0.1356971,0.2538832,0.1092164],[0.1788978,-0.19441,-0.2380648,0.1103426,-0.120779,-0.1367579,0.1265872,-0.0784479,-0.085071,-0.1387287,0.0455797,-0.0834692,0.1606878,0.0396735,0.0042306,-0.0515246,-0.1118772,-0.1269971,0.0015554,-0.1617312,0.3814905,-0.0635727,-0.0615088,0.1134321,0.4302481,0.0337226,-0.2346204,0.2611796,-0.1217085,-0.0664999,-0.1524401,-0.1920464,0.1750241,-0.111151,0.1775891,0.0180136,-0.1303498,0.023207,0.0820044,0.1530608,0.0558046,0.0194568,0.2505497,-0.077239,0.4227192,-0.0733698,-0.0583166,-0.0868374,0.1955442],[0.3217491,0.0531851,0.1135601,-0.2553543,0.1655057,-0.0741558,0.2691081,-0.1592297,-0.1326374,-0.0931745,-0.1653989,0.1109462,0.0350729,0.004306,0.0521983,-0.163359,0.1550657,-0.1026129,0.2190645,-0.1281168,0.1932213,-0.0789514,-0.0103158,-0.076888,0.1475929,-0.1327058,-0.2769784,0.0983331,0.0844484,0.0864193,-0.1033995,0.0169519,-0.1700252,0.0323942,0.1488832,0.0450636,-0.0325603,0.1140836,-0.2600407,-0.1806459,0.168761,0.0817722,0.0753085,0.0052614,0.3025622,0.2276213,-0.1209091,-0.1073757,-0.2035128],[-0.1110283,0.1961163,0.0346964,-0.1034603,-0.2980044,-0.1287726,-0.0724739,-0.3734736,-0.1616077,0.1159611,-0.1723007,0.1980353,-0.0258026,-0.2692258,-0.1884524,-0.1414178,-0.2009259,0.2232403,-0.072385,-0.0810124,-0.2818693,-0.0489884,-0.2636259,0.1076666,-0.098226,0.0654335,0.3950461,-0.1421417,0.1024561,0.2575937,-0.1671424,0.1143739,-0.2196088,0.0059008,-0.0727643,0.0308733,-0.033937,-0.06046,-0.2254509,-0.1446718,0.1106827,0.0041509,0.1950001,-0.0687301,-0.0707918,0.0895048,-0.2398319,-0.0390896,-0.2708411],[0.0776391,-0.1310194,0.2684462,0.024043,0.0254359,0.1162908,0.2313316,0.1197207,-0.3604962,0.016304,-0.0820438,0.2104745,0.0619539,0.2115282,0.0624023,-0.1112236,0.0155251,-0.0678944,-0.1416425,0.0837741,0.1730523,-0.0865286,0.1545254,-0.3012301,0.2294869,0.0874714,0.5738704,-0.02204,0.1333326,0.1095178,0.1833484,-0.0121246,-0.1729144,0.0877928,-0.026626,0.0381074,0.1834125,0.025492,-0.0111044,-0.0476626,0.1357467,-0.1250472,-0.0515698,-0.1721959,0.1115026,-0.2077939,-0.0252811,0.0613177,-0.1141331],[-0.061511,0.2024781,0.1577502,0.3707842,-0.054012,0.1545767,-0.0139793,-0.0071417,0.0277825,0.0674505,0.0336341,0.0022688,-0.295577,-0.1766894,0.1059281,0.2541476,-0.2250374,-0.0308386,-0.0359216,0.1428549,0.0774554,0.0704809,-0.3357378,0.1191097,-0.0751058,-0.1744935,0.2186402,-0.3294325,0.1853928,0.144862,0.0635979,-0.1299305,-0.0168507,0.1868253,0.2574148,0.2507766,-0.2154916,0.0789417,-0.1184794,-0.0610397,0.0341961,0.0374378,0.191976,-0.1212712,-0.180274,-0.1221256,-0.1147376,0.0298334,-0.5118606],[0.0322975,-0.1120857,-0.6360044,0.0654295,0.0217645,-0.1276346,-0.2233338,0.1358084,-0.286074,-0.2246983,0.1450318,-0.0854142,-0.1459531,0.1419491,-0.2303851,-0.4207332,-0.0294804,-0.0693098,-0.0263667,-0.0125337,-0.026573,0.1818969,-0.0038603,-0.1041274,-0.1328583,0.0773029,-0.9246439,-0.0845746,0.0165197,-0.0412709,0.1492704,0.1326081,0.0522687,0.1724279,0.0983837,-0.0479683,0.0701659,-0.3009169,0.2572655,-0.10383,0.0290325,0.0150204,0.0981605,0.0432533,0.2716866,0.0913045,0.1274718,-0.09555,0.3183785],[0.1227724,-0.1195817,-0.2956147,-0.1688638,-0.1966831,-0.0620527,0.16844,-0.0748419,0.0848054,-0.2226565,-0.0225777,0.0080205,-0.0354669,0.0372052,0.0094103,-0.4415506,0.2150375,0.0477063,0.0938172,0.3533032,0.0932283,-0.1371214,0.0356487,0.1784943,-0.0920701,0.1330441,-0.2822388,-0.0290022,0.0283209,-0.0966976,-0.092568,0.0024115,0.2717634,0.028567,-0.1112146,-0.0451988,-0.0397885,-0.1675328,0.0483981,-0.1043071,0.0437176,0.1423447,-0.0332064,-0.0390488,0.1940166,-0.1332947,-0.0206232,-0.0870064,0.4526273],[-0.1202473,0.2530606,0.1381163,-0.1798102,0.0480033,0.1439999,-0.242993,-0.2304995,0.1305615,0.0045138,0.0347616,0.2517359,0.1060856,0.0547873,-0.0867607,-0.1005535,-0.1970757,-0.1174973,-0.0054284,-0.3196366,0.2628085,0.1350337,-0.1396716,-0.1476642,0.2184488,0.0809966,0.0280944,0.0779921,0.1658351,-0.0509245,-0.0020711,0.4446747,0.1235503,-0.0372783,-0.17921,0.0684757,-0.0972214,-0.0026269,-0.1552802,0.05176,0.1830742,0.0474131,-0.087571,0.1548031,0.0325619,-0.050481,-0.0201774,0.149066,0.2067916],[-0.1324973,0.0234373,-0.1447228,-0.1460975,0.1281291,-0.1803912,0.153263,0.0868125,0.0373713,0.1446125,0.0197807,-0.1371972,0.0004033,0.0201013,0.1024207,-0.0084478,0.0147123,0.0637001,-0.323415,-0.1936022,0.0797743,0.0033363,0.0876316,-0.0588682,-0.1575555,0.086312,-0.3628827,0.1147752,-0.0331324,0.2323848,0.3656735,0.0084324,0.1735678,-0.2768272,-0.0086467,0.0759603,0.0858526,-0.3477317,0.0072502,0.1473245,-0.1689185,0.0012609,-0.0874102,0.1368358,0.1677876,0.0633155,0.1882629,0.1287188,-0.0993541]],"concept":[[0.3793598,-0.0310209,0.0838655,0.1849982,-0.6213029,0.3831553,-0.2292957,-0.2356786,-0.2182471,0.1470453,0.1077062,-0.5434116,0.6159006,-0.078252,0.0637994,0.7979198],[-0.2186294,-0.1578901,0.0162213,-0.3013127,-0.3006738,0.2543856,-0.0478379,0.1622999,0.2764111,-0.0802694,-0.2010347,-0.0256998,0.6193844,0.1378391,-0.1083071,0.3296205],[-0.1586435,-0.2701085,-0.1446366,-0.1078322,-0.1262682,0.0660303,0.1141901,0.1860391,-0.2474462,-0.645595,-0.5581037,0.2764436,-0.1051044,0.1746009,0.1619304,-0.2430004],[0.0004956,-0.0642461,0.1192726,-0.2693478,-0.5973406,0.1981785,-0.5317808,-0.0633953,0.5670166,-0.1231481,0.1493985,0.3021293,0.0767821,-0.1914963,0.5416684,0.0398645],[-0.0552426,0.2892244,-0.3356378,-0.1814922,-0.0760273,0.2324602,-0.8355575,0.405524,0.3707102,0.23362,-0.2087645,0.1841737,-0.549549,-0.0340234,0.4604371,-0.2018385],[-0.1514616,-0.164774,0.0353019,0.2237005,-0.4423999,0.2921868,-0.2120857,0.2265422,0.2056641,0.1170013,-0.0327436,-0.0743648,0.2955946,0.3313653,-0.1588918,0.1423388],[0.169034,0.1119789,0.2732934,-0.1542681,0.4146872,-0.1104675,-0.292741,-0.2615664,0.0666323,0.6960626,0.1150738,0.0348266,-0.5490756,-0.2606106,-0.1174709,-0.1133644],[-0.0787936,-0.2342622,-0.1708121,0.1326218,-0.202289,-0.0506087,0.111689,0.4932292,-0.1376484,-0.0405595,0.5497158,-0.40457,-0.1874469,0.1374801,0.1513134,0.351109],[0.1031257,-0.3321667,0.2046459,0.3906515,-0.4755521,-0.0006333,0.1240229,0.3363555,-0.0026332,-0.071912,-0.5168251,0.0074912,0.5588644,0.1127237,-0.1310272,-0.1920158],[0.1519191,0.1146196,0.4040994,0.3764608,-0.4952029,-0.1051984,0.3101236,-0.3409568,-0.0609123,-0.3433637,0.4744099,-0.0411825,-0.1067235,-0.1777048,0.3988982,0.0355606],[0.0761778,0.2476819,0.4565374,0.1201264,0.0517255,-0.2288338,0.3570709,-0.1473538,0.2247664,0.1761078,-0.3035543,0.2067207,0.3465854,-0.4670531,-0.2394682,-0.1587149],[0.0786726,0.2384402,0.3935185,0.3688737,0.2570108,-0.1739703,0.2276797,0.0441522,-0.2970263,0.2166033,-0.2641547,0.3100257,0.0263169,0.3835966,-0.1380837,0.3168867],[0.4188577,-0.0859139,0.3088253,0.3517529,-0.0676831,0.1379254,0.1488648,0.6454605,-0.31054,-0.3266534,-0.2718179,-0.1576147,0.7227475,0.1678571,-0.0578891,0.0870847],[-0.2093775,0.2606758,-0.3264894,-0.7590942,-0.0143259,-0.0064764,-0.4552314,0.3087731,0.3730649,-0.0828867,0.135967,-0.3493546,-0.1932332,0.0585287,0.0896241,0.0684062],[0.0690992,-0.0266585,-0.2013607,0.5620059,-0.096804,-0.0562219,0.1232303,0.6960333,-0.0574667,-0.2596897,0.2508427,0.158457,0.3333238,0.1110344,-0.0277713,0.066543],[0.034788,0.0179083,0.3057197,-0.1780871,0.0007004,-0.1009667,0.2799875,-0.2362742,-0.4024989,0.1318072,-0.0606252,-0.3614349,0.1613709,-0.1712489,-0.0986931,-0.1308975]],"now":[[0.0517897,0.0289769,-0.0199015,0.2461025,0.6195701,0.1738261,0.3476804,0.1894643,-0.2529206,-0.266671,0.1148198,-0.3139001,0.1633392,0.365221,0.1100601,0.1166095],[0.9391919,0.2318427,0.0723465,0.0387109,-0.3499261,0.5338197,0.1700252,0.2344377,0.1771447,0.3140043,-0.2182609,0.0539563,0.7022901,0.4502547,0.1738406,0.0599434],[0.0607094,-0.295392,0.338354,-0.3639381,-0.7596959,-0.3558139,0.1166916,0.0489416,0.1498747,0.1797155,0.5595621,0.3458591,-0.1297943,-0.9223002,0.1021911,0.2677174],[-0.1370664,-0.4694779,0.2706726,0.117284,0.1476635,-0.0113231,-0.2301298,-0.2508319,0.0821533,0.0109072,-0.3324384,0.3287826,0.0108258,0.1061779,-0.0550414,0.0022955],[-0.1515018,-0.3077493,0.0500148,-0.0586965,-0.1998404,-0.5752999,0.7081114,0.073532,0.0058709,-0.0948462,0.1500888,-0.006009,-0.1060751,-0.1760876,-0.2167382,0.337478],[0.3238084,-0.0875168,-0.4207991,0.0495741,-0.2573835,0.0269216,-0.0640467,-0.5398434,0.3489035,0.3903636,0.2535016,0.2478895,0.29078,-0.4008125,-0.1062374,-0.346866],[-0.110405,-0.3927947,-0.093668,-0.0397765,0.2198207,-0.3637444,0.1594644,-0.1070686,0.107864,-0.4315362,-0.0344684,0.0503771,0.1514028,0.200429,0.1223784,-0.1788148],[0.1571927,-0.1804238,0.2990315,-0.2419456,0.0514914,-0.0122756,-0.2250588,-0.3165968,0.63999,0.2795319,-0.217066,0.1556925,0.071543,-0.4994928,0.2482139,0.0752629],[0.1055735,0.3997695,0.5947694,0.500588,-0.1386623,-0.6866553,-0.3816246,0.1998629,-0.191573,0.0483695,-0.0357889,0.3134158,0.0305476,-0.1346599,0.4279517,-0.0190229],[0.387179,0.6510737,0.1195528,-0.0748042,0.0971787,0.4000027,-0.3663284,-0.1909263,-0.137808,-0.3417886,0.1176149,0.2457592,-0.511261,-0.220705,-0.5972157,-0.0451049],[-0.195646,0.1274467,-0.23838,0.1070483,0.5272847,-0.1434134,0.2225106,-0.0196363,0.0736324,-0.3226048,-0.1451738,-0.0698073,0.0985766,0.1492319,0.1504558,-0.2864875],[-0.1160462,-0.0707523,0.087265,0.1247967,0.0593567,0.0293832,0.2827674,-0.3872398,-0.0211395,-0.1156284,0.0090323,0.4205474,-0.506038,-0.0354902,-0.5487585,-0.5022313],[0.7560775,0.1674479,0.1325399,0.2511118,-0.3315693,0.6540309,-0.0717983,-0.2573105,0.2364172,-0.632508,0.1038113,-0.1336603,0.1621984,-0.105744,-0.0830211,-0.4554228],[0.103246,0.3509225,0.3255681,-0.2432944,0.0267165,0.2343085,-0.2699169,-0.1236001,0.578475,0.0182199,-0.2162041,-0.254892,0.6948904,0.5605582,-0.1095911,-0.1100616],[0.0246215,-0.0764707,0.1378032,-0.0403712,-0.1146923,-0.3134399,-0.1449131,0.2427878,0.808096,-0.0582027,0.0317867,-0.0415643,0.2635895,0.1053275,0.1509861,-0.1985545],[-0.0999498,-0.0807223,-0.1078377,0.3605706,-0.562325,-0.3300682,-0.1243243,0.343297,-0.3752047,-0.3932984,-0.1095854,-0.0129387,-0.0377276,0.1317333,-0.1770307,-0.1335489]],"fork":[[-0.1177713,-0.3112653,-0.3227198,0.0576127,-0.7961132,0.0584785,-0.4316966,-0.2118877,-0.0626059,0.1553948,-0.1263834,0.0459421,-0.2947795,0.2086356,0.0452602,-0.1292981],[0.3815024,0.2337924,-0.1796629,-0.0811935,0.2132309,0.1439995,-0.2069176,-0.3326933,-0.2869468,-0.1049544,0.603415,-0.2156346,0.1277568,-0.5075369,-0.1927032,0.4548499],[-0.1959286,-0.1137378,-0.0472424,-0.4366037,-0.162563,0.2849766,-0.3247167,0.3748849,-0.1019168,0.1361189,0.2139588,-0.2879166,0.1976587,0.3502824,0.0311063,0.029391],[0.0369161,0.3267635,-0.3882394,-0.2219105,0.0602716,-0.1823721,0.1666576,-0.1486189,-0.0972586,0.4645681,0.4624402,0.2823382,0.0166577,-0.084473,0.0677873,-0.0259927],[-0.1908,-0.6609402,0.428017,0.3384913,0.5068501,-0.0045219,-0.0706876,-0.3784904,-0.0089737,0.1593537,0.0888795,-0.1322095,0.0928862,-0.1835774,-0.0192882,0.0644268],[0.1128881,-0.1529351,0.4614192,-0.6376643,-0.0169397,0.1461827,-0.2219936,0.1697388,-0.2879487,0.3062165,-0.0610121,-0.0143972,-0.0418372,-0.2498099,0.1358156,0.215518],[-0.1720863,0.442463,0.1596816,-0.279441,0.2432273,-0.1897925,-0.0189212,-0.151435,0.0329501,-0.0334701,-0.0694748,-0.2173476,-0.7646108,0.2281644,0.2390428,-0.1665049],[0.0869399,0.1994799,-0.4621737,0.3486213,0.0238254,0.4047835,-0.1840062,0.3604836,-0.0816615,-0.0676548,-0.2050377,-0.6242284,0.2758816,0.3063219,-0.4926121,0.3467116],[0.0189089,-0.4230699,0.0369284,-0.4898216,0.1151341,-0.3713396,0.5908067,0.2065444,-0.1131342,0.1276293,0.1702485,0.3037756,-0.1566826,-0.2862884,0.0636899,0.0732844],[0.0591986,0.3207127,0.1960912,0.0646329,0.0454063,-0.1703518,0.0540555,-0.150487,-0.0648789,0.2673874,0.0075182,0.0841273,0.3931587,-0.222679,-0.2110802,-0.4104423],[-0.4014452,0.1226818,-0.2033597,0.4363523,-0.2696103,0.2146219,-0.0392439,-0.4134767,0.043913,-0.0921243,-0.4443713,0.0077604,0.5276241,0.0186273,0.0980622,0.2905801],[-0.1319354,-0.1304286,0.4163658,0.0318699,-0.0715281,-0.2825298,0.118477,-0.2103129,-0.1340653,-0.0861791,-0.0325134,0.0516008,0.276754,-0.1051137,-0.5589058,0.0679698],[-0.4992352,-0.3679518,-0.530608,0.3523357,0.1626595,0.0731623,-0.0340295,0.3028796,0.1658719,0.1377607,0.1242133,-0.0539063,-0.1671693,0.5333789,-0.2689343,0.0335269],[0.1159068,-0.2622742,0.109475,0.1666449,-0.3822531,-0.1722651,0.0323788,-0.1269062,0.1794534,0.1836051,-0.1783628,-0.2466756,-0.0075634,-0.0094858,0.0950188,0.2152465],[-0.0661118,0.1557995,-0.1164708,-0.1773529,0.1963605,0.0167523,0.4711477,-0.4168807,-0.2067289,0.3459273,0.5275842,0.1142918,-0.2906179,-0.1965649,-0.3431147,0.3725576],[0.0054593,-0.3873129,-0.0630726,0.0536148,-0.0802416,-0.0811616,0.0407528,0.1435173,0.1486756,-0.2013593,-0.0815307,0.5144652,0.1760822,-0.3043777,0.1974054,0.0811289]],"step":[[-0.1226637,0.6664715,0.251683,0.8776912,-0.5154701,-0.2622585,-0.357984,-0.2522155,-0.1095561,0.2643083,-0.8427241,-0.1111073,-0.051304,0.0893524,0.477776,0.0234603],[-0.0578419,0.0089935,0.2814109,-0.4446905,0.0445326,0.1704674,0.6379564,0.3157588,0.4490865,-0.1569954,-0.5439635,-0.5243047,-0.0638703,0.2316325,0.4530631,0.1840796],[0.1466581,0.0946111,0.1920339,-0.3761382,-0.0252729,0.6080242,0.003946,-0.2249262,0.3943146,0.194641,-0.2504922,-0.093481,-0.1739231,-0.6743836,-0.3016461,-0.3655043],[0.0326647,0.3405952,0.4197048,0.1167456,-0.5211752,-0.056118,-0.1368541,0.5802889,-0.0577598,-0.3812539,-0.011508,-0.7514247,-0.1710984,0.2647455,-0.2704108,-0.5401033],[-0.3105346,0.0065983,-0.6370863,-0.0816006,0.3472521,-0.2873505,0.0870426,-0.154496,0.1155921,-0.2636676,-0.2996414,0.0869167,-0.5302353,0.079529,0.3815285,-0.3405558],[0.0357573,0.365961,0.200459,-0.2070815,0.0929813,0.3178824,0.1225162,-0.0848217,0.246029,0.5110592,0.3917763,0.0371891,0.0974075,0.4965156,-0.2064844,0.3416666],[-0.7095517,0.1983674,0.1924223,0.1371645,0.0865932,0.0873884,-0.0504257,0.0822494,-0.0880163,-0.1450182,-0.5424588,0.1142592,-0.280949,0.1427293,0.2504487,-0.0568871],[0.0098351,-0.4531615,0.46298,-0.2183158,-0.7403634,0.0386591,0.0938947,-0.1008652,0.2738034,-0.1678401,-0.0790651,0.2532678,0.7096275,-0.1988491,0.1180111,-0.313031],[0.2790962,0.0039936,0.7553372,-0.0798194,-0.6661357,0.1988598,-0.1530814,0.3014991,-0.0605768,-0.3915902,-0.1986504,0.0646127,0.1743331,-0.3621333,0.4570969,-0.3301142],[0.2282935,0.2456919,0.0359651,-0.2476129,-0.4022688,-0.0936013,-0.2384856,-0.2688285,-0.2814695,0.2780346,0.5541449,0.3326311,0.1945711,-0.6268768,-0.0897987,-0.0139426],[0.2345011,0.9846143,-0.4071787,0.2023973,-0.5453497,-0.4905393,0.3072683,-0.1863836,0.3601248,-0.4942991,-0.0193686,0.1610401,0.2841876,0.166581,0.3543342,0.3508701],[0.0074788,0.1671597,-0.0246001,0.03832,0.1299203,-0.2166126,0.0912409,-0.0739908,0.0848137,-0.1150003,0.6973239,-0.0135949,-0.020762,-0.7087413,0.4483204,-0.3401151],[-0.480849,0.5667711,0.4230447,0.6165465,-0.3087877,0.2162426,-0.6346594,0.3752865,0.792041,-0.3814615,-1.0054802,0.2882905,-0.4464435,0.0328707,0.7857908,-0.3023409],[0.199653,-0.0836413,-0.084525,0.2885187,-0.7087016,0.0786425,0.1573846,0.2943904,0.0275281,0.1910845,-0.1096396,-0.3329436,0.4131607,0.4081349,-0.0468812,0.0047042],[0.3951164,-0.367337,-0.1946876,-0.4834975,0.2152132,-0.3625325,0.2261844,-0.0353078,-0.315377,0.1453672,0.2860734,-0.1178241,0.4108647,-0.0940387,0.1100472,-0.1693339],[-0.7351144,-0.2078631,0.197105,0.5537974,-0.1847286,-0.0654045,-0.3254215,0.0725859,0.0124832,0.1537968,-0.0597619,0.1292685,-0.0204515,0.1764566,0.0101129,-0.2638754]],"read":[1.0010741,-0.0582275,0.8692963,0.4755827,0.033491,-0.5059991,0.2930794,0.7848201,1.2771939,-0.0022056,0.5334195,0.1470827,2.6777635,-0.367892,-0.3873268,0.3249491]};
  /* --- END POLICY --- */
  /* --- CONTROLLER --- */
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
  /* --- END CONTROLLER --- */
  /* --- COGNITION --- */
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
  /* --- END COGNITION --- */
  /* --- STUDIO --- */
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
    // Frozen observable behavior for an existing Python or JS callable. No
    // source from that other project needs to be pasted here or run here.
    function snapshots(input){
      const r=diagnose(input);
      if(!r.ok)throw Error('先修复源文件中的问题。');
      const tags=new Map();
      const add=(name,args)=>{
        if(!tags.has(name))tags.set(name,new Map());
        tags.get(name).set(key(args),args);
      };
      for(const g of [...r.ast.laws,...r.ast.goals]){
        const d=g.domains||g.args;
        const visit=(i,params)=>{
          if(i===d.length)return add(g.name,params);
          for(let j=d[i][0];j<=d[i][1];j++)visit(i+1,[...params,j]);
        };
        visit(0,[]);
      }
      for(const s of synthesis.facts(r.ast))add(s.name,s.args);
      const model=synthesis.slice({...r.ast,cases:[...r.ast.cases,...r.ast.goals.map(g=>({name:g.name,args:g.vars,t:{line:g.line}}))]});
      return [...tags].map(([name,points])=>({name,params:model.source.get(name).val.params,
        rows:[...points.values()].map(args=>[args,model.call(name,args)])}));
    }
    function portable(spec,lang){
      if(!Array.isArray(spec?.rows)||!spec.rows.length)throw Error('缺少数值行为记录。');
      const rows=key(spec.rows);
      if(lang==='py')return [
        '# -*- coding: utf-8 -*-',
        '# Frozen reference values from Xingliu. Run in your project or import verify.',
        '# python check_xingliu.py module_name function_name',
        'import math',
        'CASES = '+rows,
        '',
        'def verify(function):',
        '    failures = []',
        '    for args, expected in CASES:',
        '        try:',
        '            got = function(*args)',
        '            if type(got) not in (int, float) or not math.isclose(got, expected, rel_tol=0, abs_tol=1e-9):',
        '                failures.append((args, expected, got))',
        '        except Exception as error:',
        '            failures.append((args, expected, str(error)))',
        '    if failures:',
        '        raise AssertionError(f"{len(failures)}/{len(CASES)} mismatches (input, expected, actual): {failures[:5]}")',
        '    return len(CASES)',
        '',
        'if __name__ == "__main__":',
        '    import importlib, sys',
        '    if len(sys.argv) != 3:',
        '        raise SystemExit("Usage: python check_xingliu.py module_name function_name")',
        '    print("PASS", verify(getattr(importlib.import_module(sys.argv[1]), sys.argv[2])))',''
      ].join('\n');
      if(lang==='js')return [
        '// Frozen reference values from Xingliu. Import verify or run in Node.',
        '// node check_xingliu.mjs ./module.mjs functionName',
        'const cases = '+rows+';',
        'export function verify(fn) {',
        '  const failures = [];',
        '  for (const [input, expected] of cases) {',
        '    try {',
        '      const actual = fn(...input);',
        '      if (!Number.isFinite(actual) || Math.abs(actual - expected) > 1e-9) failures.push({ input, expected, actual: String(actual) });',
        '    } catch (error) { failures.push({ input, expected, error: String(error) }); }',
        '  }',
        '  if (failures.length) throw Error(failures.length + "/" + cases.length + " mismatches: " + JSON.stringify(failures.slice(0, 5)));',
        '  return cases.length;',
        '}',
        'if (typeof process !== "undefined" && process.versions?.node && process.argv[1]) {',
        '  const { pathToFileURL } = await import("node:url");',
        '  if (import.meta.url === pathToFileURL(process.argv[1]).href) {',
        '    if (process.argv.length !== 4) throw Error("Usage: node check_xingliu.mjs ./module.mjs functionName");',
        '    const module = await import(pathToFileURL(process.argv[2]).href);',
        '    console.log("PASS", verify(module[process.argv[3]]));',
        '  }',
        '}',''
      ].join('\n');
      if(lang==='json')return JSON.stringify(spec,null,2)+'\n';
      throw Error('选择 py、js 或 json。');
    }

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
  /* --- END STUDIO --- */
  return {version:VERSION,ica,studio,parse,storageIdentity,compile,factorySource,run,Runtime,XingError,display,highlight:src=>lex(src,1,1,0,true),unitNames:Object.keys(units)};
});
