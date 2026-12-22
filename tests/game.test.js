'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),path=require('node:path');
const X=require('../engine'),S=X.studio,{source}=require('../studio/cli');
const val=(v,key)=>v.main.vars.get(key).value;
const team=name=>source(path.resolve(__dirname,'..','teams',name));
const build=name=>X.compile(S.link(team(name)).src,{force:true});
const tap=(v,x,y)=>v.frame(.016,{x,y,tap:true});
const physics=build('物理试验场'),race=build('逐暮');
function same(src){
  const compiled=X.run(X.compile(src,{force:true})),interpreted=X.run(src,{backend:'interpreter'});
  a.deepEqual(compiled.output,interpreted.output);return compiled.output;
}
test('vectors, friction circle, zero mass and dimensional impulses',()=>{
  a.deepEqual(same(`令 墙=刚体([0,0,0],[1,2,3],[1,1,1],0)
令 球=刚体([0,0,0],[0,0,0],1,2)
令 推=施力(球,[10,0,0],100毫秒)
输出(推.速度[0],球.速度[0],施加冲量(墙,[1,1,1]).速度[2])
输出(轮胎余力(5,4),轮胎余力(5,8),叉乘([1,0,0],[0,1,0])[2])
输出(向量长(单位向量([3,4,0])),点乘([1,2,3],[3,2,1]))`),['0.5 0 0','3 0 1','1 10']);
  a.throws(()=>X.run('单位向量([0,0,0])'),/方向向量/);
  a.throws(()=>X.run('物理步进([],2米)'),/单位|量纲/);
  a.throws(()=>X.run('刚体([0,0],[0,0,0],1,1)'),/三维向量/);
});
test('elastic head-on contacts conserve momentum, sensors do not alter velocities',()=>{
  const src=`令 甲=刚体([-1,0,0],[3,0,0],0.5,1,1)
令 乙=刚体([1,0,0],[-3,0,0],0.5,1,1,0,假)
令 r=物理步进([甲,乙],200毫秒,[0,0,0],8)
输出(长度(r.碰撞),r.碰撞[0].冲量,r.物体[0].速度[0],r.物体[1].速度[0],甲.位置[0])`;
  a.deepEqual(same(src),['1 6 -3 3 -1']);
  a.deepEqual(same(src.replace('假','真')),['1 0 3 -3 -1']);
});
test('box / sphere, box / box, gravity, restitution, tangential friction and ray limits',()=>{
  for(const shape of ['0.5','[1,1,1]']){
    const src=`令 地=刚体([0,-0.5,0],[0,0,0],[20,1,20],0,1,1)
令 子=刚体([0,1,0],[1,-5,0],${shape},1,1,1)
令 r=物理步进([地,子],0.12,[0,-10,0],12)
令 命中=射线检测([地,子],[0,6,0],[0,-4,0])
输出(r.物体[1].速度[1]>5,r.物体[1].速度[0],命中.编号,命中.距离)
输出(射线检测([地,子],[0,6,0],[0,-1,0],3)==空,射线检测([地],[14,2,0],[0,-1,0])==空)`;
    a.deepEqual(same(src),['真 0 1 4.5','真 真']);
  }
});
const clock=`变量 距=0
变量 表=0
变量 步=0
函数 推(){ 距+=间隔*3; 表=时间; 步=帧数 }
游戏 "测试" { 定步更新(10毫秒,推) }`;
test('fixed clock is independent of frame partition, included in forks, rewind and restore',()=>{
  const v=X.run(clock,{history:60}),b=X.run(clock,{backend:'interpreter'});
  v.frame(.017);const snap=v.checkpoint(),copy=v.fork();
  v.frame(.033);copy.frame(.004).frame(.029);b.frame(.05);
  for(const s of [v,copy,b]){
    a.equal(val(s,'步'),5);a.equal(val(s,'表'),.05);a.equal(val(s,'距'),.15);
  }
  v.restore(snap);v.frame(.003);a.equal(val(v,'步'),2);
  v.frame(.04);v.rewind(.04);a.equal(val(v,'步'),2);
  a.throws(()=>X.run(clock.replace('距+=间隔*3','定步更新(10毫秒,推)')).frame(.02),/嵌套/);
});
test('a speculative clock advances from the current physics tick and blocks device effects',()=>{
  const fragment=`变量 时间点=0
函数 步进器(){
  令 r=想象未来 1秒 {
    方案 甲 { 时间点=时间 }
    方案 乙 { 时间点=时间+1 }
    优先 最小 时间点
    采用 首步
  }
}
每帧 { 定步更新(10毫秒,步进器) }`;
  const v=X.run(fragment).frame(.019);a.equal(val(v,'时间点'),1.01);
  for(const effect of ['音轨("风",300)','音效(230,380,0.2)','场景3D([1,0,0],[0,0,0],45)','定步更新(0.01,步进器)']){
    let count=0;
    a.throws(()=>X.run(fragment.replace('时间点=时间 }',effect+' }'),{sound(){count++;},draw:{emit(){count++;}}}).frame(.05),/预演/);
    a.equal(count,0);
  }
});
test('taps and holds are independent, recorded by value, and survive rewind',()=>{
 const src=`变量 h=0
变量 n=0
每帧 {
  如果 触区(0,0,40,40) 且 触区(500,0,200,40) { h+=长度(触点()) }
  如果 游戏按钮("开始",600,390,100,80) { n+=1 }
}`;
 const v=X.run(src,{history:15}),p={touches:[{id:4,x:10,y:10},{id:7,x:599,y:17}],taps:[{id:9,x:615,y:409}]};
 v.frame(.02,p);a.equal(val(v,'h'),2);a.equal(val(v,'n'),1);
 p.touches[0].x=530;p.taps[0].x=0;
 v.frame(.02,p);v.rewind(.02);a.equal(val(v,'h'),2);a.equal(val(v,'n'),1);
});
test('scene and projection are validated, and a 2D overlay closes the 3D pass',()=>{
  const cmds=[],scene='场景3D([0,0,0],[0,0,1],60)';
  const run=body=>X.run('每帧 { '+body+' }',{draw:{emit(n){cmds.push(n)},finish(){cmds.push('done')}}}).frame(0);
  const v=run(scene+'; 进入局部([5,0,0]); 球体3D([0,0,1],2,"#ff0000"); 退出局部(); 输出(投影3D([0,0,3])[0],投影3D([0,0,-1])==空)');
  a.deepEqual(v.output,['360 真']);a.deepEqual(cmds,['scene3','push3','sphere3','pop3','done']);
  a.throws(()=>run(scene+'; 进入局部([0,0,0])'),/退出局部/);
  a.throws(()=>run(scene+'; 网格3D([[0,0,0],[1,0,0],[0,1,0]],[0,1,3],"#000000")'),/参数/);
  a.throws(()=>run(scene+'; 矩形(1,2,3,4,"#abc"); 退出局部()'),/局部/);
  a.throws(()=>run(scene+'; 矩形(1,2,3,4,"#abc"); 光源3D([0,0,1])'),/二维界面/);
});
test('all 27 physical scenarios match all 2160 predicted states, including bounces',()=>{
  let hits=0;
  for(let barrier=0;barrier<3;barrier++)for(let goal=0;goal<3;goal++)for(let direction=0;direction<3;direction++){
    const v=X.run(physics);
    for(let i=0;i<barrier;i++)tap(v,621,293);
    for(let i=0;i<goal;i++)tap(v,497,293);
    a.deepEqual(val(v,'世界')[0].fields.get('位置'),[0,.36,-4]);
    tap(v,547,117+53*direction);tap(v,570,433);
    const trail=v.decision().分支[direction].轨迹;
    for(let i=0;i<80;i++){
      v.frame(.025);a.deepEqual(val(v,'世界')[0].fields.get('位置'),trail[i].观测);
    }
    a.equal(val(v,'步数'),80);a.equal(val(v,'误差'),0);hits+=val(v,'撞击');
  }
  a.ok(hits>0);
});
test('compiled race starts, compares four paths, responds to steering + boost, pauses and restarts',()=>{
  const audio=[],v=X.run(race,{sound:(...args)=>audio.push(args)});
  v.frame(0);tap(v,567,420);for(let i=0;i<59;i++)v.frame(.08);
  a.ok(val(v,'车速')>6);a.ok(val(v,'推演次数')>0);a.equal(v.decision().分支.length,4);
  v.frame(.06,{touches:[{id:1,x:146,y:418},{id:2,x:650,y:418}]});
  a.equal(val(v,'喷射'),true);a.ok(val(v,'方向输入')>0);
  a.ok(audio.some(row=>row[1]==='增压'));a.ok(audio.some(row=>row[1]==='合成器'));
  tap(v,655,43);const before=v.fixedTicks;v.frame(.08);a.equal(before,v.fixedTicks);
  tap(v,402,352);a.equal(val(v,'里程'),0);a.equal(v.fixedTicks,0);
  a.equal(val(v,'界面'),1);a.equal(val(v,'推演次数'),0);
});
