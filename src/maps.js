// Deck designs use coordinates relative to centre. Every stamp is also rotated
// 180° so neither pilot gets a shorter route to supplies or the high ground.
const themes = [
  ['Maré', '#36dfeb'], ['Solar', '#ffad41'], ['Polar', '#89dbff'], ['Magma', '#ff6049'],
  ['Coral', '#ff89b7'], ['Nimbo', '#a0ef72'], ['Eclipse', '#9987ff'], ['Aurora', '#58ffbd']
];
const layouts = [
  ['Farol', (deck, ramp) => {
    deck(-3,-2,3,2);
    ramp(3,0,1,0,3); ramp(0,-2,0,-1,3);
  }],
  ['Eclusa', (deck, ramp) => {
    deck(-5,-6,5,-3);
    ramp(-5,-5,-1,0,2); ramp(-2,-3,0,1,2); ramp(5,-5,1,0,2);
  }],
  ['Gêmeos', (deck, ramp) => {
    deck(-6,-6,-2,-2);
    ramp(-2,-4,1,0,3); ramp(-4,-2,0,1,3);
  }],
  ['Viaduto', (deck, ramp) => {
    deck(-1,-5,1,5); deck(-3,-1,3,1);
    ramp(0,-5,0,-1,3); ramp(3,0,1,0,3);
  }],
  ['Dobradiça', (deck, ramp, compact) => {
    deck(-6,-6,1,-4); deck(-6,-4,-4,1);
    ramp(compact?-4:-2,-6,0,-1,3); ramp(-6,-1,-1,0,2); ramp(-4,-1,1,0,2);
  }],
  ['Anel', (deck, ramp) => {
    deck(-5,-5,5,-3); deck(-5,-3,-3,3);
    ramp(-3,-1,1,0,3);
    ramp(-5,1,-1,0,2); ramp(1,-5,0,-1,2);
  }],
  ['Quadrante', (deck, ramp) => {
    for (const s of [-1,1]) {
      deck(-6,3*s,-3,6*s);
      ramp(-3,4*s,1,0,2); ramp(-4,3*s,0,-s,2);
    }
  }],
  ['Voluta', (deck, ramp) => {
    deck(-6,-1,6,1); deck(-6,-5,-4,-1);
    ramp(-6,-4,-1,0,2); ramp(-4,1,0,1,3); ramp(1,-1,0,-1,2);
  }],
  ['Bacia', (deck, ramp) => {
    deck(-6,-6,-4,6);
    ramp(-4,-5,1,0,3); ramp(-4,0,1,0,3); ramp(-4,5,1,0,3);
  }]
];
export const arenas = Array.from({length:36}, (_, id) => {
  const themeId = id % themes.length, [theme,accent] = themes[themeId];
  const [label,stamp] = layouts[id % layouts.length];
  const info = {id,name:theme+' • '+label, theme,themeId,accent,variant:1+Math.floor(id/8)};
  // Cache only the measured playable area; every build returns a fresh grid.
  let compactArea;
  return {...info, build({compact=false}={}) {
    if (compact || compactArea===undefined) {
      const original = build(info,stamp);
      compactArea = original.tiles.filter(walkable).length;
      if (compact) return original;
    }
    return build(info,stamp,2*compactArea);
  }};
});

const dirs = [[1,0],[0,1],[-1,0],[0,-1]];
const walkable = t => t && t.kind !== 'void' && t.kind !== 'wall';
function joined(a,b,dx,dy) {
  if (!walkable(a) || !walkable(b)) return false;
  // Shared edge must meet at both ends. No entering a ramp from its side.
  return (dx ? a.dy===b.dy : a.dx===b.dx)
    && 2*(b.z-a.z) === (a.dx+b.dx)*dx + (a.dy+b.dy)*dy;
}
const coord = ({x,y}) => ({x,y});
function build(info,stamp,area=0) {
  const {id} = info;
  let seed = 0x96af + id * 1217;
  const random = () => ((seed = (Math.imul(1664525,seed)+1013904223)>>>0)/4294967296);
  const compact = area===0;
  const sizeIndex = (id+Math.floor(id/9))%3;
  const n = (compact ? 9+sizeIndex : [13,14,16][sizeIndex]), w=2*n+1, size=w*w;
  const index = (x,y) => x<0 || y<0 || x>=w || y>=w ? -1 : x+y*w;
  const tiles = Array.from({length:size},(_,i)=>({x:i%w,y:Math.floor(i/w),kind:'floor',z:0,dx:0,dy:0}));
  const at = (x,y) => tiles[index(Math.round(x),Math.round(y))] || null;
  const turn = Math.floor(id/9)%2, flip = id>=18 ? -1 : 1;
  function paint(x,y,z,dx=0,dy=0){
    for(const s of [-1,1]) {
      const xx = s*(turn ? y : x)*flip, yy = s*(turn ? x : y);
      Object.assign(at(n+xx,n+yy),{z,kind:z===1?'floor':'ramp',dx:s*(turn?dy:dx)*flip,dy:s*(turn?dx:dy)});
    }
  }
  function deck(x0,y0,x1,y1){
    for (let y=Math.min(y0,y1);y<=Math.max(y0,y1);y++)
      for (let x=x0;x<=x1;x++) paint(x,y,1);
  }
  function ramp(x,y,dx,dy,width){
    for(let i=0;i<width;i++){
      const offset = i-Math.floor((width-1)/2);
      for(let j=1;j<=2;j++){
        paint(x+j*dx+offset*Math.abs(dy),y+j*dy+offset*Math.abs(dx),1.25-j*.5,-dx*.5,-dy*.5);
      }
    }
  }
  stamp(deck,ramp,compact);
  if (!compact) {
    // Four elevated relay stations let a pilot bypass the central firefight.
    // Each has a lateral approach and a return ramp toward the centre.
    for (const s of [-1,1]) {
      const start = -n+2, mid = Math.floor((start-8)/2);
      deck(start,start*s,-8,-8*s);
      ramp(-8,mid*s,1,0,3);
      ramp(mid,-8*s,0,s,3);
    }
  }

  const edges = tiles.map(t=>dirs.map(([dx,dy])=>{
    const next = at(t.x+dx,t.y+dy);
    return joined(t,next,dx,dy) ? index(next.x,next.y) : -1;
  }));
  const blocked = new Uint8Array(size);
  const hasRoutes = routeValidator(edges,blocked);
  const protectedSites = new Set();
  const opposite = i => size-1-i;
  function pair(x,y,forPad=false) {
    const candidates = tiles.map((_,i)=>i).filter(i=>i!==opposite(i) && tiles[i].kind==='floor' && !protectedSites.has(i));
    const distance = i => (tiles[i].x-n-x)**2 + (tiles[i].y-n-y)**2;
    for (const i of candidates.sort((a,b)=>distance(a)-distance(b))) {
      const j = opposite(i);
      if (forPad) {
        blocked[i]=blocked[j]=1;
        if (!hasRoutes()) { blocked[i]=blocked[j]=0; continue; }
        tiles[i].kind=tiles[j].kind='pad';
      }
      protectedSites.add(i); protectedSites.add(j);
      return [coord(tiles[i]),coord(tiles[j])];
    }
    throw Error('No valid sites: '+info.name);
  }
  const offset = [0,-2,3,1][Math.floor(id/9)];
  const spawns = pair(-(n-2),offset);
  for (const s of spawns) for (let dy=-1;dy<=1;dy++) for (let dx=-1;dx<=1;dx++)
    protectedSites.add(index(s.x+dx,s.y+dy));
  const pads = pair(n-3,-n+2,true);
  const drops = [...pair(-n+3,-n+3),...pair(1,4),coord(at(n,n))];
  protectedSites.add(index(n,n));
  const hazards = [...pair(3,1),...pair(2,-n+2)];
  if (!compact) {
    drops.push(...pair(n-5,-6),...pair(-6,-n+5));
    hazards.push(...pair(-9,-8),...pair(-7,7));
  }
  // Never consume a ramp, its landing, or an exit from a teleporter.
  for(let i=0;i<size;i++) if (tiles[i].kind!=='floor')
    for (const j of edges[i]) protectedSites.add(j);
  function obstacle(ids,kind) {
    const group = new Set(ids.flatMap(i=>[i,opposite(i)]));
    for(const i of group) if (!tiles[i] || blocked[i] || protectedSites.has(i) || tiles[i].kind!=='floor' || (kind==='void' && tiles[i].z)) return false;
    for(const i of group) blocked[i]=1;
    if (!hasRoutes()) { for (const i of group) blocked[i]=0; return false; }
    for (const i of group) tiles[i].kind=kind;
    return true;
  }
  const bevel = (compact?2:3)+id%3;
  for (let x=0;x<bevel;x++) for(let y=0;y<bevel-x;y++) {
    obstacle([index(x,y)],'void'); obstacle([index(w-1-x,y)],'void');
  }
  // Staggered cover and open water. Reject any pattern producing a dead
  // end or single choke point, even when the automatic portals are avoided.
  let count = 0;
  // The central supply stays open. Since walls/voids come in pairs,
  // a board with an odd number of tiles ends one shy of exactly 2×.
  const target=compact ? size*.16 : tiles.filter(walkable).length-area;
  for(let attempt=0;attempt<(compact?130:650) && count<target;attempt++) {
    const x = 1+Math.floor(random()*(w-2)), y = 1+Math.floor(random()*(w-2));
    const dx = random()<.5 ? 1 : 0, len = 1+Math.floor(random()*3);
    const length=compact?len:Math.min(len,Math.ceil((target-count)/2));
    const ids = Array.from({length},(_,i)=>index(x+i*dx,y+i*(1-dx)));
    if (obstacle(ids,random() < .25 ? 'void':'wall')) count+=2*length;
  }
  for (let i=0;i<size;i++) {
    if (!walkable(tiles[i])) edges[i].fill(-1);
    for (let k=0;k<4;k++) if (!walkable(tiles[edges[i][k]])) edges[i][k]=-1;
  }
  const height = (x,y)=>{
    const t=at(x,y);
    return t ? t.z+(x-t.x)*t.dx+(y-t.y)*t.dy : 0;
  };
  return {...info,compact,w,h:w,tiles,at,height,pads,drops,spawns,hazards,
    ...navigation(w,tiles,at,index,edges,height)};
}

// Tarjan articulation test, ignoring the two auto-teleport cells.
function routeValidator(edges,blocked) {
  const seen = new Int16Array(edges.length);
  let time;
  function visit(i,parent){
    seen[i]=++time;
    let low=seen[i], children=0;
    for (const j of edges[i]) {
      if (j<0 || j===parent || blocked[j]) continue;
      if (seen[j]) low=Math.min(low,seen[j]);
      else {
        const back=visit(j,i);
        children++;
        if (back<0 || (parent<0 ? children>1 : back>=seen[i])) return -1;
        low=Math.min(low,back);
      }
    }
    return low;
  }
  return ()=>{
    seen.fill(0);time=0;
    const start=blocked.indexOf(0);
    if(start<0 || visit(start,-1)<0) return false;
    for (let i=0;i<seen.length;i++) if (!seen[i] && !blocked[i]) return false;
    return true;
  };
}

export function navigation(w,tiles,at,index,edges,height) {
  const idAt=(x,y)=>index(Math.round(x),Math.round(y));
  function canMove(x,y,nx,ny,radius=.34) {
    const span=Math.max(Math.abs(x-nx),Math.abs(y-ny));
    if (span>.25) {
      const mx=(x+nx)/2,my=(y+ny)/2;
      return canMove(x,y,mx,my,radius) && canMove(mx,my,nx,ny,radius);
    }
    const i=idAt(nx,ny), t=tiles[i], origin=idAt(x,y);
    if (!walkable(t) || !walkable(tiles[origin])) return false;
    if (origin!==i && !edges[origin].includes(i)) {
      const a=tiles[origin], mid=index(a.x,t.y), alt=index(t.x,a.y);
      if (!edges[origin].includes(mid) || !edges[mid].includes(i)
        || !edges[origin].includes(alt) || !edges[alt].includes(i)) return false;
    }
    const h=nx>=t.x ? 0:2, v=ny>=t.y ? 1:3;
    const ex=.5-Math.abs(nx-t.x), ey=.5-Math.abs(ny-t.y);
    const side=edges[i][h], end=edges[i][v];
    if ((ex<radius && side<0) || (ey<radius && end<0)) return false;
    if (ex*ex+ey*ey<radius*radius && (edges[side][v]<0 || edges[end][h]<0)) return false;
    return true;
  }
  function sight(x,y,tx,ty){
    // Grid traversal at every cell boundary; small corners cannot leak shots.
    const from=at(x,y), to=at(tx,ty);
    if (!from || !to || from.kind==='wall' || to.kind==='wall') return false;
    let ix=from.x,iy=from.y;
    const sx=Math.sign(tx-x), sy=Math.sign(ty-y);
    const hx=1/Math.abs(tx-x), hy=1/Math.abs(ty-y);
    let ax=(.5-sx*(x-ix))*hx,ay=(.5-sy*(y-iy))*hy;
    // A straight shot starts and ends 0.65 above the walking surface.
    // Both the projectile and each individual tile are affine along the ray.
    const z=height(x,y)+.65, dz=height(tx,ty)+.65-z;
    let entry=0;
    for (;;) {
      const t=tiles[ix+iy*w];
      if (t.kind==='wall') return false;
      const exit=Math.min(1,ax,ay);
      if (t.kind!=='void' && t.z>0) {
        const diff=t.z+t.dx*(x-ix)+t.dy*(y-iy)-z;
        const slope=t.dx*(tx-x)+t.dy*(ty-y)-dz;
        if (diff+slope*(slope>0 ? exit:entry)>1e-8) return false;
      }
      if (ix===to.x && iy===to.y) return true;
      entry=exit;
      if (ix!==to.x && iy!==to.y && Math.abs(ax-ay)<1e-10) {
        if (tiles[ix+sx+iy*w].kind==='wall' || tiles[ix+(iy+sy)*w].kind==='wall') return false;
        ix+=sx; iy+=sy; ax+=hx; ay+=hy;
      } else if (iy===to.y || (ix!==to.x && ax<ay)) { ix+=sx; ax+=hx; }
      else { iy+=sy; ay+=hy; }
    }
  }
  const costs=new Int16Array(tiles.length), prev=new Int16Array(tiles.length);
  function path(x,y,tx,ty,avoid=[]) {
    const start=idAt(x,y), goal=idAt(tx,ty);
    if(start===goal || !walkable(tiles[start]) || !walkable(tiles[goal])) return [];
    const danger=new Set(avoid.map(p=>idAt(p.x,p.y)));
    const queue=[start];
    costs.fill(32767); costs[start]=0;
    // A positive extra cost lets a trapped bot escape even when every
    // immediate exit is hazardous.
    for(let cursor=0;cursor<queue.length;cursor++){
      const i=queue[cursor];
      if(costs[i]>=costs[goal]) continue;
      for(const j of edges[i]) {
        if(j<0 || (j!==goal && tiles[j].kind==='pad')) continue;
        const cost=costs[i]+(danger.has(j)?13:1);
        if(cost>=costs[j]) continue;
        costs[j]=cost; prev[j]=i; queue.push(j);
      }
    }
    const route=[];
    if(costs[goal]!==32767) for(let i=goal;i!==start;i=prev[i]) route.push(coord(tiles[i]));
    return route.reverse();
  }
  return {canMove,sight,path};
}
