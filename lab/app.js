const $=id=>document.getElementById(id);
const txt=(id,value)=>$(id).textContent=String(value);
const error=e=>txt('error',e.message||String(e));
const flip=(id,y)=>$(id).setAttribute('aria-pressed',String(!!y));
const get=(v,k)=>v.main.get(k).value;
const make=(tag,content)=>{const el=document.createElement(tag);if(content!==undefined)el.textContent=content;return el;};
let garage,ruleSource,language='xl';
const act=name=>{garage.resetBudget();return garage.call(get(garage,name),[],{});};
function code(){
  const python=language==='py',s=(python?demo.py:ruleSource).trim();
  flip('xl',!python);flip('py',python);
  txt('codeName',(python?'Python':'星流')+' · '+s.split('\n').filter(x=>x.trim()).length+' 行');
  const pre=$('code');pre.dataset.lang=language;pre.replaceChildren();
  const pattern=/"[^"]*"|\b(?:def|if|return|not|raise|else|for|in|del)\b|记忆|动作|约束|函数|预演|\d+/g;
  let last=0;
  for(const m of s.matchAll(pattern)){
    if(last<m.index)pre.append(make('i',s.slice(last,m.index)));
    const el=make(/^\d/.test(m[0])?'strong':m[0].startsWith('"')?'em':'span',m[0]);pre.append(el);
    last=m.index+m[0].length;
  }
  if(last<s.length)pre.append(make('i',s.slice(last)));
  txt('why',python?'这是参与测试的基础版 Python 源码。它同样只写一次升级公式，另外维护差异列表、提交、撤销和重做。':'预演会执行一次“升级”，列出所有发生变动的记忆字段，检查约束，再恢复原值。撤销和重做由星流内置。');
}
function renderRules(msg,warn=false){
  const state=garage.snapshot(),report=act('试装').fields;
  $('balances').replaceChildren();$('edits').replaceChildren();
  for(const [name,v] of Object.entries(state)){
    const cell=make('div',name);cell.append(make('b',v));$('balances').append(cell);
  }
  const ok=report.get('可执行');
  txt('approval',ok?'可以升级':report.get('原因'));
  $('approval').dataset.ok=ok?'yes':'no';
  for(const change of report.get('变更')){
    const f=change.fields,cell=make('div',f.get('字段'));
    cell.append(make('b',f.get('原值')+'  →  '+f.get('新值')));$('edits').append(cell);
  }
  txt('context',ok?'这里显示的是预演结果。确认后才会扣费。':'余额会变成负数。这些改动无法提交。');
  $('undoRule').disabled=!act('可撤销');$('redoRule').disabled=!act('可重做');
  txt('note',msg);$('note').dataset.kind=warn?'warn':'ok';
}
function resetRule(){
  ruleSource=demo.xl;
  if($('horse').checked)ruleSource=ruleSource.replace('记忆 等级 = 1','记忆 等级 = 1\n记忆 马力 = 150').replace('等级 += 1','等级 += 1\n  马力 += 12');
  garage=Xingliu.run(ruleSource);language='xl';code();
  renderRules($('horse').checked?'新字段已加入预演。试着升级后再撤销。':'预演已完成，当前金币和等级保持原值。');
}
$('resetRule').onclick=resetRule;$('horse').onchange=resetRule;
$('py').onclick=()=>{language='py';code();};$('xl').onclick=()=>{language='xl';code();};
for(const [id,cmd,msg] of [['applyRule','升级','升级成功。再试一次，检查失败时的状态。'],['undoRule','撤销','已撤销上次升级。'],['redoRule','重做','已恢复上次升级。']]){
  $(id).onclick=()=>{try{act(cmd);renderRules(msg);}catch(e){if(e.kind!=='违反约束')throw e;renderRules(e.message+'。本次升级已回滚，所有字段保持原值。',true);}};
}
txt('proof','查看 Python 和星流的测试记录　·　'+demo.proof.n.toLocaleString('zh-CN')+' 组结果一致');
for(const [name,s,preview,reason] of demo.proof.trace){
  const row=make('tr');for(const v of [name,...s,reason|| (preview?'只预演':'已生效')])row.append(make('td',v));$('proofBody').append(row);
}
resetRule();
// The checkpoint was simulated by the build, never typed in by hand.
snapshot.program=program;
const press={down:true,x:150,y:350};
let page='rules',a,b,paintA,paintB,playback=0,pending=0,nowFrame=14,replayFrame=0;
const max=14;
function describe(which,v){
  const hit=get(v,'护甲')<3,won=get(v,'电芯')>0;
  const label=which+'Result';
  txt(label,hit?'撞车 · 护甲 −1':won?'避开 · 电芯 +1':nowFrame===0?'准备左转':'左转中');
  $(label).dataset.state=hit?'hit':won?'clear':'';
  txt(which+'State','护甲 '+get(v,'护甲')+'　电芯 '+get(v,'电芯'));
}
function ensurePair(){
  if(a)return;
  const initial=Xingliu.run(program,{seed:snapshot.seed}).restore(snapshot);
  a=initial.fork({转向响应:2});
  b=initial.fork({转向响应:13});
  paintA=XingHost.renderer($('roadA'));paintB=XingHost.renderer($('roadB'));
}
function displayPair(){
  $('scrub').value=nowFrame;
  txt('stamp',String(nowFrame).padStart(2,'0')+' / 14');
  describe('a',a);describe('b',b);
  txt('advice',nowFrame<3?'两辆车从完全相同的位置开始左转。第 3 帧经过障碍。':
    get(b,'护甲')<3?'两辆车都撞到了前车。把 B 车转向响应调到 9，再看第 3 帧。':
    'B 车躲开了前车。把响应调到 8，再调回 9，试试这个路口的临界值。');
}
function renderOne(vm,draw,value,n){
  vm.restore(snapshot).tune({转向响应:value});vm.draw=null;
  for(let i=1;i<n;i++)vm.frame(1/30,press);
  vm.draw=draw;
  if(!n){vm.frame(0);vm.restore(snapshot).tune({转向响应:value});}
  else vm.frame(1/30,press);
}
function pair(n,onlyB=false){
  ensurePair();nowFrame=n;
  if(!onlyB)renderOne(a,paintA,2,n);
  renderOne(b,paintB,+$('turn').value,n);displayPair();
}
function stopReplay(){
  cancelAnimationFrame(playback);cancelAnimationFrame(pending);
  playback=pending=0;txt('replay','慢动作重放');
}
function queuePair(n,onlyB){
  const redrawBoth=!!pending;stopReplay();
  pending=requestAnimationFrame(()=>{pending=0;pair(n,!redrawBoth&&onlyB);});
}
$('turn').oninput=()=>{
  const v=$('turn').value;txt('bValue',v);txt('val',v);
  queuePair(max,nowFrame===max);
};
$('scrub').oninput=()=>queuePair(+$('scrub').value,false);
$('replay').onclick=()=>{
  if(playback){stopReplay();return;}
  stopReplay();pair(0);txt('replay','暂停重放');
  let last=0;replayFrame=0;
  function step(t){
    if(!last)last=t;
    if(t-last>=112){
      last=t;replayFrame++;nowFrame=replayFrame;
      a.frame(1/30,press);b.frame(1/30,press);displayPair();
    }
    if(replayFrame<max)playback=requestAnimationFrame(step);
    else stopReplay();
  }
  playback=requestAnimationFrame(step);
};
let driver;
function status(g){
  txt('meters',Math.floor(get(g,'里程'))+' 米　·　'+Math.round(get(g,'速度'))+' km/h');
  if(get(g,'阶段')!==1)driver.pause();
}
function startDrive(){
  if(!driver){
    driver=XingHost.stage($('road'),status,error);
    for(const event of ['pointerdown','keydown'])$('road').addEventListener(event,()=>driver.play());
  }
  driver.start(program,{转向响应:+$('steer').value},false,{history:360});
  txt('feedback','滑杆在比赛中立即生效。点画面右上角暂停，轻触画面继续。');
}
$('steer').oninput=()=>{
  const n=+$('steer').value;
  driver.vm.tune({转向响应:n});txt('steerVal',n);
  txt('feedback','已将响应改为 '+n+'。里程与护甲已保留，无需重新编译。');
};
$('rewind').onclick=()=>{
  const g=driver.vm,elapsed=g.rewind(3);
  const val=get(g,'转向响应');$('steer').value=val;txt('steerVal',val);
  status(g);
  if(get(g,'阶段')===1)driver.play();
  txt('feedback',elapsed>.001?'已回退 '+elapsed.toFixed(2)+' 秒，同时恢复当时的转向参数。':'还没有可回退的记录，先开一段。');
};
$('restart').onclick=startDrive;
let token=0;
const nextPaint=()=>new Promise(resolve=>requestAnimationFrame(resolve));
const median=arr=>arr.slice().sort((x,y)=>x-y)[Math.floor(arr.length/2)];
async function measure(){
  const rev=++token;const btn=$('measure');btn.disabled=true;
  const results={po:[],pn:[],full:[],editOld:[],editNew:[],fo:[],fn:[]};
  const show=(k)=>{
    const n=median(results[k]);txt(k,n===0?'低于精度':n.toFixed(n<1?3:2));
  };
  function timed(key,keep,f){
    const t=performance.now(),v=f(),d=performance.now()-t;
    if(keep)results[key].push(d);
    return v;
  }
  for(const k of Object.keys(results))txt(k,'—');
  $('progress').style.width='0%';txt('benchInfo','正在测量源码解析和编译…');
  try{
    await nextPaint();if(token!==rev)return;
    const base=Xingliu.compile(original);
    if(base.backend!=='js')throw Error('此浏览器限制了动态编译。预编译的试驾仍可用。');
    for(let i=-2;i<9;i++){
      const keep=i>=0;
      timed('po',keep,()=>old.parse(original));
      timed('pn',keep,()=>Xingliu.parse(original));
      const full=timed('full',keep,()=>Xingliu.compile(original,{cache:false}));
      if(full.backend!=='js')throw Error('当前环境无法动态编译。');
      await nextPaint();if(token!==rev)return;
      const edited=original.replace('\n  速度 = 150','\n  速度 = '+(190+i));
      timed('editOld',keep,()=>old.parse(edited));
      const change=timed('editNew',keep,()=>Xingliu.compile(edited));
      if(!change.incremental)throw Error('没有命中数值增量路径。');
      const probe=Xingliu.run(change);probe.frame(0,{tap:true});
      if(probe.main.get('速度').value!==190+i)throw Error('发车速度没有改变，取消此次测速。');
      $('progress').style.width=((i+3)*4)+'%';
      await nextPaint();if(token!==rev)return;
    }
    for(const k of ['po','pn','full','editOld','editNew'])show(k);
    txt('benchInfo','正在运行相同的赛车脚本…');
    const before=old.run(original),after=Xingliu.run(base);
    before.frame(0,{tap:true});after.frame(0,{tap:true});
    for(let i=-12;i<31;i++){
      const input={x:i<14?176:360,y:345,down:true};
      const jobs=[['fo',before],['fn',after]];
      if(i%2)jobs.reverse();
      for(const [k,g] of jobs)timed(k,i>=0,()=>g.frame(1/60,input));
      if(before.shapes!==after.shapes)throw Error('两版绘图指令数量不一致，测速中止。');
      $('progress').style.width=(44+(i+13)*56/43)+'%';
      await nextPaint();if(token!==rev)return;
    }
    show('fo');show('fn');
    const prev=median(results.fo),cur=median(results.fn);
    txt('benchInfo',prev&&cur?'0.5 每帧脚本耗时约为 0.2 的 '+(100*cur/prev).toFixed(1)+'%。实际帧率还取决于图形绘制。':'本机计时精度不足以比较这次帧耗时。');
  }catch(e){txt('benchInfo',e.message);}
  finally{if(rev===token){btn.disabled=false;txt('measure','再测一次');}}
}
$('measure').onclick=measure;
function switchTo(k){
  if(page===k)return;
  if(page==='device'&&$('measure').disabled){
    token++;$('measure').disabled=false;txt('benchInfo','测速已中断。点按钮重新测量。');
  }
  stopReplay();if(driver)driver.pause();
  page=k;
  for(const item of ['rules','compare','drive','device']){
    $(item).hidden=item!==k;flip(item+'Btn',item===k);
  }
  if(k==='compare')pair(nowFrame);
  if(k==='drive'){
    if(!driver){$('steer').value=$('turn').value;txt('steerVal',$('steer').value);startDrive();}
    else if(get(driver.vm,'阶段')===1)driver.play();
  }
}
for(const k of ['rules','compare','drive','device'])$(k+'Btn').onclick=()=>switchTo(k);
