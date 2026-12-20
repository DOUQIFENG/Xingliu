const $=id=>document.getElementById(id),set=(id,value)=>{$(id).textContent=value;};
const helpers={editRace,drive},after={X:globalThis.Xingliu,V:globalThis.XingViews};
try{
  const old=sixTrials(before.X,before.V,DATA,helpers),current=sixTrials(after.X,after.V,DATA,helpers);
  let ok=0;
  current.forEach(({key,text,source,ok:pass},i)=>{
    if(pass)ok++;
    set(key+'old',old[i].text);
    set(key+'new',(pass?'通过　':'待核对　')+text);
    $(key+'row').dataset.ok=pass?'yes':'no';
    set(key+'code',source);
  });
  set('count',ok+' / 6');set('flag','星流 0.5 通过项');
}catch(e){set('flag','未完成 · '+e.message);}
const units=x=>x<.0005?'低于精度':x.toFixed(3)+' ms';
const names={full:'完整编译',launch:'修改发车速度',steer:'修改转向系数'};
const waitFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
$('run').onclick=async()=>{
  $('run').disabled=true;
  try{
    set('local','准备运行，请保持页面在前台。');await waitFrame();
    const res=await measureEdits(before.X,after.X,DATA.race,async(kind,i,n)=>{
      set('local',names[kind]+'　'+i+' / '+n+'，含 10 次预热。');await waitFrame();
    });
    for(const [key,rows] of Object.entries(res.tests))rows.forEach((r,i)=>set(key+i,units(r.median)));
    set('env','本机浏览器 · 每项 31 个样本');
    const hits=res.tests.launch[1].hits+res.tests.steer[1].hits;
    set('local','两版各核对 62 次改动，均符合预期。星流 0.5 有 '+hits+' 次使用增量编译。');
  }catch(e){set('local','保留原表。'+e.message);}
  finally{$('run').disabled=false;set('run','重新测速');}
};
