const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
const browser=await chromium.launch({executablePath:process.env.CHROME_PATH || undefined});
try {
for (const [width,height] of [[1440,900],[393,852],[852,393],[360,755],[768,1024],[1280,720],[1024,768],[768,640],[424,768]]){
 let c=await browser.newContext({viewport:{width,height},hasTouch:true,isMobile:width<900});
 let p=await c.newPage(),err=[];p.on('pageerror',e=>err.push(e.message))
 await p.goto(require('node:url').pathToFileURL(require('node:path').resolve(process.argv[2] || 'index.html')).href);
 await p.evaluate(()=>Promise.all([...document.images].map(i=>i.decode())))
 await p.waitForTimeout(75)
 let state=await p.evaluate(()=>[document.documentElement.scrollWidth,document.documentElement.scrollHeight, ...['#scene','#detail','footer','.modes','.lenses'].map(k=>document.querySelector(k).getBoundingClientRect()).map(r=>[r.x,r.y,r.width,r.height].map(Math.round))])
 console.log([width,height].join('x'),JSON.stringify(state));
 assert.equal(state[0],width)
 assert.ok(state[1]<=height+1)
 assert.deepEqual(await p.evaluate(()=>[...document.images].map(i=>[i.naturalWidth,i.naturalHeight])),Array.from({length:4},()=>[1672,941]))
 await p.click('[data-x="0"]');assert.equal(await p.inputValue('#scene input'),'0')
 await p.click('[data-x="100"]');assert.equal(await p.inputValue('#scene input'),'100')
 await p.click('[data-x="50"]');
 await p.click('[data-lens="sword"]')
 const region=await p.locator('#scene').boundingBox();
 await p.mouse.move(region.x+.5*region.width,region.y+30);await p.mouse.down();await p.mouse.move(region.x+.28*region.width,region.y+25,{steps:8});await p.mouse.up();
 assert.ok(Math.abs(+await p.inputValue('#detail input')-28)<=1)
 const cd=await c.newCDPSession(p)
 const pos={x:region.x+region.width*.3,y:region.y+50}
 await cd.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[pos]})
 await cd.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...pos,x:region.x+.71*region.width}]})
 await cd.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
 await p.waitForTimeout(75)
 assert.ok(Math.abs(+await p.inputValue('#detail input')-71)<=1)
 await p.click('#expand');await p.waitForTimeout(100);await p.click('#exit');
 await p.waitForTimeout(100);assert.equal(await p.isVisible('.lenses'),true)
 await p.setViewportSize({width:height,height:width});await p.waitForTimeout(100)
 assert.deepEqual(err,[])
 await c.close()
 }
}finally{await browser.close()}
})()
