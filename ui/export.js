(function(root,factory){
  if(typeof module==='object'&&module.exports)module.exports=factory(require('../engine'),require('./views'));
  else root.XingExport=factory(root.Xingliu,root.XingViews);
})(globalThis,function(L,V){
  'use strict';
  function play(bundle,compiled) {
    const by=id=>document.getElementById(id);
    const params=Object.assign(Object.create(null),bundle.params);
    const keys=XingViews.storage(bundle.name,bundle.source,compiled||Xingliu.compile(bundle.source));
    let immersive=false;
    let rendered=null,last=null,signature='',timer=0;
    function warn(msg){clearTimeout(timer);by('warn').textContent=msg;by('warn').hidden=false;timer=setTimeout(()=>by('warn').hidden=true,3500);}
    function update(vm,first){
      if(first){
        const singleWeb=vm.current?.kind==='web'&&vm.views.length===1;
        immersive=!!vm.scene3&&vm.views.length<=1&&!vm.parameters.length;
        document.body.classList.toggle('immersive',immersive);
        by('head').hidden=singleWeb;document.body.classList.toggle('site',singleWeb);
        XingViews.tabs(vm,by('tabs'),stage);XingViews.mount(vm,by('surface'),stage);
        by('name').textContent=vm.current?.name||bundle.name;
        by('view').hidden=!vm.drawing&&!vm.animated;
        by('play').hidden=!vm.animated;by('rewind').hidden=!vm.track;
        by('play').textContent='暂停';
        by('error').textContent='';
        const shape=JSON.stringify(vm.parameters.map(x=>[x.name,x.min,x.max,x.step]));
        if(shape!==signature){
          signature=shape;by('control').replaceChildren();
          for(const p of vm.parameters){
            const label=document.createElement('label'),input=document.createElement('input'),out=document.createElement('b');
            input.type='range';input.min=p.min;input.max=p.max;input.step=p.step;input.value=p.value;
            label.append(p.name,input,out);out.textContent=p.value;
            input.oninput=()=>{
              params[p.name]=+input.value;out.textContent=input.value;
              if(stage.vm?.rewindable){stage.vm.tune({[p.name]:+input.value});if(!stage.playing){stage.play();by('play').textContent='暂停';}}
              else run(vm.current?.kind);
            };
            if(bundle.source.includes('想象未来')){
              const wrap=document.createElement('div');wrap.className='stepper';
              const btn=(sign,word,icon)=>{
                const b=document.createElement('button');b.type='button';b.textContent=icon;
                b.setAttribute('aria-label',word+p.name);
                b.onclick=()=>{input.value=Math.min(p.max,Math.max(p.min,+input.value+sign*p.step));input.oninput();};
                return b;
              };
              wrap.append(btn(-1,'降低','−'),label,btn(1,'增加','＋'));by('control').append(wrap);
            }else by('control').append(label);
          }
        }
      }
      if(!immersive&&rendered!==vm.lastFuture){
        rendered=vm.lastFuture;
        XingViews.decision(vm,by('timeline'));
        document.body.classList.toggle('with-timeline',!!rendered);
      }
      if(vm.performance){
        const q=vm.performance,d=by('perf');d.hidden=!vm.animated;
        const line=(q.fps==null?'正在测量帧率':'实测 '+q.fps+' FPS')+'　目标 '+q.target+'　画布 '+Math.round(q.scale*720)+' × '+Math.round(q.scale*480)+'　调节 '+q.switches+' 次';
        if(d.textContent!==line)d.textContent=line;
      }
      if(!stage.storageOK&&vm.memory.size)by('storage').hidden=false;
      const s=vm.output.join('\n');if(s!==last){last=s;by('out').textContent=s;by('out').hidden=!s;}
    }
    const stage=XingHost.stage(by('view'),update,(e,fatal)=>{
      if(!fatal){warn(e.message);return;}
      by('error').textContent=e.format?e.format(bundle.source):e.message;by('play').hidden=true;
    });
    function run(view=bundle.view){stage.start(compiled||bundle.source,params,true,{...keys,view,history:360});}
    by('expand').onclick=async()=>{
      try{
        if(!document.fullscreenElement)await document.documentElement.requestFullscreen();
        if(screen.orientation?.lock)await screen.orientation.lock('landscape');
      }catch(_){warn('请将手机横过来，并允许自动旋转');}
      by('view').focus({preventScroll:true});
    };
    by('rewind').onclick=()=>{
      const game=stage.vm,elapsed=game.rewind(3);
      if(!elapsed){warn(game.historyError||'暂无可回退的画面。');return;}
      for(const p of game.parameters){
        const el=by('control').children[game.parameters.indexOf(p)];
        if(el){el.querySelector('input').value=p.value;el.querySelector('b').textContent=p.value;}
        params[p.name]=p.value;
      }
      update(game,false);warn('已回退 '+elapsed.toFixed(1)+' 秒');
    };
    by('play').onclick=()=>{stage.playing?stage.pause():stage.play();by('play').textContent=stage.playing?'暂停':'继续';};
    by('reset').onclick=()=>run(stage.vm?.current?.kind||bundle.view);
    run();
  }
  return function(name,source,params,files,view){
    const program=L.compile(source);
    const vm=L.run(program,{params,view});
    const packed=L.factorySource(program)||'null';
    const label=V.esc(vm.current?.name||name),site=vm.current?.kind==='web'&&vm.views.length===1;
    const initial=vm.visual?V.markup(vm.ui):'';
    const data=JSON.stringify({name,source,params,view}).replace(/</g,'\\u003c');
    const css='*{box-sizing:border-box}body{margin:0;background:#0d1017;color:#eef1fc;font:15px system-ui,sans-serif}main{container-type:inline-size;width:min(94%,810px);margin:3vh auto}header,label,footer{display:flex;flex-wrap:wrap;align-items:center;gap:12px}#name{font-size:18px;flex:1}header{margin-bottom:16px}i,b{color:#7ce7cc;font-style:normal}button{font:inherit;color:inherit;background:#202739;border:1px solid #3d4554;border-radius:9px;padding:8px 14px;cursor:pointer}canvas{display:block;width:100%;aspect-ratio:3/2;touch-action:none;border-radius:14px;outline:none}pre{font:16px/1.7 monospace;white-space:pre-wrap;overflow-wrap:anywhere;background:#141b29;border-radius:14px;padding:18px}#error{color:#ffa397}pre:empty,footer:empty{display:none}footer{flex-wrap:wrap;margin:18px 0}label{flex:1 1 200px;padding:12px 16px;background:#1a2030;border-radius:10px}label input{min-width:66px;flex:1;accent-color:#75e8c9;width:90px}#warn{position:fixed;bottom:28px;left:50%;transform:translateX(-50%);background:#f0bd77;color:#34260f;padding:12px 20px;border-radius:10px;min-width:200px;text-align:center}#storage{color:#ffc18d}#tabs{margin:0 0 15px}.site{background:#101631}.site main{width:100%;max-width:1210px;margin:auto}.site #surface{min-height:100dvh;border:0;padding-inline:clamp(18px,8cqw,110px);border-radius:0}.site .x-paragraph{flex:0 1 auto}.site .x-card{max-width:640px}.site .x-stat{max-width:300px}.site .x-row .x-paragraph{text-align:center;min-width:72px}@media(max-height:520px) and (orientation:landscape){main{max-width:112vh;margin:0 auto}header{margin:0}}';
    const gameCSS=`#expand{display:none}body.immersive{background:#090e19;display:grid;min-height:100vh;min-height:100dvh;place-content:center;overscroll-behavior:none}
    .immersive main{margin:0 auto;width:min(100vw,150vh);width:min(100vw,150dvh);max-width:none}
    .immersive #view{border-radius:0;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
    .immersive #head,.immersive #perf{display:none}
    .immersive #error:not(:empty){position:fixed;inset:12px;overflow:auto}
    @media(orientation:portrait){.immersive #stagearea{display:flex;flex-direction:column}
    .immersive #head{order:5;display:flex;justify-content:center;gap:8px;font-size:14px;margin:18px 0 0}
    .immersive #head i,.immersive #head #name,.immersive #head #reset,.immersive #head #play{display:none}
    .immersive #expand{display:block;color:#081625;background:#ffe390;font-weight:650}
    .immersive #head:after{content:'建议横屏体验';flex-basis:100%;text-align:center;color:#a4aec4;margin-top:6px}}
    `;
    return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>'+label+'</title>'+
     '<style>'+files.css+'\n'+css+gameCSS+'</style></head><body'+(site?' class="site"':'')+'>'+
     '<main><div id="stagearea"><header id="head"'+(site?' hidden':'')+'><i>✦</i><strong id="name">'+label+'</strong><button id="expand">横屏全屏</button><button id="rewind" hidden>回退 3 秒</button><button id="play" hidden>暂停</button><button id="reset">重新运行</button></header><nav class="x-tabs" id="tabs" hidden></nav>'+
     '<article id="surface" '+(vm.visual?'class="x-surface x-'+vm.current.kind+'"':'hidden')+'>'+initial+'</article>'+
     '<canvas id="view" tabindex="0" aria-label="画布" hidden></canvas><p id="perf" style="margin:8px 0;color:#ace7d8;font-size:13px" hidden></p><pre id="out">'+V.esc(vm.output.join('\n'))+'</pre><pre id="error"></pre><footer id="control"></footer><p id="storage" hidden>浏览器未启用本地存储，关闭后进度可能丢失。</p></div><aside aria-label="决策回放" id="timeline" hidden></aside></main><div role="status" id="warn" hidden></div>'+
     '<script>'+files.engine+'\n'+files.host+'\n'+files.views+'\n;('+play.toString()+')('+data+','+packed+');<\/script></body></html>';
  };
});
