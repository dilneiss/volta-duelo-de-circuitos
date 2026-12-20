import test from 'node:test'
import assert from 'node:assert/strict'
import {closestStart,rotatePose} from '../src/sequences.js'
import {routes} from '../src/routes.js'
import {buildTestMap} from '../src/catalog.js'
import {fighters} from '../src/fighters.js'
import {getLoadout,validKit} from '../src/armory.js'
import {createTrial,advanceTrial,forecast} from '../src/trials.js'

const map=buildTestMap()

// Rotate around the middle of the board, not around the first device. Every
// route needs space for the runner's three-tile approach as well as the traps.
function rotated(entry,r){
  let {x,y}=entry.anchor
  for(let i=0;i<r;i++) [x,y]=[map.w-1-y,x]
  return {x,y,r}
}

test('long layouts have stable IDs, real stock and legal orthogonal turns',()=>{
  assert.deepEqual(routes.map(e=>e.id),Array.from({length:12},(_,i)=>93+i))
  assert.equal(new Set(routes.map(e=>e.name)).size,routes.length)
  for(const {long,kit,layout,anchor} of routes){
    assert.ok(long&&validKit(kit))
    assert.equal(anchor.r,0)
    assert.equal(layout[0].dx,0)
    assert.equal(layout[0].dy,0)
    assert.ok(layout.length>=8)
    assert.equal(new Set(layout.map(a=>[a.dx,a.dy].join())).size,layout.length)
    for(const p of fighters.keys()){
      const {caps}=getLoadout(p,kit,true)
      for(const [slot,type] of kit.entries()){
        assert.ok(layout.filter(a=>a.type===type).length<=caps[slot])
      }
    }
    for(const [i,a] of layout.entries()){
      assert.ok(kit.includes(a.type))
      assert.ok([0,1,2,3].includes(a.turn))
      if(a.type!=='F'&&a.type!=='R') continue
      const b=layout[i+1]
      const dx=b.dx-a.dx,dy=b.dy-a.dy
      assert.deepEqual([Math.sign(dx),Math.sign(dy)],[[1,0],[0,1],[-1,0],[0,-1]][a.turn])
      if(a.type==='R') assert.equal(Math.hypot(dx,dy),3)
    }
  }
})

test('all twelve routes carry every target to every device in all four orientations',()=>{
  for(const e of routes){
    const expected=e.layout.map(a=>a.type)
    for(const i of fighters.keys()) for(let r=0;r<4;r++){
      const label='#'+e.id+' '+fighters[i].name+' '+r*90+'°'
      const result=forecast(map,e,[(i+1)%fighters.length,i],rotated(e,r))
      assert.ok(result.valid,label+' '+result.reason)
      assert.deepEqual(result.hitOrder,expected,label)
      assert.equal(result.peak,e.layout.length,label)
      assert.ok(result.full&&result.progress===1,label)
      assert.ok(result.distance>=35&&result.ticks<1800,label)
      assert.ok(result.path.every(p=>Math.hypot(p.x-result.shooter.x,p.y-result.shooter.y)>.68),label)
      if(e.id===100) assert.ok(Math.abs(result.distance-100)<1e-6,label)
      if(e.id===102||e.id===104){
        const [distance,hits,damage,boosts,range]=e.id===102 ? [120,18,458,2,7]:[144,26,610,4,3]
        assert.ok(Math.abs(result.distance-distance)<1e-6,label)
        assert.equal(result.hits,hits,label)
        assert.equal(result.damage,damage,label)
        assert.equal(result.boosts,boosts,label)
        assert.equal(result.shortThrows,0,label)
        assert.equal(result.flights.length,1,label)
        assert.ok(Math.abs(result.flights[0].range-range)<1e-6,label)
      }
    }
  }
})

test('no steering after launch and actual positions, timers and hits match the preview',()=>{
  for(const e of routes){
    const preview=forecast(map,e,[0,1],e.anchor)
    const trial=createTrial(map,e,[0,1],e.anchor)
    const [owner,target]=trial.g.players
    const consumed=[]
    let jumps=0
    while(!trial.done&&trial.g.tick<1800){
      const airborne=trial.launched
      advanceTrial(trial)
      if(airborne) assert.deepEqual(target.keys,{})
      for(const event of trial.g.events){
        if(event.type==='spring') jumps++
        if(event.device) consumed.push([event.device,event.x,event.y])
      }
    }
    assert.ok(trial.done)
    assert.equal(owner.hp,owner.maxHp)
    assert.equal(trial.g.traps.length,0)
    assert.equal(trial.g.tick,preview.ticks)
    assert.deepEqual(consumed,trial.placements.map(({type,x,y})=>[type,x,y]))
    for(const field of ['path','order','hitOrder','damage','peak','distance','boosts','maxRange','flights']){
      assert.deepEqual(trial[field],preview[field],e.name+' '+field)
    }
    if(e.id===94){
      // The runner clears a still armed second spring, then uses it on return.
      const above=trial.path.findIndex(p=>p.air>.9&&Math.abs(p.x-9)<.1&&Math.abs(p.y-8)<.1)
      assert.ok(above>0)
      assert.ok(trial.path.slice(above+1).some(p=>!p.air&&p.x===9&&p.y===8))
    }
    if(e.id===97) assert.equal(jumps,12)
  }
})

test('blocked long routes point to a playable start while keeping the requested orientation',()=>{
 for(const entry of routes){
  let anchor=entry.anchor
  for(let r=0;r<4;r++){
   const pose={x:0,y:0,r}
   const predict=p=>forecast(map,entry,[0,1],p)
   const proposed=predict(pose)
   assert.equal(proposed.valid,false)
   const suggestion=closestStart(map,pose,proposed,predict)
   assert.ok(suggestion&&predict(suggestion).full)
   assert.equal(suggestion.r,r)
   assert.deepEqual(pose,{x:0,y:0,r})
   if([101,104].includes(entry.id))assert.deepEqual(suggestion,anchor)
   anchor=rotatePose(map,entry,anchor)
  }
 }
})
