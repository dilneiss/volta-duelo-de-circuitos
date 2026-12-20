import test from 'node:test'
import assert from 'node:assert/strict'
import {blastPreview,boostLanding,createGame,deploy,fighters,step} from '../src/sim.js'
import {buildTestMap,catalog} from '../src/catalog.js'
import {forecast} from '../src/trials.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const ring=[[1,0],[0,1],[0,-1],[-1,0],[1,1],[1,-1],[-1,-1],[-1,1]]
function setup(bombs,fighter=0,terrain={}) {
  const map={
    spawns:[{x:1,y:1},{x:10,y:10}],drops:[],pads:[],
    at(x,y){return {kind:'floor',x:Math.round(x),y:Math.round(y)}},
    height(){return 0},sight(){return true},
    canMove(x,y,nx,ny){return nx>=0&&ny>=0&&nx<=25&&ny<=25},
    ...terrain
  }
  const g=createGame({map,longChains:true,fighters:[0,fighter]})
  const owner=g.players[0]
  function plant(type,x,y,dx=1,dy=0) {
    Object.assign(owner,{dx,dy})
    deploy(g,owner,{type,x:10+x,y:10+y},true)
  }
  plant('M',0,0)
  for(const b of bombs) plant('B',...b)
  assert.equal(g.traps.length,bombs.length+1)
  return g
}

function compare(g) {
  const q=g.players[1],path=[],events=[],[mine,...bombs]=g.traps
  const before=structuredClone(g.traps)
  const preview=blastPreview(g.map,mine,q.fighter,path,bombs)
  assert.deepEqual(g.traps,before)
  step(g)
  events.push(...g.events)
  let landing
  for(const point of path) {
    assert.equal(q.blastFlight,true)
    step(g,[{},{x:-1,shoot:true}])
    close(q.x,point.x);close(q.y,point.y)
    close(q.air+g.map.height(q.x,q.y),point.z)
    assert.equal(q.blastBoosts,point.boosts)
    if(g.events.some(e=>e.type==='blastBoost')) landing=boostLanding(g.map,q)
    events.push(...g.events)
  }
  const launches=events.filter(e=>e.type==='blastLaunch')
  const boosts=events.filter(e=>e.type==='blastBoost')
  const lands=events.filter(e=>e.type==='land'&&e.blast)
  assert.equal(launches.length,1)
  assert.equal(lands.length,1)
  assert.equal(lands[0].boosts,boosts.length)
  assert.equal(lands[0].blocked,preview.blocked)
  close(lands[0].range,preview.range)
  assert.equal(preview.boosts,boosts.length)
  close(preview.x,q.x);close(preview.y,q.y)
  if(landing) {
    close(landing.x,q.x);close(landing.y,q.y)
    assert.equal(landing.blocked,preview.blocked)
  }
  return {preview,boosts,path}
}

test('one to four aligned bombs extend the same flight to 5, 7, 9 and 11 tiles for every pilot',()=>{
  for(const i of fighters.keys()) for(let n=1;n<=4;n++) {
    const {preview,boosts,path}=compare(setup(ring.slice(0,n),i))
    assert.equal(boosts.length,n)
    assert.equal(preview.blocked,false)
    close(preview.x,13+2*n); close(preview.y,10)
    const ticks=Math.round(38/Math.sqrt(fighters[i].mass))
    assert.equal(path.length,ticks+3*n)
    assert.equal(path[6].boosts,0)
    assert.equal(path[7].boosts,n)
    for(const [index,e] of boosts.entries()) {
      assert.equal(e.device,undefined)
      assert.equal(e.count,index+1)
      assert.equal(e.target,1);assert.equal(e.owner,0)
      close(e.range,3+2*e.count);close(e.tx,10+e.range);close(e.ty,10)
      close(e.x,10+3*8/ticks)
      close(e.remaining,(ticks-8+3*e.count)/60)
    }
  }
})

test('perpendicular, opposed and diagonal forces shift the endpoint without a false wall collision',()=>{
  for(const [bombs,dx,dy] of [
    [[[1,0,0,1]],3,2],
    [[[1,0,-1,0]],1,0],
    [[[1,0,0,-1],[-1,0,0,1]],3,0],
    [[[1,0,1,1]],3+Math.SQRT2,Math.SQRT2]
  ]) {
    const {preview,boosts}=compare(setup(bombs))
    close(preview.x,10+dx);close(preview.y,10+dy)
    close(preview.range,Math.hypot(dx,dy))
    assert.equal(preview.blocked,false)
    assert.deepEqual(compare(setup([...bombs].reverse())).boosts,boosts)
  }
})

test('later bombs affect the trajectory at the real 120 ms propagation ticks only',()=>{
  const {path,boosts,preview}=compare(setup([[1,0],[3,0,0,1]]))
  assert.deepEqual(boosts.map(e=>[e.bx,e.by]),[[11,10],[13,10]])
  assert.deepEqual([path[6].boosts,path[7].boosts,path[13].boosts,path[14].boosts],[0,1,1,2])
  close(preview.x,15);close(preview.y,12)
  const fallback=setup([[-1,0],[-3,0]])
  delete fallback.traps[1].dx;delete fallback.traps[1].dy
  const result=compare(fallback)
  assert.equal(result.boosts.length,1)
  close(result.boosts[0].dx,1)
  close(result.preview.range,5)
})

test('rotating the twin bombs in trial 005 preserves which one launches the pilot',()=>{
  const map=buildTestMap(),entry=catalog.find(e=>e.id===5)
  for(const i of fighters.keys()) for(let r=0;r<4;r++) {
    const trial=forecast(map,entry,[0,i],{x:8,y:8,r})
    assert.equal(trial.full,true)
    assert.equal(trial.damage,318)
    assert.equal(trial.flights.length,1)
    const [arc]=trial.flights
    assert.equal(arc.boosts,1)
    close(arc.tx-arc.x,5*Math.cos(r*Math.PI/2))
    close(arc.ty-arc.y,5*Math.sin(r*Math.PI/2))
  }
})

test('walls stop the current arc and prevent further impulse, hidden lines of sight block propagation',()=>{
  for(const limit of [10.35,12.25]) {
    const g=setup([[1,0]],0,{canMove:(x,y,nx)=>nx<=limit})
    const {preview,boosts}=compare(g)
    assert.equal(boosts.length,limit<11?0:1)
    assert.ok(preview.x<=limit&&preview.x>limit-.001)
    assert.equal(preview.blocked,true)
  }
  const cover=setup([[1,0]],0,{sight:(x,y,tx)=>Math.abs(tx-x)<.5})
  assert.equal(compare(cover).boosts.length,0)
  assert.equal(cover.traps.length,1)
})

test('armor and invulnerability absorb a bomb without altering the initial flight',()=>{
  for(const protection of [{shield:1,armor:200},{invuln:1}]) {
    const g=setup([[1,0]]),q=g.players[1]
    step(g)
    Object.assign(q,protection)
    while(q.blastFlight) {
      step(g)
      assert.ok(!g.events.some(e=>e.type==='blastBoost'))
    }
    close(q.x,13)
    assert.equal(q.hp,q.maxHp-210)
    assert.equal(q.blastBoosts,0)
  }
})

test('range and damage saturate independently, with no boost from a zero-damage hit',()=>{
  const g=setup(ring)
  const {preview,boosts}=compare(g)
  assert.equal(g.players[1].comboDamage,680)
  assert.equal(g.traps.length,0)
  assert.equal(boosts.length,6)
  close(preview.range,11)
  close(preview.x,21)
})

test('an amplified landing can launch another mine with a fresh three-tile flight',()=>{
  const g=setup([[1,0]]),[owner,q]=g.players
  owner.dx=0;owner.dy=1
  deploy(g,owner,{type:'M',x:15,y:10},true)
  const lands=[]
  for(let i=0;i<100;i++) {
    step(g)
    for(const e of g.events) if(e.type==='land') lands.push([e.boosts,e.range,e.blocked])
  }
  assert.deepEqual(lands,[[1,5,false],[0,3,false]])
  close(q.x,15);close(q.y,13)
})
