import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame, fighters, step} from '../src/sim.js'
import {arenas} from '../src/maps.js'
import {botInput} from '../src/bot.js'
import {templates,deviceCatalog} from '../src/armory.js'

const map = arenas[0].build()
const small = arenas[0].build({compact:true})

function lane(options={}, arena=map) {
  const g = createGame({map:arena, fighters:[0,0], seed:420, ...options})
  const tile = arena.tiles.find(t => [-1,0,1,2,3,4,5].every(i =>
    arena.at(t.x+i,t.y)?.kind === 'floor' && arena.at(t.x+i,t.y).z === t.z))
  assert.ok(tile, 'test requires an open seven-cell lane')
  const {x, y} = tile
  Object.assign(g.players[0], {x:x+5, y})
  Object.assign(g.players[1], {x,y})
  g.t = 2
  g.tick = 120
  return {g,x,y}
}

test('hidden traps do not influence targeting, routes, RNG or timing', () => {
  const {g:a,x,y} = lane()
  const {g:b} = lane()
  for (const [offset,type] of [...'MRTV'].entries()) {
    b.traps.push({owner:0,x:x+offset+1,y,type,armed:true,visibleUntil:0})
  }
  for (let i=0; i<18; i++) {
    a.t = b.t = 2 + i / 4
    assert.deepEqual(botInput(a,1,2), botInput(b,1,2))
    assert.deepEqual(a.bots, b.bots)
    assert.equal(a.seed,b.seed)
  }
})

function ambush(kit, arena) {
  const {g,x,y} = lane({kits:[null,kit],units:0,cpu:3},arena)
  // Provide a window to plant without firing; no changes to AI memory.
  g.players[1].cooldown = 5
  for (let i=0; i<145; i++) step(g)
  return {g,x,y}
}

test('every three-device kit can be used through ordinary controller inputs', () => {
  const types = Object.keys(deviceCatalog)
  let kits = 0
  for (const [i,a] of types.entries()) {
    for (let j=i+1;j<types.length;j++) for (const c of types.slice(j+1)) {
      const kit = [a,types[j],c]
      const {g} = ambush(kit,map)
      const p = g.players[1]
      assert.ok(p.stats.placed > 0,kit.join(''))
      assert.deepEqual(p.kit,kit)
      assert.ok(g.traps.every(t => kit.includes(t.type)))
      assert.equal(p.stock.reduce((used,n,i)=>used+p.caps[i]-n,0),p.stats.placed)
      kits++
    }
  }
  assert.equal(kits,84)
})

const sequences = {RMB:'RM',TVB:'VT',FPT:'FP',VMP:'VM',TBG:'TB',FMG:'FM'}
for (const [label,kit] of templates) {
  test(label+' triggers a two-device ambush in both arena sizes', () => {
    for (const arena of [map,small]) {
      const {g,x,y} = ambush([...kit],arena)
      assert.equal(g.traps.filter(t=>t.armed).length,2)
      // Keep the builder out of the lane. A walking target must trigger
      // the combination from the floor, without manually activating it.
      g.cpu = 0
      Object.assign(g.players[1],{x:x+5,y,vx:0,vy:0})
      Object.assign(g.players[0],{x:x+4,y})
      let sequence = '', chain = 0
      for (let i=0;i<90;i++) {
        step(g,[{x:-1}])
        for (const e of g.events) if (e.device) sequence += e.device
        chain = Math.max(chain,g.players[0].trapChain)
      }
      assert.equal(sequence,sequences[kit])
      assert.equal(chain,2)
      assert.ok(g.players[0].hp < g.players[0].maxHp)
    }
  })
}

test('a coil can relay to a bomb outside the switch blast radius', () => {
  const {g,x,y} = lane()
  for (const [offset,type] of [[2,'S'],[3,'T'],[5,'B']]) {
    g.traps.push({owner:1,x:x+offset,y,type,armed:true})
  }
  assert.equal(botInput(g,1,2).switch,true)
  g.t++
  g.traps.push({owner:1,x:x-1,y,type:'B',armed:true})
  g.traps.push({owner:1,x:x+1,y,type:'T',armed:true})
  assert.ok(!botInput(g,1,2).switch)
})

test('the CPU only detonates a relay when it can hit the rival safely', () => {
  const {g,x,y} = lane()
  g.traps.push({owner:1,x:x+2,y,type:'S',armed:true},{owner:1,x:x+3,y,type:'B',armed:true})
  assert.equal(botInput(g,1,2).switch,true)
  g.t++
  g.traps.push({owner:1,x,y,type:'S',armed:true})
  assert.ok(!botInput(g,1,2).switch)
})

test('interrupts a defusal with a shot between ordinary firing windows', () => {
  const {g} = lane()
  assert.equal(botInput(g,1,1).shoot,true)
  g.t += .45
  g.players[0].state = 'disarm'
  assert.equal(botInput(g,1,1).shoot,true)
})

test('the firing decision uses the equipped weapon range for every pilot', () => {
  for (const [index,fighter] of fighters.entries()) {
    const {g} = lane({fighters:[0,index]})
    // Isolate range from cover, elevation and the preset map's walls.
    g.map = {...map,sight:()=>true}
    const [target,pilot] = g.players
    target.x = pilot.x+fighter.gunRange-.5
    assert.equal(botInput(g,1,3).shoot,true,fighter.weapon)
    target.x = pilot.x+fighter.gunRange+1
    target.state = 'disarm'
    g.t++
    assert.ok(!botInput(g,1,3).shoot,fighter.weapon)
  }
})

test('a forced displacement cancels a half-built plan and its stored route', () => {
  for (const state of ['air','slide','pull','stun','trapped','down']) {
    const {g} = lane({kits:[null,[...'RMB']],cpu:3,units:0})
    const p = g.players[1]
    p.cooldown = 5
    for (let i=0; i<60 && !g.bots?.[1]?.route.length; i++) step(g)
    const m = g.bots[1]
    assert.ok(m.relay && m.route.length)
    p.state = state
    assert.deepEqual(botInput(g,1,3),{x:0,y:0})
    assert.equal(m.relay,null)
    assert.equal(m.equip,null)
    assert.deepEqual(m.route,[])
  }
})

test('CPU executes visible QTE inputs in sequence on separate ticks', () => {
  const {g} = lane()
  const p = g.players[1]
  p.state = 'disarm'
  p.qte = {seq:['scan','scan','plant','switch'],index:0}
  for (const key of p.qte.seq) {
    assert.equal(botInput(g,1,3)[key], true)
    p.qte.index++
    g.t += 1/60
    assert.deepEqual(botInput(g,1,3),{x:0,y:0})
    g.t += .5
  }
})

test('seeded CPU duel is reproducible and uses devices, sensors and weapons', () => {
  function replay() {
    const g = createGame({map, cpu:2, seed:123, fighters:[5,0], seconds:60})
    const actions = []
    while (!g.result) {
      step(g, [botInput(g,0,2)])
      for (const e of g.events) actions.push([g.tick,e.type,e.owner])
    }
    for (const kind of ['plant','scan','shoot','hit','end']) {
      assert.ok(actions.some(([,type]) => type === kind),kind)
    }
    assert.ok(g.players.some(p=>p.hp===0))
    return {actions,result:g.result}
  }
  assert.deepEqual(replay(),replay())
})

for (const compact of [false,true]) {
  test('all '+(compact ? 'compact' : 'large')+' arena starts give the CPU a legal route into play', () => {
    for (const arena of arenas) {
      const map = arena.build({compact})
      const g = createGame({map, cpu:1+arena.id%3, seed:49, fighters:[1,arena.id%9]})
      const p = g.players[1], spawn = map.spawns[1]
      let moved = 0
      for(let tick=0;tick<180;tick++) {
        step(g)
        assert.ok(map.canMove(p.x,p.y,p.x,p.y),arena.name)
        moved = Math.max(moved, Math.hypot(p.x-spawn.x,p.y-spawn.y))
      }
      assert.ok(moved>1,arena.name)
    }
  })
}

test('a supply across a ledge cannot lure the CPU into circling indefinitely', () => {
  const g = createGame({map:arenas[30].build({compact:true}), fighters:[7,4], cpu:2,
    preset:true, seed:66*8191+135, seconds:70})
  while (!g.result) step(g)
  assert.equal(g.players[0].hp,0)
})
