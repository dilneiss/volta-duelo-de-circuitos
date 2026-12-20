import './build.mjs'
import {createServer} from 'node:http'
import {readFileSync} from 'node:fs'
createServer((req,res)=>{
 if(req.url.split('?')[0]!=='/' && req.url!=='/index.html') return res.writeHead(404).end()
 res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store'})
 res.end(readFileSync('index.html'))
}).listen(4186,'127.0.0.1',()=>console.log('http://127.0.0.1:4186'))
