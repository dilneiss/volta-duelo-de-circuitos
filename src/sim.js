// VOLTA • Duelo de Circuitos. Deterministic simulation; all durations are seconds.
import { botInput } from './bot.js';
import { fighters } from './fighters.js';
import { getLoadout } from './armory.js';
import { createArsenal } from './weapons.js';
export { fighters };

const DT = 1 / 60, EPS = 1e-8, RADIUS = .34;
const SPRING_TIME = .65, SPRING_RANGE = 3, GRAVITY = 8 * 1.16 / SPRING_TIME**2;
const PULL_RADIUS = 2.35, BLAST_RANGE = 3, BOMB_BOOST = 2, MAX_RANGE = 11;
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const cell = (a,b) => Math.round(a.x) === Math.round(b.x) && Math.round(a.y) === Math.round(b.y);
const floorZ = (g,p) => g.map.height(p.x,p.y);
const sight = (g,p,q) => g.map.sight(p.x,p.y,q.x,q.y);
const select = (g,pool) => pool[Math.floor(g.random() * pool.length)];
const decrease = t => t <= DT+EPS ? 0 : t-DT;
const free = p => ['idle','move','scan'].includes(p.state);
const actions = ['plant','switch','scan','shoot'];

const traps = {
  M:{delay:.8, radius:1.5,damage:210,name:'Mina'},
  S:{delay:.5, radius:1.5,damage:170,name:'Detonador'},
  B:{delay:.6, radius:2,damage:160,name:'Bomba'},
  F:{delay:.4, name:'Impulso'}, P:{delay:.7,name:'Fosso'}, G:{delay:2.5,name:'Gás'},
  R:{delay:.45,name:'Mola'}, V:{delay:.85,name:'Vórtice'},
  T:{delay:.65,name:'Bobina',radius:2,damage:70}
};
const pickups = {trap:'Suprimentos',heal:'Reparo',speed:'Turbo',shield:'Escudo',unit:'Especial'};
function emit(g,type,pos,owner,extras={}) {
  const event={type,x:pos.x,y:pos.y,owner,...extras};
  g.events.push(event);
  return event;
}
function notice(g,p,text) {emit(g,'notice',p,p.id,{text})}

export function createGame({map,fighters:ids=[0,1],kits=[],hp=[1,1],seconds=300,units=3,preset=false,cpu=0,seed=123,longChains=false}) {
  const g = {
    map,cpu,longChains,seed:seed>>>0,t:0,tick:0,left:seconds,seconds,players:[],traps:[],shots:[],
    clouds:[],items:[],nextItem:null,events:[],result:null,serial:0,
    random() {
      this.seed = (Math.imul(1664525,this.seed)+1013904223)>>>0;
      return this.seed/4294967296;
    }
  };
  g.players = ids.map((fighter,id) => {
    const c = fighters[fighter], maxHp = Math.round(c.hp*hp[id]);
    const {x,y} = map.spawns[id];
    const {kit,caps} = getLoadout(fighter,kits[id],longChains);
    const p = {
      id,fighter,x,y,dx:1,dy:0,vx:0,vy:0,hp:maxHp,maxHp,ammo:c.mag,reload:0,units,
      kit,caps,slot:0,stock:[...caps],state:'idle',invuln:0,shield:0,armor:0,speed:0,poison:0,
      charge:0,unitQueued:false,qte:null,keys:{},lock:0,cooldown:0,pad:0,combo:0,comboLeft:0,
      comboDamage:0,gasTick:0,gasOwner:0,knock:0,last:'Tempo',pending:null,
      air:0,airV:0,driftX:0,driftY:0,blastFlight:false,blastLanded:false,mineThrows:0,
      blastBoosts:0,blastRange:0,blastBlocked:false,
      trapChain:0,trapDamage:0,trapWindow:0,trapCredit:null,
      stats:{damage:0,placed:0,disarmed:0,items:0,combo:0}
    };
    aim(p,map.spawns[1-id]);
    return p;
  });
  if (preset) {
    for (const p of g.players) {
      const kit = p.kit;
      const choices = map.tiles.filter(a=>a.kind==='floor' && distance(p,a)>3 && distance(p,a)<6 &&
        g.players.every(b=>distance(a,b)>3)).sort((a,b)=>distance(a,g.players[1-p.id])-distance(b,g.players[1-p.id]));
      for (const type of kit.filter(s=>s!=='G').slice(0,2)) {
        const tile = choices.find(a=>!g.traps.some(b=>cell(a,b)));
        if(tile) deploy(g,p,{x:tile.x,y:tile.y,type},true);
      }
    }
  }
  planDrop(g);
  return g;
}

function aim(p,q) {
  const d = distance(p,q);
  if(d>EPS){p.dx=(q.x-p.x)/d; p.dy=(q.y-p.y)/d}
}
function state(p,next,duration=0) {
  p.state=next; p.lock=duration;
  p.vx=0; p.vy=0;
  if(next!=='charge') p.charge=0;
  if(next!=='plant' && next!=='retrieve') p.pending=null;
  if(next!=='disarm') p.qte=null;
  if(next!=='down') p.knock=0;
}
function damage(g,p,amount,owner,source,down=false) {
  if (p.hp<=0 || p.invuln>0 || amount<=0) return false;
  if (p.shield>0) {
    p.armor-=amount;
    if(p.armor<=0) p.shield=0;
    return false;
  }
  const failed=p.qte;
  p.last=source;
  amount=Math.min(amount,p.hp);
  p.hp-=amount;
  if(owner!==p.id) g.players[owner].stats.damage+=amount;
  emit(g,'hit',p,p.id,{amount,source});
  if(down && p.state!=='down') state(p,'down',1.1);
  else if(['plant','charge','retrieve','disarm'].includes(p.state)) state(p,'idle');
  if(failed) punish(g,p,failed);
  return true;
}
// Count control devices and actual HP lost separately from blast attenuation.
// Multiple poison ticks from a single cloud are one trap, not a new combo.
function trapHit(g,p,a,loss=0) {
  if(a && p.lastTrap!==a.id) {
    p.lastTrap=a.id;
    p.trapChain++;
    // A rival's setup still counts if it launches the pilot into their own
    // mine. Pure self-damage never sets a record for either player.
    if(a.owner!==p.id) p.trapCredit=a.owner;
    if(p.trapCredit!=null) {
      const stats=g.players[p.trapCredit].stats;
      stats.combo=Math.max(stats.combo,p.trapChain);
    }
  }
  p.trapDamage+=loss;
  p.trapWindow=1.3;
}

// Trap ownership is separate from stock: a supply can replace a spent charge,
// but never permits exceeding the live per-type limit.
function canPlant(g,p,at) {
  if(g.map.at(at.x,at.y)?.kind!=='floor') return 'Piso instável';
  if(g.traps.some(a=>cell(at,a))) return 'Célula ocupada';
  const i=p.kit.indexOf(at.type);
  if(!p.stock[i]) return 'Sem estoque';
  if(g.traps.filter(a=>a.owner===p.id && a.type===at.type).length>=p.caps[i]) return 'Limite atingido';
  return '';
}
export function deploy(g,p,at,preset=false) {
  const reason=canPlant(g,p,at);
  if(reason) return notice(g,p,reason);
  const angle = Math.round(Math.atan2(p.dy??0,p.dx??1)*4/Math.PI)*Math.PI/4;
  const a={...at,id:++g.serial,owner:p.id,visibleUntil:0,armed:preset,
    ready:g.t+(preset?0:traps[at.type].delay),dx:Math.cos(angle),dy:Math.sin(angle),boom:null,depth:0};
  g.traps.push(a);
  p.stock[p.kit.indexOf(a.type)]--;
  if(!preset) {
    p.stats.placed++;
    emit(g,'plant',a,p.id,{device:a.type});
  }
}
function removeTrap(g,a) {
  const i=g.traps.indexOf(a);
  if(i<0) return false;
  g.traps.splice(i,1);
  for(const p of g.players) if(p.qte?.id===a.id || p.pending?.id===a.id) state(p,'idle');
  return true;
}
function retrieve(g,p) {
  const a=g.traps.find(t=>t.id===p.pending.id);
  if(a && removeTrap(g,a)){
    const i=p.kit.indexOf(a.type);
    p.stock[i]=Math.min(p.caps[i],p.stock[i]+1);
    emit(g,'disarm',a,p.id);
    notice(g,p,'Recuperada');
  }
}
function schedule(g,a,time=g.t,depth=0,source=null) {
  if(a.boom!=null && a.boom<=time) return;
  a.boom=time; a.depth=depth;
  if(source?.type==='T'&&a.type==='B') {
    // A coil stuns without launching. Its first bomb supplies the radial
    // impulse, so choose that bomb in the coil's local eight-way frame.
    const dx=Math.round(source.dx??1),dy=Math.round(source.dy??0);
    const x=a.x-source.x,y=a.y-source.y;
    a.lateral=dx*y-dy*x;
    a.forward=dx*x+dy*y;
  }
}
// Use an integral number of physics ticks. Heavier pilots trace a shorter,
// lower arc, while the horizontal velocity always integrates to three tiles.
function blastMotion(g,p,fighter,dx,dy) {
  const length=Math.hypot(dx,dy);
  if(length>EPS) {dx/=length;dy/=length}
  else {dx=1;dy=0}
  p.blastOriginX=p.x; p.blastOriginY=p.y; p.blastOriginZ=floorZ(g,p);
  p.blastOffsetX=dx*BLAST_RANGE; p.blastOffsetY=dy*BLAST_RANGE;
  p.blastX=p.x+p.blastOffsetX; p.blastY=p.y+p.blastOffsetY;
  p.blastTicks=Math.round(38/Math.sqrt(fighters[fighter].mass));
  p.blastBoosts=0; p.blastRange=BLAST_RANGE; p.blastBlocked=false;
  const duration=p.blastTicks*DT;
  p.driftX=dx*BLAST_RANGE/duration;
  p.driftY=dy*BLAST_RANGE/duration;
  p.airV=GRAVITY*duration/2;
  return {dx,dy};
}
function launchBlast(g,p,a,contact) {
  // Only a pressure-triggered mine centers the pilot. Other blast waves
  // originate at the victim's current position and push radially outward.
  if(contact) {p.x=a.x;p.y=a.y}
  const radial=distance(p,a)>EPS;
  const dir=blastMotion(g,p,p.fighter,radial?p.x-a.x:a.dx,radial?p.y-a.y:a.dy);
  p.mineThrows=contact?(p.blastLanded?p.mineThrows+1:1):0;
  p.blastFlight=true;
  p.knock=0;
  p.lock=1.1;
  emit(g,'blastLaunch',p,a.owner,{...dir,target:p.id,deviceType:a.type,chain:p.trapChain});
}
// An in-flight bomb changes the projected endpoint, not the pilot's current
// position. Sum before clamping so opposed charges also cancel at the limit.
function boostBlast(g,p,a) {
  let {dx,dy}=a;
  if(!(Math.hypot(dx,dy)>EPS)) {dx=p.x-a.x;dy=p.y-a.y}
  const length=Math.hypot(dx,dy);
  if(length>EPS) {dx/=length;dy/=length}
  else {dx=1;dy=0}
  const speed=Math.hypot(p.driftX,p.driftY);
  const alignment=speed?(p.driftX*dx+p.driftY*dy)/speed:0;
  p.blastOffsetX+=BOMB_BOOST*dx; p.blastOffsetY+=BOMB_BOOST*dy;
  const norm=Math.hypot(p.blastOffsetX,p.blastOffsetY);
  const scale=norm>MAX_RANGE?MAX_RANGE/norm:1;
  const tx=p.blastOriginX+p.blastOffsetX*scale,ty=p.blastOriginY+p.blastOffsetY*scale;
  p.blastX=tx; p.blastY=ty;
  p.blastRange=Math.min(MAX_RANGE,norm);
  p.blastBoosts++;
  // Extend the arc by three ticks per hit. A late redirect must still have
  // enough time to traverse the remaining distance at a reasonable speed.
  p.blastTicks=Math.max(p.blastTicks+3,Math.ceil(Math.hypot(tx-p.x,ty-p.y)/(18*DT)));
  const remaining=p.blastTicks*DT;
  const height=floorZ(g,p)+p.air-p.blastOriginZ;
  p.airV=GRAVITY*remaining/2-height/remaining;
  p.driftX=(tx-p.x)/remaining; p.driftY=(ty-p.y)/remaining;
  return {bx:a.x,by:a.y,dx,dy,tx,ty,count:p.blastBoosts,range:p.blastRange,alignment,remaining};
}
function inBlast(g,a,p,radius) {
  return distance(a,p)<=radius&&Math.abs(floorZ(g,a)-floorZ(g,p))<=.55&&sight(g,a,p);
}
function blastDamage(base,combo,previous) {
  return Math.min(680-previous,Math.round(base*Math.max(.35,1-.15*combo)+EPS));
}
// Preserve the grid order for airborne boosts. Only a coil's simultaneous
// charges need local coordinates, keeping their launch stable under rotation.
function dueBlasts(g) {
  const due=g.traps.filter(a=>a.boom!=null && a.boom<=g.t+EPS);
  if(due.length<2) return due;
  const bombs=due.filter(a=>a.type==='B').sort((a,b)=>a.boom-b.boom||
    (a.lateral??0)-(b.lateral??0)||(a.forward??0)-(b.forward??0)||a.y-b.y||a.x-b.x);
  let i=0;
  return due.map(a=>a.type==='B'?bombs[i++]:a);
}
function explode(g,a,punished=null,contact=null) {
  if(!removeTrap(g,a)) return;
  const def=traps[a.type], coil=a.type==='T';
  const event=emit(g,coil?'coil':'explosion',a,a.owner,{device:a.type,radius:def.radius,depth:a.depth,chain:0});
  for(const p of g.players) {
    if(p!==punished&&!inBlast(g,a,p,coil?1.25:def.radius)) continue;
    if(p.comboLeft<=0) {p.comboDamage=0; p.combo=0}
    const base=def.damage*(p===punished?1.15:1);
    // Only consecutive landings onto fresh mines get the extra attenuation.
    // Ordinary timed chains retain their usual damage and shared ceiling.
    const relay=p===contact&&p.blastLanded&&p.mineThrows>0;
    const scaled=blastDamage(base,p.combo,p.comboDamage);
    const relayLimit=relay?Math.max(5,Math.round(base*.6**p.mineThrows)):Infinity;
    const amount=Math.min(scaled,relayLimit);
    const loss=Math.min(amount,p.hp);
    if(damage(g,p,amount,a.owner,def.name,!coil)) {
      trapHit(g,p,a,loss);
      event.chain=Math.max(event.chain,p.trapChain);
      if(coil) {
        if(p.state!=='down' && p.state!=='air') state(p,'stun',.85);
      } else if(p.state==='down'&&!p.blastFlight) {
        launchBlast(g,p,a,p===contact);
        event.blast=true;
      } else if(a.type==='B'&&p.blastFlight&&!p.blastBlocked) {
        const boost=boostBlast(g,p,a);
        emit(g,'blastBoost',p,a.owner,{...boost,target:p.id});
      }
      p.comboLeft=1.2; p.combo++; p.comboDamage+=amount;
    }
  }
  propagate(g,a,def.radius);
}
function propagate(g,a,radius) {
  // Breadth-first propagation. A pending trap keeps the earliest arrival,
  // including when two different sources meet on the same tick. Preserve
  // fractional tick times so each jump costs 120 ms without cumulative drift.
  const nextTime=(a.boom??g.t)+.12;
  for(const b of g.traps) if(b.armed && traps[b.type].radius && floorZ(g,b)===floorZ(g,a)
      && distance(a,b)<=radius && sight(g,a,b)) schedule(g,b,nextTime,a.depth+1,a);
}
function activate(g,p,a,penalty=false) {
  if(traps[a.type].radius) return explode(g,a,penalty?p:null,!penalty&&a.type==='M'?p:null);
  if(!removeTrap(g,a)) return;
  if(a.type==='G') {
    g.clouds.push({id:a.id,owner:a.owner,x:a.x,y:a.y,left:6,penalty:penalty?p.id:-1});
    emit(g,'gas',a,a.owner,{device:a.type,radius:2.5});
    return;
  }
  if(p.invuln>0 || p.shield>0) return;
  trapHit(g,p,a);
  const event={device:a.type,target:p.id,dx:a.dx,dy:a.dy,chain:p.trapChain};
  if(a.type==='V') {
    const d=distance(p,a)||1;
    emit(g,'vortex',a,a.owner,{...event,radius:PULL_RADIUS,tx:p.x,ty:p.y,dx:(a.x-p.x)/d,dy:(a.y-p.y)/d});
    state(p,'pull');
    p.pullX=a.x; p.pullY=a.y; p.pullSpeed=0;
    return;
  }
  p.x=a.x; p.y=a.y;
  if(a.type==='P') {
    const before=p.hp;
    damage(g,p,penalty?69:60,a.owner,'Fosso');
    p.trapDamage+=before-p.hp;
    state(p,'trapped',3);
    emit(g,'pit',a,p.id,event);
  } else {
    // Snap both axes first, especially when taking a second panel at a corner.
    p.dx=a.dx; p.dy=a.dy; p.forceOwner=a.owner; p.wallDamage=penalty?46:40;
    if(a.type==='R') {
      state(p,'air');
      p.driftX=a.dx*SPRING_RANGE/SPRING_TIME; p.driftY=a.dy*SPRING_RANGE/SPRING_TIME;
      p.airV=GRAVITY*SPRING_TIME/2;
      const end=springPreview(g.map,a);
      emit(g,'spring',a,p.id,{...event,tx:end.x,ty:end.y});
    } else {
      state(p,'slide');
      emit(g,'force',a,p.id,event);
    }
  }
}
function punish(g,p,qte) {
  const a=g.traps.find(t=>t.id===qte.id);
  if(!a) return;
  if(p.state==='disarm') state(p,'idle');
  emit(g,'fail',a,p.id);
  notice(g,p,'Desarme falhou');
  activate(g,p,a,true);
}
function interact(g,p) {
  const near=g.traps.filter(a=>distance(a,p)<=1.2 && a.boom==null && sight(g,p,a))
    .sort((a,b)=>distance(a,p)-distance(b,p));
  const a=near.find(a=>a.owner!==p.id && a.visibleUntil>g.t);
  if(a) {
    const n='FP'.includes(a.type)?2:'MSR'.includes(a.type)?3:4;
    state(p,'disarm');
    p.qte={id:a.id,seq:Array.from({length:n},()=>select(g,actions)),index:0,left:n+1.5,total:n+1.5};
    return true;
  }
  const own=near.find(a=>a.owner===p.id && (a.armed || a.type==='G'));
  if(!own) return false;
  state(p,'retrieve',.35);
  p.pending={id:own.id};
  return true;
}
function disarm(g,p,pressed) {
  const q=p.qte;
  q.left=decrease(q.left);
  const key=actions.find(pressed);
  if(!q.left || (key && key!==q.seq[q.index])) return punish(g,p,q);
  if(!key || ++q.index<q.seq.length) return;
  const a=g.traps.find(t=>t.id===q.id);
  if(a && removeTrap(g,a)) {
    p.stats.disarmed++;
    emit(g,'disarm',a,p.id); notice(g,p,'Desarmada');
  }
}

const {fire,advanceShot}=createArsenal({damage,state,aim,emit,sweep,launchBlast});

// Resolve all motion against the same continuous map collider. Keep a
// fractional step at impact instead of stopping a full frame from the wall.
function sweep(g,p,dx,dy) {
  if(!dx && !dy) return 1;
  const clear=t=>g.map.canMove(p.x,p.y,p.x+dx*t,p.y+dy*t,RADIUS);
  let t=1;
  if(!clear(1)) {
    let lo=0,hi=1;
    for(let i=0;i<10;i++) {
      const mid=(lo+hi)/2;
      if(clear(mid)) lo=mid;
      else hi=mid;
    }
    t=lo;
  }
  p.x+=dx*t; p.y+=dy*t;
  return t;
}
function flying(p) {return p.air>0 || p.airV>0}

// Integrate in world space so a rising ramp shortens the flight and a descent
// extends it. Preview and simulation share both gravity and the body collider.
function advanceArc(g,p) {
  const z=floorZ(g,p)+p.air+(p.airV-GRAVITY*DT/2)*DT;
  p.airV-=GRAVITY*DT;
  // Resolve the final fraction against the collider as well. This avoids
  // reporting a wall strike from accumulated rounding at an exact edge.
  const last=p.blastFlight&&!p.blastBlocked&&p.blastTicks===1;
  const blocked=sweep(g,p,last?p.blastX-p.x:p.driftX*DT,last?p.blastY-p.y:p.driftY*DT)<1;
  if(blocked) p.driftX=p.driftY=0;
  if(p.blastFlight) {
    p.blastTicks=Math.max(0,p.blastTicks-1);
    if(blocked) p.blastBlocked=true;
  }
  p.air=z-floorZ(g,p);
  if(p.air<=EPS) p.air=p.airV=p.driftX=p.driftY=0;
  return blocked;
}
function arcPreview(map,p,path) {
  let blocked=false;
  do {
    if(advanceArc({map},p)) blocked=true;
    if(path) path.push({x:p.x,y:p.y,z:map.height(p.x,p.y)+p.air});
  } while(flying(p));
  return {x:p.x,y:p.y,blocked};
}
export function springPreview(map,a,path=null) {
  return arcPreview(map,{x:a.x,y:a.y,air:0,airV:GRAVITY*SPRING_TIME/2,
    driftX:a.dx*SPRING_RANGE/SPRING_TIME,driftY:a.dy*SPRING_RANGE/SPRING_TIME},path);
}
export function boostLanding(map,p) {
  const end=arcPreview(map,{...p},null);
  return {...end,blocked:end.blocked||!!p.blastBlocked};
}
export function blastPreview(map,a,fighterIndex=0,path=null,bombs=[]) {
  const p={x:a.x,y:a.y,air:0,blastFlight:true};
  // The preview owns its schedule and can only see the charges supplied by
  // the viewer. No game objects, visibility timers or random state change.
  const g={map,t:0,traps:bombs.filter(b=>b.armed!==false&&(!b.type||b.type==='B'))
    .map(b=>({...b,type:'B',armed:true,boom:null,depth:0}))};
  blastMotion(g,p,fighterIndex,a.dx,a.dy);
  let tick=0,combo=1,spent=traps.M.damage;
  propagate(g,{x:a.x,y:a.y,dx:a.dx,dy:a.dy,depth:0},traps.M.radius);
  do {
    g.t=++tick*DT;
    advanceArc(g,p);
    if(flying(p)&&g.traps.length&&!p.blastBlocked) for(const b of dueBlasts(g)) {
      g.traps.splice(g.traps.indexOf(b),1);
      if(inBlast(g,b,p,traps.B.radius)) {
        const loss=blastDamage(traps.B.damage,combo,spent);
        if(loss>0) {spent+=loss;combo++;boostBlast(g,p,b)}
      }
      propagate(g,b,traps.B.radius);
    }
    if(path) path.push({x:p.x,y:p.y,z:map.height(p.x,p.y)+p.air,boosts:p.blastBoosts});
  } while(flying(p));
  return {x:p.x,y:p.y,blocked:p.blastBlocked,boosts:p.blastBoosts,range:p.blastRange};
}
export function forcePreview(map,a,range=32) {
  const p={x:a.x,y:a.y};
  for(let left=range;left>EPS;left-=13*DT) {
    const d=Math.min(left,13*DT);
    if(sweep({map},p,a.dx*d,a.dy*d)<1) return {...p,blocked:true};
  }
  return {...p,blocked:false};
}
function pull(g,p) {
  const dx=p.pullX-p.x,dy=p.pullY-p.y,d=Math.hypot(dx,dy);
  p.pullSpeed=Math.min(10,p.pullSpeed+36*DT/fighters[p.fighter].mass);
  const step=Math.min(d,p.pullSpeed*DT);
  p.impelled=true;
  if(d>EPS && sweep(g,p,dx*step/d,dy*step/d)<1) {
    emit(g,'wallHit',p,p.id,{chain:p.trapChain});
    state(p,'idle');
  } else if(step>=d) state(p,'stun',.32);
}
function wallImpact(g,p,source) {
  const loss=Math.min(p.hp,p.wallDamage);
  if(damage(g,p,p.wallDamage,p.forceOwner,source,true)) trapHit(g,p,null,loss);
}
function integrate(g,p) {
  let time=DT;
  // Preserve the tangent on wall contact, including round tile corners.
  for(let i=0;i<2;i++) {
    const dx=p.vx*time, dy=p.vy*time, t=sweep(g,p,dx,dy);
    if(t===1) break;
    time*=1-t;
    const nx=p.x-(Math.floor(p.x)+.5), ny=p.y-(Math.floor(p.y)+.5);
    const r=Math.hypot(nx,ny), dot=nx*p.vx+ny*p.vy;
    if(Math.abs(r-RADIUS)<.0003 && dot<0) {
      p.vx-=nx*dot/(r*r); p.vy-=ny*dot/(r*r);
    } else {
      const blockX=dx && !g.map.canMove(p.x,p.y,p.x+dx,p.y,RADIUS);
      const blockY=dy && !g.map.canMove(p.x,p.y,p.x,p.y+dy,RADIUS);
      if(blockX || !blockY) p.vx=0;
      if(blockY || !blockX) p.vy=0;
    }
  }
}
function walk(g,p,input) {
  const x=input.x||0,y=input.y||0;
  const length=Math.hypot(x,y);
  if(length>0) {p.dx=x/length;p.dy=y/length}
  const c=fighters[p.fighter];
  const speed=c.speed*(input.scan ? .5 : 1)*(p.speed?1.35:1)/Math.max(1,length);
  const dx=x*speed-p.vx,dy=y*speed-p.vy;
  // Braking is firmer than acceleration. A deliberate direction reversal
  // cuts through momentum in roughly a tenth of a second.
  const response=!length?48:x*p.vx+y*p.vy<0?71:41;
  const accel=Math.min(1,response*DT/(Math.sqrt(c.mass)*Math.max(EPS,Math.hypot(dx,dy))));
  p.vx+=dx*accel; p.vy+=dy*accel;
  integrate(g,p);
  p.state=input.scan?'scan':Math.hypot(p.vx,p.vy)>EPS?'move':'idle';
  if(input.scan) for(const a of g.traps) {
    if(a.owner!==p.id && distance(p,a)<=3) a.visibleUntil=g.t+8;
  }
}

// Upright pilots are discs. A slight shoulder turn resolves a perfect
// head-on approach without bouncing. Panels and knockbacks follow their
// prescribed trajectories, even in narrow passages.
function separate(g) {
  const [a,b]=g.players;
  const d=distance(a,b);
  const ghost=p=>['down','slide','pull','air'].includes(p.state) || p.hp<=0;
  if(d>=2*RADIUS || ghost(a) || ghost(b) || Math.abs(floorZ(g,a)-floorZ(g,b))>.5) return;
  const nx=d>EPS?(b.x-a.x)/d:1, ny=d>EPS?(b.y-a.y)/d:0;
  const approach=p=>free(p)?Math.max(0,(p.vx*nx+p.vy*ny)*(p.id?-1:1)):0;
  const va=approach(a), vb=approach(b);
  const weight=(p,v)=>free(p)?(v+.01)/fighters[p.fighter].mass:0;
  const wa=weight(a,va),wb=weight(b,vb);
  if(!wa && !wb) return;
  const gap=2*RADIUS-d;
  const shift=(p,sign,v,share)=>{
    if(!share) return;
    // Project velocity along the contact surface, favoring the current
    // passing side. At zero tangent, both pilots pass to their right.
    const tangent=sign*(p.vx*ny-p.vy*nx);
    const assist=Math.max(0,v*.62-Math.abs(tangent))*(tangent<-.001?-1:1);
    const dx=sign*(ny*assist-nx*v),dy=sign*(-nx*assist-ny*v);
    p.vx+=dx; p.vy+=dy;
    sweep(g,p,-sign*nx*gap*share,-sign*ny*gap*share);
    // In a one-tile lane the approaching pilot may reach a wall before
    // the shoulders clear. Pass the unused sideways step to the other
    // pilot so they can squeeze past each other without blocking the AI.
    const sx=sign*ny*assist*DT, sy=-sign*nx*assist*DT;
    const spare=1-sweep(g,p,sx,sy);
    const other=g.players[1-p.id];
    if(spare && free(other)) sweep(g,other,-sx*spare,-sy*spare);
  };
  shift(a,1,va,wa/(wa+wb));
  shift(b,-1,vb,wb/(wa+wb));
  // Transfer any unresolved penetration to the pilot with room to move.
  for(const p of [a,b]) {
    const residual=2*RADIUS-distance(a,b);
    if(residual<EPS) break;
    if(free(p)) {
      const delta=p.id?residual:-residual;
      sweep(g,p,nx*delta,ny*delta);
    }
  }
}
function runPlayer(g,p,input) {
  const prev=p.keys;
  const pressed=k=>!!input[k] && !prev[k];
  p.impelled=false;
  p.blastLanded=false;
  if(pressed('unit')) p.unitQueued=true;
  if(!input.unit) p.unitQueued=false;
  p.keys={...input};
  if(p.hp<=0) return;
  if(p.state==='disarm') return disarm(g,p,pressed);
  if(p.state==='pull') return pull(g,p);
  if(flying(p)) {
    const spring=p.state==='air';
    if(advanceArc(g,p)) {
      emit(g,'wallHit',p,p.id,{chain:p.trapChain});
      if(spring) wallImpact(g,p,'Mola');
    }
    if(!flying(p)) {
      p.impelled=true;
      p.blastLanded=p.blastFlight;
      p.blastFlight=false;
      if(p.blastLanded) p.lock=Math.max(2*DT,p.lock);
      emit(g,'land',p,p.id,p.blastLanded?
        {blast:true,boosts:p.blastBoosts,range:p.blastRange,blocked:p.blastBlocked}:{blast:false});
      if(p.state==='air') state(p,'idle');
    }
    if(p.state!=='down') return;
    // Don't let a late blast return control while the pilot is in midair.
    if(flying(p) && p.lock<=DT+EPS) return;
  }
  if(p.state==='slide') {
    if(sweep(g,p,p.dx*13*DT,p.dy*13*DT)<1) {
      emit(g,'wallHit',p,p.id,{chain:p.trapChain});
      state(p,'idle');
      wallImpact(g,p,'Impulso');
    }
    return;
  }
  if(p.state==='charge') {
    if(!input.unit) state(p,'idle');
    else {
      p.charge=Math.min(1,p.charge+DT/.75);
      if(p.charge>=1-EPS) fire(g,p,true);
    }
    return;
  }
  if(p.state==='retrieve' && !input.scan) state(p,'idle');
  if(p.state==='down' && p.knock>0){
    // Integrate a constant braking force in distance space. This preserves
    // the authored push range while making the initial impact much sharper.
    const braking=40, speed=Math.sqrt(2*braking*p.knock);
    const remaining=Math.max(0,speed-braking*DT)**2/(2*braking);
    const step=p.knock-remaining;
    p.impelled=true;
    const blocked=sweep(g,p,p.kx*step,p.ky*step)<1;
    if(blocked) emit(g,'wallHit',p,p.id,{chain:p.trapChain});
    p.knock=blocked?0:remaining;
  }
  if(p.lock>0) {
    p.lock=decrease(p.lock);
    if(p.lock) return;
    if(p.state==='plant') deploy(g,p,p.pending);
    if(p.state==='retrieve') retrieve(g,p);
    if(p.state==='down') p.invuln=.9;
    state(p,'idle');
  }
  if(!free(p)) return;
  if(pressed('prev')) p.slot=(p.slot+2)%3;
  if(pressed('next')) p.slot=(p.slot+1)%3;
  if(pressed('switch')) {
    const targets=g.traps.filter(a=>a.owner===p.id && a.type==='S' && a.armed);
    for(const a of targets) schedule(g,a);
    if(!targets.length) notice(g,p,'Sem detonador ativo');
  }
  if(pressed('scan')) {
    if(interact(g,p)) return;
    emit(g,'scan',p,p.id);
  }
  if(pressed('plant')) {
    const at={x:Math.round(p.x),y:Math.round(p.y),type:p.kit[p.slot]};
    const reason=canPlant(g,p,at);
    if(reason) notice(g,p,reason);
    else {
      if(input.x || input.y) aim(p,{x:p.x+(input.x||0),y:p.y+(input.y||0)})
      state(p,'plant',.28);
      p.pending=at;
      return;
    }
  }
  if(p.unitQueued && p.units && !p.cooldown) {
    p.unitQueued=false;
    state(p,'charge');
    p.charge=DT/.75;
    return;
  }
  if(input.shoot && !p.cooldown) {
    fire(g,p,false);
    if(!free(p)) return;
  }
  walk(g,p,input);
}
function groundContact(g,p) {
  const tile=g.map.at(p.x,p.y);
  if(tile?.kind!=='pad') p.padHeld=false;
  else if(!p.pad && !p.padHeld) {
    const dest=g.map.pads.find(t=>!cell(t,p));
    if(dest) {
      emit(g,'teleport',p,p.id);
      p.x=dest.x; p.y=dest.y; p.pad=2.5; p.padHeld=true;
      if(p.state==='slide' || p.state==='pull') state(p,'idle');
      p.knock=0;
      emit(g,'teleport',p,p.id);
    }
  }
  const forced=p.state==='slide' || p.state==='pull' || p.knock>0 || p.impelled;
  const eligible=a=>a.armed && (a.owner!==p.id || forced);
  // Floor contacts outrank remote pulls. Revealing a vortex suppresses its
  // proximity sensor long enough to approach and disarm it from one tile away.
  const a=g.traps.find(a=>eligible(a) && cell(p,a) && 'MFPRTV'.includes(a.type))
    ?? (p.state!=='pull' && g.traps.find(a=>eligible(a) && a.type==='V' &&
      a.visibleUntil<=g.t && p.qte?.id!==a.id && distance(p,a)<=PULL_RADIUS &&
      Math.abs(floorZ(g,a)-floorZ(g,p))<.55 && sight(g,p,a)));
  if(a) activate(g,p,a);
  if(g.tick%600===0 && g.map.hazards?.some(t=>cell(p,t))) {
    damage(g,p,110,1-p.id,'Descarga',true);
    emit(g,'explosion',p,p.id,{radius:.75,depth:0});
  }
}
function touch(g,p) {
  if(!flying(p)) groundContact(g,p);
  const gas=!flying(p) && g.clouds.find(a=>distance(p,a)<=2.5 && Math.abs(floorZ(g,a)-floorZ(g,p))<=.6);
  if(gas) {
    p.poison=3;p.gasOwner=gas.owner;p.gasMult=gas.penalty===p.id?1.15:1;
    p.gasId=gas.id;
  }
  if(gas || p.poison) {
    if(!p.gasTick) {
      const loss=Math.min(p.hp,Math.round((gas?7:5)*p.gasMult));
      if(damage(g,p,loss,p.gasOwner,'Gás')) {
        trapHit(g,p,p.gasId===p.lastGas?null:{id:p.gasId,owner:p.gasOwner},loss);
        p.lastGas=p.gasId;
      }
      p.gasTick=.2;
    }
  } else p.gasTick=0;
}
function planDrop(g) {
  const pool=g.map.drops.filter(t=>!g.items.some(a=>cell(a,t)));
  if(!pool.length || g.items.length>=2) {g.nextItem=null;return}
  const {x,y}=select(g,pool);
  g.nextItem={x,y,at:g.t+18+g.random()*6};
}
function supply(g) {
  if(!g.nextItem && g.items.length<2) planDrop(g);
  if(g.nextItem && g.nextItem.at<=g.t) {
    const r=g.random();
    const type=r<.3?'trap':r<.55?'heal':r<.75?'speed':r<.9?'shield':'unit';
    g.items.push({...g.nextItem,id:++g.serial,type});
    planDrop(g);
  }
  g.items=g.items.filter(a=>{
    const p=g.players.find(p=>p.hp>0 && !flying(p) && distance(a,p)<.65);
    if(!p) return true;
    switch(a.type) {
      case 'trap': p.stock=p.stock.map((n,i)=>Math.min(p.caps[i],n+1));break;
      case 'heal': p.hp=Math.min(p.hp+220,p.maxHp); break;
      case 'unit': p.units++;break;
      case 'speed': p.speed=10;break;
      case 'shield': p.shield=6;p.armor=300;break;
    }
    p.stats.items++;
    emit(g,'pickup',a,p.id,{text:pickups[a.type]});
    notice(g,p,pickups[a.type]);
    return false;
  });
}
function finish(g) {
  const [a,b]=g.players;
  if(g.left>0 && a.hp>0 && b.hp>0) return;
  const diff=a.hp*b.maxHp-b.hp*a.maxHp;
  const winner=diff>0?0:diff<0?1:-1;
  const finish=winner<0?'Empate':a.hp===0?a.last:b.hp===0?b.last:'Tempo';
  g.result={winner,finish};
  emit(g,'end',g.players[Math.max(winner,0)],winner);
}
export function step(g,inputs=[]) {
  g.events=[];
  if(g.result) return;
  g.tick++; g.t=g.tick*DT;
  g.left=Math.max(0,g.seconds-g.t);
  g.clouds=g.clouds.filter(a=>(a.left=decrease(a.left))>0);
  for(const p of g.players) {
    // A long slide across an empty stretch is still part of its initiating
    // chain. Hold the combo clock only during physically forced displacement.
    const carried=g.longChains&&(p.state==='slide'||p.state==='pull'||flying(p)||p.knock>0);
    if(p.trapWindow && !carried && !(p.trapWindow=decrease(p.trapWindow))) {
      if(p.trapChain>=8) emit(g,'chainEnd',p,p.id,{chain:p.trapChain});
      p.trapChain=p.trapDamage=0;
      p.lastTrap=p.lastGas=p.trapCredit=null;
    }
    for(const key of ['cooldown','pad','invuln','shield','speed','gasTick','poison','comboLeft']) {
      p[key]=decrease(p[key]);
    }
    if(p.reload && !(p.reload=decrease(p.reload))) {
      p.ammo=fighters[p.fighter].mag; emit(g,'reload',p,p.id);
    }
  }
  for(const a of [...g.traps]) {
    if(!a.armed && a.ready<=g.t+EPS) {
      a.armed=true;
      if(a.type==='G') activate(g,null,a);
    }
  }
  const controls=[inputs[0]||{},g.cpu?botInput(g,1,g.cpu):inputs[1]||{}];
  // Alternate initiative on simultaneous close attacks.
  for(const id of g.tick%2?[0,1]:[1,0]) runPlayer(g,g.players[id],controls[id]);
  separate(g);
  for(const p of g.players) if(p.hp>0) touch(g,p);
  for(const a of dueBlasts(g)) explode(g,a);
  g.shots=g.shots.filter(s=>advanceShot(g,s));
  supply(g);
  finish(g);
}
