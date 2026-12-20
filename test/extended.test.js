import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,deploy,fighters,step} from '../src/sim.js'
import {buildTestMap,catalog} from '../src/catalog.js'
import {createTrial,advanceTrial,forecast} from '../src/trials.js'

const map=buildTestMap(), picks=[0,1]
const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const route=(...list)=>({
  id:999,long:true,kit:['F','R','P'],
  layout:list.map(([type,dx,dy,turn])=>({type,dx,dy,turn}))
})
const loop=route(
  ['F',0,0],['F',2,0],['R',4,0,1],['F',4,3,1],
  ['F',4,5,2],['F',0,5,2],['R',-2,5,3],['P',-2,2]
)

test('long duels expand panels, mines, springs and bombs, independently of the pilot and slot',()=>{
  for(const i of fighters.keys()) {
    const opts={map,fighters:[i,(i+1)%9],kits:[['R','B','F'],['P','M','R']]}
    const regular=createGame(opts)
    const longer=createGame({...opts,longChains:true})
    assert.equal(regular.longChains,false)
    assert.equal(longer.longChains,true)
    for(const [id,p] of longer.players.entries()) {
      const before=regular.players[id]
      const expected=p.kit.map((k,j)=>({F:24,M:24,R:12,B:12})[k]??before.caps[j])
      assert.deepEqual(p.caps,expected)
      assert.deepEqual(p.stock,expected)
      assert.notDeepEqual(p.stock,before.stock)
    }
    const again=createGame(opts)
    assert.deepEqual(again.players,regular.players)
  }
})

for(const pair of ['FR','MB'])test('extended '+pair+' limits still apply when a pickup replaces a spent charge',()=>{
  const g=createGame({map,longChains:true,kits:[['P',...pair]]}),p=g.players[0]
  const tiles=map.tiles.filter(a=>a.kind==='floor'&&a.y!==8)
  for(const type of pair) {
    const slot=p.kit.indexOf(type)
    for(let i=0;i<p.caps[slot];i++) {
      const {x,y}=tiles.pop()
      deploy(g,p,{type,x,y},true)
    }
    assert.equal(p.stock[slot],0)
    g.items.push({x:p.x,y:p.y,type:'trap'})
    step(g)
    assert.equal(p.stock[slot],1)
    const {x,y}=tiles.pop()
    deploy(g,p,{type,x,y},true)
    assert.equal(g.traps.filter(a=>a.type===type).length,p.caps[slot])
    assert.equal(p.stock[slot],1)
  }
})

test('turns rotate independently in all four approaches without input after the first contact',()=>{
  for(let r=0;r<4;r++) {
    const pose={x:8,y:8,r}
    const predicted=forecast(map,loop,picks,pose)
    const t=createTrial(map,loop,picks,pose)
    assert.equal(t.limit,1800)
    const q=t.g.players[1]
    for(const [i,a] of t.g.traps.entries()) {
      const turn=(loop.layout[i].turn??0)+r
      close(a.dx,Math.cos(turn*Math.PI/2))
      close(a.dy,Math.sin(turn*Math.PI/2))
      close(t.placements[i].dx,a.dx)
      close(t.placements[i].dy,a.dy)
    }
    const events=[]
    while(!t.done) {
      const launched=t.launched
      advanceTrial(t)
      events.push(...t.g.events)
      if(launched) assert.deepEqual(q.keys,{})
      if(q.state==='slide'||q.state==='air') close(q.trapWindow,1.3)
      close(t.progress,t.hits/loop.layout.length)
    }
    assert.equal(t.full,true)
    assert.equal(t.peak,8)
    assert.equal(t.g.players[0].stats.combo,t.peak)
    close(t.distance,18)
    assert.ok(t.path.some(p=>p.air>1))
    assert.deepEqual(t.path,predicted.path)
    for(const key of ['peak','progress','hits','order','distance','damage','full']) {
      assert.deepEqual(t[key],predicted[key])
    }
    assert.deepEqual(events.filter(e=>e.device).map(e=>e.chain),[1,2,3,4,5,6,7,8])
    const end=events.filter(e=>e.type==='chainEnd')
    assert.equal(end.length,1)
    assert.equal(end[0].chain,8)
    assert.equal(end[0].owner,1)
    assert.equal(q.trapChain,0)
  }
})

test('a 160-tile course completes beyond the normal twelve-second cutoff',()=>{
  // Eleven horizontal sweeps, ten one-cell turns, one final pit.
  const list=[]
  for(let y=0;y<=10;y++) {
    list.push(['F',!y?0:y%2?10:-4,y,y%2?2:0])
    list.push([y===10?'P':'F',y%2?-4:10,y,1])
  }
  const entry=route(...list),pose={x:5,y:3,r:0}
  const t=forecast(map,entry,picks,pose)
  assert.ok(t.ticks>720&&t.ticks<1800)
  assert.ok(t.full)
  assert.equal(t.peak,22)
  assert.equal(t.damage,60)
  close(t.distance,160)
  assert.ok(t.path.every(p=>Math.hypot(p.x-t.shooter.x,p.y-t.shooter.y)>.68))
  assert.equal(forecast(map,{...entry,long:false},picks,pose).valid,false)
})

test('a broken route stops at the pit even when an untriggered panel is ahead',()=>{
  const entry=route(['F',0,0],['P',3,0],['F',4,0])
  const t=forecast(map,entry,picks,{x:6,y:8,r:0})
  assert.deepEqual(t.hitOrder,['F','P'])
  close(t.distance,3)
  close(t.progress,2/3)
  assert.equal(t.full,false)
  assert.equal(t.peak,2)
  entry.layout[0].turn=5
  const bad=forecast(map,entry,picks,{x:6,y:8,r:0})
  assert.equal(bad.valid,false)
  assert.equal(bad.placements[0].valid,false)
})

test('wall impact and chained blast events carry the current combo without phantom endings',()=>{
  const cases=[
    [route(['F',0,0],['R',1,0]),{x:13,y:8,r:0},[['force',1],['spring',2],['wallHit',2]]],
    [catalog[1],{x:6,y:8,r:0},[['vortex',1],['coil',2],['explosion',3],['blastLaunch',3]]]
  ]
  for(const [entry,pose,expected] of cases) {
    const t=createTrial(map,entry,picks,pose),events=[]
    while(!t.done) {
      advanceTrial(t)
      for(const e of t.g.events) if(e.chain!=null) events.push([e.type,e.chain])
    }
    assert.deepEqual(events,expected)
  }
})
