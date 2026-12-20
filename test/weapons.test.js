import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,fighters,deploy} from '../src/sim.js';

function arena(weapon,distance=6,kits=[]) {
  const map={
    spawns:[{x:2,y:6},{x:2+distance,y:6}],pads:[],drops:[{x:9,y:9}],
    at(x,y) {return {kind:'floor',x:Math.round(x),y:Math.round(y)}},
    canMove(){return true},sight(){return true},height(){return 0}
  };
  return createGame({map,fighters:[weapon,0],kits});
}
function frames(g,n,input={}) {
  const events=[];
  for(let i=0;i<n;i++) {
    step(g,[input,{}]);
    events.push(...g.events);
  }
  return events;
}
function trigger(g) {
  const events=frames(g,1,{shoot:true});
  const shots=events.filter(e=>e.type==='shoot');
  assert.equal(shots.length,1);
  const p=g.players[0];
  assert.equal(shots[0].weapon,p.fighter);
  assert.equal(shots[0].unit,false);
  assert.equal(p.ammo,fighters[p.fighter].mag-1);
  assert.ok(g.shots.every((s,i)=>s.weapon===p.fighter && !s.unit && s.index===i));
  return g.shots;
}
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);

test('all weapons deliver their own damage and impact data from a single trigger',()=>{
  const totals=[40,85,30,44,50,32,60,85,56];
  for(const [i,total] of totals.entries()) {
    const g=arena(i,2);
    assert.equal(trigger(g).length,fighters[i].burst);
    const hits=frames(g,45).filter(e=>e.type==='impact');
    assert.equal(hits.length,fighters[i].burst);
    assert.ok(hits.every(e=>e.owner===0 && e.weapon===i && !e.unit && e.kind==='pilot' &&
      [e.x,e.y,e.z,e.dx,e.dy].every(Number.isFinite)));
    assert.equal(g.players[1].hp,1000-total);
    assert.equal(g.players[1].last,fighters[i].weapon);
  }
});
test('five-pellet fan trades damage and pellet count for reach',()=>{
  const losses=[2,4,6.5,8].map(d=>{
    const g=arena(1,d), s=trigger(g);
    assert.ok(s[0].dy<s[1].dy && s[1].dy<0 && s[2].dy===0 && s[3].dy>0 && s[4].dy>s[3].dy);
    frames(g,40);
    return 1000-g.players[1].hp;
  });
  assert.ok(losses[0]>losses[1] && losses[1]>losses[2]);
  assert.ok(losses[2]>0 && losses[2]<17);
  assert.equal(losses[3],0);
});
test('ion bolt accelerates to its cap while pistol speed stays constant',()=>{
  for(const weapon of [0,2]) {
    const g=arena(weapon,14), [s]=trigger(g);
    const start=s.speed;
    frames(g,21);
    assert.equal(s.speed,weapon===2?31:22);
    if(weapon===2) assert.ok(start<s.speed);
    near(s.px+s.speed/60,s.x);
  }
});
test('dual barrels converge and pulsar pair winds around the aim axis',()=>{
  const g=arena(3), [a,b]=trigger(g);
  near(b.py-a.py,.53);
  assert.ok(a.dy>0 && b.dy<0);
  frames(g,7);
  assert.ok(b.y-a.y<.3);
  const t=arena(8),[left,right]=trigger(t);
  assert.ok(left.z<right.z);
  frames(t,3);
  assert.ok(left.y>right.y);
  near(left.y+right.y,12);
  near(left.z+right.z,1.3);
});
test('arrow arcs over the lane and strikes the floor behind a dodging pilot',()=>{
  const g=arena(4), [s]=trigger(g);
  g.players[1].y+=2;
  assert.ok(s.dz>0);
  frames(g,12);
  assert.ok(s.z>1.2 && s.dz<0);
  const hit=frames(g,36).find(e=>e.type==='impact');
  assert.equal(hit.kind,'ground');
  assert.ok(hit.x>8);
  assert.equal(g.players[1].hp,1000);
});
test('disc loses energy on the first wall and terminates on the second',()=>{
  const g=arena(5), [s]=trigger(g);
  g.map.at=x=>({kind:x>=4.5||x<=.5?'wall':'floor'});
  const events=frames(g,35).filter(e=>e.type==='impact');
  assert.deepEqual(events.map(e=>e.kind),['bounce','wall']);
  assert.ok(events[0].dx>0 && events[1].dx<0);
  assert.equal(s.bounces,1);
  near(s.speed,27*.8);assert.equal(s.damage,24);
  assert.equal(g.shots.length,0);
});
test('triple shots land four ticks apart and spend one magazine slot',()=>{
  const g=arena(6);
  trigger(g);
  const times=[];
  for(let i=0;i<40;i++) if(frames(g,1).some(e=>e.type==='hit')) times.push(i);
  assert.deepEqual(times,[times[0],times[0]+4,times[0]+8]);
});
test('cannon recoil obeys cover and splash only damages exposed targets',()=>{
  for(const exposed of [true,false]) {
    const g=arena(7),[p,q]=g.players;
    g.map.canMove=(x,y,nx)=>nx>=1.9;
    g.map.at=x=>({kind:Math.round(x)===5?'wall':'floor'});
    trigger(g);
    assert.ok(p.x>=1.9 && p.x<1.901);
    q.x=exposed?4.1:5.7; q.y=6.7;
    g.map.sight=()=>exposed;
    const hit=frames(g,30).find(e=>e.type==='impact');
    assert.equal(hit.kind,'wall');
    assert.equal(hit.radius,1.35);
    if(exposed) assert.ok(q.hp<1000 && q.hp>915);
    else assert.equal(q.hp,1000);
  }
});
test('wall corners block diagonal fire, shielded impacts consume armor',()=>{
  const g=arena(0);
  g.players[1].y=12;
  g.map.at=(x,y)=>({kind:Math.round(x)===4 && Math.round(y)===7?'wall':'floor'});
  trigger(g);
  assert.equal(frames(g,45).find(e=>e.type==='impact').kind,'wall');
  assert.equal(g.players[1].hp,1000);
  const t=arena(0),q=t.players[1];
  q.shield=2;q.armor=100;
  trigger(t);
  assert.equal(frames(t,30).find(e=>e.type==='impact').kind,'shield');
  assert.equal(q.armor,60);
  assert.equal(q.hp,1000);
});
test('special uses a single guided round for every weapon including the shotgun',()=>{
  for(let i=0;i<fighters.length;i++) {
    const g=arena(i),[p,q]=g.players;
    const fired=frames(g,45,{unit:true}).find(e=>e.type==='unit');
    assert.equal(fired.weapon,i);
    assert.equal(fired.unit,true);
    assert.equal(g.shots.length,1);
    assert.equal(p.ammo,fighters[i].mag);
    assert.equal(p.units,2);
    q.y+=1;
    const hit=frames(g,45).find(e=>e.type==='impact');
    assert.equal(hit.unit,true);assert.equal(hit.weapon,i);assert.equal(hit.radius,0);
    assert.ok(hit.dy>0);
    assert.equal(q.hp,760);
    assert.equal(q.last,'Especial');
  }
});

test('cannon delivers a three-cell launcher into a directional mine, then the mine takes over',()=>{
  const g=arena(7,6,[[...'MSB']]), [owner,q]=g.players;
  owner.dx=0;owner.dy=1;
  deploy(g,owner,{type:'M',x:11,y:6},true);
  trigger(g);
  const events=frames(g,120);
  assert.deepEqual(events.filter(e=>e.type==='blastLaunch').map(e=>e.deviceType),['cannon','M']);
  const landings=events.filter(e=>e.type==='land'&&e.blast);
  assert.equal(landings.length,2);
  near(landings[0].x,11);near(landings[0].y,6);
  near(landings[1].x,11);near(landings[1].y,9);
  assert.equal(q.hp,1000-85-210);
  const other=arena(7);
  other.players[1].shield=2;other.players[1].armor=300;
  trigger(other);
  assert.ok(!frames(other,75).some(e=>e.type==='blastLaunch'));
  near(other.players[1].x,8);
});
