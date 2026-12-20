import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {arenas} from '../src/maps.js';

const original = arenas.map(a=>a.build({compact:true}));
const large = arenas.map(a=>a.build());
const maps = original.concat(large);
const key=({x,y})=>x+','+y;
const free=t=>t.kind!=='wall' && t.kind!=='void';

test('Compact layouts and sites are unchanged, expanded arenas double walkable area',()=>{
  const hash=createHash('sha256');
  for (const m of original) {
    hash.update(JSON.stringify([m.tiles,m.spawns,m.pads,m.drops,m.hazards]));
    const next=large[m.id];
    assert.equal(m.compact,true);
    assert.equal(next.compact,false);
    assert.equal(next.tiles.filter(free).length,2*m.tiles.filter(free).length-1,m.name);
    assert.equal(next.w,({19:27,21:29,23:33})[m.w]);
    assert.ok(next.tiles.filter(t=>t.kind==='ramp').length>=m.tiles.filter(t=>t.kind==='ramp').length+32);
    const elevated = next.drops.filter(p=>next.at(p.x,p.y).z>0);
    assert.ok(elevated.length>=2);
  }
  // Baseline from the 36 original boards before adding the larger circuits.
  assert.equal(hash.digest('hex'),'35284c4df945d995a61fb99212c63121f6d55a910de2808ce98d359ad99b7f88');
});

test('36 deterministic layouts in eight themes, paired objectives and balanced starts',()=>{
  assert.equal(arenas.length,36);
  assert.equal(new Set(maps.map(m=>m.theme)).size,8);
  const signature = m => JSON.stringify(m.tiles);
  assert.equal(new Set(maps.map(signature)).size,72);
  for(const m of maps) {
    assert.equal(signature(m),signature(arenas[m.id].build({compact:m.compact})));
    assert.equal(m.pads.length,2);
    assert.equal(m.drops.length,m.compact ? 5:9);
    assert.equal(m.hazards.length,m.compact ? 4:8);
    const sites = [...m.spawns,...m.pads,...m.drops,...m.hazards];
    assert.equal(new Set(sites.map(key)).size,sites.length,m.name);
    for(const p of sites)
      assert.equal(m.at(p.x,p.y).kind,m.pads.includes(p)?'pad':'floor',m.name);
    const [a,b]=m.spawns;
    assert.equal(a.x+b.x,m.w-1);
    assert.equal(a.y+b.y,m.h-1);
    for (const t of m.tiles) {
      const opposite=m.at(m.w-1-t.x,m.h-1-t.y);
      assert.equal(opposite.kind,t.kind,m.name);
      assert.equal(opposite.z,t.z,m.name);
      assert.ok(opposite.dx===-t.dx && opposite.dy===-t.dy);
    }
  }
});

test('Every walkable cell has a continuous route and multiple exits without requiring teleport',()=>{
  for(const m of maps) {
    const start=m.spawns[0];
    let ramps=0;
    for(const t of m.tiles.filter(free)) {
      const {x,y}=t;
      const neighbors=[[x-1,y],[x+1,y],[x,y-1],[x,y+1]].filter(([nx,ny])=>
        m.canMove(x,y,nx,ny) && m.at(nx,ny).kind!=='pad');
      assert.ok(neighbors.length>=2,m.name+' '+key(t));
      if (t.kind==='ramp') {
        ramps++;
        for(const s of [-2,2]) {
          const nx=x+t.dx*s,ny=y+t.dy*s;
          assert.ok(m.canMove(x,y,nx,ny),m.name+' '+key(t));
          assert.equal(m.height(nx,ny),Math.max(0,Math.min(1,t.z+s/4)));
        }
      }
      if(key(t)===key(start)) continue;
      const path=m.path(start.x,start.y,x,y);
      assert.equal(key(path.at(-1)),key(t));
      let p=start;
      for(const q of path){
        assert.ok(m.canMove(p.x,p.y,q.x,q.y),m.name+' '+key(p)+' → '+key(q));
        if (q!==path.at(-1)) assert.notEqual(m.at(q.x,q.y).kind,'pad');
        p=q;
      }
    }
    assert.ok(ramps>=8);
  }
});

test('Deck edges, barriers and clear fire lanes obey the same rules in both directions',()=>{
  const m=original[0];
  assert.ok(!m.canMove(2,9,-1,9));
  assert.ok(m.canMove(2,9,6,9));
  assert.ok(!m.canMove(2,9,16,9));
  assert.ok(!m.sight(2,9,16,9));
  assert.ok(m.sight(2,9,3,9));
  for(const a of maps) {
    for(const t of a.tiles.filter(free)) {
      const {x,y}=t;
      for(const p of a.spawns)
        assert.equal(a.sight(x,y,p.x,p.y),a.sight(p.x,p.y,x,y),a.name+' '+key(t));
      for(const [tx,ty] of [[x+1,y],[x,y+1]]) {
        const b=a.at(tx,ty);
        if(!b || !free(b) || Math.abs(t.z-b.z)>.5)
          assert.ok(!a.canMove(x,y,tx,ty));
      }
    }
  }
});

test('Navigation takes a detour when a direct route contains a known hazard',()=>{
  const m=original[0];
  const p=m.path(2,9,6,9,[{x:3,y:9}]);
  assert.ok(!p.some(t=>t.x===3 && t.y===9));
  assert.deepEqual(p.at(-1),{x:6,y:9});
});
