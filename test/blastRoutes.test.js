import test from 'node:test'
import assert from 'node:assert/strict'
import {blastRoutes} from '../src/blastRoutes.js'
import {buildTestMap} from '../src/catalog.js'
import {fighters} from '../src/fighters.js'
import {validKit} from '../src/armory.js'
import {advanceTrial,createTrial,forecast} from '../src/trials.js'

const map=buildTestMap()
const expected=[
  // Contact launches, distance, devices hit, boosts, range of the last mine.
  [12,36,12],[6,18,7],[8,24,11,2,3],[14,42,14],[7,30,11],[7,40,11],
  [18,54,18],[10,32,14,3,5],[16,48,16],[16,48,17],[14,93,24],[19,57,19]
]
const near=(a,b)=>Math.abs(a-b)<1e-6
function rotated({anchor},r){
  let {x,y}=anchor
  for(let i=0;i<r;i++) [x,y]=[map.w-1-y,x]
  return {x,y,r}
}

test('blast trials have permanent numbers, three-slot kits and an initial pressure mine',()=>{
  assert.deepEqual(blastRoutes.map(e=>e.id),expected.map((_,i)=>105+i))
  assert.equal(new Set(blastRoutes.map(e=>e.name)).size,expected.length)
  for(const e of blastRoutes){
    assert.ok(e.long&&e.blast&&validKit(e.kit))
    assert.equal(e.anchor.r,0)
    assert.equal(e.layout[0].type,'M')
    assert.ok(e.layout.every(t=>e.kit.includes(t.type)&&'MFRPTB'.includes(t.type)))
    assert.equal(e.layout.filter(a=>a.type==='M').length,expected[e.id-105][0])
  }
  const pure=blastRoutes.filter(e=>e.layout.every(t=>t.type==='M'))
  assert.deepEqual(pure.map(e=>e.id),[105,108,111,113,116])
})

test('all 432 forecasts preserve mine range and directional boosts across pilot mass and rotation',()=>{
  for(const [i,e] of blastRoutes.entries()){
    const [count,distance,hits,boosts=0,lastRange=3]=expected[i]
    for(const [id,fighter] of fighters.entries()) for(let r=0;r<4;r++){
      const label='#'+e.id+' '+fighter.name+' '+r*90+'°'
      const result=forecast(map,e,[(id+1)%fighters.length,id],rotated(e,r))
      assert.ok(result.valid,label+' '+result.reason)
      assert.ok(result.full&&result.progress===1,label)
      assert.equal(result.hits,hits,label)
      assert.equal(result.peak,hits,label)
      assert.equal(result.throws,count,label)
      assert.equal(result.landings,count,label)
      assert.equal(result.shortThrows,0,label)
      assert.equal(result.boosts,boosts,label)
      assert.ok(near(result.maxRange,lastRange),label)
      assert.equal(result.flights.length,count,label)
      for(const [j,flight] of result.flights.entries()){
        assert.equal(flight.blocked,false,label)
        assert.equal(flight.boosts,j===count-1?boosts:0,label)
        assert.ok(near(flight.range,j===count-1?lastRange:3),label)
      }
      assert.ok(near(result.distance,distance),label)
      assert.ok(result.ticks<1800,label)
    }
  }
})

test('live landings follow three cells from the mine plus two per airborne bomb, without steering',()=>{
  for(const e of blastRoutes) for(const id of fighters.keys()){
    const trial=createTrial(map,e,[(id+1)%fighters.length,id],e.anchor)
    const mines=trial.placements.filter(a=>a.type==='M')
    const [owner,target]=trial.g.players
    const bombs=trial.placements.filter(a=>a.type==='B')
    let flights=0,pending=null,boosts=0
    while(!trial.done&&trial.g.tick<1800){
      const launched=flights>0
      advanceTrial(trial)
      if(launched) assert.deepEqual(target.keys,{})
      for(const event of trial.g.events){
        assert.notEqual(event.type,'wallHit')
        if(event.type==='blastLaunch'){
          assert.equal(event.deviceType,'M')
          assert.equal(event.target,target.id)
          assert.equal(pending,null)
          const mine=mines[flights++]
          assert.ok(near(event.x,mine.x)&&near(event.y,mine.y))
          assert.ok(near(event.dx,mine.dx)&&near(event.dy,mine.dy))
          pending={x:mine.x+3*mine.dx,y:mine.y+3*mine.dy}
        }
        if(event.type==='explosion'&&event.device==='B') assert.ok(pending)
        if(event.type==='blastBoost'){
          assert.ok(pending)
          assert.equal(event.target,target.id)
          const bomb=bombs[boosts++]
          assert.ok(near(event.bx,bomb.x)&&near(event.by,bomb.y))
          pending.x+=2*bomb.dx
          pending.y+=2*bomb.dy
          assert.ok(near(event.tx,pending.x)&&near(event.ty,pending.y))
        }
        if(event.type==='land'&&event.blast){
          assert.equal(event.owner,target.id)
          assert.ok(near(event.x,pending.x))
          assert.ok(near(event.y,pending.y))
          pending=null
        }
      }
    }
    assert.equal(pending,null)
    assert.equal(flights,mines.length)
    assert.equal(boosts,bombs.length)
    assert.equal(owner.hp,owner.maxHp)
    assert.ok(trial.done&&trial.full)
    assert.equal(trial.g.traps.length,0)
  }
})
