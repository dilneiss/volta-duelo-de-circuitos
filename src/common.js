import {deviceCatalog} from './armory.js'
export const $=s=>document.querySelector(s)
export const $$=s=>Array.from(document.querySelectorAll(s))
export const two=n=>String(n).padStart(2,'0')
export const clock=s=>two(Math.floor(Math.max(0,s)/60))+':'+two(Math.floor(Math.max(0,s)%60))
export const keys=[
 {up:'KeyW',left:'KeyA',down:'KeyS',right:'KeyD',prev:'KeyQ',next:'KeyE',shoot:'KeyJ',plant:'KeyK',scan:'KeyL',switch:'KeyI',unit:'KeyU'},
 {up:'ArrowUp',left:'ArrowLeft',down:'ArrowDown',right:'ArrowRight',prev:'Numpad4',next:'Numpad6',shoot:'Numpad1',plant:'Numpad2',scan:'Numpad3',switch:'Numpad5',unit:'Numpad0'}
]
export const alt={prev:'Digit7',next:'Digit9',shoot:'Digit1',plant:'Digit2',scan:'Digit3',switch:'Digit5',unit:'Digit0'}
export const padKeys={shoot:'B',plant:'X',scan:'Y',switch:'A',unit:'RT',prev:'LB',next:'RB'}
export const keyLabel=(id,action,pad=false)=>pad?padKeys[action]:keys[id][action].replace(/Key|Numpad/,'')
export const traps=Object.fromEntries(Object.entries(deviceCatalog).map(([k,d])=>[k,d.name]))
export const colors=['#ffcf39','#ff6244']
export const paths={
 R:'M3 21h18 M4 13h16 M8 13l8 3-8 3 4 2 M12 10V2 M7 7l5-5 5 5',
 V:'M12 11q-3 3 1 4c4 1 7-5 3-8S4 5 4 12s8 11 14 6 5-16-5-16',
 T:'M4 21h16M8 17h8M6 13h12M9 9h6M12 9V6 M10 4a2 2 0 1 0 4 0 2 2 0 1 0-4 0 M4 3L2 6h3L3 9 M21 3l-2 3h3l-2 3',
 edit:'M13 6l5 5M3 21l5-1L21 7l-5-5L4 14z',
 lab:'M9 2h6m-5 0v7L3 19l1 3h16l1-3-7-10V2M7 14h10m-7 3h1m4 2h1',
 replay:'M3 4v6h6M3 10a9 9 0 1 1 1 7M10 8l6 4-6 4z',
 M:'M3 19h18v-4l-4-5H7l-4 5z M3 15h18 M12 3v3 M4 5l2 2 M20 5l-2 2',
 B:'M16 8a8 8 0 1 1-4-2l2-3 4 2-2 3 M17 4l2-2 3 1 M6 15q0-4 4-5',
 S:'M4 11h16v10H4z M8 11V7h8v4 M7 16h4 M16 16h1 M5 3H3v4 M19 3h2v4',
 G:'M10 5h4m-2 0v5m-6 9h12l-2-5H8l-2 5ZM9 5v5l-6 10q0 2 2 2h14q2 0 2-2l-6-10V5M8 2h8',
 F:'M5 21l7-5 7 5 M5 15l7-5 7 5 M5 9l7-5 7 5',
 P:'M2 6h20L14 18v3h-4v-3L2 6ZM5 11h14M9 16h6',
 cpu:'M4 7h16v12H4z M12 7V3m-2 0h4M8 12v2m8-2v2M1 11v4m22-4v4',
 local:'M2 20a6 6 0 0 1 12 0 M5 8a3 3 0 1 0 6 0 3 3 0 1 0-6 0 M15 5a3 3 0 1 1 0 6 M16 14q6 0 6 6',
 story:'M5 22V4l14-2-3 5 3 5-14 2',
 tutorial:'M2 9l10-5 10 5-10 5L2 9z M6 11v6l6 3 6-3v-6 M22 9v7',
 records:'M4 19v-6h3v6zM11 19V5h3v14zM18 19V9h3v10z',
 options:'M3 6h4m4 0h10M3 12h10m4 0h4M3 18h4m4 0h10M7 4h4v4H7zM13 10h4v4h-4zM7 16h4v4H7z',
 sound:'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14',
 muted:'M3 9h4l5-5v16l-5-5H3zM16 9l6 6m0-6-6 6',
 full:'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6',
 back:'M21 12H3l8-8M3 12l8 8',right:'M9 5l7 7-7 7',left:'M15 5l-7 7 7 7',
 pause:'M8 5v14m8-14v14',play:'M5 3l15 9-15 9z',aim:'M2 12h5m10 0h5M12 2v5m0 10v5M4 12a8 8 0 1 0 16 0 8 8 0 1 0-16 0',
 bolt:'M14 2L4 14h7l-1 8 10-13h-7l1-7z',scan:'M4 10V5h5m6 0h5v5M4 14v5h5m6 0h5v-5M2 12h20'
}
export const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="'+paths[k]+'"/></svg>'
export const btn=(action,label,cls='',title='')=>'<button class="'+cls+'" data-act="'+action+'" '+(title?'title="'+title+'" aria-label="'+title+'"':'')+'>'+label+'</button>'
export const load=(k,f)=>{try{return JSON.parse(localStorage.getItem('volta1.'+k))??f}catch{return f}}
export const save=(k,v)=>{try{localStorage.setItem('volta1.'+k,JSON.stringify(v))}catch{}}
// Only moving markers are redrawn. The larger maps have over 1,000 tiles.
const maps=new WeakMap()
function baseMap(map,width){
 const cached=maps.get(map)
 if(cached?.width===width)return cached
 const canvas=document.createElement('canvas')
 canvas.height=canvas.width=width
 const ctx=canvas.getContext('2d'),u=width/map.w
 ctx.fillStyle='#0c172a';ctx.fillRect(0,0,width,width)
 for(const p of map.tiles){
  if(p.kind==='void')continue
  const x=p.x*u,y=p.y*u
  ctx.fillStyle=({wall:'#19273d',pad:'#d486ff',ramp:'#50c9bb'})[p.kind]||(p.z?'#829bbc':'#435e7e')
  ctx.fillRect(x,y,u-.55,u-.55)
  if(p.kind==='wall'){
   ctx.fillStyle='#33435a';ctx.fillRect(x,y,u-.6,1.15)
  }
  if(p.kind==='pad'){
   ctx.strokeStyle='#e0baff';ctx.lineWidth=1.8;ctx.beginPath();ctx.arc(x+u/2,y+u/2,u*.83,0,Math.PI*2);ctx.stroke()
  }
 }
 maps.set(map,canvas)
 return canvas
}
export function drawMap(c,map,g,routes=[]){
 const ctx=c.getContext('2d'),u=c.width/map.w
 ctx.drawImage(baseMap(map,c.width),0,0)
 const dot=(p,col,r,ring=false)=>{
  ctx.beginPath();ctx.arc((p.x+.5)*u,(p.y+.5)*u,u*r,0,Math.PI*2)
  ctx.fillStyle=col;ctx.lineWidth=ring?2:3;ctx.strokeStyle=ring?col:'#080f20'
  if(!ring)ctx.fill()
  ctx.stroke()
 }
 if(g){
  if(g.t%10>=7)for(const p of map.hazards)dot(p,'#ff472e',.42)
  for(const p of g.items)dot(p,'#63ffe8',.58)
  if(g.nextItem&&g.nextItem.at-g.t<3)dot(g.nextItem,'#fff',.85+Math.sin(g.t*12)*.27,true)
 }else for(const p of map.drops)dot(p,'#63ffe8',.43)
 // Circuit overlays only belong to the pre-match preview, never the shared radar.
 if(!g)for(const [i,{tiles,landing,path}] of routes.entries()){
  ctx.save()
  ctx.lineJoin='round'
  ctx.beginPath()
  for(const p of path??tiles)ctx.lineTo((p.x+.5)*u,(p.y+.5)*u)
  if(!path&&landing)ctx.lineTo((landing.x+.5)*u,(landing.y+.5)*u)
  ctx.strokeStyle='#08101f';ctx.lineWidth=u*.52;ctx.stroke()
  ctx.strokeStyle=colors[i];ctx.lineWidth=u*.31;ctx.stroke()
  for(const t of tiles)dot(t,t.type==='B'?'#dd8dff':t.type==='R'?'#d7bcff':colors[i],.32)
  dot(tiles[0],colors[i],.68)
  dot(tiles[0],'#0c1425',.21)
  dot(landing??tiles.at(-1),'#fff',.52)
  ctx.restore()
 }
 const r=Math.max(.74,map.w*.035)
 for(const [i,p] of (g?g.players:map.spawns).entries()){
  if(g){
   ctx.save()
   ctx.translate((p.x+.5)*u,(p.y+.5)*u);ctx.rotate(Math.atan2(p.dy,p.dx))
   ctx.fillStyle=colors[i];ctx.beginPath();ctx.moveTo(u*r*1.96,0)
   ctx.lineTo(u*r*.75,-u*r*.75);ctx.lineTo(u*r*.75,u*r*.75);ctx.fill();ctx.restore()
  }
  dot(p,colors[i],r)
  if(!g)dot(p,colors[i],r*1.33,true)
 }
}
