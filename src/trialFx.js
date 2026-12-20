import * as T from 'three';

const radians=Math.PI/180,clamp=T.MathUtils.clamp;
const ndc=new T.Vector3(),ray=new T.Raycaster(),deck=new T.Plane(new T.Vector3(0,1,0),0);
const ink='#071225',mint='#5dffaf',gold='#ffca54',danger='#ff666a',amber='#ffb344',hot='#fff5b8';
const boostColor='#d69aff',boostCore='#fff3ff';

// The whole test bench stays in frame, even when a shot sends a pilot flying.
// Fit all eight corners of the board's box, including its 1.35-tile walls.
export function frameTrial(cam,map,width,height){
  const aspect=width/height;
  const pitch=clamp(Math.asin(Math.min(.94,1/aspect))+3*radians,43*radians,72*radians);
  const sin=Math.sin(pitch),cos=Math.cos(pitch);
  cam.aspect=aspect;
  const tan=Math.tan(cam.fov*radians*.5)/cam.zoom;
  const x=(map.w-1)/2,y=(map.h-1)/2+map.h*.5*tan*cos/sin,z=.63;
  let distance=0;
  for(const edge of [-.5,map.h-.5])for(const top of [0,1.36]){
    const dz=top-z,dy=edge-y,depth=dy*cos+dz*sin;
    const halfSpan=Math.max(map.w*.5/aspect,Math.abs(dz*cos-dy*sin));
    distance=Math.max(distance,depth+halfSpan/(tan*.963));
  }
  cam.far=distance+40;
  cam.position.set(x,z+sin*distance,y+cos*distance);
  cam.lookAt(x,z,y);cam.updateProjectionMatrix();cam.updateMatrixWorld();
  return 2*distance*tan/height;
}

export function tilePoint(camera,rect,x,y,z=0){
  ndc.set(x,z,y).project(camera);
  return {x:rect.left+rect.width*(1+ndc.x)/2,y:rect.top+rect.height*(1-ndc.y)/2};
}

export function pickTile(camera,rect,map,cx,cy){
  if(!rect.width||!rect.height)return null;
  const u=(cx-rect.left)/rect.width,v=(cy-rect.top)/rect.height;
  if(!(u>=0&&u<=1&&v>=0&&v<=1))return null;
  ray.setFromCamera(ndc.set(u*2-1,1-v*2,0),camera);
  const hit=ray.ray.intersectPlane(deck,ndc);
  if(!hit)return null;
  const x=Math.floor(hit.x+.5),y=Math.floor(hit.z+.5);
  return x>=0&&y>=0&&x<map.w&&y<map.h?{x,y}:null;
}

// A single camera-aligned decal keeps annotation sizes in CSS pixels. Repaint
// only after the layout or projection changes, never on every animation tick.
function decal(){
  const texture=new T.CanvasTexture(document.createElement('canvas'));
  texture.generateMipmaps=false;texture.minFilter=T.LinearFilter;texture.colorSpace=T.SRGBColorSpace;
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.MeshBasicMaterial({
    map:texture,transparent:true,depthTest:false,depthWrite:false,toneMapped:false
  }));
  mesh.frustumCulled=false;mesh.renderOrder=80;
  return mesh;
}
export function markTrial(pool,cam,g,trial,width,height){
  const {preview,pose,editing,long,path}=trial;
  const live=long&&!editing;
  if(live ? !path : !editing||!preview)return;
  const mesh=pool.use('trialOverlay',decal),cache=mesh.userData;
  const h=Math.tan(cam.fov*radians*.5)/cam.zoom;
  mesh.quaternion.copy(cam.quaternion);
  mesh.position.copy(cam.position);mesh.translateZ(-1);
  mesh.scale.set(h*cam.aspect,h,1);
  const key=[width,height,pose?.x,pose?.y,pose?.r,long,trial.blast,trial.power,editing,path?.length,trial.hits,trial.done,g.traps.length].join('/');
  const data=live?path:preview;
  if(cache.key===key&&cache.data===data)return;
  cache.key=key;cache.data=data;
  const tex=mesh.material.map,canvas=tex.image;
  // Keep the live canvas small enough to stream on integrated graphics.
  const scale=Math.min(live?1.5:2,Math.sqrt((live?640000:4500000)/(width*height)));
  const w=Math.ceil(width*scale),rows=Math.ceil(height*scale);
  if(canvas.width!==w||canvas.height!==rows){
    // WebGL 2 allocates immutable storage on the first upload. Release the
    // old allocation before resizing or mobile rotation can leave stale ink.
    tex.dispose();
    canvas.width=w;canvas.height=rows;
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
  ctx.clearRect(0,0,width,height);
  const rect={width,height,left:0,top:0};
  const project=(x,y,z)=>tilePoint(cam,rect,x,y,z);
  if(long)drawLongRoute(ctx,g,trial,rect,project);
  else drawPlan(ctx,g,trial,rect,project);
  tex.needsUpdate=true;
}

function drawPlan(c,g,{preview,pose},rect,project){
  const {map}=g,{placements=[],path=[],valid,full}=preview;
  const tone=!valid?danger:full?mint:gold;
  const tile=project(9,8).x-project(8,8).x;
  const weight=clamp(tile*.08,1.55,2.65);
  const radius=clamp(tile*.34,7.3,11.2);
  c.lineJoin='round';c.lineCap='round';
  const line=(points,closed=false)=>{
    c.beginPath();
    for(const p of points)c.lineTo(p.x,p.y);
    if(closed)c.closePath();
  };
  const circle=(p,r)=>{c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);};
  const stroke=(color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke();};
  const fill=color=>{c.fillStyle=color;c.fill();};
  const edge=(color,w)=>{stroke(ink,w+2.4);stroke(color,w);};
  const chevron=(p,a,size,color)=>{
    c.save();c.translate(p.x,p.y);c.rotate(a);
    c.beginPath();c.moveTo(-size*.62,-size*.82);c.lineTo(size*.37,0);c.lineTo(-size*.62,size*.82);
    edge(color,weight*1.23);c.restore();
  };

  // Grid lines stop at the boundary of the walkable deck.
  for(let k=1;k<map.w;k++){
    line([project(k-.5,.5),project(k-.5,map.h-1.5)]);stroke('#c4d6ff3d',.85);
    line([project(.5,k-.5),project(map.w-1.5,k-.5)]);stroke('#c4d6ff3d',.85);
  }
  const cells=placements.map((a,i)=>{
    const x=clamp(a.x,0,map.w-1),y=clamp(a.y,0,map.h-1);
    const blocked=a.valid===false||x!==a.x||y!==a.y||map.at(x,y)?.kind!=='floor';
    return {...a,x,y,blocked,i,p:project(x,y),center:project(x,y,.15)};
  });
  if(!valid&&preview.start&&cells.length){
    // Even if the devices fit, the runner may have no three-tile approach.
    const first=cells[0],start=preview.start;
    const from=project(clamp(start.x,0,map.w-1),clamp(start.y,0,map.h-1));
    line([from,first.p]);c.setLineDash([4,5]);edge(danger,weight);c.setLineDash([]);
    const block=[1,2,3].map(d=>({x:first.x+(start.x-first.x)*d/3,y:first.y+(start.y-first.y)*d/3}))
      .find(p=>map.at(p.x,p.y)?.kind!=='floor');
    if(block){
      const p=project(clamp(block.x,0,map.w-1),clamp(block.y,0,map.h-1));
      circle(p,radius);fill(danger);stroke(ink,2);
      line([{x:p.x-radius*.46,y:p.y},{x:p.x+radius*.46,y:p.y}]);stroke(ink,weight+1);
    }
  }
  const route=path.map(p=>project(p.x,p.y,p.air||0));
  if(route.length>1){
    if(path.some(p=>p.air>.06)){
      line(path.map(p=>project(p.x,p.y)));
      stroke('#071225bf',weight*1.5);stroke('#b2c5df85',.95);
    }
    // Mask the faces of the physical traps along the trajectory.
    c.save();
    for(const {p} of cells){
      circle(p,tile*.34);c.rect(0,0,rect.width,rect.height);c.clip('evenodd');
    }
    line(route);stroke('#061126bb',weight+3);
    c.setLineDash([weight*2.25,weight*2.05]);stroke(tone,weight);c.setLineDash([]);
    if(path.some(p=>p.blast)){
      for(const span of motionSegments(map,path,project)){
        if(span.blast)blastArc(c,span,weight);
      }
    }
    c.restore();
    const end=route[route.length-1];
    const near=cells.some(a=>Math.hypot(a.p.x-end.x,a.p.y-end.y)<tile*.42);
    circle(end,tile*(near?.47:.218));edge(tone,weight*.85);
    if(!near){circle(end,tile*.083);fill('#ffffff');}
  }
  const dir=pose?.r||0,angle=dir*Math.PI*.5;
  const vertical=dir%2!==0;
  const bodies=valid?g.players.map(a=>project(a.x,a.y,.61)):[];
  const occupied=[];
  for(const a of cells){
    const {x,y,p,blocked,i}=a;
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([dx,dy])=>project(x+dx*.469,y+dy*.469));
    const color=valid&&a.type==='B'?boostColor:tone;
    line(corners,true);fill(blocked?'#ea2a4966':color+'22');edge(color,weight*.81);
    // The notches remain distinct even for a run of adjacent cells.
    for(const q of corners){
      const dx=(p.x-q.x)*.44,dy=(p.y-q.y)*.44;
      line([{x:q.x+dx,y:q.y},q,{x:q.x,y:q.y+dy}]);stroke(color,weight*1.24);
    }
    if(blocked){
      for(const k of [-1,1]){
        const r=tile*.224;
        line([{x:p.x-r,y:p.y-k*r},{x:p.x+r,y:p.y+k*r}]);edge('#fff0ee',weight);
      }
    }else if(!i||'FRMB'.includes(a.type)){
      const dx=a.dx??Math.cos(angle),dy=a.dy??Math.sin(angle);
      chevron(project(x+dx*.56,y+dy*.56),Math.atan2(dy,dx),tile*.224,valid&&a.type==='M'?amber:color);
    }
  }
  // Prefer a tidy row above the lineup. If a rotation, wall or neighbouring
  // cell occupies a label's space, choose the nearest uncluttered side.
  for(const {p,i,type} of cells){
    const color=valid&&type==='B'?boostColor:tone;
    const candidates=vertical?[[1,0],[-1,0],[0,-1],[0,1]]:[[0,-1],[0,1],[1,0],[-1,0]];
    candidates.push([1,-1],[-1,-1],[1,1],[-1,1]);
    let best,score=Infinity;
    for(const [j,[dx,dy]] of candidates.entries()){
      const x=p.x+dx*(tile*.56+radius+2),y=p.y+dy*(tile*.45+radius+2);
      const d=q=>Math.hypot(q.x-x,q.y-y);
      let penalty=j;
      if(x<radius+2||y<radius+2||x>rect.width-radius-2||y>rect.height-radius-2)penalty+=250;
      if(occupied.some(q=>d(q)<radius*2+1))penalty+=180;
      if(cells.some(a=>d(a.center)<radius+tile*.48))penalty+=90;
      if(bodies.some(q=>d(q)<radius+tile*.55))penalty+=63;
      if(route.some(q=>d(q)<radius+2))penalty+=12;
      if(penalty<score){score=penalty;best={x,y};}
    }
    occupied.push(best);
    line([{x:p.x+(best.x-p.x)*.48,y:p.y+(best.y-p.y)*.48},best]);edge(color,1.4);
    circle(best,radius);fill(color);stroke(ink,2);
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
    c.font='900 '+Math.round(radius*1.4)+'px Arial, sans-serif';
    c.fillText(String(i+1),best.x,best.y+.55);
  }
}

// Long relays can turn on every tile. Prefer label lanes on the outer side
// of a turn. A label may move to another lane but never overlap its neighbour.
function layoutLabels(cells,targets,route,bodies,rect,tile){
  const font=clamp(tile*.485,9.5,13);
  const height=font+2.6,occupied=[];
  const intersects=(a,b)=>Math.abs(a.x-b.x)<(a.w+b.w)*.5+1.25&&Math.abs(a.y-b.y)<(a.h+b.h)*.5+1.25;
  const blockers=cells.map(a=>({...a.p,w:a.w*.92,h:a.h*.92}));
  const players=bodies.map(p=>({...p,w:tile,h:tile*1.12}));
  const sides=[[-1,0],[1,0],[0,-1],[0,1],[-1,-1],[1,-1],[-1,1],[1,1]];
  const requests=targets.map(a=>{
    const text=String(a.i+1),w=Math.ceil(font*(text.length===1?.71:1.27)+5);
    const options=[];
    for(const [dx,dy] of sides)for(const gap of [2,2+height*.78]){
      const x=a.p.x+dx*(a.w*.51+w*.5+gap),y=a.p.y+dy*(a.h*.51+height*.5+gap);
      if(x<w/2+1||x>rect.width-w/2-1||y<height/2+1||y>rect.height-height/2-1)continue;
      const b={x,y,w,h:height,text,font,a};
      const cuts=route.some(p=>Math.abs(p.x-x)<w*.5+2&&Math.abs(p.y-y)<height*.5+2);
      b.cost=(blockers.some(q=>intersects(b,q))?200:0)+(players.some(q=>intersects(b,q))?120:0)+
        (cuts?35:0)+(a.dx===dx&&a.dy===dy?25:0)+(dx&&dy?11:0)+(gap>2?20:0)-
        4*(dx*(x/rect.width-.5)+dy*(y/rect.height-.5));
      options.push(b);
    }
    options.sort((a,b)=>a.cost-b.cost);
    return {a,w,text,options,free:options.filter(q=>q.cost<30).length};
  });
  requests.sort((a,b)=>a.free-b.free);
  for(const {a,w,text,options} of requests){
    const clear=b=>!occupied.some(q=>intersects(b,q));
    let choice=options.find(clear);
    // The last few double-digit tags may need another lane on small phones.
    if(!choice){
      let best=Infinity;
      for(let x=w/2+1;x<rect.width-w/2;x+=5)for(let y=height/2+1;y<rect.height-height/2;y+=5){
        const b={x,y,w,h:height,text,font,a};
        const d=Math.hypot(x-a.p.x,y-a.p.y);
        if(d>=best||!clear(b)||blockers.some(q=>intersects(b,q))||players.some(q=>intersects(b,q)))continue;
        best=d;choice=b;
      }
    }
    if(choice)occupied.push(choice);
  }
  return occupied;
}

// Use a dark keyline, orange edge and gold core. Separate strokes retain
// legibility on a bright explosion as well as the unlit steel deck.
function blastArc(c,{points,boosts},weight){
  if(points.length<2)return;
  c.beginPath();
  for(const p of points)c.lineTo(p.x,p.y);
  const colors=boosts?['#421468df','#bf5fff',boostCore]:['#591c0c99','#ff7928',hot];
  const widths=[3.25,1.98,.79];
  colors.forEach((color,i)=>{c.strokeStyle=color;c.lineWidth=weight*widths[i];c.stroke();});
  if(boosts){
    // A diamond identifies the instant the pilot's velocity changed.
    const {x,y}=points[0],r=weight*1.65;
    c.beginPath();c.moveTo(x,y-r);c.lineTo(x+r,y);c.lineTo(x,y+r);c.lineTo(x-r,y);c.closePath();
    c.strokeStyle=ink;c.lineWidth=2.6;c.stroke();c.fillStyle=boostCore;c.fill();
    c.strokeStyle=boostColor;c.lineWidth=1.1;c.stroke();
  }
}

// Only contiguous physics samples produce strokes. In particular no line
// bridges a hole in an invalid plan, a map edge or a discontinuous teleport.
function motionSegments(map,path,project){
  const spans=[];
  let last=null,span;
  for(const sample of path){
    if(!map.at(sample.x,sample.y)){last=null;continue;}
    const p=project(sample.x,sample.y,sample.air||0);
    const air=sample.air>.045,blast=air&&!!sample.blast,boosts=blast?sample.boosts||0:0;
    if(!last||Math.hypot(sample.x-last.x,sample.y-last.y)>.95){
      span={air,blast,boosts,points:[p],shadow:[]};spans.push(span);
    }else if(air!==span.air||blast!==span.blast||boosts!==span.boosts){
      const origin=span.points[span.points.length-1];
      // Retain the real last sample at contact. If the next mine launches
      // on that same tick, its trajectory still begins at deck height.
      if(span.blast&&!air){span.points.push(p);span.landing=p;}
      span={air,blast,boosts,points:[origin,p],shadow:[]};spans.push(span);
    }else span.points.push(p);
    if(air)span.shadow.push(project(sample.x,sample.y));
    last=sample;
  }
  return spans;
}

function drawLongRoute(c,g,trial,rect,project){
  const {map}=g,{editing,preview,done}=trial;
  const {valid,placements,path,full}=editing?preview:{
    valid:true,placements:trial.placements||[],path:trial.path,full:trial.hits===trial.placements?.length
  };
  const charge=clamp(trial.progress||0,0,1);
  const trailColor='rgb(85,'+Math.round(205+39*charge)+','+Math.round(226-40*charge)+')';
  const tone=!valid?danger:editing||done?(full?mint:gold):'#59eafe';
  const tile=project(9,8).x-project(8,8).x,weight=clamp(tile*.074,1.45,2.65);
  const cells=[];
  // Do not clamp out-of-bounds positions to the same border square. Their
  // original sequence numbers stay intact on every remaining marker.
  for(const [i,a] of placements.entries()){
    const field=map.at(a.x,a.y);
    if(!field)continue;
    const p=project(a.x,a.y);
    cells.push({...a,i,p,blocked:a.valid===false||field.kind!=='floor',
      w:project(a.x+1,a.y).x-p.x,h:project(a.x,a.y+1).y-p.y});
  }
  const occupied=a=>g.traps.some(t=>a.x===t.x&&a.y===t.y);
  const next=editing||done?null:cells.find(occupied);
  const active=editing?cells:next?[next]:[];
  const deviceColor=a=>{
    if(!valid)return danger;
    if(a.type==='B')return a===next?boostCore:boostColor;
    if(a.type==='M')return a===next?hot:amber;
    return a===next?'#fff6ba':tone;
  };
  const bodies=valid?g.players.map(p=>project(p.x,p.y,(p.air||0)+.52)):[];
  const guide=trial.suggestion&&project(trial.suggestion.x,trial.suggestion.y);
  if(guide)bodies.push(guide);
  const spans=valid?motionSegments(map,path,project):[];
  const route=spans.flatMap(s=>s.points);
  const labels=layoutLabels(cells,active,route,bodies,rect,tile);
  c.lineJoin='round';c.lineCap='round';
  const stroke=(color,w)=>{c.strokeStyle=color;c.lineWidth=w;c.stroke();};
  const fill=color=>{c.fillStyle=color;c.fill();};
  const line=points=>{
    c.beginPath();
    for(const q of points)c.lineTo(q.x,q.y);
  };
  const dot=(p,r)=>{c.beginPath();c.arc(p.x,p.y,r,0,2*Math.PI);};
  const arrow=(p,a,size,color)=>{
    c.save();c.translate(p.x,p.y);c.rotate(a);
    c.beginPath();c.moveTo(-size*.5,-size*.72);c.lineTo(size*.4,0);c.lineTo(-size*.5,size*.72);
    stroke(ink,weight+2.5);stroke(color,weight);c.restore();
  };
  if(editing)for(let k=1;k<map.w;k++){
    line([project(k-.5,.5),project(k-.5,map.h-1.5)]);stroke('#c4d6ff32',.8);
    line([project(.5,k-.5),project(map.w-1.5,k-.5)]);stroke('#c4d6ff32',.8);
  }
  if(route.length>1){
    c.save();
    // Keep the projected ink below actors and unspent pressure plates.
    for(const q of bodies){
      dot(q,tile*.54);c.rect(0,0,rect.width,rect.height);c.clip('evenodd');
    }
    // All plate cutouts are disjoint. A single clip suffices for the whole board.
    c.beginPath();c.rect(0,0,rect.width,rect.height);
    for(const a of cells)if(editing||occupied(a)){
      c.moveTo(a.p.x+a.w*.36,a.p.y);c.arc(a.p.x,a.p.y,a.w*.36,0,Math.PI*2);
    }
    c.clip('evenodd');
    for(const s of spans)if(s.shadow.length>1){
      line(s.shadow);stroke('#071225c9',weight+1.7);
      c.setLineDash([2,3]);stroke(s.boosts?'#dca2ffbf':s.blast?'#ffba5eab':'#b9ccedc2',1);c.setLineDash([]);
    }
    // An airborne crossing has a dark underpass, a luminous solid edge and
    // its own floor shadow. Ground-level approach lines remain dashed.
    for(const span of spans){
      const points=span.points;
      if(points.length<2)continue;
      line(points);
      stroke('#030c1ee6',weight+2.55);
      if(span.blast){blastArc(c,span,weight);continue;}
      if(editing&&!span.air)c.setLineDash([weight*2.8,weight*1.9]);
      stroke(span.air?'#eafff6':editing?tone:trailColor,span.air?weight*1.13:weight);
      c.setLineDash([]);
    }
    if(!editing&&!done){
      // Retain a readable history, with extra light near the moving pilot.
      const tail=spans[spans.length-1];
      const recent=tail.points.slice(-14);
      line(recent);stroke(tail.boosts?boostCore:tail.blast?hot:'#edfff7',weight*1.18);
    }
    const arrows=[];
    for(const {points,blast,boosts} of spans){
      let travel=tile*1.3;
      for(let j=1;j<points.length;j++){
        const a=points[j-1],p=points[j],dx=p.x-a.x,dy=p.y-a.y;
        travel+=Math.hypot(dx,dy);
        if(travel<tile*2.84)continue;
        if(cells.some(q=>Math.hypot(p.x-q.p.x,p.y-q.p.y)<tile*.89))continue;
        if(arrows.some(q=>Math.hypot(p.x-q.x,p.y-q.y)<tile*.75))continue;
        arrow(p,Math.atan2(dy,dx),tile*.215,boosts?boostCore:blast?hot:'#ecfff7');
        arrows.push(p);travel=0;
      }
    }
    c.restore();
    if(!editing)for(const a of cells)if(!occupied(a)){
      if(bodies.some(q=>Math.hypot(q.x-a.p.x,q.y-a.p.y)<tile*.62))continue;
      dot(a.p,weight*1.44);fill(a.type==='M'?amber:a.type==='B'?boostColor:'#c1faff');stroke(ink,1.25);
    }
    const firstFlight=spans.find(s=>s.blast&&s.landing);
    const landing=editing?firstFlight?.landing:next?.type==='M'?next.p:null;
    if(landing&&trial.blast){
      const amplified=editing?firstFlight?.boosts:g.players[1]?.blastBoosts;
      dot(landing,tile*.56);stroke(amplified?'#cc66ff80':'#ff742d6e',weight*3.16);
      stroke(amplified?boostCore:hot,weight*.8);
    }
    if(editing||done){
      const p=route[route.length-1];
      const near=cells.some(a=>Math.hypot(p.x-a.p.x,p.y-a.p.y)<tile*.42);
      dot(p,tile*(done?.57:near?.47:.21));stroke(ink,weight+2.1);stroke(tone,weight);
    }
  }
  if(!valid&&preview.start){
    const {start,dir}=preview;
    for(let i=2;i>=0;i--){
      const x=start.x+dir.x*i,y=start.y+dir.y*i;
      if(map.at(x,y)?.kind==='floor')continue;
      const p=project(clamp(x,0,map.w-1),clamp(y,0,map.h-1));
      dot(p,tile*.31);fill(danger);stroke(ink,1.4);
      line([{x:p.x-tile*.16,y:p.y},{x:p.x+tile*.16,y:p.y}]);stroke(ink,weight+1);
      break;
    }
  }
  // Draw connectors first so they can never cut through a neighbouring tag.
  for(const b of labels){
    const a=b.a,p=a.p,dx=b.x-p.x,dy=b.y-p.y;
    const k=.46/Math.max(Math.abs(dx)/a.w,Math.abs(dy)/a.h);
    line([{x:p.x+dx*k,y:p.y+dy*k},b]);stroke(ink,3.3);stroke(deviceColor(a),1.35);
  }
  for(const a of active){
    const {p,x,y}=a,color=deviceColor(a);
    const corners=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([dx,dy])=>project(x+dx*.46,y+dy*.46));
    line(corners);c.closePath();fill(a.blocked?'#ff175355':color+'12');
    stroke(ink,weight+1.58);stroke(color,weight*.9);
    if(a.blocked){
      const r=a.w*.201;
      for(const k of [-1,1]){
        line([{x:p.x-r,y:p.y-k*r},{x:p.x+r,y:p.y+k*r}]);
        stroke(ink,weight+2);stroke('#ffebec',weight);
      }
    }
  }
  // Draw arrows after all footprints: an adjacent charge must never cover
  // the tip of the direction indicator on the preceding tile.
  for(const a of active)if(!a.blocked&&'FRMB'.includes(a.type)){
    arrow(project(a.x+a.dx*.46,a.y+a.dy*.46),Math.atan2(a.dy,a.dx),tile*.209,deviceColor(a));
  }
  for(const b of labels){
    c.beginPath();c.roundRect(b.x-b.w*.5,b.y-b.h*.5,b.w,b.h,Math.min(4,b.h*.29));
    fill(deviceColor(b.a));stroke(ink,1.4);
    c.fillStyle=ink;c.textAlign='center';c.textBaseline='middle';
    c.font='900 '+b.font+'px Arial, sans-serif';
    c.fillText(b.text,b.x,b.y+.47);
  }
  if(guide){
    const r=clamp(tile*.375,5.5,19);
    dot(guide,r);fill('#05231e');stroke(ink,weight+3);stroke(mint,weight);
    dot(guide,r*.42);fill(mint);
    for(const [x,y] of [[1,0],[-1,0],[0,1],[0,-1]]){
      line([.77,1.4].map(k=>({x:guide.x+x*k*r,y:guide.y+y*k*r})));
      stroke(ink,weight+1.7);stroke(mint,weight);
    }
  }
}
