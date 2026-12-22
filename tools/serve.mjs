import {buildPage} from './build.mjs'
import {createServer} from 'node:http'
import {pathToFileURL} from 'node:url'

export function resolveListenOptions(env=process.env){
 const host=env.HOST || '127.0.0.1'
 const port=Number(env.PORT ?? '4186')
 if(!Number.isInteger(port)||port<0||port>65535) throw new Error('Invalid PORT')
 return {host,port}
}

export function createGameServer(html){
 return createServer((req,res)=>{
  const pathname=req.url.split('?')[0]
  if(pathname==='/__infra_health'){
   res.writeHead(200,{'Content-Type':'application/json;charset=utf-8','Cache-Control':'no-store'})
   return res.end(JSON.stringify({status:'ok'}))
  }
  if(pathname!=='/' && pathname!=='/index.html') return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'})
  res.end(html)
 })
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
 const options=resolveListenOptions()
 const {html}=await buildPage()
 const server=createGameServer(html)
 server.listen(options,()=>console.log('HTTP listening on '+options.host+':'+server.address().port))
}
