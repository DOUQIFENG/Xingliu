// npm install --no-save sharp, then node pack.cjs [output path]
// Only change storage format for transport. Keep original pixel dimensions.
const fs=require('node:fs'), path=require('node:path'),sharp=require('sharp')
const {files}=require('./roles.js')
;(async()=>{
 const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8')
 const parts=await Promise.all(files.map(async file=>{
  const {data,info}=await sharp(path.join(__dirname,file+'.png')).webp({quality:92,effort:5}).toBuffer({resolveWithObject:true})
  if(info.width!==1672||info.height!==941)throw Error('Unexpected resolution')
  return 'data:image/webp;base64,'+data.toString('base64')
 }))
 let html=read('index.html').replace('<script src="roles.js"></script>',()=>'<script>'+read('roles.js')+'</script>').replace(/^const assets=files.map.*$/m,()=> 'const assets='+JSON.stringify(parts))
 fs.writeFileSync(process.argv[2]||'Skybell-Roles.html',html)
})().catch(err=>{console.error(err);process.exitCode=1})
