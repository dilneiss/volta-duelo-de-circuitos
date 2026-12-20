import test from 'node:test'
import assert from 'node:assert/strict'
import {blastPreview,createGame,deploy,fighters,step} from '../src/sim.js'

const close=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
function match(fighter=0,terrain={}) {
  const map={
    spawns:[{x:1,y:1},{x:8,y:8}],pads:[],drops:[],
    at(x,y){return {x:Math.round(x),y:Math.round(y),kind:'floor'}},
    canMove(x,y,nx,ny){return nx>=0&&ny>=0&&nx<=20&&ny<=20},
    sight(){return true},height(){return 0},...terrain
  }
  return createGame({map,fighters:[0,fighter],longChains:true})
}
function plant(g,type,x,y,dx=1,dy=0) {
  const owner=g.players[0]
  owner.dx=dx;owner.dy=dy
  const count=g.traps.length
  deploy(g,owner,{type,x,y},true)
  assert.equal(g.traps.length,count+1)
  return g.traps.at(-1)
}
function play(g,n,inputs=[]) {
  const events=[]
  for(let i=0;i<n;i++){step(g,inputs);events.push(...g.events)}
  return events
}

test('a pressure mine centers the pilot and travels three world tiles at every angle and mass',()=>{
  const durations=[],heights=[]
  for(const i of fighters.keys()) {
    const g=match(i),q=g.players[1],path=[]
    q.x+=.26;q.y-=.19
    const a=plant(g,'M',8,8,Math.cos(i*Math.PI/4),Math.sin(i*Math.PI/4))
    const end=blastPreview(g.map,a,i,path)
    close(Math.hypot(end.x-8,end.y-8),3)
    assert.equal(end.blocked,false)
    step(g)
    const launch=g.events.find(e=>e.type==='blastLaunch')
    assert.equal(launch.owner,0)
    assert.equal(launch.target,1)
    assert.equal(launch.deviceType,'M')
    assert.equal(launch.device,undefined)
    assert.equal(launch.chain,1)
    assert.equal(g.events.find(e=>e.type==='explosion').blast,true)
    assert.deepEqual([q.x,q.y,launch.x,launch.y],[8,8,8,8])
    assert.equal(q.hp,q.maxHp-210)
    assert.ok(q.blastFlight)
    for(const point of path) {
      step(g,[{},{x:-1,y:1,shoot:true}])
      close(q.x,point.x);close(q.y,point.y);close(q.air,point.z)
    }
    assert.ok(g.events.some(e=>e.type==='land'&&e.blast))
    assert.equal(q.blastFlight,false)
    close(q.x,8+3*a.dx);close(q.y,8+3*a.dy)
    durations.push(path.length)
    heights.push(Math.max(...path.map(t=>t.z)))
  }
  assert.ok(durations[2]>durations[7])
  assert.ok(heights[2]>heights[7])
})

test('radial switches and chain bombs launch from the actual impact point',()=>{
  for(const bomb of [false,true]) {
    const g=match(),q=g.players[1]
    q.x=8.2
    plant(g,'S',bomb?6:7,8,0,-1)
    if(bomb) plant(g,'B',7,8,0,-1)
    const events=play(g,55,[{switch:true}])
    const launches=events.filter(e=>e.type==='blastLaunch')
    assert.equal(launches.length,1)
    assert.equal(launches[0].deviceType,bomb?'B':'S')
    assert.equal(q.hp,q.maxHp-(bomb?160:170))
    close(q.x,11.2);close(q.y,8)
  }
  const g=match(),q=g.players[1]
  plant(g,'S',8,8,0,-1)
  play(g,45,[{switch:true}])
  close(q.x,8);close(q.y,5)
})

test('simultaneous switches and a delayed bomb extend the same flight without relaunching',()=>{
  const g=match(),[owner,q]=g.players
  plant(g,'S',7,8)
  plant(g,'S',8,7)
  plant(g,'B',9,8)
  const events=play(g,50,[{switch:true}])
  assert.deepEqual(events.filter(e=>e.type==='hit').map(e=>e.amount),[170,145,112])
  assert.equal(owner.stats.damage,427)
  assert.equal(owner.stats.combo,3)
  assert.equal(q.last,'Bomba')
  assert.equal(events.filter(e=>e.type==='blastLaunch').length,1)
  assert.equal(events.filter(e=>e.type==='land'&&e.blast).length,1)
  assert.equal(events.filter(e=>e.type==='blastBoost').length,1)
  close(q.x,13);close(q.y,8)
  // The pilot has already left the second blast's radius after 120 ms.
  const miss=match()
  plant(miss,'S',7,8)
  plant(miss,'B',6,8)
  const delayed=play(miss,12,[{switch:true}])
  assert.equal(delayed.filter(e=>e.type==='explosion').length,2)
  assert.equal(miss.players[1].hp,830)
})

test('preview and collision agree on ramps and at a wall with a missing facing',()=>{
  for(const slope of [-.18,0,.18]) {
    const wall=slope===0
    const g=match(0,{height:x=>slope*(x-8),canMove:(x,y,nx)=>!wall||nx<=9.16})
    const q=g.players[1],path=[],a=plant(g,'M',8,8)
    delete a.dx;delete a.dy
    const end=blastPreview(g.map,a,0,path)
    step(g)
    let collisions=0
    for(const point of path) {
      step(g)
      close(q.x,point.x);close(q.y,point.y)
      close(g.map.height(q.x,q.y)+q.air,point.z)
      collisions+=g.events.filter(e=>e.type==='wallHit').length
    }
    assert.equal(q.air,0)
    assert.equal(end.blocked,wall)
    assert.equal(collisions,wall?1:0)
    if(wall) assert.ok(q.x<=9.16&&q.x>9.159)
    else if(slope>0) assert.ok(q.x>8&&q.x<11)
    else assert.ok(q.x>11)
  }
})

test('24 successive landing mines take control for the entire route without killing a 900 HP pilot',()=>{
  const g=match(2),[owner,q]=g.players
  const route=[]
  for(let y=0;y<5;y++) for(let x=0;x<5;x++) {
    route.push({x:4+3*(y%2?4-x:x),y:4+3*y})
  }
  Object.assign(q,route[0])
  for(let i=0;i<24;i++) {
    const a=route[i],b=route[i+1]
    plant(g,'M',a.x,a.y,(b.x-a.x)/3,(b.y-a.y)/3)
  }
  assert.equal(owner.stock[0],0)
  let launches=0,landings=0
  const hits=[]
  for(let i=0;i<1500&&landings<24;i++) {
    step(g,[{},i?{x:-1,shoot:true,unit:true}:{}])
    for(const e of g.events) {
      if(e.type==='hit') hits.push(e.amount)
      if(e.type==='land') {
        assert.equal(e.blast,true)
        const dest=route[++landings]
        close(e.x,dest.x);close(e.y,dest.y)
      }
      if(e.type==='blastLaunch') {
        assert.equal(e.chain,++launches)
        assert.equal(e.deviceType,'M')
      }
    }
    assert.equal(q.state,'down')
    assert.equal(q.invuln,0)
    assert.equal(q.ammo,fighters[2].mag)
    assert.equal(q.units,3)
    assert.equal(g.result,null)
  }
  assert.equal(landings,24)
  assert.equal(launches,24)
  assert.deepEqual(hits,[210,126,76,45,27,16,10,6,...Array(16).fill(5)])
  assert.equal(q.hp,304)
  assert.equal(owner.stats.damage,596)
  assert.equal(owner.stats.combo,24)
  assert.equal(q.comboDamage,596)
  assert.equal(g.traps.length,0)
  play(g,45)
  assert.equal(q.state,'idle')
  assert.ok(q.invuln>0)
})
