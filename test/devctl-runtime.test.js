import test from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {createGameServer,resolveListenOptions} from '../tools/serve.mjs'

test('DevCTL host and port override the local defaults',()=>{
 assert.deepEqual(resolveListenOptions({}),{host:'127.0.0.1',port:4186})
 assert.deepEqual(resolveListenOptions({HOST:'0.0.0.0',PORT:'8080'}),{host:'0.0.0.0',port:8080})
 assert.throws(()=>resolveListenOptions({PORT:'bad'}),/Invalid PORT/)
})

test('DevCTL health and game page respond without writing files',async t=>{
 const server=createGameServer('<html>VOLTA</html>')
 server.listen({host:'127.0.0.1',port:0})
 await once(server,'listening')
 t.after(()=>new Promise(resolve=>server.close(resolve)))
 const origin='http://127.0.0.1:'+server.address().port
 const health=await fetch(origin+'/__infra_health')
 assert.equal(health.status,200)
 assert.deepEqual(await health.json(),{status:'ok'})
 for(const path of ['/','/index.html','/index.html?rev=1']){
  const page=await fetch(origin+path)
  assert.equal(page.status,200)
  assert.equal(await page.text(),'<html>VOLTA</html>')
 }
 assert.equal((await fetch(origin+'/missing')).status,404)
})
