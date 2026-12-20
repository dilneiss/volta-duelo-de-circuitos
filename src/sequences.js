import {catalog} from './catalog.js'
import {routes} from './routes.js'
import {powerRoutes} from './powerRoutes.js'
import {blastRoutes} from './blastRoutes.js'

export const longRoutes=[...routes,...blastRoutes,...powerRoutes]
export const allEntries=[...catalog,...longRoutes]
export const reviewGroup=filter=>filter==='power'?powerRoutes:filter==='blast'?blastRoutes:filter==='long'?longRoutes:allEntries
export const byId=new Map(allEntries.map(entry=>[entry.id,entry]))
export const distanceLabel=value=>value.toFixed(1).replace(/\.0$/,'').replace('.',',')

export function rotatePose(map,entry,pose){
 const r=(pose.r+1)%4
 // Turn a full-board route around the board's center so that it still fits.
 return entry.long?{x:map.h-1-pose.y,y:pose.x,r}:{...pose,r}
}

// Keep the actual cursor position untouched. A floor test rules out most
// translations cheaply. Only mark a destination confirmed by the simulation.
export function closestStart(map,pose,plan,predict){
 const offsets=[plan.start,...plan.placements].map(p=>[p.x-pose.x,p.y-pose.y])
 const distance=p=>(p.x-pose.x)**2+(p.y-pose.y)**2
 const fits=p=>p.kind==='floor'&&offsets.every(([dx,dy])=>map.at(p.x+dx,p.y+dy)?.kind==='floor')
 for(const {x,y} of map.tiles.filter(fits).sort((a,b)=>distance(a)-distance(b))){
  const next={x,y,r:pose.r}
  if(predict(next).full)return next
 }
 return null
}

// Store faces relative to the layout, so turning a kit also turns every charge.
// Never mutate the shared presets when trying another aim.
export function bombFaces(entry){
 return entry.power?entry.layout.filter(t=>t.type==='B').map(t=>t.turn??0).join(''):''
}
export function aimBombs(entry,faces){
 if(!entry.power||typeof faces!=='string'||!faces||!/^[0-3]+$/.test(faces))return entry
 const original=bombFaces(entry)
 if(faces.length!==original.length||faces===original)return entry
 let n=0
 return {...entry,layout:entry.layout.map(t=>t.type==='B'?{...t,turn:Number(faces[n++])}:t)}
}
export function turnBomb(entry,index){
 if(!entry.power||entry.layout[index]?.type!=='B')return entry
 return {...entry,layout:entry.layout.map((t,i)=>i===index?{...t,turn:((t.turn??0)+1)%4}:t)}
}
