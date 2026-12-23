'use strict';
// DOM and Worker doubles for isolated tests of the actual compiled HTML.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),os=require('node:os'),path=require('node:path');
const {execFileSync}=require('node:child_process');
function fixture(html,useWorker){
  let tmp,delay,frame;
  const nodes=new Map(),data=new Map(),actions=[];
  class Elem{
    constructor(){this.children=[];this.dataset={};this.style={};this.classList={toggle(){}};this.selectionStart=0;this.textContent='';this.value='';this.clientWidth=356;this.clientHeight=180;this.offsetLeft=0;}
    set innerHTML(v){this.html=v;this.children=[];
      for(const match of v.matchAll(/<(\w+)([^<>]*)>/g)){
        const element=new Elem(),props=match[2];
        for(const tag of props.matchAll(/data-(\w+)="([^"]+)"/g))element.dataset[tag[1]]=tag[2];
        const id=props.match(/\bid="([^"]+)"/)?.[1];if(id)nodes.set(id,element);
        if(match[1]==='iframe')frame=element;
        this.children.push(element);
      }
    }
    get innerHTML(){return this.html||'';}
    click(){return this.onclick?.();}
    closest(){return this;}
    setSelectionRange(i,j){this.selectionStart=i;this.selectionEnd=j;}
    querySelector(){return frame;}
    focus(){}showModal(){this.open=true;}close(){this.open=false;}replaceChildren(){this.innerHTML='';}
  }
  new Elem().innerHTML=html.split('<script')[0];
  const read=id=>nodes.get(id);
  read('goal').value='space';
  const context={console,performance,structuredClone,innerWidth:1080,addEventListener(){},document:{getElementById:read,createElement:()=>new Elem()},
    localStorage:{getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v),removeItem:k=>data.delete(k),get length(){return data.size;},key:i=>[...data.keys()][i]},
    URL:{createObjectURL:x=>(tmp=x,'blob:test'),revokeObjectURL(){}},Blob:class{constructor(arr){this.txt=arr.join('');}},
    setTimeout(cb){delay=cb;return 3;},clearTimeout(){delay=null;},confirm:()=>true,prompt:()=>null};
  if(useWorker)context.Worker=class{
    constructor(){
      const w={performance,postMessage:output=>this.onmessage({data:structuredClone(output)})};
      w.self=w;this.c=vm.createContext(w);new vm.Script(tmp.txt).runInContext(this.c);
    }
    postMessage(input){actions.push(input.fn);this.c.onmessage({data:structuredClone(input)});}terminate(){}
  };
  context.window=context;const ctx=vm.createContext(context);
  for(const m of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)){
    const id=m[1].match(/\bid="([^"]+)"/)?.[1];if(id){const t=new Elem();t.textContent=m[2];nodes.set(id,t);}
    if(!m[1].includes('text/plain'))new vm.Script(m[2]).runInContext(ctx,{timeout:10000});
  }
  const act=d=>read('panel').onclick({target:{closest:()=>({dataset:d})}});
  const tick=async()=>{const cb=delay;delay=null;await cb?.();};
  return {read,act,tick,actions,data,frame:()=>frame?.srcdoc,html:()=>read('panel').innerHTML,
    swap:async name=>{read('projects').value=name;await read('projects').onchange();}};
}
for(const active of [false,true])test('standalone 0.10 project workbench, '+(active?'Worker protocol':'local fallback'),async()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'workbench06-'));
 try{
 const file=path.join(dir,'studio.html');execFileSync(process.execPath,['studio/build.js',file],{cwd:path.join(__dirname,'..')});
 const {read,act,tick,actions,html,frame,swap,data}=fixture(fs.readFileSync(file,'utf8'),active);
 await new Promise(yes=>setImmediate(yes));
 assert.match(html(),/100<\/em>/,read('toast').textContent);assert.doesNotMatch(html(),/data-take/);
 if(active)assert.deepEqual(actions,['init','study']);
 await act({answer:'1'});assert.match(html(),/551\/551/);await act({take:'F2'});
 assert.match(html(),/Python/);await act({act:'port'});assert.match(read('inside').innerHTML,/548 组输入/);read('close').click();
 await swap('自动装箱');assert.match(html(),/分段二分查找/);assert.match(html(),/超预算/);
 await swap('星港防线');
 assert.match(html(),/550\/550/,read('toast').textContent);
 assert.match(read('issues').innerHTML,/得到 -1/);
 await act({take:'F2'});assert.match(read('source').value,/最大\(0/);
 await read('preview').click();assert.match(frame(),/星港控制台/);assert.match(frame(),/战斗预报/);assert.match(frame(),/游戏碰撞|星港防线/);read('close').click();
 read('source').value=read('source').value.replace('生命 - 伤害)','生命 - 伤害 + 1)');
 read('source').oninput();await tick();assert.match(read('issues').innerHTML,/冲突/);
 read('nav').onclick({target:{dataset:{tab:'links'}}});assert.match(html(),/变更传播/);assert.match(html(),/遭遇/);
 await act({restore:'2'});assert.doesNotMatch(read('source').value,/\+ 1/);
 await swap('集市结算');assert.match(html(),/2016/);
 read('auto').checked=true;read('source').value+='\n# changed';read('source').oninput();await tick();await tick();
 assert.match(html(),/data-take="F2"/);await act({take:'F2'});assert.doesNotMatch(read('source').value,/求和/);
 await swap('精准靠岸');assert.match(html(),/data-take="F4"/);
 await swap('联合补全');assert.match(html(),/结余\(10, 30\)/);await act({answer:'1'});assert.match(html(),/data-take/);
 await act({take:'F1'});assert.doesNotMatch(read('source').value,/待补/);
 const pkg=JSON.parse(data.get('xingliu-06-studio/p/联合补全'));assert.equal(pkg.history.at(-1).type,'COMMITTED');
 await swap('星河之心');await read('preview').click();assert.match(frame(),/星河之心/);assert.match(frame(),/<canvas/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
