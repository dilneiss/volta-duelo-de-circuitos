import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,fighters} from '../src/sim.js';
import {arenas} from '../src/maps.js';

// Small, deterministic fixture for exact distances and timing.
function match(options={}) {
  const map={
    spawns:[{x:1,y:5},{x:8,y:5}],pads:[],drops:[{x:2,y:4},{x:7,y:4},{x:3,y:7}],
    at(x,y){return {x:Math.round(x),y:Math.round(y),kind:this.pads.some(t=>t.x===Math.round(x)&&t.y===Math.round(y))?'pad':'floor'}},
    canMove(x,y,nx,ny){return nx>=0 && ny>=0 && nx<=10 && ny<=10},
    sight(){return true},height(){return 0}
  };
  return createGame({map,fighters:[0,0],...options});
}
function frames(g,n,input={},second={}) {
  const events=[];
  for(let i=0;i<n;i++){step(g,[input,second]);events.push(...g.events)}
  return events;
}
function trap(g,type,x,y=5,fields={}) {
  const a={id:++g.serial,type,owner:0,x,y,dx:1,dy:0,visibleUntil:0,armed:true,ready:0,boom:null,depth:0,...fields};
  g.traps.push(a);
  return a;
}
test('plant lock, delayed arming, visibility mask and retrieval',()=>{
  const g=match(),[p,q]=g.players;
  step(g,[{plant:true}]);
  assert.equal(p.state,'plant');
  frames(g,16,{x:1});
  assert.equal(p.x,1);
  assert.equal(g.traps.length,0);
  step(g);
  const [mine]=g.traps;
  assert.equal(p.stock[0],3);
  assert.equal(mine.armed,false);
  assert.equal(mine.visibleUntil,0);
  frames(g,48);
  assert.ok(mine.armed);
  q.x=3;
  step(g,[{},{scan:true}]);
  assert.ok(mine.visibleUntil>=g.t+8);
  frames(g,481);
  assert.ok(mine.visibleUntil<g.t);
  frames(g,22,{scan:true});
  assert.deepEqual(p.stock,[4,4,4]);
  assert.equal(g.traps.length,0);
});
test('cannot stack or plant over ramps, pads or beyond active cap',()=>{
  const g=match(),[p]=g.players;
  const at=g.map.at.bind(g.map);
  for(const kind of ['ramp','pad']) {
    g.map.at=()=>({kind});
    step(g,[{plant:true}]);step(g);
    assert.notEqual(p.state,'plant');
  }
  g.map.at=at;
  trap(g,'S',1);
  step(g,[{plant:true}]);step(g);
  assert.notEqual(p.state,'plant');
  for(let i=2;i<=5;i++) trap(g,'M',i);
  step(g,[{plant:true}]);step(g);
  assert.notEqual(p.state,'plant');
});
test('mine starts staggered chain; diagonal branch receives exactly one explosion',()=>{
  const g=match(),[p,q]=g.players;
  q.x=5;
  trap(g,'M',5); trap(g,'B',6); trap(g,'S',5,6); trap(g,'M',7);
  frames(g,1);
  assert.equal(q.hp,790);assert.equal(g.traps.length,3);
  assert.equal(q.state,'down');
  frames(g,7);
  assert.equal(g.traps.length,3);
  frames(g,1);
  assert.equal(g.traps.length,1);
  assert.equal(q.hp,790-136-119);
  assert.equal(p.stats.combo,3);
  frames(g,8);
  assert.equal(g.traps.length,0);
  frames(g,50);
  assert.equal(q.state,'idle');
  assert.ok(q.invuln>0);
  // The final mine now catches the victim moving east in the first arc.
  assert.equal(q.hp,535-116)
  assert.ok(Math.abs(q.x-10)<1e-6)
  assert.equal(p.stats.combo,4)
  trap(g,'M',10);
  frames(g,1);
  assert.equal(q.hp,419);
});
test('manual remotes, no chain propagation across floors',()=>{
  const g=match(),q=g.players[1];
  g.map.height=x=>x>=8?1:0;
  trap(g,'S',7);trap(g,'B',8);trap(g,'B',6);
  frames(g,16,{switch:true});
  assert.equal(q.hp,1000);
  assert.deepEqual(g.traps.map(a=>a.x),[8]);
  frames(g,60);
  assert.equal(g.traps.length,1);
});
test('force centers on both axes and joins a turn, ending in a pitfall',()=>{
  const g=match(),q=g.players[1];
  q.x=4.72;q.y=4.67;
  trap(g,'F',5);trap(g,'F',7,5,{dx:0,dy:1});trap(g,'P',7,8);
  step(g);
  assert.equal(q.x,5);assert.equal(q.y,5);
  frames(g,24,{}, {x:-1,shoot:true});
  assert.equal(q.state,'trapped');assert.equal(q.x,7);assert.equal(q.y,8);assert.equal(q.hp,940);
  frames(g,180);
  assert.equal(q.state,'idle');
  trap(g,'F',7,8,{dy:0,dx:1});
  frames(g,20);
  assert.equal(q.state,'down');assert.equal(q.hp,900);
});
function qte(type='M') {
  const g=match();
  trap(g,type,7);
  step(g,[{},{scan:true}]);step(g);step(g,[{},{scan:true}]);
  return g;
}
test('revealed trap disarms with correct sequence; wrong key, timeout and damage trigger trap',()=>{
  for(const [type,n] of [['P',2],['S',3],['B',4]]) {
    const g=qte(type), q=g.players[1];
    assert.equal(q.qte.total,n+1.5);
    assert.equal(q.qte.seq.length,n);
    for(const key of q.qte.seq){step(g);step(g,[{},{[key]:true}])}
    assert.equal(q.hp,1000);assert.equal(g.traps.length,0);assert.equal(q.stats.disarmed,1);
  }
  for(const mode of ['wrong','timeout','hit']) {
    const g=qte(), q=g.players[1];
    step(g);
    if(mode==='wrong') step(g,[{},{[q.qte.seq[0]==='plant'?'shoot':'plant']:true}]);
    if(mode==='timeout') frames(g,270);
    if(mode==='hit') {step(g,[{shoot:true}]);frames(g,20)}
    assert.equal(q.state,'down');
    assert.equal(g.traps.length,0);
    assert.equal(q.hp,1000-242-(mode==='hit'?40:0));
  }
});
test('gas hurts both players and tapers after exit',()=>{
  const g=match(),[p,q]=g.players;
  trap(g,'G',5,5,{armed:false,ready:2.5});
  p.x=3;q.x=7;
  frames(g,149);assert.equal(p.hp,1000);
  frames(g,60);assert.equal(p.hp,965);assert.equal(q.hp,965);
  p.x=1;
  frames(g,180);assert.equal(p.hp,890);assert.equal(q.hp,860);
  frames(g,240);assert.equal(g.clouds.length,0);assert.equal(p.hp,890);
});
test('held fire, automatic reload, charge timing and melee pushes into own mine',()=>{
  const g=match(),[p,q]=g.players;
  frames(g,101,{shoot:true});
  assert.equal(p.ammo,0);assert.ok(p.reload>0);
  frames(g,96);
  assert.equal(p.ammo,6);assert.equal(q.hp,760);
  frames(g,44,{unit:true});
  assert.equal(g.shots.length,0);
  step(g,[{unit:true}]);assert.equal(g.shots[0].unit,true);assert.equal(p.units,2);
  frames(g,180);assert.equal(q.hp,520);
  q.x=2;
  trap(g,'M',4,5,{owner:1});
  step(g,[{shoot:true}]);
  assert.equal(p.state,'melee');
  frames(g,22);
  assert.equal(q.hp,225);
});
test('supplies, shield, teleport anti-ping-pong, timer and frozen result',()=>{
  const g=match({seconds:20,hp:[1,.75]}),[p,q]=g.players;
  g.map.pads=[{x:1,y:5},{x:3,y:5}];
  step(g);assert.equal(p.x,3);
  frames(g,200);assert.equal(p.x,3);
  g.items.push({x:3,y:5,type:'shield'});
  step(g);
  trap(g,'M',3,5,{owner:1});step(g);
  assert.equal(p.hp,1000);assert.equal(p.armor,90);
  q.hp-=10;
  frames(g,1000);
  assert.equal(g.result.winner,0);assert.equal(g.result.finish,'Tempo');
  assert.equal(g.t,20);
  step(g,[{shoot:true}]);assert.equal(g.events.length,0);
});
test('all nine presets start and move, seeds deterministic, finishing weapon preserved',()=>{
  const map=arenas[0].build();
  assert.equal(fighters.length,9);
  for(let i=0;i<9;i++) {
    const opts={map,fighters:[i,(i+1)%9],preset:true,seed:77};
    const a=createGame(opts), b=createGame(opts);
    frames(a,90,{x:1});frames(b,90,{x:1});
    assert.deepEqual(a.players,b.players);
    assert.equal(a.traps.length,4);
    assert.deepEqual(a.nextItem,b.nextItem);
    assert.ok(a.players[0].x>map.spawns[0].x);
  }
  const g=match();
  g.players[1].hp=1;
  frames(g,30,{shoot:true});
  assert.deepEqual(g.result,{winner:0,finish:'Pistola'});
});
test('chains retain nominal 120 ms steps without drift and respect combo ceiling',()=>{
  const g=match();
  trap(g,'S',2);trap(g,'B',3);trap(g,'B',5);trap(g,'B',7);trap(g,'B',9);
  const times=[];
  for(let frame=0;frame<32;frame++) {
    step(g,[{switch:true}]);
    if(g.events.some(e=>e.type==='explosion')) times.push(frame);
  }
  assert.deepEqual(times,[0,8,15,22,29]);
  const d=match(), q=d.players[1];
  for(let i=-1;i<=1;i++) for(let j=-1;j<=1;j++) trap(d,'M',8+i,5+j);
  frames(d,16);
  assert.equal(q.hp,320);
});
test('taking a shot cancels unfinished placements and special charges',()=>{
  for(const key of ['plant','unit']) {
    const g=match(), q=g.players[1];
    q.x=4;
    step(g,[{shoot:true},{[key]:true}]);
    frames(g,9,{}, {[key]:true});
    assert.equal(q.hp,960);
    assert.equal(q.state,'idle');
    assert.equal(q.pending,null);
    assert.equal(q.charge,0);
    assert.equal(q.units,3);
    assert.equal(g.traps.length,0);
  }
});
test('supply cadence, maximum count, bounded repair, turbo, stock and shields',()=>{
  const g=match(),p=g.players[0];
  assert.ok(g.nextItem.at>=18 && g.nextItem.at<=24);
  frames(g,60*80);
  assert.equal(g.items.length,2);
  assert.equal(g.nextItem,null);
  function collect(type) {
    g.items=[{x:p.x,y:p.y,type}];
    step(g);
    assert.equal(g.items.length,0);
  }
  p.hp-=50;
  collect('heal');
  assert.equal(p.hp,p.maxHp);
  collect('trap');
  assert.deepEqual(p.stock,[4,4,4]);
  p.stock=[0,2,4];
  collect('trap');
  assert.deepEqual(p.stock,[1,3,4]);
  collect('unit');assert.equal(p.units,4);
  collect('speed');assert.equal(p.speed,10);
  collect('shield');
  for(let i=0;i<2;i++) {
    trap(g,'M',1,5,{owner:1});
    step(g);
    assert.equal(p.hp,p.maxHp);assert.equal(p.state,'idle');
  }
  assert.equal(p.shield,0);
  frames(g,600);assert.equal(p.speed,0);
});
test('cover absorbs projectiles and timer compares health ratios rather than raw HP',()=>{
  const g=match({hp:[.5,1],seconds:2});
  g.map.at=(x,y)=>({kind:Math.round(x)===4?'wall':'floor'});
  g.map.sight=()=>false;
  frames(g,60,{shoot:true});
  assert.equal(g.players[1].hp,1000);
  assert.ok(!g.shots.some(s=>s.x>4));
  g.players[1].hp=900;
  frames(g,60);
  assert.equal(g.result.winner,0);
});
test('simultaneous knockout draws the match',()=>{
  const g=match();
  for(const p of g.players)p.hp=1;
  trap(g,'M',1,5,{owner:1});trap(g,'M',8);
  step(g);
  assert.deepEqual(g.result,{winner:-1,finish:'Empate'});
});

test('pilot speeds include the 15% adjustment, momentum brakes and reverses quickly',()=>{
  const base=[5,4.3,5.8,5.4,4.3,5.8,5.4,4.1,5.7];
  for(const [i,c] of fighters.entries()) {
    const g=match({fighters:[i,1]}), p=g.players[0];
    assert.ok(Math.abs(c.speed-base[i]*.85)<1e-8);
    frames(g,1,{x:1});
    assert.ok(p.vx>0 && p.vx<c.speed);
    frames(g,9,{x:1});
    assert.equal(p.vx,c.speed);
    const coast=p.x;
    frames(g,1);
    assert.ok(p.x>coast && p.vx<c.speed);
    frames(g,7);
    assert.equal(p.vx,0);
    assert.ok(p.x-coast<.3);
    frames(g,15,{x:1});
    frames(g,7,{x:-1});
    assert.ok(p.vx<0);
    frames(g,12,{y:1,scan:true});
    assert.ok(Math.abs(p.vy-c.speed/2)<1e-8);
  }
});
test('glancing impact keeps tangent velocity and slides flush to the wall',()=>{
  const g=match(),p=g.players[0];
  g.map.canMove=(x,y,nx,ny)=>nx<=2.16;
  frames(g,50,{x:1,y:-1});
  assert.ok(p.x<=2.16 && p.x>2.159);
  assert.ok(p.y<3);
  assert.equal(p.vx,0);
  assert.ok(p.vy<-2.9);
});
test('upright pilots pass each other and clear one-tile lanes without a deadlock',()=>{
  for(const narrow of [true,false]) for(const waiting of [true,false]){
    const g=match(),[a,b]=g.players;
    a.x=3; b.x=6;
    g.map.canMove=(x,y,nx,ny)=>!narrow || Math.abs(ny-5)<=.16;
    for(let tick=0;tick<100;tick++) {
      step(g,[{x:1},{x:waiting?0:-1}]);
      assert.ok(Math.hypot(a.x-b.x,a.y-b.y)>=(narrow ? .30 : .6799));
      assert.ok(g.map.canMove(a.x,a.y,a.x,a.y) && g.map.canMove(b.x,b.y,b.x,b.y));
    }
    assert.ok(a.x>b.x);
  }
});
test('special held during the previous shot fires once after cooldown; release cancels queue',()=>{
  const g=match(),p=g.players[0];
  step(g,[{shoot:true}]);
  frames(g,12,{unit:true});
  assert.ok(p.cooldown>0);
  frames(g,120,{unit:true});
  assert.equal(p.units,2);
  step(g);
  step(g,[{shoot:true}]);
  frames(g,4,{unit:true});frames(g,75);
  assert.equal(p.units,2);
});
test('full melee range is preserved while knockback decelerates',()=>{
  const g=match(), q=g.players[1];
  q.x=2;
  step(g,[{shoot:true}]);
  const start=q.x;
  step(g);
  const first=q.x-start;
  frames(g,6);
  const later=q.x;
  step(g);
  assert.ok(q.x>later && q.x-later<first);
  frames(g,30);
  assert.ok(Math.abs(q.x-4.2)<1e-7);
});
test('preset duels move legally in both expanded and compact arenas',()=>{
  for(const compact of [false,true]) {
    for(const arena of arenas) {
      const map=arena.build({compact});
      assert.equal(map.compact,compact);
      const g=createGame({map,preset:true,fighters:[arena.id%9,(arena.id+1)%9]});
      assert.equal(g.traps.length,4);
      for(let tick=0;tick<90;tick++) {
        step(g,[{x:1,y:tick<45 ? .5 : -.4},{x:-1,y:tick<45 ? -.5 : .4}]);
        for(const p of g.players) assert.ok(map.canMove(p.x,p.y,p.x,p.y),arena.name);
      }
    }
  }
});
