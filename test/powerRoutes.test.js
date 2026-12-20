import test from 'node:test'
import assert from 'node:assert/strict'
import {powerRoutes} from '../src/powerRoutes.js'
import {buildTestMap} from '../src/catalog.js'
import {validKit} from '../src/armory.js'
import {fighters} from '../src/fighters.js'
import {advanceTrial,createTrial,forecast} from '../src/trials.js'

const map=buildTestMap()
const near=(a,b)=>Math.abs(a-b)<1e-6
// Expected world-space landing cells and the number of bombs in each flight.
// Only the simulation knows the actual timing, arc and impact order.
const expected=[
  [[9,8,1]],[[11,8,2]],[[13,8,3]],[[15,8,4]],
  [[9,9,2]],[[8,8,4]],[[4,8,4]],[[14,6,5]],
  [[15,8,4]],[[9,5,1],[9,14,3]],
  [[8,7,1],[10,10,1],[5,10,1]],[[13,5,3],[9,8,1]],
  [[10,8,1],[10,13,1]],[[10,5,1],[11,10,1],[6,10,1]],
  [[13,8,2],[6,8,2]],
  [[9,3,0],[12,3,0],[12,6,0],[15,6,0],[15,9,0],[12,9,0],
   [12,12,0],[9,12,0],[9,15,0],[6,15,0],[6,12,0],[3,12,0],
   [3,7,1],[8,7,1],[8,10,0],[5,10,0],[10,10,1],[1,8,0]]
]
function rotate(x,y,r){
  for(let i=0;i<r;i++) [x,y]=[map.w-1-y,x]
  return {x,y,r}
}

test('117–132 use three device types and compare one to four aligned bombs from one launch point',()=>{
  assert.deepEqual(powerRoutes.map(e=>e.id),expected.map((_,i)=>117+i))
  for(const e of powerRoutes){
    assert.ok(e.power&&e.long&&e.blast&&validKit(e.kit))
    assert.equal(e.layout[0].type,'M')
    assert.ok(e.layout.every(t=>e.kit.includes(t.type)))
    assert.equal(new Set(e.layout.map(a=>[a.dx,a.dy].join())).size,e.layout.length)
    if(e.id<=120){
      assert.deepEqual(e.anchor,{x:4,y:8,r:0})
      assert.equal(e.layout.filter(t=>t.type==='B'&&t.turn===0).length,e.id-116)
    }
  }
})

test('all 576 boosted previews land on the required cells across pilot mass and orientation',()=>{
  for(const [i,e] of powerRoutes.entries()){
    const bombs=e.layout.filter(t=>t.type==='B').length
    const launchers=e.layout.filter(t=>t.type==='M'||t.type==='S').length
    for(const [id,pilot] of fighters.entries()) for(let r=0;r<4;r++){
      const label='#'+e.id+' '+pilot.name+' '+r*90+'°'
      const pose=rotate(e.anchor.x,e.anchor.y,r)
      const t=forecast(map,e,[(id+1)%fighters.length,id],pose)
      assert.ok(t.valid&&t.full&&t.progress===1,label)
      assert.equal(t.boosts,bombs,label)
      assert.equal(t.throws,launchers,label)
      assert.equal(t.landings,launchers,label)
      assert.equal(t.shortThrows,0,label)
      assert.equal(t.hits,e.layout.length,label)
      assert.equal(t.peak,e.layout.length,label)
      assert.equal(t.flights.length,expected[i].length,label)
      let longest=0
      for(const [n,[tx,ty,count]] of expected[i].entries()){
        const dest=rotate(tx,ty,r),flight=t.flights[n]
        const range=Math.hypot(flight.x-dest.x,flight.y-dest.y)
        assert.ok(near(flight.tx,dest.x)&&near(flight.ty,dest.y),label)
        assert.ok(near(flight.range,range),label)
        assert.equal(flight.boosts,count,label)
        assert.equal(flight.blocked,false,label)
        longest=Math.max(longest,range)
      }
      assert.ok(near(t.maxRange,longest),label)
      if(e.id<=120) assert.ok(near(t.maxRange,3+2*bombs),label)
      if(e.id===128) assert.ok(near(t.distance,164),label)
      if(e.id===129) assert.equal(t.hitOrder.join(''),'MBMBG',label)
      if(e.id===130) assert.equal(t.hitOrder.join(''),'MBVMBMBV',label)
      if(e.id===131) assert.equal(t.hitOrder.join(''),'MBBSBB',label)
      if(e.id===132){
        assert.ok(near(t.distance,202),label)
        assert.equal(t.damage,890,label)
        assert.equal(t.peak,43,label)
      }
    }
  }
})

test('actual midair blasts add two cells in their planted directions without steering the runner',()=>{
  for(const e of powerRoutes) for(const id of fighters.keys()){
    const trial=createTrial(map,e,[(id+1)%fighters.length,id],e.anchor)
    const [owner,target]=trial.g.players
    const remaining=trial.placements.filter(a=>a.type==='B')
    const launchers=trial.placements.filter(a=>a.type==='M'||a.type==='S')
    const times=new Set()
    let pending=null
    while(!trial.done&&trial.g.tick<1800){
      const launched=trial.launched
      advanceTrial(trial)
      if(launched) assert.deepEqual(target.keys,{})
      for(const event of trial.g.events){
        assert.notEqual(event.type,'wallHit')
        if(event.type==='blastLaunch'){
          assert.equal(pending,null)
          const device=launchers.shift()
          assert.equal(event.deviceType,device.type)
          if(device.type==='S') assert.ok(owner.keys.switch)
          assert.ok(near(event.x,device.x)&&near(event.y,device.y))
          pending={x:event.x+3*event.dx,y:event.y+3*event.dy}
        }
        if(event.type==='blastBoost'){
          const index=remaining.findIndex(a=>a.x===event.bx&&a.y===event.by)
          assert.ok(index>=0&&pending&&target.air>0)
          const [bomb]=remaining.splice(index,1)
          times.add(trial.g.tick)
          pending.x+=2*bomb.dx
          pending.y+=2*bomb.dy
          assert.ok(near(event.tx,pending.x)&&near(event.ty,pending.y))
        }
        if(event.type==='land'&&event.blast){
          assert.ok(near(event.x,pending.x)&&near(event.y,pending.y))
          pending=null
        }
      }
    }
    assert.ok(trial.done&&trial.full)
    assert.equal(owner.hp,owner.maxHp)
    assert.equal(pending,null)
    assert.equal(remaining.length,0)
    assert.equal(launchers.length,0)
    assert.equal(trial.g.traps.length,0)
    if(e.id===120) assert.equal(times.size,1)
    if(e.id===125) assert.equal(times.size,4)
  }
})
