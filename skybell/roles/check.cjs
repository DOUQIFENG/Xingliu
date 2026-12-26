const assert=require('node:assert/strict'),{chromium}=require('playwright')
const {plan,roster}=require('./roles.js')
const target=require('node:url').pathToFileURL(require('node:path').resolve(process.argv[2]||__dirname+'/index.html')).href
const seen=new Set()
for(let a=0;a<12;a++)for(let b=0;b<12;b++){
 if(a===b){assert.throws(()=>plan(a,b));continue}
 const {main,sub,combo}=plan(a,b)
 assert.equal(main.index,a);assert.equal(sub.index,b)
 assert.equal(combo,plan(b,a).combo)
 assert.ok(combo.title&&combo.effect&&main.active&&sub.assist)
 seen.add(combo.title)
}
assert.equal(seen.size,66)
;(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined})
 try {
  for(const [width,height] of [[393,852],[844,390],[1440,900],[320,640],[768,1024]]){
   const mobile=width<1000
   const p=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile})
   const errors=[]
   p.on('pageerror',err=>errors.push(err.message))
   p.on('request',r=>{if(/^https?:/.test(r.url()))errors.push('External request')})
   p.setDefaultTimeout(6000)
   const tap=async s=>mobile?p.tap(s):p.click(s)
   await p.goto(target)
   await p.evaluate(async()=>{await Promise.all([...document.images].filter(i=>i.src).map(i=>i.decode()))})
   for(let g=0;g<3;g++){
    await tap('nav button:nth-child('+(g+1)+')')
    await p.locator('#art').evaluate(async img=>{await img.decode();if(img.naturalWidth!==1672)throw Error('missing artwork')})
    await tap('#full')
    assert(await p.isVisible('dialog#viewer'))
    await tap('#back')
   }
   await tap('.targets [data-role="11"]')
   await tap('#s1');await tap('#names [data-role="9"]')
   assert.equal(await p.innerText('.union h3'),plan(11,9).combo.title)
   await tap('#swap')
   assert.equal(await p.innerText('#s0 b'),roster[9].name)
   assert.equal(await p.innerText('#s1 b'),roster[11].name)
   await tap('#save');await p.reload()
   assert.equal(await p.innerText('#count'),'1')
   await tap('#draw')
   assert.notEqual(await p.innerText('.union h3'),plan(11,9).combo.title)
   await tap('#openSaved');await tap('.pick')
   assert.equal(await p.innerText('#s0 b'),roster[9].name)
   assert.equal(await p.innerText('.union h3'),plan(9,11).combo.title)
   await tap('#openSaved');await tap('.remove');await tap('#close')
   assert.equal(await p.innerText('#count'),'0')
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width)
   assert.deepEqual(errors,[])
   console.log('OK',width,height)
   await p.close()
  }
 }finally{await browser.close()}
})().catch(err=>{console.error(err);process.exitCode=1})
