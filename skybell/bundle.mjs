// node bundle.mjs [destination.html] — embed the two original PNGs without re-encoding them.
import {readFileSync,writeFileSync} from 'node:fs'
const read=path=>readFileSync(new URL(path,import.meta.url))
const html=read('index.html').toString().replace(/src="(art\/[\w-]+\.png)"/g,(_,path)=>
  'src="data:image/png;base64,'+read(path).toString('base64')+'"')
if((html.match(/data:image\/png;base64,/g)||[]).length!==2)throw Error('Expected two pictures')
writeFileSync(process.argv[2]||'Skybell.html',html)
