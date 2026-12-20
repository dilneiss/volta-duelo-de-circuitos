// Test runs drive the same fixed-step simulation as a duel. Only starting
// positions, armed devices and the two players' inputs are scripted.
import {createGame,deploy,fighters,step} from './sim.js'
import {deviceCatalog,getLoadout,validKit} from './armory.js'

const DIRECTIONS=[[1,0],[0,1],[-1,0],[0,-1]]
const READY=42, SETTLE=42
const emptyMetrics=()=>({damage:0,full:false,hits:0,distance:0,peak:0,progress:0,throws:0,landings:0,shortThrows:0,boosts:0,maxRange:0,flights:[]})
const isFloor=(map,p)=>map.at(p.x,p.y)?.kind==='floor'
const along=(p,origin,dir)=>(p.x-origin.x)*dir.x+(p.y-origin.y)*dir.y
const canRun=p=>p.state==='idle'||p.state==='move'
const point=p=>({x:p.x,y:p.y,air:p.air,blast:!!p.blastFlight,boosts:p.blastFlight?p.blastBoosts||0:0})

// Keep the operator clear of both the lane and the largest blast/cloud.
// Prefer the map's designated spot so nearby cursor moves keep it stable.
function operatorSpot(map,origin,dir,placements,long) {
  const safe=p=>isFloor(map,p) &&
    Math.abs((p.x-origin.x)*dir.y-(p.y-origin.y)*dir.x)>=3 &&
    placements.every(a=>Math.hypot(a.x-p.x,a.y-p.y)>2.5)
  // Routes list their turns in travel order. Keep the observer clear of the
  // long straight sections too, even where there isn't a device on the floor.
  const crosses=p=>long&&placements.some((a,i)=>{
    if(!'FRM'.includes(a.type)) return false
    const b=placements[i+1]
    const axis={x:a.dx,y:a.dy}
    const end=a.type!=='F'?3:b?along(b,a,axis):Infinity
    const offset=along(p,a,axis)
    return offset>0&&offset<=end&&(p.x-a.x)*a.dy===(p.y-a.y)*a.dx
  })
  const home=map.spawns[0]
  if(safe(home)&&!crosses(home)) return {...home}
  let nearest=null,dist=Infinity
  for(const tile of map.tiles) {
    const d=(tile.x-home.x)**2+(tile.y-home.y)**2+(crosses(tile)?map.w**2+map.h**2:0)
    if(d<dist && safe(tile)) {
      dist=d
      nearest={x:tile.x,y:tile.y}
    }
  }
  return nearest
}

function inspect(map,entry,picks,pose) {
  const {x,y,r=0}=pose
  const long=entry.long===true
  const [dx,dy]=DIRECTIONS[r]??DIRECTIONS[0]
  const dir={x:dx,y:dy},start={x:x-3*dx,y:y-3*dy}
  const placements=entry.layout.map(t=>{
    const turn=long?(t.turn??0):0
    const facing=DIRECTIONS[(r+turn)%4]??DIRECTIONS[0]
    return {type:t.type,x:x+t.dx*dx-t.dy*dy,y:y+t.dx*dy+t.dy*dx,
      dx:facing[0],dy:facing[1],valid:Number.isInteger(turn)&&turn>=0&&turn<4}
  })
  let reason=''
  if(![x,y,r].every(Number.isInteger)||!DIRECTIONS[r]) reason='Posição inválida.'
  else if(!validKit(entry.kit)||!placements.length) reason='Escolha um conjunto válido.'
  else if(picks.length!==2||!picks.every(i=>Number.isInteger(i)&&fighters[i])) reason='Selecione dois pilotos.'
  const remaining=reason?[]:getLoadout(picks[0],entry.kit,long).caps
  for(const a of placements) {
    const slot=entry.kit.indexOf(a.type)
    const duplicate=placements.some(b=>a!==b&&a.x===b.x&&a.y===b.y)
    let problem=''
    if(!a.valid) problem='Direção inválida para a armadilha.'
    else if(!Number.isInteger(a.x)||!Number.isInteger(a.y)||!isFloor(map,a)) problem='Use apenas casas livres da pista.'
    else if(duplicate) problem='Use uma armadilha por casa.'
    else if(!remaining[slot]) problem='O conjunto excede o estoque do piloto.'
    if(problem) {a.valid=false; reason||=problem}
    else remaining[slot]--
  }
  if(!isFloor(map,start)||!map.canMove(start.x,start.y,x,y,.34)) {
    reason||='Reserve três casas para a aproximação.'
  }
  const shooter=operatorSpot(map,{x,y},dir,placements,long)
  if(!shooter) reason||='Sem espaço seguro para o operador.'
  return {valid:!reason,reason,placements,dir,start,shooter,long,blast:!!entry.blast,power:!!entry.power}
}

function begin(map,entry,picks,pose,setup) {
  if(!setup.valid) return null
  const {dir,start,shooter,placements,long}=setup
  const arena={...map,spawns:[shooter,start]}
  const g=createGame({map:arena,fighters:picks,kits:[entry.kit],seconds:3600,longChains:long})
  // Only initialization needs the rotated starting marks. Retain the same
  // board so the renderer can reuse its scenery when hovering adjacent cells.
  g.map=map
  const [owner,target]=g.players
  const facing={dx:owner.dx,dy:owner.dy}
  target.dx=dir.x
  target.dy=dir.y
  for(const {x,y,type,dx,dy} of placements) {
    owner.dx=dx
    owner.dy=dy
    deploy(g,owner,{x,y,type},type!=='G')
  }
  if(g.traps.length!==placements.length) return null
  Object.assign(owner,facing)
  g.events=[]
  owner.stats.placed=0
  const remote=entry.layout.find(a=>a.type==='S')
  const switchAt=entry.switchAt??(remote?remote.dx-.22:Infinity)
  const finish=Math.max(...entry.layout.map(a=>a.dx),0)+2
  return {...setup,...emptyMetrics(),g,pose:{...pose},finish,switchAt,resume:!long&&entry.id>8,
    stopped:false,done:false,limit:(long?30:12)*60,lastActivity:0,order:[],hitOrder:[],launched:false,
    path:[point(target)],affected:new Set(),devices:g.traps.slice()}
}

export function createTrial(map,entry,picks=[0,1],pose) {
  return begin(map,entry,picks,pose,inspect(map,entry,picks,pose))
}

function shouldDetonate(trial,p,progress) {
  if(p.invuln||p.state==='air'||p.air>0||p.airV>0) return false
  const s=trial.g.traps.find(a=>a.type==='S'&&a.armed&&a.boom==null)
  if(!s) return false
  const caught=['stun','trapped','down'].includes(p.state)
  return progress>=trial.switchAt||(caught&&Math.hypot(p.x-s.x,p.y-s.y)<=1.5)
}

function register(trial,a) {
  if(!a||trial.affected.has(a.id)) return
  trial.affected.add(a.id)
  trial.hitOrder.push(a.type)
  trial.hits=trial.affected.size
  trial.progress=trial.hits/trial.placements.length
  trial.full=trial.hits===trial.placements.length
  if(a.type==='F'||a.type==='R'||a.type==='M') trial.launched=true
  if(trial.long) trial.stopped=true
}

// A bomb going off beyond the runner is an activation, not a hit. Attribute
// actual damage to each emitter, even for two bombs in the same tick. A gas
// cloud earns its one hit on exposure, not every time poison drains HP.
function observe(trial,p) {
  let blast
  const launched=trial.launched
  for(const e of trial.g.events) {
    if(e.type==='land'&&e.blast&&e.owner===p.id&&trial.takeoff){
      const {x,y,boosts}=trial.takeoff
      const range=Math.hypot(e.x-x,e.y-y)
      const blocked=!!e.blocked
      trial.landings++
      trial.maxRange=Math.max(trial.maxRange,range)
      trial.flights.push({x,y,tx:e.x,ty:e.y,range,boosts,blocked})
      if(blocked)trial.shortThrows++
      trial.takeoff=null
    }
    if(e.type==='blastBoost'&&e.target===p.id&&trial.takeoff){
      trial.takeoff.boosts++
      trial.boosts++
    }
    if(e.type==='blastLaunch'&&e.target===p.id){
      trial.throws++
      trial.takeoff={x:e.x,y:e.y,boosts:0}
      if(trial.long){trial.launched=true;trial.stopped=true}
    }
    if(e.device||e.type==='hit'||e.type==='land'||e.type==='wallHit') trial.lastActivity=trial.g.tick
    if(e.device) {
      const a=trial.devices.find(t=>t.x===e.x&&t.y===e.y)
      trial.order.push(e.device)
      if(e.target===p.id) register(trial,a)
      if(e.type==='explosion'||e.type==='coil') blast=a
    }
    if(e.type!=='hit'||e.owner!==p.id) continue
    if(e.source===deviceCatalog.G.name) register(trial,trial.devices.find(a=>a.id===p.gasId))
    else if(blast&&e.source===deviceCatalog[blast.type].name) register(trial,blast)
  }
  if(trial.blast&&(trial.shortThrows||trial.throws!==trial.landings))trial.full=false
  else trial.full=trial.hits===trial.placements.length
  trial.damage=p.maxHp-p.hp
  trial.peak=Math.max(trial.peak,p.trapChain)
  const last=trial.path.at(-1)
  if(last.x!==p.x||last.y!==p.y||last.air!==p.air) {
    // Start at the center of the first launch device, excluding the approach
    // and initial snap. Count actual travel along the floor, including turns.
    if(launched) trial.distance+=Math.hypot(p.x-last.x,p.y-last.y)
    trial.path.push(point(p))
    trial.lastActivity=trial.g.tick
  }
}

export function advanceTrial(trial) {
  if(trial.done) return trial
  const {g,dir,pose}=trial,p=g.players[1]
  const progress=along(p,pose,dir)
  const ready=g.tick>=READY
  if(progress>=trial.finish) trial.stopped=true
  const run=ready&&!trial.stopped&&canRun(p)&&!p.invuln
  const trigger=ready&&shouldDetonate(trial,p,progress)
  step(g,[trigger?{switch:true}:{},run?dir:{}])
  observe(trial,p)
  // Guided lessons release movement after the first forced action. Free
  // combinations resume after recovery when another trigger is still ahead.
  if(!canRun(p)) {
    const ahead=g.traps.some(a=>!['G','B'].includes(a.type)&&along(a,pose,dir)>=along(p,pose,dir)-.5)
    if(!trial.resume||!ahead) trial.stopped=true
  } else if(run&&along(p,pose,dir)<=progress) trial.stopped=true
  const waiting=g.traps.some(a=>a.boom!=null||a.type==='G')||p.poison
  const settled=trial.stopped&&p.state==='idle'&&!waiting&&g.tick-trial.lastActivity>=SETTLE
  trial.done=!!g.result||g.tick>=trial.limit||settled
  return trial
}

export function forecast(map,entry,picks=[0,1],pose) {
  const setup=inspect(map,entry,picks,pose)
  const trial=begin(map,entry,picks,pose,setup)
  if(!trial) return {...setup,valid:false,reason:setup.reason||'Não foi possível montar a sequência.',
    path:[],order:[],hitOrder:[],...emptyMetrics(),ticks:0}
  while(!trial.done) advanceTrial(trial)
  const {path,order,hitOrder,damage,full,hits,distance,peak,progress,throws,landings,shortThrows,boosts,maxRange,flights,g}=trial
  return {...setup,path,order,hitOrder,damage,full,hits,distance,peak,progress,throws,landings,shortThrows,boosts,maxRange,flights,ticks:g.tick}
}
