import test from 'node:test'
import assert from 'node:assert/strict'
import {arenas} from '../src/maps.js'
import {createGame,step} from '../src/sim.js'
import {planCircuits,seedCircuits} from '../src/circuits.js'

const duel = (map,options={}) => createGame({
  map,longChains:true,kits:[[...'FRM'],[...'FRM']],fighters:[2,7],...options
})
const powerDuel = map => duel(map,{kits:[[...'MBR'],[...'MBR']]})
const same = (a,b) => a.x===b.x && a.y===b.y

test('planning is deterministic and previews cannot alter a live circuit',()=>{
  const arena=arenas[5],map=arena.build(),preview=planCircuits(map)
  const original=planCircuits(arena.build())
  assert.deepEqual(preview,original)
  preview[0].tiles[0].x=-1
  preview[1].tiles.pop()
  const g=duel(map,{seed:5432}),seed=g.seed
  assert.deepEqual(seedCircuits(g),original)
  assert.equal(g.seed,seed)
  const count=g.traps.length
  assert.deepEqual(seedCircuits(g),[])
  assert.equal(g.traps.length,count)
  const mines=planCircuits(map,true)
  assert.notDeepEqual(mines,original)
  mines[0].landing.x=-1
  assert.deepEqual(seedCircuits(duel(map),true),planCircuits(arena.build(),true))
  const power=planCircuits(map,'power')
  power[0].path[0].y=-1
  power[1].tiles.pop()
  assert.deepEqual(seedCircuits(powerDuel(map),'power'),planCircuits(arena.build(),'power'))
  assert.deepEqual(seedCircuits(duel(map),'power'),[])
  assert.deepEqual(planCircuits(map),original)
})

test('normal duels and insufficient stock never get a partial circuit',()=>{
  const map=arenas[0].build()
  for (const g of [duel(map,{longChains:false}),duel(map,{kits:[[...'FRM'],[...'FRT']]})]) {
    const stock=g.players.map(p=>[...p.stock])
    assert.deepEqual(seedCircuits(g),[])
    assert.equal(g.traps.length,0)
    assert.deepEqual(g.players.map(p=>p.stock),stock)
  }
})

function checkDeployment(g,routes) {
  const {map}=g
  assert.equal(routes.length,2,map.name)
  const [a,b]=routes
  assert.equal(a.distance,b.distance)
  assert.ok(a.distance>=(map.compact?27:42),map.name)
  assert.equal(a.tiles[0].type,'F')
  assert.equal(a.tiles.at(-1).type,'M')
  assert.ok(a.tiles.filter(t=>t.type==='F').length>=7)
  assert.ok(a.tiles.some(t=>t.type==='R'))
  assert.equal(g.traps.length,a.tiles.length*2)
  for (const [i,t] of a.tiles.entries()) {
    const opposite=b.tiles[i]
    assert.equal(t.x+opposite.x,map.w-1)
    assert.equal(t.y+opposite.y,map.h-1)
    assert.equal(t.type,opposite.type)
    assert.equal(t.dx+opposite.dx,0)
    assert.equal(t.dy+opposite.dy,0)
  }
  const occupied=new Set()
  for (const [id,{tiles,distance}] of routes.entries()) {
    const p=g.players[id]
    assert.equal(p.stats.placed,0)
    assert.deepEqual(p.stock,p.kit.map((k,i)=>p.caps[i]-tiles.filter(t=>t.type===k).length))
    let total=0
    for (const [i,t] of tiles.entries()) {
      const device=g.traps.find(a=>same(a,t))
      assert.ok(device.armed && device.owner===id && device.type===t.type)
      assert.ok([...map.pads,...map.spawns].every(p=>Math.hypot(t.x-p.x,t.y-p.y)>=3))
      const end=tiles[i+1]
      const span=end ? Math.hypot(end.x-t.x,end.y-t.y) : 0
      if (t.type==='R') assert.equal(span,3)
      total+=span
      for(let n=0;n<Math.max(span,1);n++) {
        const tile=map.at(t.x+t.dx*n,t.y+t.dy*n)
        assert.ok(!occupied.has(tile),map.name)
        occupied.add(tile)
      }
    }
    assert.equal(total,distance)
  }
}

function walkIn(g,p,route) {
  const start=route.tiles[0]
  const other=route.tiles.slice(1)
  const path=g.map.path(p.x,p.y,start.x,start.y,other)
  assert.ok(path.length>=3 && same(path.at(-1),start))
  assert.ok(!path.some(cell=>other.some(t=>same(t,cell))),g.map.name)
  // Reproduce the last walking step before the first trigger. Subsequent
  // direction changes must come entirely from the deployed mechanisms.
  const {x,y}=path.at(-2)
  Object.assign(p,{x,y})
  return {x:start.x-x,y:start.y-y}
}

for (const compact of [true,false]) {
  test('both circuits carry a walking target across every '+(compact?'compact':'large')+' deck',()=>{
    for (const arena of arenas) {
      const map=arena.build({compact})
      const g=duel(map),aim=g.players.map(p=>[p.dx,p.dy])
      const routes=seedCircuits(g)
      checkDeployment(g,routes)
      assert.deepEqual(g.players.map(p=>[p.dx,p.dy]),aim)
      const controls=g.players.map(p=>walkIn(g,p,routes[1-p.id]))
      // Cross a phase with active deck hazards during the ride.
      g.tick=540
      const order=[[],[]]
      for (let n=0;n<540 && g.traps.length;n++) {
        step(g,controls)
        for (const e of g.events) {
          assert.ok(!['wallHit','teleport'].includes(e.type),map.name)
          if (!e.device) continue
          const target=e.device==='M' ? 1-e.owner : e.target
          order[target].push(e.device)
          controls[target]={}
        }
      }
      assert.equal(g.traps.length,0,map.name)
      for (const p of g.players) {
        const route=routes[1-p.id]
        assert.deepEqual(order[p.id],route.tiles.map(t=>t.type),map.name)
        assert.equal(p.trapDamage,210,map.name)
        assert.equal(p.trapChain,route.tiles.length,map.name)
        assert.equal(p.stats.combo,route.tiles.length,map.name)
      }
      const solo=duel(map)
      const [first,second]=seedCircuits(solo)
      const [owner,target]=solo.players
      const {x,y}=first.tiles[0]
      Object.assign(target,{x,y})
      for (let n=0;n<540 && !target.trapDamage;n++) step(solo)
      for (let n=0;n<60;n++) {
        step(solo)
        assert.ok(!solo.events.some(e=>['wallHit','teleport'].includes(e.type)),map.name)
      }
      const mine=first.tiles.at(-1)
      assert.ok(Math.hypot(target.x-mine.x-3*mine.dx,target.y-mine.y-3*mine.dy)<1e-5,map.name)
      assert.equal(target.trapDamage,210,map.name)
      assert.equal(owner.hp,owner.maxHp)
      assert.equal(solo.traps.length,second.tiles.length,map.name)
      assert.ok(solo.traps.every(t=>t.owner===target.id && t.armed && t.boom===null))
    }
  })

  test('mirrored mine launches on every '+(compact?'compact':'large')+' deck land three cells apart',()=>{
    for (const arena of arenas) {
      const map=arena.build({compact})
      const g=duel(map),routes=seedCircuits(g,true)
      assert.equal(routes.length,2,map.name)
      const n=routes[0].tiles.length
      assert.ok(n>=4 && n<=24,map.name)
      for (const [id,{tiles,distance,landing}] of routes.entries()) {
        assert.equal(distance,n*3)
        assert.equal(tiles.length,n)
        assert.deepEqual(g.players[id].stock,[24,12,24-n])
        for (const [i,t] of tiles.entries()) {
          const next=tiles[i+1]??landing
          assert.equal(t.type,'M')
          assert.equal(next.x,t.x+3*t.dx)
          assert.equal(next.y,t.y+3*t.dy)
          assert.ok([...map.spawns,...map.pads].every(p=>Math.hypot(p.x-t.x,p.y-t.y)>=3))
        }
      }
      // Different pilot masses give different flight times, so validate
      // each runner's chain at the moment of their own final landing.
      const controls=g.players.map(p=>walkIn(g,p,routes[1-p.id]))
      const launches=[0,0],lands=[0,0]
      g.tick=540
      for (let tick=0;tick<50*(n+1) && Math.min(...lands)<n;tick++) {
        step(g,controls)
        for (const e of g.events) {
          assert.ok(!['wallHit','teleport'].includes(e.type),map.name)
          if (e.device==='M') assert.equal(e.depth,0,map.name)
          if (e.type==='blastLaunch') {
            controls[e.target]={}
            assert.equal(e.target,1-e.owner)
            assert.equal(e.chain,++launches[e.target],map.name)
          }
          if (e.type==='land' && e.blast) {
            const route=routes[1-e.owner]
            const hit=++lands[e.owner],end=route.tiles[hit]??route.landing
            assert.ok(Math.hypot(e.x-end.x,e.y-end.y)<1e-5,map.name)
            if (hit===n) assert.equal(g.players[e.owner].trapChain,n,map.name)
          }
        }
      }
      assert.deepEqual(launches,[n,n],map.name)
      assert.deepEqual(lands,[n,n],map.name)
      assert.equal(g.traps.length,0,map.name)
      assert.equal(g.players[0].maxHp-g.players[0].hp,g.players[1].maxHp-g.players[1].hp)

      const solo=duel(map)
      const [route]=seedCircuits(solo,true)
      Object.assign(solo.players[1],{x:route.tiles[0].x,y:route.tiles[0].y})
      for (let tick=0;tick<50*n;tick++) step(solo)
      assert.equal(solo.players[0].stats.combo,n,map.name)
      assert.equal(solo.players[0].hp,solo.players[0].maxHp)
      assert.equal(solo.traps.length,n,map.name)
      assert.ok(solo.traps.every(t=>t.owner===1 && t.armed && t.boom===null))
    }
  })

  test('airborne bombs redirect both runners on every '+(compact?'compact':'large')+' deck',()=>{
    const variations=new Set()
    for (const arena of arenas) {
      const map=arena.build({compact})
      const g=powerDuel(map),routes=seedCircuits(g,'power')
      assert.equal(routes.length,2,map.name)
      for (const [id,{tiles,path,landing,distance}] of routes.entries()) {
        const p=g.players[id],bombs=tiles.filter(t=>t.type==='B')
        assert.match(tiles.map(t=>t.type).join(''),/^MB{1,2}M+R+$/)
        assert.deepEqual(p.stock,p.kit.map((k,i)=>p.caps[i]-tiles.filter(t=>t.type===k).length))
        assert.equal(path.length,tiles.length-bombs.length+1)
        assert.deepEqual(path.at(-1),landing)
        assert.ok(!path.some(pt=>bombs.some(b=>same(pt,b))))
        const [mine]=tiles
        const impact={x:mine.x+3*mine.dx,y:mine.y+3*mine.dy}
        for (const b of bombs) {impact.x+=2*b.dx; impact.y+=2*b.dy}
        assert.deepEqual(path[1],impact,map.name)
        const delta=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
        variations.add(delta(path[0],impact))
        assert.ok(delta(path[0],impact)>3)
        const sum=path.slice(1).reduce((s,p,i)=>s+delta(p,path[i]),0)
        assert.ok(Math.abs(sum-distance)<1e-6)
      }
      const controls=g.players.map(p=>walkIn(g,p,routes[1-p.id]))
      const triggers=[0,0],boosts=[0,0],landings=[0,0]
      const count=routes[0].path.length-1
      g.tick=540
      for (let tick=0;tick<50*(count+1) && Math.min(...landings)<count;tick++) {
        step(g,controls)
        for (const e of g.events) {
          assert.ok(!['wallHit','teleport'].includes(e.type),map.name)
          if (e.device) {
            const owner=e.device==='R' ? 1-e.target : e.owner
            const planned=routes[owner].tiles[triggers[owner]++]
            assert.ok(same(planned,e) && e.device===planned.type,map.name)
          }
          if (e.type==='blastLaunch') controls[e.target]={}
          if (e.type==='blastBoost') boosts[e.target]++
          if (e.type==='land') {
            const route=routes[1-e.owner]
            const n=++landings[e.owner],expected=route.path[n]
            assert.ok(Math.hypot(e.x-expected.x,e.y-expected.y)<1e-5,map.name)
            if (n===1) assert.equal(e.boosts,route.tiles.filter(t=>t.type==='B').length)
          }
        }
      }
      assert.deepEqual(landings,[count,count],map.name)
      assert.equal(g.traps.length,0,map.name)
      for (const p of g.players) {
        const {tiles}=routes[1-p.id]
        assert.equal(boosts[p.id],tiles.filter(t=>t.type==='B').length)
        assert.equal(p.stats.combo,tiles.length)
        assert.ok(p.maxHp-p.hp>346 && p.maxHp-p.hp<=680)
      }
      // Detonating only the first set cannot arm a fuse on the other side.
      const solo=powerDuel(map)
      const [first,second]=seedCircuits(solo,'power')
      Object.assign(solo.players[1],first.path[0])
      for (let n=0;n<50*(count+1);n++) step(solo)
      assert.equal(solo.players[0].stats.combo,first.tiles.length)
      assert.equal(solo.players[0].hp,solo.players[0].maxHp)
      assert.equal(solo.traps.length,second.tiles.length)
      assert.ok(solo.traps.every(t=>t.owner===1 && t.armed && t.boom===null))
    }
    assert.ok(variations.has(5) && variations.has(7) && variations.has(Math.hypot(3,2)))
  })
}
