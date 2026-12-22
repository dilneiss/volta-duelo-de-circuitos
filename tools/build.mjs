import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
import {pathToFileURL} from 'node:url'

export async function buildPage(){
 const bundle = await build({entryPoints:['src/main.js'], bundle:true, minify:true, write:false, legalComments:'inline',target:'es2021'})
 const fonts = [
  ['Archivo','@fontsource-variable/archivo','archivo-latin-standard-normal', '100 900'],
  ['Barlow','@fontsource/barlow-condensed','barlow-condensed-latin-800-normal',800],
  ['Mono','@fontsource/ibm-plex-mono','ibm-plex-mono-latin-600-normal',600]
 ]
 const css = fonts.map(([name,pkg,f,weight])=>'@font-face{font-family:'+name+';font-weight:'+weight+';src:url(data:font/woff2;base64,'+read('node_modules/'+pkg+'/files/'+f+'.woff2').toString('base64')+') format("woff2")}').join('\n')
 const credits = [...fonts.map(f=>f[1]),'three'].map(p=>p+'\n'+read('node_modules/'+p+'/LICENSE','utf8')).join('\n')
 const html = read('src/shell.html','utf8').replace('/*CSS*/',()=>css+read('src/style.css','utf8')+read('src/hud.css','utf8')+read('src/testdesk.css','utf8')).replace('/*JS*/',()=>bundle.outputFiles[0].text.replaceAll(/<\/script/ig,'<\\/script'))
 return {html,credits}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const {html,credits}=await buildPage()
 write('vendor/credits.txt',credits)
 write('index.html',html)
 console.log('VOLTA - index.html - '+Math.round(Buffer.byteLength(html)/1024)+' KiB')
}
