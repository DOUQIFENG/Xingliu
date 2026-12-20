'use strict';
// The two versions run identical programs in fresh VMs. No localStorage access.
function sixTrials(X,V,data,{editRace,drive}){
  const A=X.ica,results=[];
  const add=(key,source,check)=>{
    try{const [ok,text]=check();results.push({key,ok,text,source});}
    catch(e){results.push({key,ok:false,text:'未完成 · '+e.message,source});}
  };
  const shop='记忆 金币 = 10\n记忆 背包 = 1\n动作 扣款() { 金币 -= 5; 返回 1 }\n动作 收货(数量) { 背包 += 数量 }\n约束 背包 <= 1, "背包已满"\n令 报告 = 预演(收货(扣款()))\n输出(报告.可执行)\n软件 "商店" {\n  数值("金币", 金币)\n  按钮("购买", 收货(扣款()))\n}';
  add('pay',shop,()=>{
    const m=X.run(shop);let reason='';
    try{m.dispatch(0);}catch(e){reason=e.message;}
    const s=m.snapshot();
    return [reason==='背包已满'&&s.金币===10&&s.背包===1&&m.ui[0].value==='10'&&m.output[0]==='假'&&!m.rev&&!m.undoStack.length,
      (reason||'购买成功')+'，余额 '+s.金币+'，界面显示 '+m.ui[0].value+'。'];
  });
  const score='令 倍率 = 2\n函数 结算() {\n  令 计分表 = [x => x * 倍率]\n  令 倍率 = 3\n  返回 计分表[0](10)\n}\n输出(结算())';
  add('scope',score,()=>{
    const c=X.run(score),b=X.run(score,{backend:'interpreter'}),d=X.run(score+'\n记忆 局数 = 0');
    if(c.backend!=='js')throw Error('此环境不支持动态编译');
    const values=[c,b,d].map(v=>v.output[0]);
    return [values.every(v=>v==='20'),'编译、解释、加记忆声明后分别为 '+values.join(' / ')+'。'];
  });
  const box=data.box,switched=box.replace(/样例 箱数[^\n]*\n/g,'').replace('参数 数量',box.match(/样例 箱数[^\n]*\n/g).join('')+'参数 数量');
  add('order',switched,()=>{
    const a=A.plan(box),b=A.plan(switched);
    const ok=a.patch?.expr===b.patch?.expr&&b.name==='箱数'&&b.patch?.log.length===6&&A.check(b.patch.text).ok;
    return [!!ok,b.patch?'两种顺序'+(ok?'都得到 ':'未能一致得到 ')+b.patch.expr+'，复核 '+b.patch.log.length+' 条。':'运费在前时先改「'+b.name+'」，未找到可行公式。'];
  });
  const reward=data.reward;
  add('cap',reward,()=>{
    const r=A.plan(reward);
    if(!r.patch)return [false,'未找到可行公式。'];
    const a=X.run(r.patch.text);
    const value=n=>a.call(a.main.get('奖励').value,[n],{});
    const vals=[4,5,6,99].map(value);
    return [vals.join()==='40,50,50,50'&&A.check(r.patch.text).ok,r.patch.expr+'。另测四个等级得到 '+vals.join(' / ')+'。'];
  });
  add('save',data.start,()=>{
    const local=new Map(),source=data.start,key=s=>V.key('升级奖励',s),m=X.run(source);
    m.dispatch(0);local.set(key(source),m.snapshot());
    const levels=[source,source+'# 说明\n',source].map(s=>X.run(s,{state:local.get(key(s))}).snapshot().等级);
    return [levels.join()==='2,2,2','等级变化　'+levels.join(' → ')+'。'];
  });
  add('edit','第 24 行　速度 = 150　→　速度 = 200\n第 68 行　秒数 * 13　→　秒数 * 20',()=>{
    const src=data.race,base=X.compile(src);
    if(base.backend!=='js')throw Error('此环境不支持动态编译');
    const launch=X.compile(editRace(src,'launch',200));
    X.compile(src);
    const turn=X.compile(editRace(src,'steer',20));
    const a=drive(X,base),b=drive(X,launch),c=drive(X,turn);
    const hits=+launch.incremental + +turn.incremental;
    return [a.speed===150&&b.speed===200&&Math.abs(a.lane+13/60)<1e-10&&Math.abs(c.lane+20/60)<1e-10&&hits===2,
      '发车 '+a.speed+' → '+b.speed+'，转向一帧后车道 '+a.lane.toFixed(3)+' → '+c.lane.toFixed(3)+'。增量编译 '+hits+' / 2 次。'];
  });
  return results;
}
if(typeof module==='object'&&module.exports)module.exports=sixTrials;
