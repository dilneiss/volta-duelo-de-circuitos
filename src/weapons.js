// One simulation tick is 1/60 s. XY and height are in arena tiles.
// A trigger consumes a single magazine slot, even when it launches a volley.
import { fighters } from './fighters.js';

const DT=1/60, EPS=1e-8, MUZZLE=.65, GRAVITY=28, SPLASH=1.35;
const SHOTGUN=1, ION=2, DUAL=3, BOW=4, DISC=5, TRIPLE=6, CANNON=7, PULSAR=8;
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const chest=(g,p)=>g.map.height(p.x,p.y)+(p.air||0)+MUZZLE;
const sight=(g,p,q)=>g.map.sight(p.x,p.y,q.x,q.y);
const wall=(map,x,y)=>{const t=map.at(x,y); return !t || t.kind==='wall'};

// Resolving the first crossed face also supplies the normal for ricochets.
// Test both adjoining cells on exact corners so diagonal fire cannot leak.
function wallFace(map,s,x,y) {
  const ix=Math.round(s.x), iy=Math.round(s.y);
  const crossX=Math.round(x)!==ix, crossY=Math.round(y)!==iy;
  if(!crossX && !crossY) return 0;
  if(!crossX || !crossY) return wall(map,x,y) ? (crossX?1:2) : 0;
  const tx=(ix+.5*Math.sign(x-s.x)-s.x)/(x-s.x);
  const ty=(iy+.5*Math.sign(y-s.y)-s.y)/(y-s.y);
  const nx=tx<=ty+EPS && wall(map,x,s.y);
  const ny=ty<=tx+EPS && wall(map,s.x,y);
  if(nx || ny) return (nx?1:0)|(ny?2:0);
  return wall(map,x,y) ? (Math.abs(tx-ty)<EPS ? 3 : tx>ty?1:2) : 0;
}

function steer(g,s,q) {
  if(!sight(g,s,q)) return;
  const old=Math.atan2(s.dy,s.dx), delta=Math.atan2(q.y-s.y,q.x-s.x)-old;
  const angle=old+Math.max(-.075,Math.min(.075,Math.atan2(Math.sin(delta),Math.cos(delta))));
  s.dx=Math.cos(angle); s.dy=Math.sin(angle);
  s.dz=(chest(g,q)-s.z)/Math.max(.5,distance(q,s));
}

export function createArsenal({damage,state,aim,emit,sweep,launchBlast}) {
  function fire(g,p,unit=false) {
    const weapon=p.fighter, c=fighters[weapon], q=g.players[1-p.id];
    const d=distance(p,q), locked=sight(g,p,q);
    if(locked) aim(p,q);
    if(!unit && d<=c.range && locked && q.state!=='air') {
      p.cooldown=.65;
      state(p,'melee',.32);
      emit(g,'melee',p,p.id,{weapon,dx:p.dx,dy:p.dy});
      if(q.state!=='down' && damage(g,q,c.strike,p.id,'Impacto',true) && q.state==='down') {
        q.knock=c.push/fighters[q.fighter].mass; q.kx=p.dx; q.ky=p.dy;
      }
      return;
    }
    if(unit) {
      if(!p.units) return;
      p.units--;
    } else {
      if(!p.ammo || p.reload) return;
      if(--p.ammo===0) p.reload=c.load;
    }
    state(p,'shoot',.18);
    p.cooldown=unit ? .55 : c.rate;
    const gun=unit ? -1 : weapon, speed=unit?11:c.velocity, range=unit?22:c.gunRange;
    const z=chest(g,p), angle=Math.atan2(p.dy,p.dx);
    const arc=gun===BOW, drop=arc ? GRAVITY/(speed*speed) : 0;
    for(let index=0;index<(unit?1:c.burst);index++) {
      const side=index===0?-1:1;
      const offset=gun===DUAL ? side*.265 : gun===PULSAR ? side*.18 : 0;
      const x=p.x-offset*p.dy, y=p.y+offset*p.dx;
      const yaw=gun===SHOTGUN ? (index-2)*.075 :
        gun===DUAL && locked ? -Math.atan2(offset,d) : 0;
      const target=Math.max(.5,Math.hypot(d,offset));
      // Solve the initial slope so the arrow crosses the target's chest
      // while descending. It keeps falling when the opponent dodges.
      const dz=(locked?(chest(g,q)-z)/target:0)+.5*drop*(locked?Math.min(range,target):range*.8);
      g.shots.push({id:++g.serial,owner:p.id,weapon,unit,index,x,y,z,px:x,py:y,pz:z,
        dx:Math.cos(angle+yaw),dy:Math.sin(angle+yaw),dz,speed,range,travel:0,
        damage:unit?240:c.damage,arc,drop,bounces:0,delay:gun===TRIPLE?index*4*DT:0});
    }
    emit(g,unit?'unit':'shoot',p,p.id,{weapon,unit,dx:p.dx,dy:p.dy,z});
    if(gun===CANNON) sweep(g,p,-.24*p.dx/c.mass,-.24*p.dy/c.mass);
  }

  function impact(g,s,q,kind) {
    const {owner,weapon,unit,dx,dy,z}=s;
    const radius=!unit && weapon===CANNON ? SPLASH : 0;
    const direct=kind==='pilot';
    let amount=0;
    if(direct) {
      amount=s.damage;
      if(!unit && weapon===SHOTGUN) {
        const falloff=Math.max(0,s.travel-3)/(s.range-3);
        amount=Math.round(amount*(1-.65*falloff));
      }
      if(q.shield>0 || q.invuln>0) kind='shield';
    } else if(radius) {
      const d=Math.hypot(distance(s,q),z-chest(g,q));
      if(d<radius && sight(g,s,q)) amount=Math.round(s.damage*.7*(1-d/radius));
    }
    emit(g,'impact',s,owner,{weapon,unit,dx,dy,z,kind,radius});
    if(amount>0 && q.state!=='down') {
      const source=unit?'Especial':fighters[weapon].weapon;
      if(damage(g,q,amount,owner,source,unit||radius>0) && q.state==='down') {
        if(radius && !q.blastFlight) {
          // A direct shell carries its heading. Splash throws away from impact.
          const origin=direct?q:s;
          launchBlast(g,q,{type:'cannon',owner,x:origin.x,y:origin.y,dx,dy},false);
        } else if(unit && !q.blastFlight) {
          q.kx=dx; q.ky=dy; q.knock=.85/fighters[q.fighter].mass;
        }
      }
    }
    return false;
  }

  function advanceShot(g,s) {
    if(s.delay>EPS) {s.delay=Math.max(0,s.delay-DT);return true}
    const q=g.players[1-s.owner], gun=s.unit?-1:s.weapon;
    s.px=s.x; s.py=s.y; s.pz=s.z;
    if(s.unit) steer(g,s,q);
    if(gun===ION) s.speed=Math.min(31,s.speed+48*DT);
    const step=Math.min(s.speed*DT,s.range-s.travel);
    const count=Math.ceil(step/.1), stride=step/count;
    for(let i=0;i<count;i++) {
      let lateral=0, rise=0;
      if(gun===PULSAR) {
        const a=s.travel*2, b=(s.travel+stride)*2, r=s.index===0?-.18:.18;
        lateral=r*(Math.cos(b)-Math.cos(a));
        rise=r*(Math.sin(b)-Math.sin(a));
      }
      const x=s.x+s.dx*stride-s.dy*lateral, y=s.y+s.dy*stride+s.dx*lateral;
      const z=s.z+(s.dz-.5*s.drop*stride)*stride+rise;
      const face=wallFace(g.map,s,x,y);
      if(face) {
        if(gun!==DISC || s.bounces) return impact(g,s,q,'wall');
        impact(g,s,q,'bounce');
        if(face&1) s.dx=-s.dx;
        if(face&2) s.dy=-s.dy;
        s.bounces++; s.speed*=.8; s.damage=Math.round(s.damage*.75);
        return true;
      }
      s.x=x; s.y=y; s.z=z; s.dz-=s.drop*stride; s.travel+=stride;
      if(g.map.at(x,y)?.kind!=='void' && z<g.map.height(x,y)) return impact(g,s,q,'ground');
      if(distance(q,s)<(s.unit?.58:.44) && Math.abs(chest(g,q)-z)<.72)
        return impact(g,s,q,'pilot');
    }
    if(s.travel<s.range-EPS) return true;
    return gun===CANNON ? impact(g,s,q,'ground') : false;
  }
  return {fire,advanceShot};
}
