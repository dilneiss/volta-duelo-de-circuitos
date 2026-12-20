import test from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,PerspectiveCamera} from 'three'
import {buildTestMap} from '../src/catalog.js'
import {routes} from '../src/routes.js'
import {blastRoutes} from '../src/blastRoutes.js'
import {powerRoutes} from '../src/powerRoutes.js'
import {View} from '../src/view.js'
import {createTrial,forecast,advanceTrial} from '../src/trials.js'
import {frameTrial,pickTile,tilePoint,markTrial} from '../src/trialFx.js'

const map=buildTestMap()
const sizes=[[630,480],[370,315],[320,250],[440,440],[896,380]]
// Run the actual projection and annotation code headlessly, collecting the
// numbered boxes sent to the 2D texture instead of approximating their size.
function overlay(strokes=[]){
 const cam=new PerspectiveCamera(14.5,1,.1,140)
 const layer=new Object3D()
 let box
 const boxes=[]
 const ctx=new Proxy({
  stroke(){strokes.push(this.strokeStyle)},
  roundRect(x,y,w,h){box={x,y,w,h}},
  fillText(text){boxes.push({...box,id:Number(text)})}
 },{get:(obj,k)=>obj[k]??(()=>{})})
 layer.material={map:{dispose(){},image:{getContext:()=>ctx}}}
 return (g,trial,w,h)=>{
  boxes.length=0
  frameTrial(cam,map,w,h)
  markTrial({use:()=>layer},cam,g,trial,w,h)
  return boxes
 }
}

test('the deck is fully pickable after desktop and mobile canvas resizes',()=>{
 const cam=new PerspectiveCamera(14.5,1,.1,140)
 for(const [width,height] of sizes){
  const rect={left:14.5,top:47.25,width,height}
  frameTrial(cam,map,width,height)
  for(const {x,y} of map.tiles){
   const p=tilePoint(cam,rect,x,y)
   assert.deepEqual(pickTile(cam,rect,map,p.x,p.y),{x,y})
  }
  const outside=tilePoint(cam,rect,-1,8)
  assert.equal(pickTile(cam,rect,map,outside.x,outside.y),null)
 }
})

test('all long routes retain their placement numbers without label collisions',()=>{
 const draw=overlay()
 for(const entry of [...routes,...blastRoutes,...powerRoutes]){
  const pose=entry.anchor,preview=forecast(map,entry,[0,1],pose)
  const {g}=createTrial(map,entry,[0,1],pose)
  for(const [w,h] of sizes){
   const boxes=draw(g,{editing:true,long:true,blast:!!entry.blast,power:!!entry.power,preview,pose},w,h)
   const note=entry.id+' at '+w+'x'+h
   assert.deepEqual(boxes.map(b=>b.id).sort((a,b)=>a-b),entry.layout.map((_,i)=>i+1),note)
   boxes.forEach((a,i)=>{
    assert.ok(a.x>=0&&a.y>=0&&a.x+a.w<=w&&a.y+a.h<=h,note)
    for(const b of boxes.slice(i+1)){
     assert.ok(a.x+a.w<=b.x||b.x+b.w<=a.x||a.y+a.h<=b.y||b.y+b.h<=a.y,note)
    }
   })
  }
 }
})

test('clipped route numbers are omitted, and only the next trap gets a cue during a run',()=>{
 const draw=overlay(),entry=routes.at(-1),pose={...entry.anchor,x:entry.anchor.x+5}
 const preview=forecast(map,entry,[0,1],pose)
 assert.equal(preview.valid,false)
 const run=createTrial(map,entry,[0,1],entry.anchor)
 const tags=draw(run.g,{editing:true,long:true,preview,pose},370,315)
 assert.deepEqual(tags.map(a=>a.id).sort((a,b)=>a-b),preview.placements.flatMap((p,i)=>map.at(p.x,p.y)?[i+1]:[]))
 for(let i=0;i<150;i++)advanceTrial(run)
 assert.ok(run.hits>0&&!run.done)
 const boxes=draw(run.g,{...run,editing:false},370,315)
 assert.deepEqual(boxes.map(a=>a.id),[run.hits+1])
 while(!run.done)advanceTrial(run)
 assert.equal(draw(run.g,{...run,editing:false},370,315).length,0)
})


test('each launch draws a separate hot arc, including the last return to a spent mine',()=>{
 const strokes=[],draw=overlay(strokes)
 for(const entry of blastRoutes){
  const pose=entry.anchor,preview=forecast(map,entry,[0,1],pose)
  const run=createTrial(map,entry,[0,1],pose)
  const visibleArcs=()=>strokes.filter(s=>s==='#ff7928').length
  strokes.length=0
  draw(run.g,{editing:true,long:true,blast:true,preview,pose},630,480)
  assert.equal(visibleArcs(),preview.throws,'preview '+entry.id)
  assert.ok(visibleArcs()>0)
  while(!run.done)advanceTrial(run)
  strokes.length=0
  draw(run.g,{...run,editing:false},370,315)
  assert.equal(visibleArcs(),run.landings,'live trail '+entry.id)
 }
})

test('a revealed mine shows its facing and arc but no chain to an unseen mine',()=>{
 const entry=blastRoutes[0],{g}=createTrial(map,entry,[0,1],entry.anchor)
 const [mine,other]=g.traps,viewer=g.players[1]
 g.traps=[mine,other]
 other.x=mine.x+1
 other.y=mine.y+1
 viewer.state='scan'
 viewer.x=mine.x-1
 const {view,models,beams,markers}=deviceFixture()
 view.devices(g,viewer,{signs:false})
 assert.deepEqual([models.length,beams.length,markers.length],[0,0,0])
 mine.visibleUntil=1
 view.devices(g,viewer,{signs:false})
 assert.deepEqual(models,['trapM0'])
 assert.ok(markers.some(q=>q.kind==='pointer'&&q.x>mine.x&&q.y===mine.y))
 assert.ok(markers.some(q=>q.kind==='ring'&&Math.abs(q.x-mine.x-3)<1e-5&&q.y===mine.y))
 assert.ok(beams.length>0&&beams.every(b=>b[5]===mine.y&&b[8]===mine.y))
})

function deviceFixture(){
 const models=[],beams=[],markers=[]
 const model={rotation:{},scale:{setScalar(){}},position:{set(){}},userData:{}}
 const pool={
  use(key){models.push(key);return model},
  beam(...args){beams.push(args)},
  shape(kind,c,a,x,z,y){markers.push({kind,x,z,y});return model},
  flare(){}
 }
 const view=Object.assign(Object.create(View.prototype),{
  routes:new WeakMap(),pool,scanner:{material:{uniforms:{origin:{value:{set(){}}},time:{}}}}
 })
 return {view,models,beams,markers}
}

test('a mine prediction can only use bombs visible to the current camera',()=>{
 const entry=powerRoutes[0],{g}=createTrial(map,entry,[0,1],entry.anchor)
 const [mine,bomb]=g.traps,[owner,rival]=g.players
 const {view,markers,models}=deviceFixture()
 const preview=viewer=>{
  markers.length=models.length=0
  view.devices(g,viewer,{signs:false})
  const landing=markers.find(m=>m.kind==='ring')
  return landing&&[landing.x,landing.y].map(v=>Math.round(v*1000)/1000)
 }
 mine.visibleUntil=2
 for(const p of [owner,rival])Object.assign(p,{x:3,y:8,state:'scan'})
 assert.deepEqual(preview(rival),[7,8])
 assert.ok(!models.includes('trapB0'))
 assert.deepEqual(preview(owner),[9,8])
 assert.deepEqual(preview(rival),[7,8])
 bomb.visibleUntil=1
 assert.deepEqual(preview(rival),[9,8])
 assert.ok(markers.some(m=>m.kind==='pointer'&&m.y===bomb.y&&m.x>bomb.x))
 g.t=1
 assert.deepEqual(preview(rival),[7,8])
 g.traps=[mine]
 Object.assign(owner,{state:'plant',pending:{type:'B',x:bomb.x,y:bomb.y},dx:0,dy:1})
 assert.deepEqual(preview(owner),[7,10])
 assert.deepEqual(preview(rival),[7,8])
 assert.equal(g.traps.length,1)
})

test('the boost portion is highlighted after a hit, in forecasts and live traces',()=>{
 const strokes=[],draw=overlay(strokes)
 for(const entry of powerRoutes){
  const pose=entry.anchor,preview=forecast(map,entry,[0,1],pose)
  const run=createTrial(map,entry,[0,1],pose)
  strokes.length=0
  draw(run.g,{editing:true,long:true,blast:true,power:true,preview,pose},370,315)
  assert.ok(strokes.includes('#bf5fff'),'preview '+entry.id)
  while(!run.done&&!run.boosts)advanceTrial(run)
  for(let i=0;i<3;i++)advanceTrial(run)
  strokes.length=0
  draw(run.g,{...run,editing:false},630,480)
  assert.ok(strokes.includes('#bf5fff'),'active '+entry.id)
 }
})
