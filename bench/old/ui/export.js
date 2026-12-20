(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../engine'),require('./views'));
  else root.XingExport=factory(root.Xingliu,root.XingViews);
})(globalThis,function(L,V){
  'use strict';
  function play(bundle) {
    const by=id=>document.getElementById(id);
    const params=Object.assign(Object.create(null),bundle.params);
    const key=XingViews.key(bundle.name,bundle.source);
    let last=null,signature='',timer=0;
    function warn(msg){clearTimeout(timer);by('warn').textContent=msg;by('warn').hidden=false;timer=setTimeout(()=>by('warn').hidden=true,3500);}
    function update(vm,first){
      if(first){
        const singleWeb=vm.current?.kind==='web'&&vm.views.length===1;
        by('head').hidden=singleWeb;document.body.classList.toggle('site',singleWeb);
        XingViews.tabs(vm,by('tabs'),stage);XingViews.mount(vm,by('surface'),stage);
        by('name').textContent=vm.current?.name||bundle.name;
        by('view').hidden=!vm.drawing&&!vm.animated;
        by('play').hidden=!vm.animated;
        by('play').textContent='暂停';
        by('error').textContent='';
        const shape=JSON.stringify(vm.parameters.map(x=>[x.name,x.min,x.max,x.step]));
        if(shape!==signature){
          signature=shape;by('control').replaceChildren();
          for(const p of vm.parameters){
            const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('b');
            input.type='range';input.min=p.min;input.max=p.max;input.step=p.step;input.value=p.value;
            label.append(p.name,input,out);out.textContent=p.value;
            input.oninput=()=>{params[p.name]=+input.value;out.textContent=input.value;run(vm.current?.kind);};
            by('control').append(label);
          }
        }
      }
      if(!stage.storageOK&&vm.memory.size)by('storage').hidden=false;
      const s=vm.output.join('\n');if(s!==last){last=s;by('out').textContent=s;by('out').hidden=!s;}
    }
    const stage=XingHost.stage(by('view'),update,(e,fatal)=>{
      if(!fatal){warn(e.message);return;}
      by('error').textContent=e.format?e.format(bundle.source):e.message;by('play').hidden=true;
    });
    function run(view=bundle.view){stage.start(bundle.source,params,true,{key,view});}
    by('play').onclick=()=>{stage.playing?stage.pause():stage.play();by('play').textContent=stage.playing?'暂停':'继续';};
    by('reset').onclick=()=>run(stage.vm?.current?.kind||bundle.view);
    run();
  }
  return function(name,source,params,files,view){
    const vm=L.run(source,{params,view});
    if(vm.animated)vm.frame(0);
    const label=V.esc(vm.current?.name||name),site=vm.current?.kind==='web'&&vm.views.length===1;
    const initial=vm.visual?V.markup(vm.ui):'';
    const data=JSON.stringify({name,source,params,view}).replace(/</g,'\\u003c');
    const css='*{box-sizing:border-box}body{margin:0;background:#0d1017;color:#eef1fc;font:15px system-ui,sans-serif}main{container-type:inline-size;width:min(94%,810px);margin:3vh auto}header,label,footer{display:flex;align-items:center;gap:12px}#name{font-size:18px;flex:1}header{margin-bottom:16px}i,b{color:#7ce7cc;font-style:normal}button{font:inherit;color:inherit;background:#202739;border:1px solid #3d4554;border-radius:9px;padding:8px 14px;cursor:pointer}canvas{display:block;width:100%;aspect-ratio:3/2;touch-action:none;border-radius:14px;outline:none}pre{font:16px/1.7 monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#141b29;border-radius:14px;padding:18px}#error{color:#ffa397}pre:empty,footer:empty{display:none}footer{flex-wrap:wrap;margin:18px 0}label{flex:1 1 200px;padding:12px 16px;background:#1a2030;border-radius:10px}label input{min-width:66px;flex:1;accent-color:#75e8c9;width:90px}#warn{position:fixed;bottom:28px;left:50%;transform:translateX(-50%);background:#f0bd77;color:#34260f;padding:12px 20px;border-radius:10px;min-width:200px;text-align:center}#storage{color:#ffc18d}#tabs{margin:0 0 15px}.site{background:#101631}.site main{width:100%;max-width:1210px;margin:auto}.site #surface{min-height:100dvh;border:0;padding-inline:clamp(18px,8cqw,110px);border-radius:0}.site .x-paragraph{flex:0 1 auto}.site .x-card{max-width:640px}.site .x-stat{max-width:300px}.site .x-row .x-paragraph{text-align:center;min-width:72px}@media(max-height:520px) and (orientation:landscape){main{max-width:112vh;margin:0 auto}header{margin:0}}';
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+label+'</title>'+
     '<style>'+files.css+'\n'+css+'</style></head><body'+(site?' class="site"':'')+'>'+
     '<main><header id="head"'+(site?' hidden':'')+'><i>✦</i><strong id="name">'+label+'</strong><button id="play" hidden>暂停</button><button id="reset">重新运行</button></header><nav class="x-tabs" id="tabs" hidden></nav>'+
     '<article id="surface" '+(vm.visual?'class="x-surface x-'+vm.current.kind+'"':'hidden')+'>'+initial+'</article>'+
     '<canvas id="view" tabindex="0" aria-label="画布" hidden></canvas><pre id="out">'+V.esc(vm.output.join('\n'))+'</pre><pre id="error"></pre><footer id="control"></footer><p id="storage" hidden>浏览器未启用本地存储，关闭后进度可能丢失。</p></main><div role="status" id="warn" hidden></div>'+
     '<script>'+files.engine+'\n'+files.host+'\n'+files.views+'\n;('+play.toString()+')('+data+');<\/script></body></html>';
  };
});
