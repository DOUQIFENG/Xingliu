// The grid encodes tested inputs, never a posterior probability or a correctness score.
function auditHead(f){
  
  const [row,col]=f.domain||[],width=col?col[1]-col[0]+1:1;
  const grid=f.pairs&&row&&col&&width<=40&&(row[1]-row[0])<36;
  const dots=grid?f.mask.split('').map((bit,i)=>`<i class="${bit==='1'?'hit':''}" data-cell="${i}"></i>`).join(''):'';
  const source=f.alternatives[0],first=f.question.args;
  return `<section class="audit"><div class="row"><span class="eyebrow">通过后再检查</span><span class="gap"></span><span class="tag">${obs.passed}/${obs.total} 已通过</span></div>
    <h2>${f.total} 组输入里，有 <em>${f.disagreements}</em> 组结果不同</h2>
    <p>两种写法都通过了现有验收。${f.alternatives.length>1?'还有其他可行写法。':''}选一个符合你本意的结果。</p>
    <div class="rulepair"><span>当前</span><code>${esc(f.current)}</code><span>备选</span><code>${esc(source.expr)}</code></div>
    ${grid?`<div class="heat"><div class="row"><b>${esc(f.parameters[0])} ${row[0]}–${row[1]} ↓</b><span class="sub"><i></i>有分歧</span></div>
      <div id="hotplot" aria-label="橙色表示有分歧的输入" style="--cols:${width}">${dots}</div>
      <div class="plotcap">${esc(f.parameters[1])} ${col[0]}–${col[1]} →</div><div id="inspect">点橙色格查看这一组的两个结果</div>
    </div>`:''}
    <div class="ask"><h3>${esc(X.ica.invoke(f.name,first))} 应该得到多少？</h3>
    <div class="row">${f.question.choices.map((c,i)=>`<button data-answer="${i}">${esc(c.value)}<small>${i===0?'当前写法':'备选写法'}</small></button>`).join('')}<button data-answer="other">自定义</button></div>
    <p>选择后将保存一条样例并复验。改动公式前仍需你确认。</p></div></section>`;
}
function objectiveCards(){
  const goals=obs?.goals||[];
  if(!goals.length)return '';
  return `<div class="row headline"><b>已从目标生成 ${goals.length} 个函数</b><button class="primary" data-act="see">运行程序</button></div>`+goals.map(g=>`<div class="card goalcard">
   <div class="row"><b>${esc(g.name)}　·　${g.min?'最小':'最大'}可行结果</b><span class="tag">${g.count} 组逐一复验</span></div>
   <code class="goalexpr">${esc(g.title)}</code>
   <p>查表预算 ${g.budget} B，优先${g.prefer}。枚举 ${g.checks.toLocaleString()} 次候选结果。</p>
   <table class="plans"><thead><tr><th>实现方式</th><th>表数据</th><th>每次调用</th><th>结论</th></tr></thead><tbody>${g.plans.map(m=>`<tr ${m.method===g.method?'class="selected"':''}><td>${m.method==='formula'?'公式':m.method==='table'?'查表':'分段查找'}</td><td>${m.bytes} B</td><td>${m.ns!=null?m.ns+' ns':'—'}</td><td>${!m.feasible?(m.bytes>g.budget?'超预算':'不一致'):m.method===g.method?'采用':'可行'}</td></tr>`).join('')}</tbody></table>
   <details><summary>求解记录与计量</summary><p>输入范围 ${esc(g.vars.map((n,i)=>n+' '+g.domains[i].join('..')).join('，'))}。尝试 ${g.tried} 条公式。预算仅计算整数表。耗时是本设备首次求解时，逐项执行候选函数的 5 轮批量中位数，不含屏幕绘制。不可测时优先速度采用静态代价估算。</p>
   ${g.retired.map(r=>`<p>排除 ${esc(r.formula)}，在 ${esc(X.ica.invoke(g.name,r.args))} 得到 ${esc(r.actual)}，要求 ${esc(r.expected)}。</p>`).join('')}</details>
  </div>`).join('');
}
function portability(){
  if(!obs?.previous||obs.invalid||!obs.ok||!obs.total||result?.plan.audit?.finding)return '';
  return '<div class="card bridge"><h3>用现有项目跑同一批测试</h3><p>把已确认的输入和结果带回你的项目。代码保留在本机，不用安装星流。</p><button class="outline" data-act="port">导出 Python / JavaScript 测试</button></div>';
}
function offerCases(){
  if(!obs?.previous||obs.invalid||!obs.ok)throw Error('请先采用并复验当前版本。');
  const items=S.snapshots(p);
  if(!items.length)throw Error('先添加数值样例、保证或目标。');
  modal('导出对照测试',`<p>选择一个已验证函数。导出文件只包含测试数据和运行代码。它能发现结果与当前版本之间的差异，无法证明你的业务要求完整。</p>
    <select id="outputFunction" class="outline">${items.map((a,i)=>`<option value="${i}">${esc(a.name)} · ${a.rows.length} 组输入</option>`).join('')}</select>
    <div class="row"><button id="python" class="primary">Python</button><button id="javascript" class="primary">JavaScript</button><button id="asjson" class="outline">JSON</button></div>
    <p>把文件放到你的项目目录。下面的示例测试 battle 模块里的 damage 函数，替换成自己的模块名和函数名即可。</p>
    <pre class="data">python check_xingliu.py battle damage\nnode check_xingliu.mjs ./battle.mjs damage</pre>`);
  for(const [button,lang,ext] of [['python','py','py'],['javascript','js','mjs'],['asjson','json','json']]){
    on(button,()=>saveFile('check_xingliu.'+ext,S.portable(items[+$('outputFunction').value],lang),lang==='json'?'application/json':'text/plain'));
  }
}
function inspectPoint(e){
  const at=e.target?.dataset?.cell,f=result?.plan?.audit?.finding;
  if(at==null||!f||!$('inspect'))return;
  const pair=f.pairs?.find(z=>z[0]===Number(at)),[a,b]=f.domain,w=b[1]-b[0]+1;
  const x=a[0]+Math.floor(Number(at)/w),y=b[0]+Number(at)%w;
  $('inspect').textContent=X.ica.invoke(f.name,[x,y])+(pair?'　当前 '+pair[1]+'　备选 '+pair[2]:'　两种结果一致');
}
panel.onpointerover=inspectPoint;

