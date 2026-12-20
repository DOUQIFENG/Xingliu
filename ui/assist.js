function installAssistant(api){
  'use strict';
  const {$,node,source,project,read,write,stagePause,changeSource,toast,run,showCode,markStatus}=api;
  const core=Xingliu.ica,box=$('reason'),done=$('caseReport');
  let notice=null;
  let workspace='',session=core.session(),base='',draft='',steps=[],previous=null,active=false;
  const fmt=core.fmt;
  const quick=(title,fn,cls='ica-plain')=>{const b=node('button',title,cls);b.type='button';b.onclick=fn;return b;};
  const row=(...children)=>{const x=node('div',null,'ica-row');x.append(...children);return x;};
  const para=(s,cls='')=>node('p',s,cls);
  const badge=(s,cls='')=>node('span',s,'ica-chip '+cls);
  const logKey=()=> 'ica-hist:'+project();
  function history(){
    try{const items=JSON.parse(read(logKey(),'[]'));return items.filter(e=>typeof e?.note==='string').slice(-24);}catch(_){return [];}
  }
  function record(note){
    const list=history();if(list.at(-1)?.note===note)return;
    list.push({at:Date.now(),note:note.slice(0,260)});write(logKey(),JSON.stringify(list.slice(-24)));
  }
  function details(title,inside,parent=box){
    const d=node('details');d.append(node('summary',title));inside(d);parent.append(d);
  }
  function historyUI(parent=box){
    const hist=history();if(!hist.length)return;
    details('本项目的推演记录 · '+hist.length,d=>{
      for(const e of hist.reverse()){
        const stamp=new Date(e.at);
        const t=[stamp.getHours(),stamp.getMinutes(),stamp.getSeconds()].map(n=>String(n).padStart(2,'0')).join(':');
        d.append(para(t+'　'+e.note));
      }
      d.append(para('保留最近 24 条摘要。运行和导出不会包含这些记录。','ica-small'));
    },parent);
  }
  function reset(){
    active=false;box.hidden=done.hidden=true;
    $('think').setAttribute('aria-pressed','false');
    if(workspace!==project()){
      workspace=project();session=core.session();previous=null;
    }
    steps=[];draft=base='';
  }
  function label(r){return core.invoke(r.name,r.args);}
  function result(r){return r.error||fmt(r.actual);}
  function table(rows,parent){
    const grid=node('div',null,'ica-data');
    for(const r of rows){
      const cell=node('div');cell.append(node('code',label(r)),node('b','→  '+fmt(r.expected)));
      if(r.ok!=null)cell.append(node('span',r.ok?'通过':'得到 '+result(r),r.ok?'ica-ok':'ica-wrong'));
      else cell.append(node('span',r.line>base.split('\n').length||draft!==base&&steps.some(step=>step.key===r.key)?'补充':'第 '+r.line+' 行'));
      grid.append(cell);
    }
    parent.append(grid);
  }
  function choose(report,args,value){
    if(!active||source()!==base)return stale();
    try{
      const changed=core.addCase(draft,report.name,args,value);
      const key=JSON.stringify([report.name,...args]);
      steps.push({prev:draft,key});
      draft=changed;
      record('补充预期　'+core.invoke(report.name,args)+' → '+value);
      render();
    }catch(e){if(notice)notice.textContent=e.message;}
  }
  function stale(){
    reset();toast('源码有改动，请重新推演。');
  }
  function addForm(r){
    const section=node('details');section.append(node('summary','写入其他预期 / 另加一条样例'));
    const form=node('form',null,'ica-form'),inputs=[];
    const names=[...r.params,'应返回'];
    names.forEach((name,i)=>{
      const label=node('label',name),input=node('input');
      input.type='text';input.inputMode='decimal';input.required=true;input.setAttribute('aria-label',name);
      input.value=r.question&&i<r.params.length?String(r.question.args[i]):'';
      inputs.push(input);label.append(input);form.append(label);
    });
    const button=node('button','加入草稿复核','ica-secondary');button.type='submit';
    form.append(button);form.onsubmit=e=>{
      e.preventDefault();const vals=inputs.map(input=>input.value.trim()===''?NaN:Number(input.value));
      const expected=vals.pop();choose(r,vals,expected);
    };
    section.append(form);box.append(section);
  }
  function beforeAndAfter(r){
    const diff=node('div',null,'ica-diff');
    diff.append(node('code','−  '+r.range.old),node('code','+  '+r.patch.expr));box.append(diff);
    const note=steps.length?'另将 '+steps.length+' 条新样例写入源文件。':'';
    box.append(para('只改第 '+r.range.line+' 行的公式。'+note+'通过样例仍可能漏掉其他情况。'));
    const go=quick('采用并运行',()=>{
      if(!active||source()!==base)return stale();
      try{
        const next=session.apply(draft);
        previous={before:base,after:next,name:r.name};
        record('已采用　'+r.name+'　'+r.range.old+' → '+r.patch.expr+'，复核 '+r.patch.log.length+' 条样例');
        changeSource(next);run();
      }catch(e){if(notice)notice.textContent=e.message;}
    },'ica-primary');
    go.id='useSuggestion';
    box.append(go);
    if(r.affected.length>1)box.append(para('一起复核的函数　'+r.affected.join('、'),'ica-small'));
    details('查看验证结果 · '+r.patch.log.length+' 条',d=>table(r.patch.log,d));
  }
  function question(r){
    const q=r.question;
    if(!q){
      box.append(para('在本轮可试的输入里，仍有写法无法区分。请自己补充一个边界样例，或回到代码手写公式。'));
      for(const c of r.passed.slice(0,8))box.append(node('code',c.expr,'ica-expression'));
      return;
    }
    const field=node('div',null,'ica-q');
    const conditions=r.params.map((p,i)=>p+' = '+fmt(q.args[i])).join('，');
    field.append(node('h3',conditions),para('你希望「'+r.name+'」返回多少？'));
    const options=node('div',null,'ica-choices');
    for(const choice of q.choices){
      const b=quick('',()=>choose(r,q.args,choice.value),'ica-choice');
      b.append(node('strong',fmt(choice.value)),node('code',choice.exprs[0]+(choice.exprs.length>1?' 等 '+choice.exprs.length+' 种':'')),node('span','›'));
      options.append(b);
    }
    field.append(options);box.append(field);
    box.append(para('点一个结果补充预期。此时源码保持原样，也可以自己填写其他结果。','ica-small'));
  }
  function render(){
    if(source()!==base)return stale();
    const t=performance.now();
    let r;
    try{r=session.plan(draft);}
    catch(e){
      box.replaceChildren(node('h3','需要先检查代码'),para('第 '+(e.line||1)+' 行　'+e.message,'ica-wrong'),para(e.hint||''),quick('返回编辑',()=>showCode(e.line||1)));
      if(steps.length)box.append(quick('退回上一条样例',back));
      markStatus('待修正','error');return;
    }
    const ms=performance.now()-t;
    if(r.state==='satisfied'){reset();run();return;}
    box.replaceChildren();$('results').scrollTop=0;
    const heading=row(badge('ICA ZERO','ica-mode'),node('small','代码推演'),node('span',null,'spacer'),node('small',ms.toFixed(1)+' ms'));
    box.append(heading);
    if(r.state==='empty'){
      markStatus('等待样例','stale');
      box.append(node('h2','先告诉星流输入和结果'),para('一行表达式和两条以上数值样例就可以开始。将函数体写成“待补”，或提供一段需要修正的公式。'),node('pre','函数 费用(件数) = 待补\n样例 费用(1) => 8\n样例 费用(3) => 24','ica-example'),quick('新建样例函数',api.newFormula,'ica-primary'),quick('返回编辑',()=>showCode(1)));return;
    }
    const lines=r.rows.filter(c=>c.name===r.name);
    const title={ambiguous:'还需确认一个结果',ready:r.previous.length?'找到可通过样例的修正':'找到符合样例的公式',insufficient:'再给一个不同的输入',unknown:'目前的公式都不符合'}[r.state];
    const state={ambiguous:'待确认',ready:'待采用',insufficient:'样例不足',unknown:'未找到'}[r.state];
    markStatus(state,r.state==='ready'?'ok':'stale');
    box.append(node('h2',title),node('code',core.invoke(r.name,r.params),'ica-sig'));
    if(r.diagnosis)box.append(para(r.diagnosis));
    if(r.previous.length){
      const f=r.previous[0];box.append(para('原公式在 '+label(f)+' 返回 '+result(f)+'，要求 '+fmt(f.expected)+'。','ica-wrong'));
      if(r.previous.length>1)details('原来未通过的 '+r.previous.length+' 条样例',d=>table(r.previous,d));
    }
    if(r.state==='insufficient'){
      box.append(para('单个输入无法约束一条公式。请再加一组输入与对应结果。'));
    }else{
      box.append(para('核对 '+r.rows.length+' 条样例，在 '+r.tested+' 种写法中留下 '+r.passed.length+' 种。'+(r.ignored?' 去重 '+r.ignored+' 条。':''),'ica-meta'));
      record('推演「'+r.name+'」　'+r.rows.length+' 条样例，排除 '+r.rejected.length+' 种，保留 '+r.passed.length+' 种');
      if(r.state==='ready')beforeAndAfter(r);
      else if(r.state==='ambiguous')question(r);
      else box.append(para('这组样例超出了当前搜索范围，或与其他函数的要求冲突。可以查看反例，再修改公式或样例。','ica-wrong'));
    }
    if(steps.length)box.append(quick('↶  撤回上次回答',back));
    const message=node('p','','ica-wrong');notice=message;message.id='caseMessage';message.setAttribute('role','alert');box.append(message);
    if(r.state!=='unknown')addForm(r);
    const summary='输入与预期 · '+r.rows.length+' 条';
    details(summary,d=>table(r.rows,d));
    if(r.rejected.length)details('已排除的写法 · '+r.rejected.length+' 种',d=>{
      d.append(para('每种写法列出第一个反例。'+(r.reused?'本轮复用了 '+r.reused+' 条仍适用的失败记录。':'不符合样例的写法不会写入源码。')));
      for(const item of r.rejected){
        const e=item.why,el=node('div',null,'ica-reject');
        el.append(node('code',item.expr),para(label(e)+'　期望 '+fmt(e.expected)+'　实际 '+result(e)));
        d.append(el);
      }
    });
    historyUI();
    box.append(quick('返回第 '+r.range.line+' 行编辑',()=>showCode(r.range.line)));
    box.append(para('本地规则搜索 · 只支持 1 至 3 个数值参数的单行公式。','ica-small'));
  }
  function back(){
    if(!steps.length)return;
    draft=steps.pop().prev;record('撤回补充预期，按剩余样例重新检查');render();
  }
  function explore(){
    if(active&&source()===base){stagePause();return;}
    reset();stagePause();base=draft=source();active=true;
    box.hidden=false;$('think').setAttribute('aria-pressed','true');
    render();
  }
  function verified(src){
    if(!/(?:样例|expect|保证|ensure)/u.test(src))return;
    const log=core.check(src).log;if(!log.length)return;
    const matched=previous&&previous.after===src;
    done.replaceChildren();
    const badgeEl=node('strong','✓  '+log.length+' 条样例通过','ica-ok');
    const top=row(badgeEl,node('span',null,'spacer'));
    if(matched)top.append(quick('撤回补全',()=>{
      if(source()!==previous.after)return stale();
      record('撤回「'+previous.name+'」的代码补全，恢复之前的源码');
      const original=previous.before;previous=null;changeSource(original);run();
    }));
    done.append(top);
    if(matched)done.append(node('code',src.split('\n').find(s=>s.includes(previous.name)&&/^\s*(函数|fn)\s/.test(s))||previous.name,'ica-final'));
    details('查看复核记录',d=>{table(log,d);historyUI(d);},done);done.hidden=false;
  }
  return {reset,explore,verified,get active(){return active;}};
}
