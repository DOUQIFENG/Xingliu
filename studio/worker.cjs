// A fresh Node process measures actual resident memory. This includes V8 and
// the compiler, so differences below the noise floor are deliberately retained.
'use strict';
const fs=require('node:fs'),S=require('../engine').studio;
const p=JSON.parse(fs.readFileSync(0,'utf8')),r=S.diagnose(p);
const {scenarios}=S.witnesses(r),exe=S.executable(r.src);
global.gc?.();
const base=process.memoryUsage();
for(let i=0;i<10;i++)S.playback(exe,scenarios,false);
const end=process.memoryUsage();
console.log(JSON.stringify({peakBytes:process.resourceUsage().maxRSS*1024,baseRSS:base.rss,heapBefore:base.heapUsed,heapAfter:end.heapUsed}));
