import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Highlight,endingFor} from '../src/replay.js'
import {arenas} from '../src/maps.js'
import {createGame,step} from '../src/sim.js'
const map=arenas[6].build({compact:true})

test('time expiry, draw and single or simultaneous knockouts are separate endings',()=>{
 const g=createGame({map,seconds:1/60})
 step(g,[])
 assert.equal(g.result.winner,-1)
 assert.deepEqual(endingFor(g).losers,[])
 g.players[0].hp=0
 assert.deepEqual(endingFor(g),{elapsed:0,duration:3.6,losers:[0]})
 g.players[1].hp=0
 assert.deepEqual(endingFor(g).losers,[0,1])
})

test('highlight is bounded, replays each event once and leaves the real match intact',()=>{
 const g=createGame({map,seconds:22,hp:[1,.5]}),clip=new Highlight()
 const recorded=[]
 while(!g.result){
  step(g,[{shoot:true},{}]);clip.capture(g)
  recorded.push(g.events.map(e=>e.type))
 }
 const tick=g.tick, hp=g.players[1].hp, seed=g.seed
 assert.equal(hp,0);assert.ok(tick>151)
 assert.equal(clip.length,151)
 for(const dt of [1/30,1/144,.14]){
  clip.rewind()
  let r=clip.advance(0)
  const events=[...r.events.map(e=>e.type)]
  assert.equal(r.state.tick,tick-150)
  assert.ok(r.state.players[1].hp>0)
  const first=r.state
  while(!r.done){
   r=clip.advance(dt)
   assert.equal(r.state,first)
   events.push(...r.events.map(e=>e.type))
  }
  assert.deepEqual(events,recorded.slice(-151).flat())
  assert.equal(clip.advance(.1).events.length,0)
  assert.equal(r.state.tick,tick)
  assert.deepEqual(endingFor(r.state).losers,[1])
  assert.equal(g.seed,seed);assert.equal(g.tick,tick);assert.equal(g.players[1].hp,hp)
 }
})
