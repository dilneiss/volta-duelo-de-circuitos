import test from 'node:test';
import assert from 'node:assert/strict';
import {createGame,step,springPreview,forcePreview} from '../src/sim.js';

function duel(options={}) {
  const map={
    spawns:[{x:1,y:1},{x:5,y:5}],pads:[],drops:[],
    at(x,y){return {x:Math.round(x),y:Math.round(y),kind:'floor'}},
    canMove(x,y,nx,ny){return nx>=0 && ny>=0 && nx<=12 && ny<=12},
    sight(){return true},height(){return 0}
  };
  return createGame({map,fighters:[0,0],...options});
}
function put(g,type,x,extra={}) {
  const trap={id:++g.serial,type,owner:0,x,y:5,dx:1,dy:0,visibleUntil:0,
    armed:true,ready:0,boom:null,depth:0,...extra};
  g.traps.push(trap);
  return trap;
}
function play(g,n=1,inputs=[]) {
  const events=[];
  for(let i=0;i<n;i++) {step(g,inputs);events.push(...g.events)}
  return events;
}

test('custom kits are per player and respect planting, retrieval, and resupply caps',()=>{
  const g=duel({kits:[['R','V','T'],['R','R','M']]}),[p,q]=g.players;
  assert.deepEqual(p.kit,['R','V','T']);
  assert.deepEqual(q.kit,['M','S','B']);
  assert.deepEqual(p.stock,[3,2,2]);
  step(g,[{plant:true,y:1}]);play(g,48);
  const [a]=g.traps;
  assert.equal(a.type,'R');
  assert.equal(a.armed,true);
  assert.equal(a.dy,1);
  assert.deepEqual(p.stock,[2,2,2]);
  play(g,22,[{scan:true}]);
  assert.deepEqual(p.stock,p.caps);
  assert.equal(g.traps.length,0);
  p.stock.fill(0);
  for(let i=0;i<4;i++) {
    g.items.push({x:p.x,y:p.y,type:'trap'});
    step(g);
  }
  assert.deepEqual(p.stock,p.caps);
});

test('spring clears traps and pickups, then lands on a friendly mine and triggers a bomb',()=>{
  const g=duel(),q=g.players[1];
  const a=put(g,'R',5),path=[];
  put(g,'P',6);
  put(g,'M',8,{owner:1});
  put(g,'B',9,{dx:0,dy:1});
  put(g,'P',11,{y:7});
  g.items.push({x:7,y:5,type:'unit'});
  const prediction=springPreview(g.map,a,path);
  assert.equal(path.length,39);
  assert.ok(Math.abs(prediction.x-8)<1e-7);
  step(g);
  assert.equal(q.state,'air');
  for(const pt of path) {
    step(g,[{},{x:-1,shoot:true}]);
    assert.ok(Math.abs(q.x-pt.x)<1e-7 && Math.abs(q.air-pt.z)<1e-7);
  }
  assert.ok(g.events.some(e=>e.type==='land'));
  assert.equal(q.hp,790);
  assert.equal(q.units,3);
  assert.equal(q.ammo,6);
  play(g,8);
  assert.deepEqual(g.traps.map(a=>a.type),['P','P']);
  assert.equal(q.trapChain,3);
  assert.equal(q.trapDamage,346);
  assert.ok(q.air>0);
  // The bomb shifts the trajectory two tiles south while the pilot is airborne.
  play(g,40);
  assert.equal(q.trapChain,4);
  assert.equal(q.state,'trapped');
  assert.deepEqual([q.x,q.y],[11,7]);
  assert.deepEqual(g.traps.map(a=>a.x),[6]);
  play(g,90);
  assert.equal(q.trapWindow,0);
  assert.equal(q.trapChain,0);
  assert.equal(q.air,0);
});

test('panel turns into a spring and drops into a gas-covered pit',()=>{
  const g=duel(),q=g.players[1];
  put(g,'F',5);
  put(g,'R',7,{dx:0,dy:1});
  put(g,'P',7,{y:8});
  put(g,'G',8,{y:8,armed:false,ready:.2});
  const events=play(g,60);
  assert.deepEqual(events.filter(e=>e.device).map(e=>e.device),['F','R','G','P']);
  assert.equal(q.state,'trapped');
  assert.deepEqual([q.x,q.y],[7,8]);
  assert.equal(q.trapChain,4);
  assert.ok(q.hp<940);
  play(g,60);
  assert.equal(q.trapChain,4);
  assert.equal(q.trapDamage,1000-q.hp);
  assert.equal(g.players[0].stats.combo,4);
});

test('record credits a panel and spring forcing a friendly mine, but ignores unaided self-damage',()=>{
  const g=duel(),[p,q]=g.players;
  put(g,'F',5);put(g,'R',7);put(g,'M',10,{owner:1});
  play(g,150);
  assert.equal(q.hp,790);
  assert.equal(q.trapChain,0);
  assert.equal(p.stats.combo,3);
  assert.equal(q.stats.combo,0);
  const solo=duel();
  put(solo,'S',5,{owner:1});put(solo,'B',6,{owner:1});
  play(solo,20,[{},{switch:true}]);
  assert.equal(solo.players[1].trapChain,2);
  assert.deepEqual(solo.players.map(p=>p.stats.combo),[0,0]);
});

test('wall collision clips launches exactly once and aligns both preview types',()=>{
  for(const type of ['F','R']) {
    const g=duel(),q=g.players[1],a=put(g,type,5);
    g.map.canMove=(x,y,nx)=>nx<=6.16;
    const prediction=(type==='F'?forcePreview:springPreview)(g.map,a);
    const events=play(g,52);
    assert.equal(prediction.blocked,true);
    assert.ok(Math.abs(q.x-prediction.x)<.0003 && q.x<=6.16);
    assert.equal(events.filter(e=>e.type==='wallHit').length,1);
    assert.equal(q.hp,960);
    assert.equal(q.trapDamage,40);
    assert.equal(q.air,0);
    assert.equal(q.state,'down');
  }
});

test('coil paralyzes, relays to all explosive devices and can itself be triggered remotely',()=>{
  const g=duel(),q=g.players[1];
  put(g,'T',5);put(g,'M',7);put(g,'S',3);put(g,'T',5,{y:7});put(g,'B',5,{y:3});
  step(g);
  assert.equal(q.state,'stun');
  assert.equal(q.hp,930);
  assert.equal(g.traps.length,4);
  const events=play(g,8,[{},{shoot:true,x:1}]);
  assert.deepEqual(events.filter(e=>e.device).map(e=>e.device).sort(),['B','M','S','T']);
  assert.equal(q.x,5);
  assert.equal(q.ammo,6);
  assert.equal(g.traps.length,0);
  assert.equal(q.state,'down');
  play(g,130);
  assert.equal(q.state,'idle');
  assert.ok(Math.abs(q.y-8)<1e-7);
  put(g,'S',3,{y:8});put(g,'T',4,{y:8});put(g,'B',6,{y:8});
  const burst=play(g,18,[{switch:true}]);
  assert.deepEqual(burst.filter(e=>e.device).map(e=>e.device),['S','T','B']);
  assert.equal(q.trapChain,2);
  assert.equal(q.state,'down');
});

test('vortex accelerates into an intervening mine and can be blocked by cover or floors',()=>{
  const g=duel(),q=g.players[1];
  put(g,'V',7);put(g,'M',6);put(g,'B',6,{y:6});
  g.map.sight=()=>false;
  step(g);assert.equal(q.state,'idle');
  g.map.sight=()=>true;
  g.map.height=x=>x>=7?1:0;
  step(g);assert.equal(q.state,'idle');
  g.map.height=()=>0;
  step(g);assert.equal(q.state,'pull');
  step(g);const delta=q.x-5;
  step(g);assert.ok(q.x>5+2*delta);
  play(g,20,[{},{x:-1}]);
  assert.equal(q.state,'down');
  assert.equal(q.trapChain,3);
  assert.equal(q.trapDamage,346);
  assert.ok(q.air>0);
});

test('scanning allows safe disarm, mistakes activate each new device',()=>{
  for(const [type,next] of [['R','air'],['V','pull'],['T','stun']]) {
    for(const success of [true,false]) {
      const g=duel(),q=g.players[1];
      put(g,type,6);
      step(g,[{},{scan:true}]);step(g);step(g,[{},{scan:true}]);
      assert.equal(q.state,'disarm');
      const {seq}=q.qte;
      if(success) {
        for(const key of seq) {step(g);step(g,[{},{[key]:true}])}
        assert.equal(q.stats.disarmed,1);
        assert.equal(q.hp,1000);
      } else {
        const wrong=seq[0]==='shoot'?'plant':'shoot';
        step(g);step(g,[{},{[wrong]:true}]);
        assert.equal(q.state,next);
        assert.equal(q.stats.disarmed,0);
      }
      assert.equal(g.traps.length,0);
    }
  }
});

test('blast arcs vary by mass, keep radial range and trigger a friendly pit on landing',()=>{
  function launch(fighter,x) {
    const g=duel({fighters:[0,fighter]}),q=g.players[1];
    q.x=x;
    put(g,'S',5);
    play(g,7,[{switch:true}]);
    return q;
  }
  const light=launch(2,5.6),heavy=launch(7,5.6),far=launch(2,6.4);
  assert.ok(light.air>heavy.air && light.x<heavy.x);
  assert.ok(light.air===far.air && Math.abs(light.x-5.6-(far.x-6.4))<1e-7);
  assert.ok(launch(2,4.4).x<4.4);
  const g=duel(),q=g.players[1];
  put(g,'S',4);put(g,'P',8,{owner:1});
  play(g,45,[{switch:true}]);
  assert.equal(q.state,'trapped');
  assert.equal(q.hp,770);
  assert.equal(q.trapChain,2);
});

test('shield absorbs damage and prevents all forced movement',()=>{
  for(const type of ['M','R','T','F','V','P']) {
    const g=duel(),q=g.players[1];
    q.shield=1;q.armor=300;
    put(g,type,5);
    play(g,20);
    assert.equal(q.state,'idle');
    assert.equal(q.x,5);
    assert.equal(q.hp,1000);
    assert.equal(q.air,0);
    assert.equal(q.trapChain,0);
  }
});
