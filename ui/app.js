(function(){
  'use strict';
  const $=id=>document.getElementById(id);
  const element=(tag,text,cls)=>{const node=document.createElement(tag);if(cls)node.className=cls;if(text!=null)node.textContent=text;return node;};
  const src=$('source'),esc=XingViews.esc;
  const examples=new Map(samples.map(x=>[x.name,x]));
  const prefix='xingliu-02-',cache=new Map();
  let canSave=true;
  function get(k,fallback=null){if(cache.has(k))return cache.get(k);try{return localStorage.getItem(prefix+k)??fallback;}catch(_){canSave=false;return fallback;}}
  function put(k,v){cache.set(k,v);try{localStorage.setItem(prefix+k,v);}catch(_){canSave=false;}}
  let custom=[];
  try{custom=JSON.parse(get('custom','[]')).filter(x=>typeof x==='string');}catch(_){}
  const projects=()=>[...examples.keys(),...custom];
  let name='',lastRun='',runningCode=null,params=Object.create(null),badLine=0,badCol=0,signature='',outCache=null,traceCache='',rev=-1,toastTimer,restorePlay=false;
  const stage=XingHost.stage($('view'),update,onError);
  const mobile=()=>matchMedia('(max-width:780px)').matches;
  const saveKeys=()=>XingViews.storage(name,lastRun,runningCode);
  const sourceKey=()=> 'code:'+name;
  function toast(s){clearTimeout(toastTimer);$('toast').textContent=s;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3200);}
  function markStatus(label,type='ok'){$('status').textContent=label;$('status').dataset.type=type;}
  function show(which){
    document.body.dataset.view=which;
    if(which==='code'){
      if(mobile()){restorePlay=restorePlay||stage.playing;stage.pause();}
      requestAnimationFrame(sync);
    }else if(restorePlay&&src.value===lastRun&&!badLine){stage.play();restorePlay=false;status();}
  }
  function status(){
    if(assistant.active)return;
    const live=stage.playing,vm=stage.vm;
    $('stepback').hidden=!!badLine||!vm?.track;
    if(badLine){markStatus('出错','error');return;}
    if(src.value!==lastRun){markStatus('待运行','stale');return;}
    $('pause').hidden=!vm?.animated;
    $('pause').querySelector('use').setAttribute('href',live?'#i-pause':'#i-run');
    $('pause').title=live?'暂停':'继续';$('pause').setAttribute('aria-label',$('pause').title);
    markStatus(vm?.animated?(live?'运行中':'已暂停'):vm?.visual?'已就绪':'已完成',vm?.animated&&!live?'stale':'ok');
    $('status').title=vm?.backend==='js'?'JavaScript 编译运行':'兼容解释器';
  }
  function save(){
    put('last04',name);put(sourceKey(),src.value);
    $('saved').textContent=canSave?'已保存到本机':'仅本次会话';
  }
  function locate(){
    const part=src.value.slice(0,src.selectionStart).split('\n');
    $('position').textContent='第 '+part.length+' 行，第 '+(part.at(-1).length+1)+' 列';
  }
  function sync(){
    $('numbers').style.transform='translateY('+(-src.scrollTop)+'px)';
    $('highlight').style.transform='translate('+(-src.scrollLeft)+'px,'+(-src.scrollTop)+'px)';
    $('lineMark').hidden=!badLine;
    if(badLine){
      const st=getComputedStyle(src);
      $('lineMark').style.top=(parseFloat(st.paddingTop)+(badLine-1)*parseFloat(st.lineHeight)-src.scrollTop)+'px';
    }
  }
  function paint(){
    const code=src.value,lines=code.split('\n').length;
    $('numbers').textContent=Array.from({length:lines},(_,i)=>i+1).join('\n');
    $('wrap').style.setProperty('--gutter',lines>999?'64px':lines>99?'49px':'');
    let result='',end=0;
    try{
      const tokens=Xingliu.highlight(code);
      for(let i=0;i<tokens.length;i++){
        const token=tokens[i],k=token.k;
        if(k==='nl'||k==='eof')continue;
        let cls='';
        if(['comment','str','num'].includes(k))cls=k;
        else if(k==='id'){
          if(tokens[i+1]?.k==='(')cls='func';
          if(['样例','expect'].includes(token.v))cls='surface';
          if(token.v==='待补')cls='idea';
          if(tokens[i-1]?.k==='num'&&Xingliu.unitNames.includes(token.v))cls='num';
        }else if(['game','app','web','memory','action','rule','preview','can'].includes(k))cls='surface';
        else cls=token.v?'kw':'op';
        result+=esc(code.slice(end,token.start));
        const raw=esc(code.slice(token.start,token.end));
        result+=cls?'<span class="'+cls+'">'+raw+'</span>':raw;
        end=token.end;
      }
      $('highlight').innerHTML=result+esc(code.slice(end))+'\n';
    }catch(_){$('highlight').textContent=code+'\n';}
    locate();sync();
  }
  function edit(){
    assistant.reset();
    stage.pause();restorePlay=false;badLine=0;$('timing').textContent='';
    $('pause').hidden=true;paint();save();
    markStatus('待运行','stale');
  }
  function insert(text,back=0){
    src.focus();const start=src.selectionStart;
    if(src.value.length+text.length>100000)return;
    src.setRangeText(text,src.selectionStart,src.selectionEnd,'end');
    const pos=start+text.length-back;src.setSelectionRange(pos,pos);edit();
  }
  function jump(line,col=1){
    document.body.classList.remove('expand');show('code');
    src.focus();const lines=src.value.split('\n');
    const offset=lines.slice(0,line-1).reduce((n,x)=>n+x.length+1,0)+col-1;
    src.setSelectionRange(offset,offset);
    src.scrollTop=Math.max(0,(line-4)*parseFloat(getComputedStyle(src).lineHeight));sync();
  }
  function onError(e,fatal=true){
    if(!fatal){toast(e.message||String(e));return;}
    badLine=e.line||1;badCol=e.col||1;$('timing').textContent='';
    for(const id of ['scene','surface','views','control','steps','outbox','memory','pause'])$(id).hidden=true;
    $('error').hidden=false;$('errTitle').textContent=(e.kind||'运行错误')+' · 第 '+badLine+' 行';
    $('errMsg').textContent=e.message;$('errSource').textContent=(lastRun.split('\n')[badLine-1]||'')+'\n第 '+badCol+' 列';
    $('hint').textContent=e.hint||'';$('calls').textContent=(e.calls||[]).map(c=>'在 '+c.name+'，第 '+c.line+' 行').join('\n');
    $('results').scrollTop=0;sync();status();
  }
  function controls(vm){
    $('control').hidden=!vm.parameters.length;
    const shape=JSON.stringify(vm.parameters.map(p=>[p.name,p.min,p.max,p.step]));
    if(shape===signature)return;
    signature=shape;$('params').replaceChildren();
    for(const p of vm.parameters){
      const label=element('label'),input=element('input'),out=element('output',p.value);
      input.type='range';input.min=p.min;input.max=p.max;input.step=p.step;input.value=p.value;
      input.setAttribute('aria-label',p.name);
      input.oninput=()=>{
        out.textContent=input.value;params[p.name]=Number(input.value);
        if(src.value!==lastRun){run();return;}
        if(stage.vm?.rewindable){
          stage.vm.tune({[p.name]:+input.value});
          if(!stage.playing)stage.play();status();return;
        }
        stage.start(runningCode,params,true,{...saveKeys(),view:stage.vm?.current?.kind});
      };
      label.append(element('span',p.name),input,out);$('params').append(label);
    }
  }
  function memory(vm){
    $('memory').hidden=!vm.memory.size;
    if(!vm.memory.size)return;
    rev=vm.rev;
    $('saves').replaceChildren();
    for(const [title,slot] of vm.memory){
      const item=element('div'),v=Xingliu.display(slot.value,180,{},true);
      const body=element('b',v,v.length>9?'small':'');body.title=v;
      item.append(element('span',title),body);$('saves').append(item);
    }
    $('undo').disabled=!vm.undoStack.length;$('redo').disabled=!vm.redoStack.length;
    const last=vm.undoStack.at(-1);
    $('persistence').textContent=stage.storageOK?(last?'最近动作 · '+last.name+'　/　已在本机保存':'本项目各入口共用存档。改注释、公式或界面可保留进度。'):'当前环境不支持本地存储，请勿关闭页面。';
  }
  function update(vm,first){
    if(first){
      $('error').hidden=true;$('scene').hidden=!vm.animated&&!vm.drawing;
      $('resultName').textContent=vm.current?.name||(mobile()?name:'运行结果');
      XingViews.tabs(vm,$('views'),stage);XingViews.mount(vm,$('surface'),stage);
      controls(vm);status();
    }
    if(first||vm.rev!==rev)memory(vm);
    const text=vm.output.join('\n');
    const silent=!vm.animated&&!vm.drawing&&!vm.visual&&!text;
    $('outbox').hidden=!text&&!silent;
    if(text!==outCache||first){$('out').textContent=silent?'执行成功。用 输出(...) 查看结果。':text;outCache=text;}
    const trace=JSON.stringify(vm.trace);
    if(trace!==traceCache||first){
      traceCache=trace;$('steps').hidden=!vm.trace.length;$('trace').replaceChildren();
      for(const step of vm.trace){
        const box=element('div'),label=element('strong',step.name);
        label.append(element('span','第 '+step.line+' 行'));
        box.append(label,element('code',step.before+'  →  '+step.after));$('trace').append(box);
      }
    }
  }
  function run(fresh=false){
    assistant.reset();
    const prior=src.value===lastRun&&!fresh?stage.vm?.current?.kind:undefined;
    if(fresh||src.value!==lastRun)params=Object.create(null);
    lastRun=src.value;badLine=0;restorePlay=false;signature='';rev=-1;
    $('results').scrollTop=0;show('result');sync();save();
    try{
      const start=performance.now(),prev=runningCode;
      runningCode=Xingliu.compile(lastRun);
      const elapsed=performance.now()-start;
      const label=runningCode===prev?'缓存':runningCode.backend==='interpreter'?'解释器准备':runningCode.incremental?'增量编译':'编译';
      $('timing').textContent=label+' '+(elapsed<.01?'<0.01':elapsed.toFixed(2))+' ms';
      if(stage.start(runningCode,params,true,{...saveKeys(),view:prior,history:360}))assistant.verified(lastRun);}
    catch(e){stage.pause();if(e.kind==='样例验证')assistant.explore();else onError(e);}
  }
  function openProject(key,force=false){
    name=key;
    $('reset').title=examples.has(name)?'还原代码':'另存副本';
    $('reset').setAttribute('aria-label',$('reset').title);
    $('reset').querySelector('use').setAttribute('href',examples.has(name)?'#i-reset':'#i-add');
    $('file').textContent=name+'.xing';$('resultName').textContent=mobile()?name:'运行结果';
    const original=examples.get(name)?.code||'';
    src.value=force?original:get(sourceKey(),original);
    src.scrollTop=src.scrollLeft=0;src.setSelectionRange(0,0);paint();run(true);
  }
  function close(){$('popup').close();}
  function dialog(title){
    $('topic').textContent=title;$('modal').replaceChildren();$('modal').scrollTop=0;
    if(!$('popup').open)$('popup').showModal();
    return $('modal');
  }
  function item(icon,title,detail,action,selected=false){
    const btn=element('button',null,'item'),desc=element('span');
    desc.append(element('strong',title),element('small',detail));
    btn.append(element('i',icon),desc);btn.type='button';btn.onclick=action;
    if(selected)btn.setAttribute('aria-current','true');
    $('modal').append(btn);return btn;
  }
  function ask(title,msg,accept){
    dialog(title).append(element('p',msg));
    item('↺','确认还原','当前代码将被替换',()=>{close();accept();});
    item('×','取消','保留当前内容',close);
  }
  function newName(base){
    const clean=base.replace(/[/\\:*?"<>|\u0000-\u001F]/g,'').trim().slice(0,38)||'我的项目';
    let n=clean,i=2;while(projects().includes(n))n=clean+'-'+i++;return n;
  }
  function create(title,code){
    const n=newName(title);custom.unshift(n);put('custom',JSON.stringify(custom));
    put('code:'+n,code);if($('popup').open)close();openProject(n);show('code');src.focus();
  }
  function template(title,code){
    const modal=dialog('新建项目'),form=element('form'),field=element('input'),btn=element('button','开始编写','solid');
    field.required=true;field.value=newName(title);field.maxLength=38;field.setAttribute('aria-label','项目名称');
    form.append(element('label','项目名称'),field,btn);form.onsubmit=e=>{e.preventDefault();create(field.value,code);};
    modal.append(form);field.focus();field.select();
  }
  function download(ext,data,type){
    const url=URL.createObjectURL(new Blob([data],{type})),a=element('a');
    a.href=url;a.download=name+'.'+ext;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function ship(kind){
    close();
    try{
      if(kind==='xing'){download('xing',src.value,'text/plain;charset=utf-8');return;}
      const files={engine:$('engine').textContent,views:$('viewsJS').textContent,host:$('host').textContent,css:$('viewsCSS').textContent,...desktopFiles};
      const tuned=lastRun===src.value?params:{};
      if(kind==='html')download('html',XingExport(name,src.value,tuned,files,lastRun===src.value?stage.vm?.current?.kind:undefined),'text/html;charset=utf-8');
      else download('py',XingNative(name,src.value,tuned,files),'text/plain;charset=utf-8');
    }catch(e){if(e.line){run();}toast(e.message);}
  }
  $('download').onclick=()=>{
    dialog('导出项目').append(element('p','独立作品使用当前参数，源文件保留代码中的初始值。两者均不包含本机存档。'));
    item('↗','独立作品 · HTML','游戏、软件、网页都可离线打开，默认展示当前入口。',()=>ship('html'));
    item('Py','桌面软件 · Python','适用于只有「软件」入口的项目。需要 Python、Tk 和 Node.js。',()=>ship('py'));
    item('<>','星流源文件 · .xing','导出可继续编辑和运行的代码。',()=>ship('xing'));
  };
  $('examples').onclick=()=>{
    dialog('示例与我的项目');
    for(const key of [...custom,...examples.keys()]){
      const ex=examples.get(key);
      item(ex?.icon||'✎',key,ex?.desc||'我的本机项目',()=>{close();if(key!==name)openProject(key);else show('result');},name===key);
    }
  };
  function newFormula(){
    const modal=dialog('从输入和结果开始');
    const form=element('form'),sig=element('input'),data=element('textarea'),warn=element('p');
    sig.value='总价(单价, 数量)';data.value='20, 3 => 60\n8, 2 => 16\n12.5, 1.5 => 18.75';
    sig.required=data.required=true;sig.setAttribute('aria-label','函数名和参数');data.setAttribute('aria-label','示例输入和结果');
    const btn=element('button','新建并推演','solid');btn.type='submit';
    form.append(element('label','函数名和参数'),sig,element('label','每行写一组输入和结果，用 => 分隔'),data,warn,btn);
    form.onsubmit=e=>{
      e.preventDefault();
      try{
        const m=sig.value.trim().match(/^([\p{L}_][\p{L}_\d]*)\s*[（(]([^()（）]+)[）)]$/u);
        if(!m)throw Error('请填写函数名和 1 至 3 个参数。');
        const params=m[2].split(/[,，]/).map(v=>v.trim());
        if(!params.every(s=>/^[\p{L}_][\p{L}_\d]*$/u.test(s)))throw Error('参数名称无效。');
        const title=m[1];
        const pairs=data.value.trim().split(/\r?\n/).filter(x=>x.trim()).map(x=>{
          const q=x.split(/=>|→/);
          if(q.length!==2)throw Error('请用 => 分隔输入和预期。');
          const cells=q[0].split(/[,，]/).concat(q[1]).map(t=>t.trim());
          if(cells.some(x=>!x||!Number.isFinite(Number(x)))||cells.length!==params.length+1)throw Error('请检查每行的数字和参数个数。');
          return cells.map(Number);
        });
        if(!pairs.length)throw Error('请至少写一条输入和结果。');
        const call=xs=>title+'('+xs.join(', ')+')';
        const code='函数 '+call(params)+' = 待补\n\n'+pairs.map(c=>'样例 '+call(c.slice(0,-1))+' => '+c.at(-1)).join('\n')+'\n\n输出('+call(pairs[0].slice(0,-1))+')\n';
        Xingliu.ica.plan(code);
        const n=newName(title);custom.unshift(n);put('custom',JSON.stringify(custom));put('code:'+n,code);close();openProject(n);
      }catch(err){warn.textContent=err.message;}
    };
    modal.append(form);sig.focus();sig.select();
  }
  $('new').onclick=()=>{
    dialog('创建或导入');
    item('＋','空白文件','从一个空白的 .xing 文件开始。',()=>template('我的项目',''));
    item('✦','游戏','从可跟随指针移动的星星开始。',()=>template('我的游戏','游戏 "追光" {\n  背景("#10132d")\n  星芒(指针X, 指针Y, 36, "#7debcf", 时间)\n}\n'));
    item('▦','软件','一个会记住数值的计数器。',()=>template('我的软件','记忆 次数 = 0\n动作 增加() { 次数 += 1 }\n软件 "计数器" {\n  标题("今天的记录")\n  数值("次数", 次数)\n  按钮("增加", 增加())\n  次按钮("撤销", 撤销())\n}\n'));
    item('↗','网页','标题、介绍和互动按钮。',()=>template('我的网页','变量 喜欢 = 0\n动作 点赞() { 喜欢 += 1 }\n网页 "首页" {\n  标签("HELLO")\n  标题("我的第一张网页")\n  段落("欢迎来访。")\n  按钮("喜欢 · {喜欢}", 点赞())\n}\n'));
    item('✧','用样例生成函数','给出输入和结果，推演单行公式。',newFormula);
    item('↑','打开本地文件','导入 .xing 或 .txt，保留已有项目。',()=>{close();$('openFile').click();});
  };
  $('openFile').onchange=async e=>{
    const file=e.target.files?.[0];if(!file)return;
    try{
      if(file.size>400000)throw Error('文件太大。');
      const code=await file.text();if(code.length>100000)throw Error('源文件超过了 10 万字符。');
      create(file.name.replace(/\.[^.]+$/,''),code.replace(/^\uFEFF/,''));
    }catch(err){toast(err.message);}finally{e.target.value='';}
  };
  $('guide').onclick=()=>{
    const box=dialog('星流 0.10 · 语法手册');
    handbook.forEach(([title,desc,code],i)=>{
      const entry=element('details');entry.open=!i;entry.append(element('summary',title),element('p',desc));
      if(code)entry.append(element('pre',code));box.append(entry);
    });
  };
  $('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(src.value);toast('已复制代码');}
    catch(_){src.focus();src.select();toast(document.execCommand('copy')?'已复制代码':'代码已选中，请长按复制。');}
  };
  $('reset').onclick=()=>{
    const ex=examples.get(name);
    if(!ex){template(name+' 副本',src.value);return;}
    ask('还原示例','将「'+name+'」的代码恢复为原始示例。记忆结构相同时沿用本机存档。',()=>openProject(name,true));
  };
  $('stepback').onclick=()=>{
    const game=stage.vm;if(!game||lastRun!==src.value){toast('请先运行当前代码');return;}
    const seconds=game.rewind(3);if(!seconds){toast(game.historyError||'还没有记录到足够的帧');return;}
    for(const p of game.parameters)params[p.name]=p.value;
    signature='';controls(game);update(game,false);toast('已回退 '+seconds.toFixed(1)+' 秒');
  };
  $('revert').onclick=()=>{params=Object.create(null);signature='';run();};
  for(const key of ['undo','redo'])$(key).onclick=()=>{
    const vm=stage.vm;
    if(!vm||src.value!==lastRun){toast('请先运行当前代码。');return;}
    try{vm.travel(key==='redo',{});if(vm.visual)vm.render();else if(vm.animated)vm.frame(0);stage.sync();update(vm,true);}
    catch(e){toast(e.message);}
  };
  $('showCode').onclick=()=>show('code');$('showResult').onclick=()=>{if(src.value!==lastRun&&!assistant.active)run();else show('result');};
  $('run').onclick=()=>run();
  $('jump').onclick=()=>jump(badLine,badCol);
  $('pause').onclick=()=>{stage.playing?stage.pause():stage.play();status();};
  $('expand').onclick=()=>{
    const expanded=document.body.classList.toggle('expand'),label=expanded?'还原视图':'放大预览';
    $('expand').title=label;$('expand').setAttribute('aria-label',label);
    $('expand').querySelector('use').setAttribute('href',expanded?'#i-end':'#i-expand');
  };
  $('close').onclick=close;
  $('popup').onclick=e=>{if(e.target===$('popup'))close();};
  src.addEventListener('input',edit);src.addEventListener('scroll',sync);
  for(const event of ['click','keyup','select','focus'])src.addEventListener(event,locate);
  src.addEventListener('keydown',e=>{
    if(e.isComposing)return;
    if(e.key==='Tab'){e.preventDefault();insert('  ');}
    if(e.key==='Enter'&&!e.ctrlKey&&!e.metaKey){
      const line=src.value.slice(0,src.selectionStart).split('\n').at(-1),indent=line.match(/^\s*/)[0];
      if(indent||line.trimEnd().endsWith('{')){e.preventDefault();insert('\n'+indent+(line.trimEnd().endsWith('{')?'  ':''));}
    }
  });
  document.addEventListener('keydown',e=>{
    if(e.isComposing||$('popup').open)return;
    if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();run();}
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'){e.preventDefault();ship('xing');}
    if(e.key==='Escape'&&document.body.classList.contains('expand'))$('expand').click();
  });
  for(const [text,back] of [['()',1],['{}',1],['[]',1],['""',1],[' = ',0],[' |> ',0],[' => ',0],['..',0],['令 ',0],['变量 ',0],['输出()',1],['动作 ',0]]){
    const b=element('button',text);b.onpointerdown=e=>e.preventDefault();b.onclick=()=>insert(text,back);$('shortcuts').append(b);
  }
  window.addEventListener('resize',()=>{if(!mobile()&&restorePlay){stage.play();restorePlay=false;status();}sync();});
  const assistant=installAssistant({
    $,node:element,source:()=>src.value,project:()=>name,read:get,write:put,toast,run,newFormula,markStatus,
    stagePause(){
      stage.pause();restorePlay=false;badLine=0;sync();show('result');
      for(const id of ['scene','surface','views','control','steps','outbox','memory','pause','stepback','error'])$(id).hidden=true;
      $('resultName').textContent='代码推演';$('timing').textContent='';
    },
    showCode:line=>jump(line),
    changeSource(code){src.value=code;src.setSelectionRange(0,0);src.scrollTop=0;paint();save();}
  });
  $('think').onclick=()=>assistant.explore();
  const last=get('last04','生命判定');openProject(projects().includes(last)?last:'生命判定');
})();
