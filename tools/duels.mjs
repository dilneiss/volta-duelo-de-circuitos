// Run from the project root with Node. Default: 24 simulations.
// node tools/duels.mjs --all       36 arenas × 2 sizes × 3 levels × 2 scenarios
// node tools/duels.mjs --all --custom   same matrix with workshop loadouts
// node tools/duels.mjs --arena=0  all levels of a single arena (0–35)
import assert from 'node:assert/strict'
import { parseArgs } from 'node:util'
import { arenas } from '../src/maps.js'
import { templates, deviceCatalog } from '../src/armory.js'
import { botInput } from '../src/bot.js'
import { createGame, step, fighters } from '../src/sim.js'

const { values } = parseArgs({options: {
  all:{type:'boolean'}, custom:{type:'boolean'}, arena:{type:'string'}, seed:{type:'string',default:'135'}
}})
const seed = Number(values.seed)
assert.ok(Number.isInteger(seed) && seed >= 0 && seed <= 0xffffffff, 'Seed entre 0 e 4294967295')
const focused = values.arena !== undefined
if (focused) assert.ok(arenas[Number(values.arena)], 'Arena entre 0 e 35')
const sample = focused ? [arenas[Number(values.arena)]]
  : values.all ? arenas : [0,5,10,17,22,29].map(i => arenas[i])

const rows = [], failures = []
const round = x => Math.round(x * 100) / 100
const average = (results,k) => round(results.reduce((sum,row)=>sum+row[k],0) / results.length)
const empty = () => Object.fromEntries(Object.keys(deviceCatalog).map(k=>[k,0]))
const placedByType = empty(), activations = empty(), presets = empty()
const followups = {F:0,R:0,V:0}
const kit = i => [...templates[i%templates.length][1]]

function simulate(map, cpu, duel) {
  const id = map.id, i = id + (cpu - 1) * arenas.length
  const pair = [(i+4)%fighters.length, (i*5+Math.floor(i/9))%fighters.length]
  const kits = values.custom ? [kit(id+cpu),kit(id+2*cpu+Number(map.compact))] : []
  const g = createGame({map, cpu, seed:(seed + i*8191)>>>0, fighters:pair, kits, preset:i%2===0, seconds:100})
  for (const trap of g.traps) presets[trap.type]++
  const tracked = (duel ? g.players : [g.players[1]]).map(p=>({p,x:p.x,y:p.y,since:0}))
  let firstHit = null, still = 0, prevHit = 0, longestGap = 0
  let combos = 0, maxChain = 0
  const chain = [0,0]
  const pending = [null,null]
  // No UI, wall clock, external randomness, or rendering steps.
  while (!g.result && g.tick < 6000) {
    step(g,duel ? [botInput(g,0,cpu)] : [])
    // Count a chain once when a second device actually affects the same
    // pilot, even if a third device or repeated poison ticks follow.
    for (const p of g.players) {
      if (p.trapChain > 1 && chain[p.id] < 2) combos++
      if (pending[p.id] && p.trapChain !== chain[p.id]) {
        if (p.trapChain > chain[p.id]) followups[pending[p.id]]++
        pending[p.id] = null
      }
      chain[p.id] = p.trapChain
      maxChain = Math.max(maxChain,p.trapChain)
    }
    for (const e of g.events) {
      if (!e.device) continue
      if (e.type === 'plant') placedByType[e.device]++
      else {
        activations[e.device]++
        if (Object.hasOwn(followups,e.device)) pending[e.target] = e.device
      }
    }
    for (const a of tracked) {
      const {x,y} = a.p
      assert.ok(Number.isFinite(x+y), 'Coordenadas inválidas na arena '+id)
      if ((x-a.x)**2+(y-a.y)**2 > .25) {
        a.x=x; a.y=y; a.since=g.t
      }
      still = Math.max(still,g.t-a.since)
    }
    longestGap = Math.max(longestGap,g.t-prevHit)
    if (g.events.some(e=>e.type==='hit')) {
      firstHit ??= g.t
      prevHit=g.t
    }
  }
  const ko = g.players.some(p=>p.hp===0)
  const placed = tracked.reduce((sum,a)=>sum+a.p.stats.placed,0)/tracked.length
  if (!g.result || !ko || still >= 7 || longestGap >= 35) {
    failures.push({arena:id,compact:map.compact,duel,cpu,pair,ko,still:round(still),longestGap:round(longestGap)})
  }
  return {ko,time:g.t,firstHit:firstHit??g.t,still,longestGap,placed,combos,maxChain}
}

for (const compact of [false,true]) {
  const maps = sample.map(arena=>arena.build({compact}))
  for (const duel of [true,false]) {
    for (let cpu=1;cpu<=3;cpu++) {
      const group = maps.filter((_,i)=>values.all || focused || i%3===cpu-1)
      const runs = group.map(map=>simulate(map,cpu,duel))
      rows.push({
        arena:compact?'Compacta':'Ampla', teste:duel?'Duelo':'Alvo parado', nivel:cpu,
        partidas:runs.length, KO:runs.filter(r=>r.ko).length,
        mediaSeg:average(runs,'time'), primeiroDanoSeg:average(runs,'firstHit'),
        armadilhasPorCPU:average(runs,'placed'),
        comCombo:runs.filter(r=>r.combos>0).length,
        combos:runs.reduce((sum,r)=>sum+r.combos,0),
        maiorCombo:Math.max(...runs.map(r=>r.maxChain)),
        paradaMaxSeg:round(Math.max(...runs.map(r=>r.still))),
        semDanoMaxSeg:round(Math.max(...runs.map(r=>r.longestGap))),
      })
    }
  }
}
console.table(rows)
const sum = k => rows.reduce((total,r)=>total+r[k],0)
console.log(JSON.stringify({seed, kits:values.custom?'oficina':'piloto', partidas:sum('partidas'),
  combos:sum('combos'), comCombo:sum('comCombo'), maiorCombo:Math.max(...rows.map(r=>r.maiorCombo)),
  predefinidas:presets, plantadas:placedByType, acionadas:activations,
  deslocamentosComCombo:followups, falhas:failures}))
if (failures.length) process.exitCode = 1
