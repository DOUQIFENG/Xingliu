'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const X=require('../engine'),check=require('../comparison/check');
test('all 1024 five-step sequences agree with the Python implementation',()=>{
 const result=check();assert.equal(result.n,1024);assert.equal(result.steps,5120);
});
test('single-pass change report joins nested actions, coalesces same field, ignores cancelled/local changes',()=>{
 const g=X.run('记忆 钱=9\n记忆 包=0\n记忆 记录=[]\n变量 临时=0\n动作 买(){钱-=1;包+=1;记录=追加(记录,钱)}\n动作 购买(){买();买();包-=2;临时=5;输出("不保留")}\n令 r=预演(购买())\n输出(r.可执行,长度(r.变更),r.变更[0].字段,r.变更[0].原值,r.变更[0].新值,临时)');
 assert.equal(g.undoStack.length,0);assert.equal(g.rev,0);
 assert.equal(g.main.get('钱').value,9);assert.deepEqual(g.main.get('记录').value,[]);
 assert.deepEqual(g.output,['真 2 钱 9 7 0']);
});
test('report distinguishes an unsatisfied rule from a programming error and forbids nested actions in queries',()=>{
 const s='记忆 n=1\n约束 n>=0,"不够"\n动作 减(){n-=2}\n';
 const g=X.run(s+'令 r=预演(减())\n输出(r.可执行,r.原因,r.变更[0].新值,n)');
 assert.deepEqual(g.output,['假 不够 -1 1']);assert.equal(g.undoStack.length,0);
 assert.throws(()=>X.run(s+'预演(1)'),/动作调用/);
 assert.throws(()=>X.run(s+'预演(输出(1))'),/动作调用/);
 assert.throws(()=>X.run(s+'动作 坏(){ n=1/0 }\n预演(坏())'),/除数/);
 assert.throws(()=>X.run(s+'动作 里面(){预演(减())}\n里面()'),/嵌套/);
 assert.throws(()=>X.run(s+'减()'),/不够/);
});
test('a failed report does not erase the redo history',()=>{
 const vm=X.run('memory t=20\naction spend(x){t-=x}\nrule t>=0,"fail"\nspend(10)\nundo()\nlet data=preview(spend(25))\nredo()\nprint(t,data.原因)');
 assert.equal(vm.output[0],'10 fail');
});
