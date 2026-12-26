/* Creates a separate instrumented build. No debug controls are shipped in the game. */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),{chromium}=require('playwright')
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'skybell-'))
const out=path.join(tmp,'test.html')
const run=async()=>{
 const hook=`window.qa={
  get state(){return state},get task(){return task},get pos(){return p.toArray()},
  get look(){return look?.role},get angle(){return hero.rotation.y},
  checkRig(){
   const b=av.bones
   if(Object.keys(b).length!==24)throw Error('Unexpected rig size')
   const saved=av.pose.save(),z=b.Lids.position.z
   av.pose(0,1.04,0,1,1,0,0,0)
   if(b.Lids.scale.y>.08||b.Lids.position.z>=z)throw Error('Blink controls')
   av.pose(0,0,0,1,1,0,0,0)
   if(b.Lids.scale.y<.95||Math.abs(b.Lids.position.z-z)>1e-5)throw Error('Lid rest position')
   av.pose.restore(saved)
  },
  checkPortrait(){
   renderPortrait(.16)
   const bones=av.bones,slots=[...bones.GripL.children,...bones.GripR.children].filter(o=>o.visible)
   if(slots.length!==([1,3].includes(look.role)?2:1))throw Error('Equipment '+look.role)
   const head=bones.Head.getWorldPosition(vec()).project(camera)
   if(Math.abs(head.x)>.95||Math.abs(head.y)>.91)throw Error('Bad framing')
  },
  get job(){return job},get near(){return near?.job},get paused(){return paused},
  tick(n=1){for(let i=0;i<n;i++){t+=.025;player(.025);mobs(.025);gear();cameraUpdate();markers()}},
  walk(x,z){move(p,x-p.x,z-p.z);this.tick()},
  set(x,z){if(!map.pass(x,z))throw Error('outside '+[x,z]);clearInput();p.set(x,0,z);this.tick()},
  pass:map.pass,draw(){renderer.render(scene,camera)},info(){return renderer.info.render}
 }; return;`
 const source=fs.readFileSync('game.js','utf8').replace('// TEST_HOOK',hook)
 const esbuild=require('esbuild')
 const code=esbuild.buildSync({stdin:{contents:source,resolveDir:process.cwd(),loader:'js'},bundle:true,write:false,platform:'browser',target:'es2020'}).outputFiles[0].text
 const game=fs.readFileSync('Skybell-Walk.html','utf8')
 const start=game.indexOf("window.ART="),end=game.indexOf(';\n',start)
 assert(start>0&&end>start)
 fs.writeFileSync(out,game.slice(0,end+2)+code.replace(/<\/script/gi,'<\\/script')+'</script></body></html>')
 const browser=await chromium.launch({executablePath:process.env.CHROME_PATH||undefined,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']})
 const errors=[]
 try{
  const page=await browser.newPage({viewport:{width:720,height:405},isMobile:true,hasTouch:true})
  page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(/^http/.test(r.url()))errors.push(r.url().slice(0,90))})
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,180))})
  await page.goto(require('node:url').pathToFileURL(out).href)
  await page.waitForFunction(()=>window.qa!=null,null,{timeout:50000})
  console.log('WebGL',await page.evaluate(()=>qa.info()))
  const report=await page.evaluate(()=>{
   const q=window.qa,el=s=>document.querySelector(s)
   const eq=(a,b)=>{if(a!==b)throw Error(JSON.stringify([a,b,q.pos,q.near,q.task,q.state]))}
   function down(code){window.dispatchEvent(new KeyboardEvent('keydown',{code}))}
   function up(code){window.dispatchEvent(new KeyboardEvent('keyup',{code}))}
   function key(c){down(c);up(c)}
   function choose(i){el('#hero').click();el('[data-role="'+i+'"]').click();q.tick(8);eq(q.job,i)}
   function task(i,x,z){choose(i);q.set(x,z);key('KeyE');eq(q.task?.id,i)}
   function timing(){
    for(let k=0;k<800&&q.task;k++){
     q.tick();if(Math.abs(q.task.value-q.task.center)<.06)key('KeyJ')
    }
    eq(q.task,null)
   }
   q.checkRig()
   el('#gallery').click();eq(q.look,0);eq(el('#portrait').hidden,false);q.checkPortrait()
   el('#previous').click();eq(q.look,11);el('#motion').click()
   eq(el('#fullBody').getAttribute('aria-pressed'),'true')
   for(let i=0;i<12;i++){
    el('#next').click();eq(q.look,i);eq(q.job,0)
    if(i===1||i===11)q.checkPortrait()
   }
   key('Escape');eq(el('#cover').hidden,false);eq(q.job,0)
   el('#enter').click()
   const saved=q.pos.join(','),angle=q.angle
   key('KeyP');el('#next').click();el('#back').click()
   eq(q.pos.join(','),saved);eq(q.angle,angle);eq(q.job,0)
   el('#inspect').click();el('#next').click();el('#takeJob').click();eq(q.job,1);eq(q.look,undefined)
   choose(0)
   const start=q.pos[2];down('KeyW');q.tick(14);up('KeyW');eq(q.pos[2]<start,true)
   key('Escape');eq(q.paused,true);key('Escape');eq(q.paused,false)
   for(let i=0;i<12;i++)choose(i)
   // Flood-fill walkable ground using collision tests on a 25 cm grid.
   const reach=new Set(),list=[[0,0]]
   for(let i=0;i<list.length;i++){
    const [x,z]=list[i]
    for(let [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
     const a=x+dx,b=z+dz,k=a+','+b
     if(!reach.has(k)&&q.pass(a/4,b/4)){reach.add(k);list.push([a,b])}
    }
   }
   for(let [x,z] of [[0,0],[-1.5,7.5],[-6,-19],[7.5,-2.75],[-7.5,3],[7.5,3],[8,-21],[-4.75,7],[5,9],[-6.75,-6]]){
    eq(reach.has(x*4+','+z*4),true)
   }
   eq(q.pass(0,-18),false);eq(q.pass(8,-25),false)
   task(11,-6,-19)
   for(let i=0;i<500&&q.task;i++){
    if(q.task.value<.38)down('KeyJ')
    if(q.task.value>.62)up('KeyJ')
    q.tick()
   }
   up('KeyJ');eq(q.state.fish,1);eq(q.task,null)
   task(9,7.5,-2.75);timing();eq(q.state.fish,0);eq(q.state.meals,1)
   task(10,7.5,3);for(let i=0;i<6;i++)key(q.task.seq[i]?'KeyJ':'KeyE')
   eq(q.state.badges.length,3)
   q.set(8,-21);key('KeyE');eq(q.state.won,true);el('#stay').click()
   task(8,-7.5,3);timing()
   task(7,0,0);timing()
   choose(6)
   for(const [x,z] of [[-4.75,7],[5,9],[-6.75,-6]]){q.set(x,z);key('KeyE')}
   eq(q.state.herbs.length,3);q.tick(6);key('KeyJ');eq(q.state.herbs.length,0)
   choose(0);q.set(0,0);down('KeyJ');q.tick(310);up('KeyJ')
   eq(q.state.badges.length,7);eq(q.state.kills,3)
   return {state:q.state,cells:reach.size}
  })
  console.log(report)
  await page.reload();await page.waitForFunction(()=>window.qa!=null,null,{timeout:50000})
  const restored=await page.evaluate(()=>qa.state)
  assert.equal(restored.won,true);assert.equal(restored.badges.length,7)
  assert.deepEqual(errors,[])
  console.log('24 bones, portrait, save/load, all careers, movement, complete challenge cycle and reachable stations passed')
 }finally{await browser.close();fs.rmSync(tmp,{recursive:true,force:true})}
}
run().catch(e=>{console.error(e);process.exitCode=1})
