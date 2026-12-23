/* Semantic renderer. Only tags and attributes declared by this module can be emitted. */
(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../engine'));
  else root.XingViews=factory(root.Xingliu);
})(globalThis,function(L){
  'use strict';
  const title={game:'游戏',app:'软件',web:'网页'};
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
  function markup(nodes){
    return nodes.map(n=>{
      const k=n.kind,label=esc(n.label);
      const tag={title:'h1',heading:'h2',paragraph:'p',badge:'small',row:'div',columns:'div',card:'section'}[k];
      if(tag)return '<'+tag+' class="x-'+k+'">'+(n.children?markup(n.children):label)+'</'+tag+'>';
      const action=' data-event="'+n.id+'"';
      switch(k){
        case 'stat':return '<div class="x-stat"><span>'+label+'</span><strong>'+esc(n.value)+'</strong></div>';
        case 'progress':return '<progress aria-label="进度" max="'+n.max+'" value="'+n.value+'"></progress>';
        case 'link':return '<a href="'+esc(n.url)+'" rel="noopener noreferrer">'+label+'</a>';
        case 'input':return '<input type="text" maxlength="64000" aria-label="'+esc(n.placeholder)+'" placeholder="'+esc(n.placeholder)+'" value="'+label+'"'+action+'>';
        default:return '<button type="button" class="x-'+k+'"'+action+'>'+label+'</button>';
      }
    }).join('');
  }
  function mount(vm,node,stage){
    node.hidden=!vm.visual;if(!vm.visual){node.replaceChildren();return;}
    node.className='x-surface x-'+vm.current.kind;
    node.innerHTML=markup(vm.ui);
    node.querySelectorAll('[data-event]').forEach(el=>{
      const id=Number(el.dataset.event);
      if(el.tagName==='INPUT') {
        el.oninput=()=>stage.dispatch(id,el.value);
        el.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing)el.parentElement.querySelector('button.x-button')?.click();};
      }else el.onclick=()=>stage.dispatch(id);
    });
  }
  function tabs(vm,nav,stage) {
    nav.hidden=vm.views.length<2;
    nav.replaceChildren();
    if(nav.hidden)return;
    for(const s of vm.views){
      const btn=document.createElement('button');
      btn.type='button';btn.textContent=title[s.kind];btn.title=s.name;btn.dataset.kind=s.kind;
      btn.setAttribute('aria-pressed',String(s.kind===vm.current.kind));
      btn.onclick=()=>{if(vm.current.kind!==s.kind)stage.select(s.kind);};nav.append(btn);
    }
  }
  const key=(name,src,p)=>'xingliu-state:05:'+L.storageIdentity(name,src,p);
  // Look up the exact legacy revision only when the new slot has never been used.
  function legacyKey(name,src){
    let h=2166136261;
    for(let i=0;i<src.length;i++)h=Math.imul(h^src.charCodeAt(i),16777619);
    return 'xingliu-state:02:'+name+':'+(h>>>0).toString(36);
  }
  function storage(name,src,p){
    if(p&&!p.body.some(b=>b.memory))return {};
    return {key:key(name,src,p),legacyKey:legacyKey(name,src)};
  }
  // Render source-defined decisions only. The game and shipping demos use this same viewer.
  function decision(v,node){
    const d=v.decision();
    node.hidden=!d;
    if(!d){node.replaceChildren();node.onclick=null;return;}
    const rows=d.分支,colors=['#ffb178','#7ee7c7','#abacff','#7dc7ff','#feb0ce','#d7dc87'];
    let chosen=Math.max(0,rows.findIndex(x=>x.名称===d.方案));
    const keys=[];
    const parts=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)?x:{观测:x};
    const fmt=x=>typeof x==='number'?String(+x.toPrecision(7)):typeof x==='string'?x:JSON.stringify(x);
    const show=x=>esc(fmt(x)?.slice(0,140));
    for(const row of rows)for(const p of row.轨迹){
      for(const [k,value] of Object.entries(parts(p.观测)))if(typeof value==='number'&&!keys.includes(k)&&keys.length<8)keys.push(k);
    }
    let column=0;
    const color=i=>colors[i%colors.length];
    const xAt=step=> (d.步数===1?170:34+276*(step-1)/(d.步数-1));
    const clock=i=>d.按步?'第 '+i+' 步':fmt(i*d.每步秒数)+' s';
    function chart(){
      if(!keys.length)return '';
      const metric=keys[column],val=p=>parts(p.观测)[metric],points=rows.flatMap(r=>r.轨迹.map(val)).filter(Number.isFinite);
      const low=Math.min(0,...points),high=Math.max(1,...points),mid=high/2+low/2;
      const yAt=n=>119-98*((n/2-low/2)/(high/2-low/2));
      const ticks=d.步数<=6?Array.from({length:d.步数},(_,i)=>i+1):[1,Math.round(d.步数/2),d.步数];
      const grid=[low,mid,high].map(n=>`<path d="M34 ${yAt(n)}H315" stroke="#314253" stroke-dasharray="3 3"/><text x="25" y="${yAt(n)+4}" text-anchor="end">${show(n)}</text>`).join('');
      const labels=ticks.map(i=>`<text x="${xAt(i)}" y="143" text-anchor="middle">${clock(i)}</text>`).join('');
      const lines=rows.map((r,i)=>{
        const dots=r.轨迹.filter(p=>Number.isFinite(val(p)));
        const xy=p=>xAt(p.步)+','+yAt(val(p));
        const marks=dots.filter((p,j)=>dots.length<=12||j===0||j===dots.length-1).map(p=>{
          const x=xAt(p.步),y=yAt(val(p));
          return p.步===r.淘汰步?`<path d="M${x-4} ${y-4}l8 8m-8 0l8-8" stroke-width="3"/>`:`<circle cx="${x}" cy="${y}" r="3.5" stroke-width="2" fill="#111c2d"/>`;
        }).join('');
        return `<g stroke="${color(i)}" opacity="${i===chosen?1:.58}"><polyline points="${dots.map(xy).join(' ')}" stroke-width="${i===chosen?3.5:2}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>${marks}</g>`;
      });
      lines.push(lines.splice(chosen,1)[0]);
      return `<div class="graph-title"><strong>各方案的预测值</strong><div>${keys.map((k,i)=>`<button data-metric="${i}" aria-pressed="${i===column}">${esc(k)}</button>`).join('')}</div></div><svg role="img" aria-label="各方案的${esc(metric)}变化" viewBox="0 0 340 154">${grid}${labels}${lines.join('')}</svg>`;
    }
    function draw(){
      const r=rows[chosen],header=d.成功?(d.已执行步数?'已采用':'仅推演')+' · '+d.方案:'所有方案均未通过';
      const total=d.按步?d.步数+' 步':fmt(d.每步秒数*d.步数)+' 秒';
      const desc='推演 '+total+'，'+(d.已执行步数?'已执行 '+d.已执行步数+' 步':'未改变状态');
      const note=r.通过?(d.方案===r.名称?'按优先条件选中':esc(r.判定||'通过约束，未胜出'))+'　评分 '+r.评分.map(show).join(' / '):
        '第 '+r.淘汰步+' 步淘汰 · '+esc(r.原因)+'（第 '+r.行+' 行）';
      const table=r.轨迹.map(p=>`<div class="track-row"><time>${clock(p.步)}</time><span>${Object.entries(parts(p.观测)).map(([k,value])=>`<span>${esc(k)} <b>${show(value)}</b></span>`).join('')}</span></div>`).join('');
      node.innerHTML=`<div class="monitor-title"><span>ICA　/　决策回放</span><small>${esc(desc)}</small></div>
        <h2 aria-live="polite">${esc(header)}</h2>
        <div class="prefs">${d.优先级.map(esc).join('　→　')}</div>
        <div class="routes">${rows.map((row,i)=>`<button type="button" data-plan="${i}" style="--h:${color(i)}" aria-pressed="${chosen===i}"><i></i>${esc(row.名称)}<small>${row.通过?(row.名称===d.方案?'选中 · ':'评分 ')+show(row.评分[0]):'第 '+row.淘汰步+' 步淘汰'}</small></button>`).join('')}</div>
        ${chart()}<div class="why" style="--h:${color(chosen)}"><b>${esc(r.名称)}</b>　${note}</div>
        <div class="track-table">${table}</div>`;
    }
    node.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b.dataset.plan!=null)chosen=+b.dataset.plan;
      else if(b.dataset.metric!=null)column=+b.dataset.metric;
      else return;
      draw();
    };
    draw();
  }
  return {markup,mount,tabs,title,key,legacyKey,storage,esc,decision};
});
