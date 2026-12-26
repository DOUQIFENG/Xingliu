// Make a lightweight HTML entry and cacheable assets from the tested offline build.
// Usage: node web.cjs /absolute/path/to/dist
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto')
const out=process.argv[2]
if(!out || !path.isAbsolute(out)) throw Error('Provide an absolute output directory')
const html=fs.readFileSync(path.join(__dirname,'Skybell-Walk.html'),'utf8')
const start=html.indexOf('<script>window.ART=')
const body=start+'<script>window.ART='.length
const split=html.indexOf(';\n',body)
const end=html.indexOf('</script>',split)
if(start<0 || split<body || end<split)throw Error('Rebuild Skybell-Walk.html with build.cjs first')
const assets=JSON.parse(html.slice(body,split))
fs.mkdirSync(out,{recursive:true})
function write(name,ext,bytes){
 const tag=crypto.createHash('sha256').update(bytes).digest('hex').slice(0,12)
 const file=name+'-'+tag+'.'+ext
 fs.writeFileSync(path.join(out,file),bytes)
 return file
}
for(const id of ['cover','lake','atlas','hero']){
 const [header,b64]=assets[id].split(',')
 if(!header.endsWith(';base64')||!b64)throw Error('Missing embedded asset: '+id)
 assets[id]=write(id,id==='hero'?'glb':'webp',Buffer.from(b64,'base64'))
}
const game=write('skybell','js','window.ART='+JSON.stringify(assets)+';\n'+html.slice(split+2,end).replaceAll('<\\/script','</script'))
const loader=write('start','js',`
const intro=document.querySelector('#intro')
const enter=document.querySelector('#enter')
const reload=document.querySelector('#retry')
function fail(){
 if(!enter.disabled||!reload.hidden)return
 if(!intro.textContent.includes('WebGL')&&!intro.textContent.includes('加载失败'))intro.textContent='小镇加载失败，请检查网络后重试。'
 if(enter.textContent.includes('硬件加速'))intro.textContent='当前浏览器未开启 WebGL 2，请用 Chrome 或系统浏览器打开本页。'
 reload.hidden=false
}
reload.onclick=()=>location.reload()
window.addEventListener('error',e=>{if(e.target===window||e.target.tagName==='SCRIPT')fail()},true)
window.addEventListener('unhandledrejection',fail)
new MutationObserver(()=>{if(!enter.disabled)reload.hidden=true;else if(intro.textContent.includes('失败'))fail()}).observe(enter.parentElement,{subtree:true,childList:true,attributes:true,attributeFilter:['disabled']})
`)
let index=html.slice(0,start)+'<script src="'+loader+'"></script><script src="'+game+'"></script>'+html.slice(end+9)
index=index.replace('<style>',`<meta name="description" content="钟湾镇 3D 试玩版。选择职业、探索湖畔，完成三项试炼，敲响湖心晨钟。支持触屏和键鼠。">
<link rel="preload" as="image" href="${assets.cover}" fetchpriority="high">
<link rel="preload" as="script" href="${game}">
<link rel="preload" as="fetch" href="${assets.hero}" crossorigin="anonymous">
<style>
#cover{background-image:url("${assets.cover}")}
#retry{margin:10px auto}
`).replace('<p id="intro">','<button id="retry" hidden>重新加载</button><p id="intro">')
fs.writeFileSync(path.join(out,'index.html'),index)
console.log('Built public version in',out)
