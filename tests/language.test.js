'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path'),fs=require('node:fs');
const X=require('../engine'),V=require('../ui/views');
const src=n=>fs.readFileSync(path.join(__dirname,'../examples',n+'.xing'),'utf8');
const out=(code,opts)=>X.run(code,opts).output.join('\n');
const bad=(code,pattern)=>assert.throws(()=>X.run(code),e=>e instanceof X.XingError&&pattern.test(e.message));
test('全角标点与中文字符串插值',()=>assert.equal(out('令 名字 ＝ “星流”\n输出（“你好，{名字}！”）'),'你好，星流！'));
test('English and Chinese aliases coexist',()=>assert.equal(out('let 数=4\nfn twice(x) = x*2\nprint(twice(数))'),'8'));
test('operator precedence / right-associative powers',()=>assert.equal(out('输出(-2^2, 2^3^2, 1+3*4, (1+3)*4)'),'-4 512 13 16'));
test('相等与短路',()=>assert.equal(out('输出(真 或 1/0, 假 且 1/0, 非 假, 真 != 假, 0 == 假)'),'真 假 真 真 假'));
test('closures capture variables and return values',()=>assert.equal(out('函数 adder(n) = x => n+x\n令 加三 = adder(3)\n输出(加三(8))'),'11'));
test('recursive functions',()=>assert.match(out(src('函数工坊')),/720/));
test('nested conditionals and lexical scope',()=>assert.equal(out('令 名=1\n如果 真 {\n令 名=2\n输出(名)\n} 否则 { 输出(0) }\n输出(名)'),'2\n1'));
test('for loop, descending range, break, continue',()=>assert.equal(out('变量 s=0\n遍历 x 在 6..1 {如果 x==4 {继续};如果 x==2 {跳出};s+=x}\n输出(s)'),'14'));
test('while loop',()=>assert.equal(out('var x=0; while x < 4 { x+=1 }; print(x)'),'4'));
test('negative indices, Unicode characters',()=>assert.equal(out('输出([4,5][-1], "你好🌙"[-1], 长度("🌙✨"))'),'5 🌙 2'));
test('records are values, indexing and fields',()=>assert.equal(out('令 x={姓名:"树",编号:2}\n输出(x.姓名,x["编号"])'),'树 2'));
test('literal record keys do not access prototypes',()=>assert.equal(out('let x={__proto__:3, constructor:7}\nprint(x.__proto__,x.constructor)'),'3 7'));
test('record cannot access host',()=>bad('let x={a:1}\nprint(x.constructor)',/字段/));
test('pipelines trace correct inputs and outputs',()=>{
 const v=X.run(src('伤害计算'));
 assert.deepEqual(v.trace.map(s=>s.after),['[36, 58, 90]','[32, 76, 140]','248']);assert.match(v.output[0],/248/);
});
test('parameter overrides',()=>assert.match(out(src('伤害计算'),{params:{防御:80,倍率:3}}),/30/));
test('range validation',()=>bad('参数 速度=9 取值 0..5',/取值范围/));
test('persistent list operations',()=>assert.equal(out('令 a=[1,2,3]\n输出(替换(a,0,7), 移除(a,1), 追加(a,5), a)'),'[7, 2, 3] [1, 3] [1, 2, 3, 5] [1, 2, 3]'));
test('fold and filter',()=>assert.equal(out('print(1..6 |> filter(n=>n%2==0) |> reduce(1,(a,b)=>a*b))'),'48'));
test('quantities, compound units and conversion',()=>assert.equal(out('输出(1秒+250毫秒, 120米/6秒, 换算(1小时,"分钟"), 5米/秒数)'.replace('秒数','1秒')),'1.25秒 20米/秒 60分钟 5米/秒'));
test('dimensional cancellation and angles',()=>assert.equal(out('输出((20米/4秒)*2秒, 1分钟/250毫秒, 正弦(90度), 1米==100厘米)'),'10米 240 1 真'));
test('dimension mismatch explains what went wrong',()=>bad('输出(2秒 + 1米)',/单位不匹配/));
test('invalid types, division and bounds',()=>{bad('输出(1+"2")',/运算/);bad('输出(1/0)',/除数/);bad('输出([1][1])',/越界/);});
test('immutable assignments and memory restrictions',()=>{bad('令 a=0\na=3',/只读/);bad('记忆 x=1\nx=2',/动作/);});
test('syntax positions and useful spelling corrections',()=>{
 assert.throws(()=>X.parse('令 x = 1\n如果 真 {\n'),e=>e.line===2&&e.kind==='语法错误');
 assert.throws(()=>X.run('令 总伤害=3\n输出(总伤还)'),e=>e.line===2&&e.hint.includes('总伤害'));
});
test('duplicate declarations and surfaces',()=>{bad('令 x=1\n令 x=2',/定义/);bad('网页 "a" {}\n网页 "b" {}',/入口/);});
test('resource limits interrupt infinite programs',()=>{
 assert.throws(()=>X.run('当 真 {}',{budget:200}),/运算上限/);
 bad('输出(1..9999999)',/列表/);bad('函数 死循环() = 死循环()\n死循环()',/调用/);
});
const bank='记忆 余额=20\n记忆 等级=1\n变量 日志="未更新"\n动作 买(n) { 余额 -= n; 等级 += 1; 日志="完成"; 输出("交易") }\n约束 余额>=0, "星砂不足"\n';
test('what-if discards writes, trace and output',()=>{
 const v=X.run(bank+'输出(预演(买(5), [余额,等级,日志]), 余额, 等级, 日志)');
 assert.deepEqual(v.output,['[15, 2, "完成"] 20 1 未更新']);assert.equal(v.rev,0);assert.equal(v.undoStack.length,0);
});
test('can rejects rules without swallowing programming errors',()=>{
 assert.equal(out(bank+'输出(可行(买(80)), 余额, 日志)'),'假 20 未更新');
 bad(bank+'输出(可行(未知函数()))',/找不到/);
});
test('all memory and temporary slots roll back on rejected action',()=>{
 const v=X.run(bank+'软件 "bank" { 按钮("买", 买(50)) }');
 assert.throws(()=>v.dispatch(0),/星砂不足/);
 assert.deepEqual({...v.snapshot()},{余额:20,等级:1});assert.equal(v.main.get('日志').value,'未更新');
 assert.deepEqual(v.output,[]);assert.equal(v.rev,0);
});
test('nested action commits once, undo/redo atomic, new action clears redo',()=>{
 const v=X.run(bank+'动作 两次() { 买(5);买(6) }\n软件 "bank" { 按钮("买", 两次());按钮("撤",撤销());按钮("重做",重做());按钮("其他",买(1)) }');
 v.dispatch(0);assert.deepEqual({...v.snapshot()},{余额:9,等级:3});assert.equal(v.undoStack.length,1);
 v.dispatch(1);assert.equal(v.snapshot().余额,20);v.dispatch(2);assert.equal(v.snapshot().等级,3);
 v.dispatch(1);v.dispatch(3);assert.equal(v.snapshot().余额,19);assert.equal(v.redoStack.length,0);
});
test('runtime error rolls back including a nested action',()=>{
 const v=X.run(bank+'动作 失败(){ 买(1);返回 1/0 }\n软件 "错" {按钮("试",失败())}');
 assert.throws(()=>v.dispatch(0),/除数/);assert.equal(v.snapshot().余额,20);assert.equal(v.rev,0);
});
test('quantities and records survive snapshots',()=>{
 const s='记忆 值 = [{距离:3米,时间:500毫秒}]\n输出(值[0].距离/值[0].时间)';
 const v=X.run(s);assert.equal(out(s,{state:JSON.parse(JSON.stringify(v.snapshot()))}),'6米/秒');
});
test('no changes while drawing the app',()=>bad('记忆 x=1\n动作 a(){x+=1}\n软件 "X" { a() }',/直接执行动作/));
test('app input, button, save and restore',()=>{
 const s=src('本地清单'),v=X.run(s);
 v.dispatch(0,' 测试新增 ');v.dispatch(1);assert.equal(v.snapshot().事项.at(-1),'测试新增');
 const w=X.run(s,{state:JSON.parse(JSON.stringify(v.snapshot()))});assert.deepEqual(w.snapshot(),v.snapshot());assert.equal(w.undoStack.length,0);
});
test('three surfaces share a timeline, one catch per pass',()=>{
 const sounds=[],v=X.run(src('星港计划'),{tone:(...s)=>sounds.push(s)});
 for(let i=0;i<30;i++)v.frame(1/60,{tap:i===29});
 v.frame(1/60,{tap:true});
 assert.deepEqual({...v.snapshot()},{星砂:21,等级:1,命中:1});assert.equal(sounds.length,3);
 v.select('软件');assert.match(V.markup(v.ui),/21 → 13/);assert.equal(v.snapshot().星砂,21);
 v.dispatch(0);assert.equal(v.snapshot().星砂,13);assert.equal(v.snapshot().等级,2);
 assert.throws(()=>v.dispatch(0),/星砂不足/);assert.equal(v.snapshot().星砂,13);
 v.select('网页');assert.match(V.markup(v.ui),/13 星砂/);v.dispatch(1);assert.equal(v.current.kind,'app');
 v.dispatch(1);assert.equal(v.snapshot().等级,1);v.dispatch(2);assert.equal(v.snapshot().等级,2);
 v.dispatch(3);assert.equal(v.current.kind,'game');v.frame();
});
test('web controls and semantic HTML',()=>{
 const v=X.run(src('观星社网页'));assert.match(V.markup(v.ui),/<h1/);v.dispatch(1);
 assert.match(V.markup(v.ui),/114/);v.dispatch(2);assert.equal(v.snapshot().预约,3);
 v.dispatch(2);assert.equal(v.snapshot().预约,0);
});
test('markup treated strictly as text',()=>{
 const v=X.run('网页 "demo" { 段落("<img onerror=x>") }');assert.ok(V.markup(v.ui).includes('&lt;img'));
 bad('网页 "demo" { 链接("跳转","javascript:alert(0)") }',/链接/);
});
test('pointer and keyboard input, tone, real drawing operations',()=>{
 const calls=[],tones=[];
 const v=X.run('游戏 "g" {如果 按键("左") { 圆(指针X,指针Y,2,"#ace") };如果 点击 { 发声(500,300毫秒) } }',{draw:{emit:(k,a)=>calls.push([k,...a])},tone:(...a)=>tones.push(a)});
 v.frame(.016,{keys:new Set(['ArrowLeft']),tap:true,x:50,y:80});
 assert.deepEqual(calls,[['circle',50,80,2,'#ace']]);assert.deepEqual(tones,[[500,.3,.22]]);
});
test('catch game scores, runs out of lives, restarts',()=>{
 const v=X.run(src('接住星光'));v.frame(.01,{tap:true,x:360});
 for(let i=0;i<150;i++)v.frame(1/60,{x:360});
 assert.equal(v.main.get('分数').value,1);
 for(let i=0;i<800;i++)v.frame(1/60,{x:v.main.get('星X').value<360?700:0});
 assert.equal(v.main.get('生命').value,0);v.frame(.01,{tap:true});
 assert.equal(v.main.get('生命').value,3);assert.equal(v.main.get('分数').value,0);
});
test('all examples parse and run, including every entrypoint',()=>{
 for(const f of fs.readdirSync(path.join(__dirname,'../examples'))){
   const v=X.run(src(f.replace('.xing','')));if(v.animated)v.frame();
   for(const view of v.views){v.select(view.kind);if(v.animated)v.frame();else assert.ok(v.ui.length);}
 }
});
test('JSON input fallback and export',()=>{
 const s=src('订单汇总');
 assert.equal(out(s),'{"条目":2,"合计":39}');
 assert.equal(out(s,{input:'[{"单价":9,"数量":11}]'}),'{"条目":1,"合计":99}');
 const json='{"__proto__":false,"x":null}';
 assert.equal(out('输出(写JSON(读JSON(外部数据())))',{input:JSON.stringify(json)}),json);
});
