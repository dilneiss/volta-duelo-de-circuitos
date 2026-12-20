import {test} from 'node:test'
import assert from 'node:assert/strict'
import {catalog, buildTestMap, TEST_ANCHOR} from '../src/catalog.js'
import {deviceCatalog, templates, validKit} from '../src/armory.js'
import {scenarios} from '../src/lab.js'
import {fighters} from '../src/fighters.js'
import {forecast} from '../src/trials.js'

const key=kit=>[...kit].sort().join('')
const map=buildTestMap()

test('the test deck has a flat central lane, reachable tiles and real walls',()=>{
  assert.equal(map.w,17)
  assert.equal(map.h,17)
  assert.equal(map.tiles.length,17*17)
  assert.deepEqual([map.pads,map.drops,map.hazards],[[],[],[]])
  const {x:cx,y:cy}=TEST_ANCHOR
  for(const t of map.tiles){
    const {x,y,kind}=t
    assert.equal(map.at(x,y),t)
    assert.equal(kind,map.at(16-x,16-y).kind)
    if(x===0||y===0||x===16||y===16) assert.equal(kind,'wall')
    if(x>=2&&x<=14&&y>=3&&y<=13){
      assert.equal(kind,'floor')
      assert.equal(map.height(x,y),0)
    }
    if(kind==='floor'&&(x!==cx||y!==cy)){
      assert.deepEqual(map.path(cx,cy,x,y).at(-1),{x,y})
    }
  }
  assert.equal(map.canMove(1,8,15,8),true)
  assert.equal(map.sight(1,8,15,8),true)
  assert.equal(map.canMove(2,2,5,2),false)
  assert.equal(map.sight(2,2,5,2),false)
  assert.deepEqual(map.path(2,2,3,2),[])
  assert.ok(map.path(2,2,5,2).length>3)
  assert.equal(map.at(-1,8),null)
  assert.equal(map.at(17,8),null)
})

test('numbers 1–8 retain the original demonstration names, kits and relative placements',()=>{
  for(const [i,demo] of scenarios.entries()){
    const e=catalog[i]
    assert.equal(e.name,demo.name)
    assert.deepEqual(e.kit,demo.kit)
    assert.deepEqual(e.layout.map(({type,dx,dy})=>[type,dx+demo.placements[0][1],dy]),
      demo.placements.map(([type,x])=>[type,x,0]))
  }
})

test('permanent numbers 9–92 cover every unordered three-device kit exactly once',()=>{
  assert.deepEqual(catalog.map(e=>e.id),Array.from({length:92},(_,i)=>i+1))
  assert.equal(new Set(catalog.map(e=>e.name)).size,92)
  for(const e of catalog){
    assert.ok(validKit(e.kit),e.name)
    assert.deepEqual([e.layout[0].dx,e.layout[0].dy],[0,0])
    assert.ok(e.layout.every(t=>Number.isInteger(t.dx)&&Number.isInteger(t.dy)&&e.kit.includes(t.type)))
    assert.equal(new Set(e.layout.map(t=>[t.dx,t.dy].join())).size,e.layout.length)
    if(e.id>8) assert.equal(key(e.layout.map(t=>t.type)),key(e.kit))
  }
  const types=[...'MSBFPGRTV']
  assert.equal(key(types),key(Object.keys(deviceCatalog)))
  const expected=[]
  for(let i=0;i<types.length;i++) for(let j=i+1;j<types.length;j++) for(let k=j+1;k<types.length;k++){
    expected.push(key([types[i],types[j],types[k]]))
  }
  const kits=catalog.slice(8).map(e=>key(e.kit))
  assert.deepEqual(kits,expected)
  for(const f of fighters) assert.ok(kits.includes(key(f.kit)))
  for(const [,kit] of templates) assert.ok(kits.includes(key(kit)))
})

test('the standard placement hits every pilot with all available triggers in all 84 kits',()=>{
  const partial=[]
  for(const entry of catalog.slice(8)){
    const dormant=entry.kit.includes('B')&&!entry.kit.some(t=>'MST'.includes(t))
    if(dormant) partial.push(entry.id)
    const expected=key(entry.kit.filter(t=>!dormant||t!=='B'))
    for(const [i,pilot] of fighters.entries()){
      const message='#'+entry.id+' '+pilot.name
      const result=forecast(map,entry,[(i+1)%fighters.length,i],TEST_ANCHOR)
      assert.ok(result.valid,message+' '+result.reason)
      assert.equal(key(result.hitOrder),expected,message)
      assert.equal(result.full,!dormant,message)
    }
  }
  assert.deepEqual(partial,[58,59,60,62,63,64,66,67,69,71])
})

test('aligned and opposed bombs deliver the target into gas after rotating the lane',()=>{
  for(const [id,range,damage] of [[18,5,603],[39,1,556]]){
    const entry=catalog[id-1]
    for(const [r,[dx,dy]] of [[1,0],[0,1],[-1,0],[0,-1]].entries()){
      const result=forecast(map,entry,[0,1],{x:8-2*dx,y:8-2*dy,r})
      const [flight]=result.flights
      const gas=result.placements.find(a=>a.type==='G')
      assert.equal(result.damage,damage)
      assert.equal(result.boosts,1)
      assert.equal(result.shortThrows,0)
      assert.ok(Math.abs(flight.range-range)<1e-6)
      assert.ok(Math.hypot(flight.tx-gas.x,flight.ty-gas.y)<1)
    }
  }
})
