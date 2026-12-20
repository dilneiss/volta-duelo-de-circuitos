import {deploy} from './sim.js'

const directions = [[1,0],[0,1],[-1,0],[0,-1]]
const index = (map,p) => p.x + p.y*map.w

// All duel decks have half-turn symmetry. Reserving the entire swept lane
// and its reflection prevents either runner picking up an unintended panel.
function lanes(map) {
  const {tiles,w,spawns,pads,hazards,drops} = map
  const reserved = new Uint8Array(tiles.length)
  const plant = new Uint8Array(tiles.length)
  const entrances = [...spawns,...pads]
  for (const [i,t] of tiles.entries()) {
    const near = entrances.some(p=>Math.hypot(t.x-p.x,t.y-p.y)<3)
    plant[i] = t.kind==='floor' && !near
    reserved[i] = !['floor','ramp'].includes(t.kind) || i===tiles.length-1-i
  }
  // A shield pickup, teleport or periodic discharge could interrupt a slide.
  for (const p of [...hazards,...drops,...spawns]) reserved[index(map,p)]=1
  const edges = tiles.map((t,i)=>directions.map(([dx,dy])=>{
    if (reserved[i] || !map.canMove(t.x,t.y,t.x+dx,t.y+dy)) return -1
    const j = i + dx + dy*w
    return reserved[j] ? -1 : j
  }))
  return {plant,reserved,edges}
}

// The mine's flight is three cells on level ground. Intermediate tiles
// may contain a floor hazard since only the landing touches the deck.
function flights(map,from,plant,reserved) {
  const {x,y,z}=map.tiles[from],to=[]
  for (const [dx,dy] of directions) {
    const end=map.at(x+dx*3,y+dy*3)
    if (!end || end.z!==z) continue
    const i=index(map,end)
    if (plant[i] && !reserved[i] && map.canMove(x,y,end.x,end.y)) to.push(i)
  }
  return to
}

function charge(from,to) {
  return {x:from.x,y:from.y,type:'M',dx:(to.x-from.x)/3,dy:(to.y-from.y)/3}
}

// A bomb can redirect the active arc without starting a new one. The
// eight-tick fuse catches different pilots 0.60–0.69 tiles into the flight.
// Both extremes need clearance on the approach to a shared landing.
function powerStarts(map,plant,reserved,links) {
  const {tiles}=map, starts=[]
  const available=t=>t && plant[index(map,t)] && !reserved[index(map,t)]
  const place=(t,type,dx,dy)=>({x:t.x,y:t.y,type,dx,dy})
  for (let first=0;first<tiles.length;first++) {
    const mine=tiles[first]
    if (!available(mine)) continue
    const {x,y,z}=mine
    for (const [dx,dy] of directions) {
      const front=map.at(x+dx,y+dy),back=map.at(x-dx,y-dy)
      if (!available(front) || front.z!==z) continue
      for (const pair of [false,true]) {
        if (pair && (!available(back) || back.z!==z)) continue
        const base=pair?5:3
        for (const side of [0,1,-1]) {
          const sx=side ? -dy*side : dx, sy=side ? dx*side : dy
          const end=map.at(x+base*dx+2*sx,y+base*dy+2*sy)
          if (!available(end) || end.z!==z || !links[index(map,end)].length) continue
          if (![.6,.69].every(n=>map.canMove(x+dx*n,y+dy*n,end.x,end.y))) continue
          const devices=[place(mine,'M',dx,dy)]
          if (pair) devices.push(place(front,'B',dx,dy))
          devices.push(place(pair?back:front,'B',sx,sy))
          // The opposite pair fires independently even when both pilots
          // enter at the same time. Neither blast may reach the other set.
          const unsafe=t=>devices.some(a=>Math.hypot(t.x-a.x,t.y-a.y)<=(a.type==='B'?2:1.5))
          if (devices.some(t=>unsafe(tiles[tiles.length-1-index(map,t)]))) continue
          starts.push({i:index(map,end),first,devices,unsafe,side})
        }
      }
    }
  }
  return starts
}

// Follow only cardinal mine-to-mine flights. Every tile in this walk is
// on the same three-cell grid after the optional opening boost.
// The reflected grid need not align, so also exclude the 1.5-cell blast
// neighborhood of every reflected mine, including diagonal neighbors.
function blastRoute(map,power=false) {
  const {tiles,spawns,w}=map
  const {plant,reserved}=lanes(map)
  const links=tiles.map((_,i)=>plant[i] && !reserved[i] ? flights(map,i,plant,reserved) : [])
  const [home,rival]=spawns
  const direct=new Set(map.path(rival.x,rival.y,home.x,home.y).map(p=>index(map,p)))
  const starts=power ? powerStarts(map,plant,reserved,links)
    : tiles.map((_,i)=>({i,first:i})).filter(s=>links[s.i].length)
  for (const s of starts) {
    const t=tiles[s.first]
    s.cost=Math.hypot(rival.x-t.x,rival.y-t.y)+(direct.has(s.first)?0:5)
  }
  starts.sort((a,b)=>a.cost-b.cost)
  const used=new Uint8Array(tiles.length),path=[]
  const conflicts=i=>path.some(j=>Math.abs(tiles[i].x+tiles[j].x-w+1)<=1 &&
    Math.abs(tiles[i].y+tiles[j].y-w+1)<=1)
  const minimumLength=power ? 2 : 4, maximumLength=power ? 14 : 24
  let budget=60000,attempts,best=[],score=-Infinity,opening
  // Bound the search both per entrance and per deck. Prefer longer chains,
  // then the ones with an easy walk-in on the route between both spawns.
  function visit(i,lead) {
    if (used[i] || budget<=0 || attempts<=0 || conflicts(i)) return
    if (power && (lead.unsafe(tiles[i]) || lead.unsafe(tiles[tiles.length-1-i]))) return
    budget--; attempts--
    used[i]=1
    path.push(i)
    if (path.length<maximumLength) for (const j of links[i]) visit(j,lead)
    const start=lead.first,p=tiles[start]
    const value=path.length*7 + (direct.has(start)?5:0) +
      (power ? (lead.side?4:0)+(lead.devices.length===3?5:0) : 0)
    const minimum=Math.abs(rival.x-p.x)+Math.abs(rival.y-p.y)
    if (path.length>=minimumLength && value-minimum>score) {
      const avoid=path.slice(power?0:1).map(k=>tiles[k])
      if (power) avoid.push(...lead.devices.slice(1))
      const approach=map.path(rival.x,rival.y,p.x,p.y,avoid)
      if (value-approach.length>score && !approach.slice(0,-1).some(t=>used[index(map,t)])) {
        score=value-approach.length
        best=path.slice()
        opening=lead
      }
    }
    path.pop()
    used[i]=0
  }
  for (const lead of starts) {
    if (!budget) break
    attempts=1200
    if (power) for (const t of lead.devices) used[index(map,t)]=1
    visit(lead.i,lead)
    if (power) for (const t of lead.devices) used[index(map,t)]=0
  }
  if (!best.length) return null
  // A final flight may turn back onto a spent tile, never onto a live one.
  const end=best.at(-1)
  const landing=links[end].find(i=>best.includes(i) && i!==best.at(-2)) ?? best.at(-2)
  const {x,y}=tiles[landing]
  const devices=best.map((i,n)=>charge(tiles[i],tiles[best[n+1]??landing]))
  const route={tiles:devices,distance:3*best.length,landing:{x,y}}
  if (power) {
    // More than two mine landings after a dual boost can exhaust the
    // shared blast damage cap. Finish on springs to keep the chain moving.
    const limit=opening.devices.length===3?2:11
    for (let n=Math.min(limit,devices.length-1);n<devices.length;n++) devices[n].type='R'
    const start=opening.devices[0],next=devices[0]
    route.path=[start,...devices,route.landing].map(({x,y})=>({x,y}))
    route.distance+=Math.hypot(next.x-start.x,next.y-start.y)
    route.tiles=[...opening.devices,...devices]
  }
  return route
}

function trace(map) {
  const {tiles,spawns,w} = map
  const {plant,reserved,edges} = lanes(map)
  const last = tiles.length-1
  const [home,rival] = spawns
  const starts = []
  function approaches(goal) {
    const path = map.path(rival.x,rival.y,goal.x,goal.y).map(p=>index(map,p))
    for (let n=3;n<Math.min(10,path.length);n++) {
      const i=path[n]
      if (plant[i] && !reserved[i]) starts.push(path.slice(0,n+1))
    }
  }
  approaches(home)
  // A local stream keeps the layout independent of loot, AI and match seed.
  let seed = map.id + w*7919
  const random = () => ((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
  const used = new Uint8Array(tiles.length)
  const limit = map.compact ? 12 : 16
  let best = null, bestScore = -Infinity
  for (let attempt=0;attempt<430;attempt++) {
    // When the shortest lane is boxed in, try flanking paths towards a
    // sparse grid of waypoints on the rival's side of the deck.
    if (attempt===180) {
      if (best && best.distance>=w*1.6) break
      starts.length=0
      for (const t of tiles) {
        if (t.kind==='floor' && t.x>w/2 && t.y%3===0 && t.x%4===0) approaches(t)
      }
    }
    if (!starts.length) continue
    const approach=starts[attempt%starts.length]
    let at=approach.at(-1)
    used.set(reserved)
    // Keep the walk from spawn to the first panel free of other triggers.
    for (const i of approach) used[i]=used[last-i]=1
    const route = []
    let prev=-1, distance=0, ramps=0
    let minX=tiles[at].x, maxX=minX, minY=tiles[at].y, maxY=minY
    for (let turn=0; turn<limit; turn++) {
      let score=-Infinity, dir=-1, length
      for (let d=0;d<4;d++) {
        if (d%2===prev%2) continue
        let i=at
        for (let n=1;n<=15;n++) {
          i=edges[i][d]
          if (i<0 || used[i]) break
          if (!plant[i]) continue
          // Prefer longer sections and a clear turn at the far end.
          const left=edges[i][(d+3)%4], right=edges[i][(d+1)%4]
          const exit = left>=0 && !used[left] || right>=0 && !used[right]
          const value = n*.55 + (exit ? 5 : 0) + random()*5
          if (value>score) {score=value; dir=d; length=n}
        }
      }
      if (dir<0) break
      const [dx,dy]=directions[dir]
      route.push({x:tiles[at].x,y:tiles[at].y,type:'F',dx,dy})
      for (let n=0;n<length;n++) {
        at=edges[at][dir]
        used[at]=used[last-at]=1
        if (tiles[at].kind==='ramp') ramps++
      }
      prev=dir
      distance+=length
      const {x,y}=tiles[at]
      minX=Math.min(x,minX); maxX=Math.max(x,maxX)
      minY=Math.min(y,minY); maxY=Math.max(y,maxY)
      if (route.length<7) continue
      const value = distance*2.5 + (maxX-minX+maxY-minY)*1.5 + ramps + route.length*3
      if (value>bestScore) {
        // Leave a clear landing, or return to a section already consumed.
        const landing=flights(map,at,plant,reserved).find(i=>!used[i] ||
          route.some(p=>index(map,p)===i))
        if (landing==null) continue
        bestScore=value
        best={tiles:[...route,charge(tiles[at],tiles[landing])],distance}
      }
    }
  }
  if (best) addSprings(map,best,plant)
  return best
}

// Springs travel exactly three cells on level ground. Keep ramps and turns
// on ordinary panels and leave at least seven of them in each route.
function addSprings(map,route,plant) {
  const {tiles}=route
  let count=0
  for (let i=2; i<tiles.length-1 && count<2; i++) {
    const t=tiles[i],next=tiles[i+1]
    const length=Math.abs(next.x-t.x)+Math.abs(next.y-t.y)
    if (length<3 || (length===3 && tiles.length<=8+count)) continue
    const x=next.x-3*t.dx, y=next.y-3*t.dy
    if (!plant[x+y*map.w]) continue
    if (![0,1,2,3].every(n=>map.at(x+n*t.dx,y+n*t.dy).kind==='floor')) continue
    if (length>3) tiles.splice(++i,0,{...t,x,y})
    tiles[i].type='R'
    count++
    i+=2
  }
}

// Setup can refresh the overlay repeatedly. Cache by immutable duel deck,
// returning separate tile objects for preview markers and live play.
const plans = new WeakMap(), blastPlans = new WeakMap(), powerPlans = new WeakMap()
function copyRoutes(routes) {
  return routes.map(r=>({distance:r.distance,tiles:r.tiles.map(t=>({...t})),
    ...(r.landing && {landing:{...r.landing}}),
    ...(r.path && {path:r.path.map(p=>({...p}))})}))
}
export function planCircuits(map,blast=false) {
  const power=blast==='power'
  const cache=power ? powerPlans : blast ? blastPlans : plans
  const cached=cache.get(map)
  if (cached) return copyRoutes(cached)
  const route=blast ? blastRoute(map,power) : trace(map)
  if (!route) return []
  const opposite=route.tiles.map(({x,y,type,dx,dy})=>({
    x:map.w-1-x,y:map.h-1-y,type,dx:-dx||0,dy:-dy||0
  }))
  const routes=[route,{tiles:opposite,distance:route.distance}]
  if (route.landing) routes[1].landing={x:map.w-1-route.landing.x,y:map.h-1-route.landing.y}
  if (route.path) {
    routes[1].path=route.path.map(p=>({x:map.w-1-p.x,y:map.h-1-p.y}))
    // Bombs sharing a fuse fire in grid order, reversed by reflection.
    for (const r of routes) {
      const [,a,b]=r.tiles
      if (b.type==='B' && (a.y>b.y || (a.y===b.y && a.x>b.x))) r.tiles.splice(1,2,b,a)
    }
  }
  cache.set(map,copyRoutes(routes))
  return routes
}

export function seedCircuits(g,blast=false) {
  if (!g.longChains || g.traps.length) return []
  const routes=planCircuits(g.map,blast)
  if (!routes.length) return []
  const {players}=g
  // Validate both inventories before spending any charge.
  for (const type of 'FRMB') {
    const count=routes[0].tiles.filter(t=>t.type===type).length
    if (players.some(p=>(p.stock[p.kit.indexOf(type)]??0)<count)) return []
  }
  for (const p of players) {
    const {dx,dy}=p
    for (const t of routes[p.id].tiles) {
      p.dx=t.dx
      p.dy=t.dy
      deploy(g,p,{x:t.x,y:t.y,type:t.type},true)
    }
    p.dx=dx
    p.dy=dy
  }
  return routes
}
