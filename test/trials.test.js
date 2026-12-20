import test from 'node:test'
import assert from 'node:assert/strict'
import {buildTestMap,catalog,TEST_ANCHOR} from '../src/catalog.js'
import {advanceTrial,createTrial,forecast} from '../src/trials.js'
import {fighters} from '../src/sim.js'

const map=buildTestMap()
const guided=[
  ['RMB',346],['VTB',206],['FP',60],['VM',210],
  ['TBB',318],['FRM',210],['SB',306],['FPG',345]
]

function run(entry,picks,pose=TEST_ANCHOR) {
  const preview=forecast(map,entry,picks,pose)
  assert.ok(preview.valid,preview.reason)
  const trial=createTrial(map,entry,picks,pose)
  const {g}=trial,[operator,target]=g.players
  assert.equal(g.map,map)
  assert.deepEqual([operator.x,operator.y],[preview.shooter.x,preview.shooter.y])
  assert.deepEqual([target.x,target.y],[preview.start.x,preview.start.y])
  assert.equal(g.traps.length,entry.layout.length)
  for(const [i,type] of operator.kit.entries()) {
    const count=entry.layout.filter(a=>a.type===type).length
    assert.equal(operator.stock[i],operator.caps[i]-count)
  }
  for(let i=0;!trial.done&&i<720;i++) {
    advanceTrial(trial)
    if(i<42) assert.deepEqual([target.x,target.y],[preview.start.x,preview.start.y])
  }
  assert.ok(trial.done)
  assert.equal(operator.hp,operator.maxHp)
  assert.equal(trial.damage,operator.stats.damage)
  assert.equal(trial.damage,target.maxHp-target.hp)
  assert.equal(g.tick,preview.ticks)
  for(const key of ['order','damage','hits','hitOrder','full','path','distance','peak','progress','boosts','flights','maxRange','shortThrows']) {
    assert.deepEqual(trial[key],preview[key],entry.name+' '+key)
  }
  advanceTrial(trial)
  assert.equal(g.tick,preview.ticks)
  return trial
}

test('the eight guided trials preserve order and damage against every pilot',()=>{
  const spawns=structuredClone(map.spawns)
  for(const [index,[order,damage]] of guided.entries()) {
    for(const i of fighters.keys()) {
      const trial=run(catalog[index],[(i+1)%fighters.length,i])
      assert.equal(trial.order.join(''),order)
      assert.equal(trial.damage,damage)
      assert.equal(trial.hits,order.length)
      assert.ok(trial.full)
      if(['RMB','TBB','SB'].includes(order)){
        const range=order==='SB'?1:5
        assert.equal(trial.boosts,1)
        assert.equal(trial.shortThrows,0)
        assert.equal(trial.flights.length,1)
        assert.ok(Math.abs(trial.maxRange-range)<1e-6)
        const flight=trial.flights[0]
        assert.ok(Math.abs(flight.tx-flight.x-(order==='SB'?-1:5))<1e-6)
      }
      if(!order.includes('G')) assert.ok(trial.g.tick<360)
      else assert.equal(trial.g.players[1].poison,0)
    }
  }
  assert.deepEqual(map.spawns,spawns)
})

test('rotating the anchor rotates the runner, all emitters and the flight path',()=>{
  for(const [r,[dx,dy]] of [[1,0],[0,1],[-1,0],[0,-1]].entries()) {
    const trial=run(catalog[5],[3,4],{x:8,y:8,r})
    assert.deepEqual(trial.start,{x:8-3*dx,y:8-3*dy})
    assert.ok(trial.placements.every(a=>a.dx===dx&&a.dy===dy))
    assert.ok(trial.path.some(p=>p.air>1))
    for(const p of trial.path) {
      assert.ok(Math.abs((p.x-8)*dy-(p.y-8)*dx)<1e-6)
      assert.ok(map.canMove(p.x,p.y,p.x,p.y,.34))
    }
    assert.equal(trial.order.join(''),'FRM')
    assert.ok(trial.full)
  }
})

test('out-of-bounds, duplicate cells, short approaches and excess stock are rejected before play',()=>{
  const extra={...catalog[0],layout:[0,1,2,3].map(dx=>({type:'R',dx,dy:0}))}
  const duplicate={...catalog[0],layout:[{type:'R',dx:0,dy:0},{type:'M',dx:0,dy:0}]}
  for(const [entry,pose,mask] of [
    [catalog[0],{x:12,y:8,r:0},[true,true,false]],
    [catalog[0],{x:2,y:8,r:0},[true,true,true]],
    [extra,TEST_ANCHOR,[true,true,true,false]],
    [duplicate,TEST_ANCHOR,[false,false]]
  ]) {
    const f=forecast(map,entry,[0,1],pose)
    assert.equal(f.valid,false)
    assert.ok(f.reason.length>0)
    assert.deepEqual(f.placements.map(a=>a.valid),mask)
    assert.ok(f.start&&f.shooter)
    assert.deepEqual(f.path,[])
    assert.equal(f.distance,0)
    assert.equal(f.peak,0)
    assert.equal(f.progress,0)
    assert.equal(createTrial(map,entry,[0,1],pose),null)
  }
})

test('a triggered bomb outside damage radius is a miss and cannot complete the trial',()=>{
  const trial=run({
    id:99,kit:['S','B','M'],switchAt:-1.25,
    layout:[{type:'S',dx:0,dy:0},{type:'B',dx:1,dy:0}]
  },[0,1])
  assert.deepEqual(trial.order,['S','B'])
  assert.deepEqual(trial.hitOrder,['S'])
  assert.equal(trial.damage,170)
  assert.equal(trial.boosts,0)
  assert.ok(Math.abs(trial.maxRange-3)<1e-6)
  assert.equal(trial.hits,1)
  assert.equal(trial.progress,.5)
  assert.equal(trial.peak,1)
  assert.equal(trial.distance,0)
  assert.equal(trial.full,false)
})

test('the runner resumes after a pit to reach a panel and mine in an open trial',()=>{
  const trial=run({
    id:99,kit:['P','F','M'],
    layout:[{type:'P',dx:0,dy:0},{type:'F',dx:2,dy:0},{type:'M',dx:4,dy:0}]
  },[0,1])
  assert.deepEqual(trial.hitOrder,['P','F','M'])
  assert.equal(trial.damage,270)
  assert.equal(trial.full,true)
})
