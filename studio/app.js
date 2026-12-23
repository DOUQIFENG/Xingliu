(()=>{
'use strict';
const X=window.Xingliu,S=X.studio,$=id=>document.getElementById(id),on=(id,f)=>$(id).onclick=guard(f);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const clone=x=>JSON.parse(JSON.stringify(x)),pretty=x=>JSON.stringify(x,null,2),time=t=>new Date(t).toLocaleString('zh-CN',{hour12:false});
const local='xingliu-06-studio/',cached=new Map(),example=n=>demos.find(p=>p.name===n);
const store=(()=>{try{localStorage.setItem(local+'test','1');localStorage.removeItem(local+'test');return localStorage;}catch{return null;}})();
// Keep previous built-ins, user edits and their histories accessible by name.
for(const d of demos){
  if(!['race','physics','orders'].includes(d.demo))continue;
  try{
    const old=JSON.parse(store?.getItem(local+'p/'+d.name)||'null');
    if(old&&!old.project?.files?.some(f=>f.src.includes('候选 ')))d.name+=' 0.10';
  }catch{}
}
const src=$('source'),panel=$('panel');
let p,index=0,log=[],obs,result,tab='results',serial=0,timer,notify,worker,session,busy=false,task=0,promises=new Map(),saved='';
const categories={ANSWERED:'作者补充了样例',GOAL:'更改目标',EXPERIMENT:'推演记录',COMMITTED:'采用并复验',RELOCKED:'重新核验',REVISED:'恢复历史版本'};
const relation={calls:'调用',reads:'读取',writes:'写入'};
function guard(f){return async function(...args){try{await f.apply(this,args);}catch(e){say(e.message);}};}
function say(t){clearTimeout(notify);$('toast').hidden=false;$('toast').textContent=t;notify=setTimeout(()=>$('toast').hidden=true,4400);}
function modal(title,body,large=false){
  $('caption').textContent=title;$('inside').innerHTML=body;$('popup').className=large?'large':'';
  if(!$('popup').open)$('popup').showModal();
}
function close(){$('close').textContent='关闭 ×';$('popup').close();$('inside').replaceChildren();}
on('close',close);$('popup').oncancel=close;
function saveFile(name,data,type='application/json'){
  const link=document.createElement('a'),url=URL.createObjectURL(new Blob([data],{type}));
  link.href=url;link.download=name.replace(/[\/\\:*?"<>|]/g,'_');link.click();setTimeout(()=>URL.revokeObjectURL(url),4000);
}
function projects(){
  const a=new Set([...demos.map(d=>d.name),...cached.keys()]);
  if(store)for(let n=0;n<store.length;n++){const k=store.key(n);if(k.startsWith(local+'p/'))a.add(k.slice((local+'p/').length));}
  return [...a];
}
function read(n){
  if(cached.has(n))return clone(cached.get(n));
  try{const record=JSON.parse(store?.getItem(local+'p/'+n)||'null');if(record)return record;}catch{}
  return {project:clone(example(n)),history:[]};
}
function persist(){
  const v={project:p,history:log};cached.set(p.name,v);
  let ok=false;
  if(store)try{store.setItem(local+'p/'+p.name,JSON.stringify(v));store.setItem(local+'last',p.name);ok=true;}catch{}
  $('storage').textContent=ok?'已保存在本机 · 草稿和历史可导出':'仅当前页面保存 · 关闭前请导出备份';
}
function driver(){
  let study;
  self.onmessage=e=>{
    const {id,fn,args}=e.data;
    try{
      if(fn==='init')study=Xingliu.studio.session(...args);
      const out=fn==='init'?true:study[fn](...args);
      self.postMessage({id,out,records:['init','look'].includes(fn)?null:study.history()});
    }catch(err){self.postMessage({id,error:err.message});}
  };
}
function send(fn,...args){
  if(!worker){
    if(fn==='init'){session=S.session(...args);return Promise.resolve();}
    const out=session[fn](...args);if(fn!=='look')log=session.history();return Promise.resolve(out);
  }
  return new Promise((yes,no)=>{const id=++task;promises.set(id,{yes,no});worker.postMessage({id,fn,args});});
}
function cancel(){
  if(worker)worker.terminate();worker=null;
  for(const {no} of promises.values())no(Error('已切换项目，停止上一轮分析。'));
  promises.clear();
}
async function boot(){
  cancel();
  if(window.Worker){
    try{
      const url=URL.createObjectURL(new Blob([$('core').textContent,'\n;('+driver.toString()+')();'],{type:'text/javascript'}));
      worker=new Worker(url);URL.revokeObjectURL(url);
      worker.onmessage=({data})=>{
        const job=promises.get(data.id);if(!job)return;
        promises.delete(data.id);if(data.records)log=data.records;
        if(data.error)job.no(Error(data.error));else job.yes(data.out);
      };
      worker.onerror=e=>{e.preventDefault();cancel();};
      await send('init',p.name,log);return;
    }catch{cancel();}
  }
  await send('init',p.name,log);
}
function paint(){
  const text=src.value;
  let out='',i=0;
  try{
    for(const a of X.highlight(text)){
      if(a.end<=a.start||a.start<i)continue;
      out+=esc(text.slice(i,a.start));
      const t=esc(text.slice(a.start,a.end)),cl=/^(目标|想象未来|候选|方案|每步|始终|保证|观察|优先|采用|首步|最优未来|仅推演|第几步)$/.test(t)?'kw':['num','str','comment'].includes(a.k)?a.k:['id','nl'].includes(a.k)?'':a.v!=null?'kw':'sign';
      out+=cl?`<span class="${cl}">${t}</span>`:t;i=a.end;
    }
    out+=esc(text.slice(i));
  }catch{out=esc(text);}
  $('paint').innerHTML=out+'\n';$('lines').textContent=text.split('\n').map((_,i)=>i+1).join('\n')+'\n';
  sync();cursor();
}
function sync(){
  $('paint').style.width=src.clientWidth+'px';$('paint').style.height=src.clientHeight+'px';
  $('paint').scrollTop=$('lines').scrollTop=src.scrollTop;$('paint').scrollLeft=src.scrollLeft;
}
function cursor(){const t=src.value.slice(0,src.selectionStart).split('\n');$('caret').textContent=t.length+' 行 '+(t.at(-1).length+1)+' 列';}
src.onscroll=sync;src.onkeyup=src.onclick=src.onselect=cursor;window.addEventListener('resize',sync);
function select(i=0,line){
  index=i;const f=p.files[i];
  $('files').innerHTML=p.files.map((a,j)=>`<button data-i="${j}" class="${j===i?'active':''}">${esc(a.name)}</button>`).join('');
  const btn=$('files').children[index];$('files').scrollLeft=Math.max(0,btn.offsetLeft-$('files').offsetLeft-18);
  src.value=f.src;src.scrollTop=src.scrollLeft=0;paint();
  if(line){
    const part=src.value.split('\n').slice(0,line-1),at=part.join('\n').length+Number(line>1);
    src.focus();src.setSelectionRange(at,at+(src.value.split('\n')[line-1]||'').length);
    src.scrollTop=Math.max(0,(line-3)*parseFloat(getComputedStyle(src).lineHeight));sync();
  }
}
$('files').onclick=e=>{const i=e.target.dataset.i;if(i!=null)select(+i);};
function showObs(){
  const a=obs?.issues||[],n=obs?.total;
  $('live').textContent=obs?(a.length?a.length+' 条提示':'检查通过')+(n?' · '+obs.passed+' / '+n+' 组输入通过':''):'检查中…';
  $('issues').innerHTML=a.length?a.map((t,i)=>`<button data-issue="${i}"><b>${esc(t.file)} · 第 ${t.line} 行 &nbsp; ${esc(t.kind)}</b>${esc(t.message)}</button>`).join(''):`<p>${!obs?'正在检查当前代码。':obs.invalid?'当前编辑和已采用版本有差异，需要重新验收。':'当前文件和跨文件引用未发现阻断问题。'}</p>`;
}
$('issues').onclick=e=>{const el=e.target.closest('[data-issue]');if(el){const a=obs.issues[el.dataset.issue];select(a.fileIndex,a.line);}};
function reset(){clearTimeout(timer);serial++;result=null;obs=null;busy=false;$('run').disabled=false;$('run').textContent='推演与验证';showObs();}
function changed(){
  reset();persist();if(tab==='tests')tab='results';draw();const turn=serial;
  timer=setTimeout(guard(async()=>{
    const a=await send('look',clone(p));
    if(turn!==serial)return;obs=a;showObs();draw();
    if($('auto').checked)timer=setTimeout(guard(()=>study(false)),520);
  }),210);
}
src.oninput=()=>{p.files[index].src=src.value;paint();changed();};
src.onkeydown=e=>{
  if(e.key==='Tab'){e.preventDefault();src.setRangeText('  ',src.selectionStart,src.selectionEnd,'end');src.oninput();}
  if(e.key==='Enter'&&(e.ctrlKey||e.metaKey)){e.preventDefault();guard(()=>study(true))();}
};
async function open(v,run=false){
  const incoming=S.project(v.project),events=v.history||[];S.session(incoming.name,events);
  reset();p=incoming;log=events;tab='results';$('auto').checked=false;
  $('projects').innerHTML=[...new Set([...projects(),p.name])].map(name=>`<option>${esc(name)}</option>`).join('');
  $('projects').value=p.name;$('title').textContent=p.name;$('desc').textContent=p.description||'编辑任意文件，添加验收目标，然后开始推演。';
  $('goal').value=log.at(-1)?.after?.goal==='speed'?'speed':'space';
  for(const b of $('showcase').children)b.classList.toggle('current',!!p.demo&&p.demo===b.dataset.scene);
  select();draw();await boot();
  if(run)await study(false);else{obs=await send('look',p);showObs();draw();persist();}
}
$('projects').onchange=guard(async()=>{const name=$('projects').value;persist();const fresh=!cached.has(name)&&!store?.getItem(local+'p/'+name);await open(read(name),fresh&&!!example(name)?.trials?.length);});
async function study(scroll){
  clearTimeout(timer);if(busy)return;
  const turn=++serial;busy=true;$('run').disabled=true;$('run').textContent='正在推演…';
  tab='results';result=null;draw();
  try{
    const reply=await send('study',clone(p),$('goal').value);
    if(turn!==serial)return;
    result=reply;obs=reply.observed;showObs();persist();
  }finally{
    if(turn===serial){
      busy=false;$('run').disabled=false;$('run').textContent='推演与验证';draw();panel.scrollTop=0;
      if(scroll&&innerWidth<991)document.querySelector('.analysis').scrollIntoView({behavior:'smooth'});
    }
  }
}
on('run',()=>study(true));$('goal').onchange=guard(()=>study(false));
$('auto').onchange=guard(()=>{if($('auto').checked)return study(false);});
function go(n){tab=n;draw();panel.scrollTop=0;}
$('nav').onclick=e=>{if(e.target.dataset.tab)go(e.target.dataset.tab);};
function diff(ps){
  return ps.map(a=>`<div class="sub">${esc(a.file)} · 第 ${a.line} 行</div><pre class="diff minus">− ${esc(a.before)}</pre><pre class="diff plus">+ ${esc(a.after)}</pre>`).join('');
}
/* AUDIT_UI */
function branch(b){
  const choice=result.decision.id===b.id,w=b.state==='PENDING_REALITY',q=b.proof;
  const accepted=b.ok&&!result.plan.audit?.finding&&!result.plan.exhausted&&!!q?.distinctSpecifications&&(b.mode!=='formula'||result.decision.op==='ANSWER');
  const body=b.ok?`<div class="stats"><span><strong>${b.ms.toFixed(3)}</strong> ms</span><span>中间元素 <strong>${b.intermediate}</strong></span><span>场景 <strong>${q.scenarios}</strong></span>${b.total?`<span>输入 <strong>${b.passed}/${b.total}</strong></span>`:''}</div>`:`<p class="alert">${esc(b.reason)}</p>`;
  return `<article class="card ${choice?'pick':''}"><div class="row"><span class="idx">${b.id}</span><b class="formula">${esc(b.label)}</b><span class="tag ${w?'wait':b.ok?'':'fail'}">${w?'未测':b.ok?choice?'推荐':'通过':'反例'}</span></div>${body}
    ${choice?diff(b.patches):''}
    ${b.removed?.length?`<p class="alert">有 ${b.removed.length} 条旧验收条件被删除或修改，采用前请说明原因。</p>`:''}
    <details><summary>${choice?'验证依据与记录':'改动与验证依据'}</summary>${choice?'':diff(b.patches)}
    <p>${esc(b.hypothesis)}。预计${esc(b.prediction)}。前提为${esc(b.assumptions.join('、'))}。</p>
    <p>${esc(b.risk)}。${esc(b.falsifier)}时排除。</p>
    <p>${b.neural?'结构模型与历史':'项目历史'}的排序分数 ${b.prior.toFixed(2)}，只用于安排先后。匹配到 ${b.memory.length} 次近期记录。</p>
    ${q?`<p>${q.distinctSpecifications} 条不同验收，${q.methods} 种执行路径。实测 ${b.times.length} 轮。${q.methods===2?'已对照解释器和编译后端。':'此程序走解释器。'}</p><pre class="data">${esc(pretty(b.summary).slice(0,2400))}</pre>`:''}${b.removed?.length?`<pre class="data">${esc(pretty(b.removed))}</pre>`:''}
    </details>
    ${accepted?`<button class="${choice?'primary':'outline'}" data-take="${b.id}">${b.patches.length?'采用并复验':'保存已验证版本'}</button>`:b.ok&&!q.distinctSpecifications?'<p>在验收页添加预期结果后可以建立版本。</p>':''}
  </article>`;
}
function results(){
  if(busy)return '<div class="notice"><h2>正在逐个验证方案…</h2><p>每个方案使用独立状态，结果返回前仍可编辑。</p></div>';
  if(!result)return `<div class="notice"><h2>${saved||'准备推演'}</h2><p>${saved?'你可以预览当前程序，或在历史页查看改动。':'使用“推演与验证”比较方案。支持同时补全多个公式、优化列表求和和调整数值参数。'}</p></div><button data-act="run" class="primary">开始推演</button> <button data-act="tests" class="outline">编辑验收</button>${portability()}`;
  const {plan,decision:d,order,elapsed}=result,q=plan.question;
  const title=d.op==='ANSWER'?'推荐 '+d.id+' · '+(plan.branches.find(b=>b.id===d.id)?.mode==='baseline'?'保留当前写法':'通过验收'):d.op==='QUESTION'?'需要你的判断':'等待更多证据';
  const ask=q&&d.op==='QUESTION'?`<h3 class="subsection">${esc(X.ica.invoke(q.name,q.args))} 应该得到多少？</h3><div class="row">${q.choices.map((c,i)=>`<button class="outline" data-answer="${i}">${esc(c.value)}</button>`).join('')}<button class="outline" data-answer="other">自己填</button></div><p>选择后将追加一条样例并重新推演。</p>`:'';
  const f=plan.audit?.finding;
  const temporal=p.files.some(a=>a.src.includes('想象未来'))?'<div class="notice good"><h2>时间分支 · 决策回放</h2><p>'+esc(p.demo==='race'?'点「预判练习」比较接下来一秒的四种驾驶方式。可以换条路线重试，实跑记录会一起显示。在预判.xing 修改候选和评分。':p.demo==='physics'?'换靶心或移动挡板，比较三条预测路径。选一条发射，检查实际落点与预测的差距。':p.demo==='future'?'拖动初始生命，或用加号从 6 调到 7。点任一战术对照每秒结果。轻触战场，再走一步。':p.demo==='orders'?'点自动派单，看每种线路的库存、运费和淘汰原因。可以撤销、重做或切换到网页。':'用预览运行当前代码。执行决策后会显示分支、观测值与淘汰原因。')+'</p><button class="primary" data-act="see">运行并查看决策</button></div>':'';
  const head=f?auditHead(f):temporal+objectiveCards()+(obs?.fps?'<div class="notice"><h2>帧率目标 '+obs.fps+' FPS</h2><p>实时预览按帧间隔调整画布像素数量。设备、浏览器或逻辑耗时仍可能限制帧率。</p><button class="primary" data-act="see">查看实时表现</button></div>':'');
  return `${head}${f?'':`<div class="notice ${d.id?'good':'challenge'}"><h2>${title}</h2><p>${esc(d.why)}${d.id?' 你的源码尚未改动。':''}</p>${ask}</div>`}${portability()}
    <div class="row"><b>${plan.branches.filter(b=>b.ok).length} / ${plan.branches.length} 个方案通过</b><span class="sub">整轮 ${elapsed.toFixed(1)} ms</span></div>
    ${plan.branches.map(branch).join('')}
    <details><summary>探索边界与计量方法</summary><p>${esc(plan.openAlternative?.hypothesis)} 试验顺序为 ${esc(order.join(' → '))}。搜索中另有 ${plan.rejected.length} 条未进入完整回放的记录。</p><p>耗时是预热后执行回放的中位数，排除编译与屏幕绘制。中间元素只计筛选和映射产生的元素。完整进程内存请在电脑上运行项目包的 study 命令。</p>${plan.rejected.length?`<pre class="data">${esc(pretty(plan.rejected.slice(0,4)).slice(0,1200))}</pre>`:''}</details>`;
}
function links(){
  if(!obs)return '<p>检查中…</p>';
  const {nodes,edges,changes,top}=obs,hot=new Set(changes.affected),cause=new Set(changes.changed);
  const route=changes.routes.map(r=>`<div class="item">${esc(r.cause)} → ${esc(r.effect)}<p>${esc(relation[r.relation])}关系</p></div>`).join('');
  return `<div class="notice"><h2>${nodes.length} 个节点 · ${edges.length} 条依赖</h2><p>${obs.previous?'相对已采用版本 #'+obs.previous:'相对上次观察'}，${cause.size} 个节点改变，含间接受影响的共 ${hot.size} 个。每轮采用前仍会完整复验。</p></div>
    ${route?`<h3>变更传播</h3><div class="scroll">${route}</div>`:''}
    <h3 class="subsection">按当前相关度排序</h3>
    ${[...nodes].sort((a,b)=>(top.find(x=>x.id===b.id)?.priority||0)-(top.find(x=>x.id===a.id)?.priority||0)).map(n=>`<div class="item"><div class="row"><b>${esc(n.id)}</b><span class="sub">${n.kind}</span>${hot.has(n.id)?`<span class="tag ${cause.has(n.id)?'wait':''}">${cause.has(n.id)?'变更':'关联'}</span>`:''}</div>
    <p>${['calls','reads','writes'].filter(t=>n[t].length).map(t=>relation[t]+' '+esc(n[t].join('、'))).join(' &nbsp; ')||'无已知外部依赖'}</p><button data-jump="${n.fileIndex}" data-line="${n.line}">${esc(n.file)} ${n.fileIndex<0?'':'· '+n.line}</button></div>`).join('')}`;
}
function tests(){
  const a=obs?.tests||[],count=obs?.total||0;
  return `<div class="notice"><h2>样例与保证</h2><p>${count?obs.passed+' / '+count+' 组已通过。首次遇到违反保证的输入会停止该条枚举。':'在源程序中使用样例和保证。未补全的函数将在推演时检查。'}</p></div>
  ${a.map((t,i)=>`<div class="item"><div class="row"><b>${esc(t.law?t.name+' · 范围检查':X.ica.invoke(t.name,t.args))}</b><span class="tag ${t.ok?'':'fail'}">${t.ok?(t.law?t.total+' 组通过':'通过'):'未通过'}</span></div><p>${esc(t.law?t.ok?'整个整数区间都符合约束':X.ica.invoke(t.name,t.args)+' 得到 '+(t.error||t.actual):'预期 '+t.expected+'，得到 '+(t.error||t.actual))}</p></div>`).join('')}
   <h3 class="subsection">场景与调参</h3><p>填写 JSON。<code>trials</code> 记录步骤和预期，<code>explore</code> 可指定参数与候选值。</p>
   <textarea id="config" aria-label="场景配置" class="config" spellcheck="false">${esc(pretty({trials:p.trials,explore:p.explore}))}</textarea><button class="primary" data-act="config">更新验收并推演</button>
   <details><summary>示例格式</summary><pre class="data">${esc(pretty({trials:demos[2].trials,explore:demos[2].explore}))}</pre><p>可切换至星港防线查看完整的游戏、软件、网页验收。</p></details>`;
}
function past(){
  const me=log.at(-1)?.after;
  return `<div class="notice"><h2>${me?.accepted||0} 次采用 · ${me?.failed||0} 次方案未通过</h2><p>当前保留 ${me?.obligations?.length||0} 项验收，记录 ${me?.folds.length||0} 个相关节点的成功与失败。每个版本保留当时的规则。</p></div>
    ${log.length?'':'<p>推演后将在这里保留每次观察。</p>'}
    ${log.slice(-100).reverse().map(e=>`<div class="card"><div class="row"><b>#${e.id}　${esc(categories[e.type]||e.type)}</b><span class="sub">${esc(time(e.recordedAt))}</span></div>
    <p>${esc(e.why)}</p>${e.results?e.results.map(t=>`<div class="item"><span class="tag ${t.ok?'':'fail'}">${t.ok?'通过':'未通过'}</span> ${esc(t.label)}<p>${esc(t.why)}</p></div>`).join(''):''}
    ${e.proof?diff(e.proof.changes||[]):''}
    <details><summary>查看记录</summary><pre class="data">${esc(pretty({依据:e.basis,前项:e.parent,结论:e.decision,影响:e.impact,证据:e.proof,问题:e.issues,初筛:e.failures?.slice(0,3)}).slice(0,5200))}</pre></details>
    ${e.snapshot?`<button class="outline" data-restore="${e.id}">复验并恢复此版本</button>`:''}
    ${e.input||e.beforeSnapshot?`<button class="outline" data-old="${e.id}">导出当时的草稿</button>`:''}</div>`).join('')}
    <p>最近 100 条在此显示。完整备份包含所有记录，可从顶部导出。</p>`;
}
function draw(){
  for(const b of $('nav').children)b.classList.toggle('active',b.dataset.tab===tab);
  panel.innerHTML=({results,links,tests,past})[tab]();
}
async function adopt(id,restore=false){
  let v,why='';
  if(restore){
    if(!confirm('恢复时会同时切换到当时的源码和验收条件。当前草稿会存入新记录，继续吗？'))return;
  }else{
    const b=result.plan.branches.find(b=>b.id===id);
    if(b.removed?.length){why=prompt('将改变 '+b.removed.length+' 项已采用的验收条件。请写下原因。');if(!why?.trim())return;}
  }
  const turn=serial;src.readOnly=true;
  try{v=await send(restore?'restore':'commit',clone(p),id,why);}finally{src.readOnly=false;}
  if(turn!==serial)return;
  p=v.project;reset();saved='版本 #'+v.id+' 已复验并保存';select(Math.min(index,p.files.length-1));obs=await send('look',p);
  persist();showObs();go('results');say(saved);saved='';
}
panel.onclick=guard(async e=>{
  if(e.target?.dataset?.cell!=null)return inspectPoint(e);
  const el=e.target.closest('button');if(!el)return;
  const a=el.dataset;
  if(a.act==='see')return frame('程序预览 · 独立临时状态',exportHTML());
  if(a.act==='port')return offerCases();
  if(a.take)return adopt(a.take);
  if(a.restore)return adopt(+a.restore,true);
  if(a.old){const v=log.find(x=>x.id===+a.old);return saveFile(p.name+'-草稿-'+v.id+'.json',pretty(v.input||v.beforeSnapshot));}
  if(a.jump!=null){if(+a.jump<0)return go('tests');return select(+a.jump,+a.line);}
  if(a.act==='run')return study(false);
  if(a.act==='tests')return go('tests');
  if(a.act==='config'){
    let v;try{v=JSON.parse($('config').value);}catch{throw Error('场景配置不是有效的 JSON。');}
    if(!v||!Array.isArray(v.trials)||Object.keys(v).some(k=>!['trials','explore'].includes(k)))throw Error('请保留 trials 数组，调参时可添加 explore。');
    const next=S.project({...p,trials:v.trials,explore:v.explore}),parsed=S.diagnose(next);if(parsed.ast)S.witnesses(parsed);p=next;persist();return study(false);
  }
  if(a.answer!=null){
    const q=result.plan.question;
    const answer=a.answer==='other'?prompt('输入你期望的数值'):String(q.choices[+a.answer].value);
    if(answer==null)return;
    if(!answer.trim()||!Number.isFinite(Number(answer)))throw Error('请填写普通数值。');
    const turn=serial,reply=await send('answer',clone(p),Number(answer));
    if(turn!==serial)return;
    p=reply.project;select(reply.fileIndex);persist();return study(false);
  }
});
function exportHTML(){
  return XingExport(p.name,S.link(p).src,{},{engine:$('core').textContent,css:$('vstyle').textContent,host:$('host').textContent,views:$('views').textContent});
}
function frame(title,html){
  const timeView=['future','orders','race','physics'].includes(p.demo)&&!title.startsWith('单文件');
  $('close').textContent=timeView?'查看源码 ×':'关闭 ×';
  modal(timeView?'星流 0.10　/　'+p.name:title,'<iframe title="交互程序" sandbox="allow-scripts allow-downloads allow-modals"></iframe>',true);
  $('inside').querySelector('iframe').srcdoc=html;
}
on('preview',()=>frame('程序预览 · 独立临时状态',exportHTML()));
on('classic',()=>frame('单文件工作台 · 请导出后再关闭',classic));
on('save',()=>{
  modal('保存与导出','<h3>继续编写</h3><p>完整备份包含草稿、旧版本、失败记录和验收条件。与他人分享时可只导出当前项目。</p><button id="backup" class="primary">完整备份 .json</button><button id="data" class="outline">当前项目 .json</button><button id="single" class="outline">合并源码 .xing</button><h3 class="subsection">生成可运行程序</h3><p>独立 HTML 内含星流运行时，打开就能用。此操作导出当前编辑内容。</p><button id="program" class="primary">导出程序 .html</button><button id="old" class="outline">下载单文件工作台</button><p id="save-msg" class="alert"></p>');
  on('backup',()=>saveFile(p.name+'-备份.json',pretty({project:p,history:log})));
  on('data',()=>saveFile(p.name+'.json',pretty(p)));
  on('single',()=>saveFile(p.name+'.xing',S.link(p).src,'text/plain'));
  on('program',()=>{try{saveFile(p.name+'.html',exportHTML(),'text/html');}catch(e){$('save-msg').textContent=e.message;}});
  on('old',()=>saveFile('Xingliu-Classic.html',classic,'text/html'));
});
on('new',async()=>{
  const name=prompt('项目名称')?.trim();if(!name)return;
  if(projects().includes(name))throw Error('名称已存在，请使用其他名称。');
  persist();await open({project:{name,files:[{name:'主程序.xing',src:'函数 两倍(数) = 数 * 2\n样例 两倍(6) => 12\n保证 两倍(1..50) => 结果 > 数\n输出(两倍(6))'}]}});
});
on('file',()=>{
  let name=prompt('新文件名')?.trim();if(!name)return;if(!name.endsWith('.xing'))name+='.xing';
  p=S.project({...p,files:[...p.files,{name,src:''}]});select(p.files.length-1);changed();
});
on('rename',()=>{
  const a=prompt('填写新的文件名。清空名称可移除此文件。',p.files[index].name);if(a==null)return;
  const files=clone(p.files);
  if(!a.trim()){
    if(files.length===1)throw Error('项目需要至少一个文件。');
    if(!confirm('从当前草稿移除 '+files[index].name+'？'))return;
    files.splice(index,1);
  }else files[index].name=a.trim()+(a.trim().endsWith('.xing')?'':'.xing');
  p=S.project({...p,files});select(Math.min(index,files.length-1));changed();
});
on('import',()=>{$('picker').value='';$('picker').click();});
$('picker').onchange=guard(async()=>{
  const a=[...$('picker').files];if(!a.length)return;
  let v;
  if(a.length===1&&a[0].name.endsWith('.json')){
    const o=JSON.parse(await a[0].text());v=o.project?o:{project:o};
  }else{
    if(a.some(f=>!f.name.endsWith('.xing')))throw Error('请选择一个项目 JSON 或多份 .xing 源码。');
    v={project:{name:a[0].name.slice(0,-5),files:await Promise.all(a.map(async f=>({name:f.name,src:(await f.text()).replace(/^\uFEFF/,'')})))}};
  }
  v.project=S.project(v.project);const n=v.project.name;
  if(projects().includes(n)){
    let k=n+' 副本',i=1;while(projects().includes(k))k=n+' 副本 '+(++i);
    if(v.history?.length){
      S.session(n,v.history);
      v.history=v.history.map(e=>{const t={...e,project:k,after:{...e.after,project:k}};for(const f of ['input','snapshot','beforeSnapshot'])if(t[f])t[f].name=k;return t;});
    }
    v.project.name=k;
  }
  persist();await open(v);say('已作为独立项目导入。');
});
on('help',()=>{
  modal('在星流中编写与验证','<h3>三维游戏</h3><p>试试「逐暮」和「物理试验场」。在预览页点「查看源码」返回工作台。使用 场景3D 设置相机，在模型之后画按钮。定步更新 让物理按固定间隔运行，想象未来 可以预演碰撞。点「导出」选「导出程序」可生成包含运行时的 HTML。</p><h3>候选与回溯</h3><p>用「候选 路线 在 车道」让每条车道共用一套规则。结果.候选 是选中的值，结果.分支[i].判定 解释评分。游戏中用 保存时刻("起点") 记住当前帧。以后调用 回到时刻("起点",成绩)，恢复后第一帧可以用 回溯数据() 读取成绩。</p><h3>运行时决策</h3><p>「想象未来」让各方案从同一时刻出发。「每步」在方案执行后运行，「始终」逐步检查，「保证」只检查终点。「观察」生成轨迹，「优先」从上到下比较。选择「采用 首步」「采用 最优未来」或「采用 仅推演」。在预览里点方案，查看淘汰原因和所在行。</p><h3>主动发现分歧</h3><p>隐藏伤害中，所有测试都通过了。点橙色格查看输入与结果，选择你希望的行为。系统会加上样例并复验，确认后可以导出 Python 或 JavaScript 回归测试。</p><h3>用目标生成函数</h3><pre class="data">目标 箱数(件数 在 0..240) 最小 0..20 预算 0 => 结果 * 12 >= 件数</pre><p>声明可行结果和输入边界。预算只限制查表数据字节，超出输入范围会报错。在自动装箱示例中直接试用。</p><h3>一个完整的修改过程</h3><p>在星港防线查看第 7 行的反例，点推荐方案的“采用并复验”，再点“预览”。在历史页可以恢复已采用版本。要保留原始示例，可用下方按钮复制一份。</p><h3>给程序写规则</h3><pre class="data">函数 价格(件数) = 待补\n样例 价格(1) => 8\n样例 价格(2) => 16\n样例 价格(3) => 24\n保证 价格(0..20) => 结果 >= 0</pre><p>待补用于数值公式。保证检查含首尾的整数区间，全项目最多 4096 组。结果有歧义时，继续补样例。函数、动作和变量在整个项目共享命名空间。</p><h3>观察你的改动</h3><p>选集市结算比较运行耗时，选精准靠岸测试游戏参数。勾选“停笔后自动推演”可在修改后复测。Ctrl + Enter 也能启动。单文件工作台保留语法手册、动画调试和桌面导出。</p><h3>验证边界</h3><p>通过代表当前声明和有限回放相符。没有覆盖的输入、设备帧率和真实用户行为仍需测量。历史保存在本机，建议经常导出备份。</p>'+(example(p.name)?'<button class="outline" id="copy">复制初始示例</button>':''));
  if($('copy'))on('copy',async()=>{const project=clone(example(p.name));let i=1;while(projects().includes(project.name))project.name=p.name+' '+(++i);close();persist();await open({project},true);});
});
$('showcase').onclick=guard(async e=>{
  const scene=e.target?.dataset?.scene;if(!scene||busy)return;
  const demo=demos.find(d=>d.demo===scene);persist();
  const live=['race','physics'].includes(scene);
  if(p.name!==demo.name)await open(read(demo.name),!live);else if(!live)await study(false);
  if(['future','orders','fps','race','physics'].includes(scene))return frame('程序预览 · 独立临时状态',exportHTML());
  if(innerWidth<991)document.querySelector('.analysis').scrollIntoView({behavior:'smooth'});
});
guard(async()=>{
  const requested=typeof URLSearchParams!=='undefined'&&window.location?new URLSearchParams(window.location.search).get('demo'):null;
  const fixed=demos.find(d=>requested&&d.demo===requested);
  const last=store?.getItem(local+'last'),name=fixed?.name||(last&&projects().includes(last)?last:demos[0].name);
  const data=read(name),fresh=!store?.getItem(local+'p/'+name);
  await open(data,!['race','physics'].includes(fixed?.demo)&&(fresh||!!fixed||name===demos[0].name));
  if(['future','orders','race','physics'].includes(fixed?.demo)||fixed?.demo==='fps'&&fresh)frame('程序预览 · 独立临时状态',exportHTML());
})();
})();
