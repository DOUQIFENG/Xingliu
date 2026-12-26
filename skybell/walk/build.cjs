// Build a local, single-file WebGL game. No assets are fetched during play.
const fs=require('node:fs'),sharp=require('sharp'),esbuild=require('esbuild')
const read=f=>fs.readFileSync(f,'utf8')
;(async()=>{
 const url=(b,m='image/webp')=>'data:'+m+';base64,'+b.toString('base64')
 const web=async(f,quality)=>url(await sharp(f).webp({quality}).toBuffer())
 const assets={
  lake:await web('assets/lake.png',94),atlas:await web('assets/materials.png',94),
  facade:await web('assets/facade.png',95),botany:await web('assets/botany.png',94),
  cover:await web('../art/A-day.png',91),hero:url(fs.readFileSync('assets/Aster.glb'),'model/gltf-binary')
 }
 const pack=await esbuild.build({entryPoints:['game.js'],bundle:true,minify:true,write:false,target:'es2020',legalComments:'inline'})
 const code="window.ART="+JSON.stringify(assets)+";\n"+pack.outputFiles[0].text
 fs.writeFileSync(process.argv[2]||'Skybell-Walk.html',read('page.html').replace('<!--GAME-->',()=>'<script>'+code.replace(/<\/script/gi,'<\\/script')+'<\/script>\n<!--\n'+read('node_modules/three/LICENSE')+'\n-->'))
})().catch(e=>{console.error(e);process.exitCode=1})
