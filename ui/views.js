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
  return {markup,mount,tabs,title,key,legacyKey,storage,esc};
});
