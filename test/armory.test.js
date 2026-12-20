import test from 'node:test'
import assert from 'node:assert/strict'
import {fighters} from '../src/fighters.js'
import {deviceCatalog,getLoadout,validKit,templates,sequenceHint,selectedKit} from '../src/armory.js'
import {createGame,step} from '../src/sim.js'
import {newLesson,cycleCell} from '../src/workbench.js'
import {arenas} from '../src/maps.js'

test('84 combinations in 504 slot orders preserve native capacity and supplied stock',()=>{
 const types=Object.keys(deviceCatalog),sets=new Set()
 let count=0
 for(const a of types)for(const b of types)for(const c of types){
  const kit=[a,b,c]
  if(!validKit(kit))continue
  count++
  sets.add([...kit].sort().join(''))
  for(const [i,f] of fighters.entries()){
   const load=getLoadout(i,kit)
   assert.deepEqual(load.kit,kit)
   assert.notEqual(load.kit,kit)
   assert.deepEqual(load.caps,kit.map(k=>f.kit.includes(k)?f.caps[f.kit.indexOf(k)]:deviceCatalog[k].max))
   assert.ok(sequenceHint(kit).length>10)
  }
 }
 assert.equal(count,504)
 assert.equal(sets.size,84)
 for(const [,k] of templates)assert.ok(validKit([...k]))
})
test('invalid storage and duplicate devices use the original kit',()=>{
 for(const bad of [null,'MSB',[],['M','S'],['M','S','M'],['P','B','constructor'],['M',,'G'],[3,'V','R']]){
  assert.equal(validKit(bad),false)
  assert.deepEqual(getLoadout(0,bad).kit,fighters[0].kit)
 }
 assert.match(sequenceHint(['B','F','V']),/Sem gatilho/)
})
test('the campaign rival keeps its kit and training kits remain isolated per pilot and player',()=>{
 const s={mode:'local',custom:{'0-0':['V','M','R'],'1-0':['R','T','G']},picks:[0,0]}
 const kits=[0,1].map(i=>selectedKit(s,i).kit)
 const g=createGame({map:arenas[6].build({compact:true}),fighters:s.picks,kits})
 s.mode='story'
 assert.deepEqual(selectedKit(s,1).kit,fighters[0].kit)
 assert.deepEqual(selectedKit(s,0).kit,kits[0])
 s.picks[0]=1
 assert.deepEqual(selectedKit(s,0).kit,fighters[1].kit)
 step(g,[{plant:true},{plant:true}])
 for(let i=0;i<35;i++)step(g)
 assert.deepEqual(g.traps.map(a=>a.type).sort(),['R','V'])
 for(const [id,p] of g.players.entries()){
  assert.deepEqual(p.kit,kits[id])
  assert.equal(p.stock[0],p.caps[0]-1)
 }
})

test('editing the practice lane skips exhausted devices and keeps the layout between attempts',()=>{
 const s={mode:'tutorial',picks:[0,1],custom:{'0-0':['T','V','B']}}
 s.lab=newLesson(s,'custom',true)
 for(let i=0;i<7;i++)cycleCell(s.lab,i)
 assert.deepEqual(s.bench.lane,[...'TTVVBBB'])
 const run=newLesson(s,'custom',false)
 assert.equal(run.scenario.placements.length,7)
 cycleCell(s.lab,0)
 assert.deepEqual(s.bench.lane,[...'BTVVBBB'])
 cycleCell(s.lab,0)
 assert.equal(s.bench.lane[0],null)
 assert.equal(run.scenario.placements[0][0],'T')
 s.picks[0]=2
 assert.equal(newLesson(s,'custom',true).scenario.placements.length,0)
})

test('duel circuits use temporary kits only in CPU and local matches',()=>{
 const s={picks:[0,1],custom:{'0-0':[...'VPT']},circuit:true}
 for(const mode of ['cpu','local']){
  s.mode=mode
  for(const id of [0,1]){
   const {kit,caps}=selectedKit(s,id)
   assert.deepEqual(kit,[...'FRM'])
   assert.deepEqual(caps.slice(0,2),[24,12])
  }
 }
 for(const mode of ['story','tutorial']){
  s.mode=mode
  assert.deepEqual(selectedKit(s,0).kit,[...'VPT'])
 }
 s.mode='cpu'
 s.circuit=false
 assert.deepEqual(selectedKit(s,0).kit,[...'VPT'])
})

test('temporary power kits allow extra bombs without changing the saved stock',()=>{
 const s={picks:[0,1],custom:{'0-0':[...'VPT']},circuit:'power'}
 for(const mode of ['cpu','local']){
  s.mode=mode
  for(const id of [0,1])assert.deepEqual(selectedKit(s,id),{kit:[...'MBR'],caps:[24,12,12]})
 }
 for(const mode of ['story','tutorial']){
  s.mode=mode
  assert.deepEqual(selectedKit(s,0).kit,[...'VPT'])
 }
 s.mode='cpu'
 s.circuit=false
 assert.deepEqual(selectedKit(s,0),getLoadout(0,[...'VPT']))
})
