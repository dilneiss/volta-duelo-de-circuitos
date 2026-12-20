import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLab, customLesson, labInput, scenarios} from '../src/lab.js'
import {deviceCatalog, validKit} from '../src/armory.js'
import {fighters, step} from '../src/sim.js'

// Expected activations (not kit order) and actual total HP lost, including poison.
const outcomes = [
  ['RMB',346],['VTB',206],['FP',60],['VM',210],
  ['TBB',318],['FRM',210],['SB',306],['FPG',345]
]

test('the lab demonstrates all nine devices using equippable three-slot kits',()=>{
  assert.equal(scenarios.length,outcomes.length)
  assert.ok(scenarios.every(({kit})=>validKit(kit)))
  const covered=new Set(outcomes.flatMap(([sequence])=>[...sequence]))
  assert.deepEqual(covered,new Set(Object.keys(deviceCatalog)))
})

function run(index, picks) {
  const g=createLab(index,picks)
  const [owner,target]=g.players
  const {kit,placements}=scenarios[index]
  assert.deepEqual(owner.kit,kit)
  assert.equal(g.traps.length,placements.length)
  assert.equal(g.cpu,0)
  owner.stock.forEach((n,i)=>{
    assert.ok(n>=0)
    assert.equal(n,owner.caps[i]-placements.filter(([code])=>code===kit[i]).length)
  })
  const timeline=[]
  let chain=0
  const ticks=placements.some(([type])=>type==='G') ? 12*60 : 5*60
  for(let t=0;t<ticks;t++){
    step(g,labInput(g,index))
    if(t<42) assert.equal(target.x,6)
    chain=Math.max(chain,target.trapChain)
    for(const e of g.events) {
      if(e.device) timeline.push([g.tick,e.device,target.x,target.air])
    }
  }
  assert.equal(g.traps.length,0)
  assert.equal(owner.hp,owner.maxHp)
  assert.equal(target.poison,0)
  assert.equal(target.state,'idle')
  assert.equal(g.result,null)
  const damage=target.maxHp-target.hp
  assert.equal(owner.stats.damage,damage)
  assert.equal(owner.stats.combo,chain)
  return {timeline,chain,damage}
}

for(const [index,{name}] of scenarios.entries()){
  test(name+' activates the full chain against each of the nine pilots',()=>{
    const [sequence,loss]=outcomes[index]
    for(const [i,pilot] of fighters.entries()){
      const {timeline,chain,damage}=run(index,[(i+1)%fighters.length,i])
      assert.equal(timeline.map(([,type])=>type).join(''),sequence,pilot.name)
      assert.equal(chain,sequence.length,pilot.name)
      assert.equal(damage,loss,pilot.name)
    }
  })
}
test('restarting a lesson repeats its activation timing and travel exactly',()=>{
  const first=run(5,[8,2])
  assert.deepEqual(first,run(5,[8,2]))
  const [,spring,landing]=first.timeline
  assert.equal(landing[0]-spring[0],39)
  assert.ok(Math.abs(landing[2]-spring[2]-3)<1e-8)
  assert.equal(landing[3],0)
})

function runCustom(kit,lane,{picks=[0,1],switchAt=Infinity}={}) {
  const index=scenarios.length
  const lesson=customLesson([...kit],[...lane].map(code=>code==='.'?null:code))
  const g=createLab(index,picks,lesson)
  const [owner,target]=g.players
  assert.equal(target.x,4)
  let fired=false
  const events=[]
  for(let t=0;t<780 && !g.result;t++){
    const trigger=!fired && target.x>=switchAt
    if(trigger) fired=true
    step(g,labInput(g,index,lesson,trigger))
    events.push(...g.events)
  }
  assert.equal(owner.hp,owner.maxHp)
  const order=events.map(e=>e.device).join('')
  return {target,events,order,damage:owner.stats.damage,combo:owner.stats.combo}
}

test('custom lane has seven level, reachable, plantable cells and obeys per-pilot limits',()=>{
  const index=scenarios.length
  const kit=[...'SBG'],lane=Array(7).fill('B')
  const lesson=customLesson(kit,lane)
  kit[0]='X'
  lane[0]='M'
  assert.deepEqual(lesson.kit,[...'SBG'])
  assert.equal(lesson.custom,true)
  assert.equal(lesson.name,'Sua sequência')
  assert.deepEqual(lesson.placements,Array.from({length:7},(_,i)=>['B',6+i]))
  const g=createLab(index,[7,0],lesson)
  assert.equal(g.traps.length,7)
  for(const {x,y} of g.players) assert.ok(g.map.canMove(x,y,x,y,.34))
  for(let x=4;x<=13;x++){
    assert.equal(g.map.at(x,9).kind,'floor')
    assert.equal(g.map.height(x,9),0)
    assert.ok(g.map.canMove(x,9,x+.1,9,.34))
  }
  assert.deepEqual(g.traps.map(t=>[t.type,t.x]),lesson.placements)
  assert.equal(g.players[0].stock[1],1)
  const limited=createLab(index,[0,1],lesson)
  assert.equal(limited.traps.length,4)
  assert.equal(limited.players[0].stock[1],0)
  assert.throws(()=>customLesson([...'BBB'],lane),RangeError)
  assert.deepEqual(customLesson([...'SBG'],[...'M......B']).placements,[])
})

test('manual switch can score a hit, miss, or stay untouched while the runner passes',()=>{
  const inactive=runCustom('MSB','..SB...')
  assert.equal(inactive.order,'')
  assert.equal(inactive.damage,0)
  assert.equal(Math.round(inactive.target.x),13)
  const hit=runCustom('MSB','..SB...',{switchAt:8})
  assert.equal(hit.order,'SB')
  assert.equal(hit.damage,306)
  const launches=hit.events.filter(e=>e.type==='blastLaunch')
  assert.equal(launches.length,1)
  assert.equal(launches[0].deviceType,'S')
  assert.equal(hit.events.filter(e=>e.type==='blastBoost').length,1)
  assert.ok(Math.abs(hit.target.x-launches[0].x-5)<1e-6)
  const miss=runCustom('MSB','S.....M',{switchAt:4})
  assert.equal(miss.order,'SM')
  assert.equal(miss.damage,210)
  assert.equal(miss.combo,1)
})

test('the runner goes through gas and can still trigger a later mine',()=>{
  const gas=runCustom('FMG','...G...', {picks:[3,7]})
  assert.ok(gas.damage>0)
  assert.equal(Math.round(gas.target.x),13)
  const mine=runCustom('FMG','...G..M',{picks:[3,7]})
  assert.equal(mine.order,'GM')
  assert.ok(mine.damage>210)
  assert.equal(mine.combo,2)
})

test('custom control traps yield to physics without restarting the runner after recovery',()=>{
  const jump=runCustom('RMB','R..MB..')
  assert.equal(jump.order,'RMB')
  assert.equal(jump.damage,346)
  assert.equal(jump.combo,3)
  assert.ok(Math.abs(jump.target.x-14)<1e-8)
  const pull=runCustom('VPM','V......')
  assert.equal(pull.target.x,6)
  const pit=runCustom('FPT','F...P..')
  assert.equal(pit.target.x,10)
  assert.equal(pit.target.state,'idle')
  const last=runCustom('RMB','......R')
  assert.ok(Math.abs(last.target.x-15)<1e-8)
})
