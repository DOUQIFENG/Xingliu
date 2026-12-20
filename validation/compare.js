'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const read=name=>fs.readFileSync(path.join(__dirname,'..',name),'utf8');
const data={race:read('bench/Aurora.xing'),start:read('examples/升级奖励.xing'),box:read('drafts/装箱纠错.xing'),reward:read('drafts/奖励封顶.xing')};
module.exports=data;
if(require.main===module){
 const trials=require('./six'),helpers=require('../bench/edits');
 for(const [x,v,expected] of [[require('../bench/v04/engine'),require('../bench/v04/views'),false],[require('../engine'),require('../ui/views'),true]]){
   const results=trials(x,v,data,helpers);
   console.log(x.version);
   for(const {key,ok,text} of results){
     console.log(key,ok,text);
     assert.ok(!text.startsWith('未完成'));
     assert.equal(ok,expected);
   }
 }
}
