import * as T from 'three';
import {makePilot,makeTrap,makeItem} from './models.js';
import {scenery} from './scenery.js';
import {springPreview,forcePreview,blastPreview,boostLanding} from './sim.js';
import {projectile,muzzle,impact,tint} from './projectileFx.js';
import {frameTrial,markTrial,pickTile,tilePoint} from './trialFx.js';
import {traps as trapNames} from './common.js';

const pi=Math.PI, tau=2*pi;
const teams=[0xffcf39,0xff5439], cyan=0x3deaff, white=0xfff9db;
const pickupNames={heal:'REPARO',trap:'SUPRIMENTOS',shield:'ESCUDO',speed:'TURBO',unit:'ESPECIAL'};
const pickupColors={heal:0x74ffa4,trap:0xffc244,shield:cyan,speed:0xff89df,unit:0xf3e8ff};
const heat=0xff8c31,ember=0xffdf71,boostTint=0xc665ff,boostEdge=0xf4ddff;
const fxLife={blastBoost:.41,blastLaunch:.34,shoot:.9,impact:.35,spring:.66,coil:.54,vortex:.62,wallHit:.34,land:.31,melee:.24,unit:.32,hit:.58,explosion:.7,force:.45,pit:.5,teleport:.55,pickup:.45,disarm:.45,plant:.35};
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const up=new T.Vector3(0,1,0), screenPoint=new T.Vector3();
const facing=p=>Math.atan2(p.dx,p.dy);
const terrain=(map,p)=>map.height(p.x,p.y);
const practiceLane=Array.from({length:15},(_,i)=>({x:i+3,y:9}));

// Wall cutaways have the same visibility rules as the devices themselves.
// Never let a wall fade on the rival's screen for a hidden device.
export function sightTargets(g,viewer,lab){
  const visible=lab?practiceLane:g.traps.filter(a=>a.owner===viewer.id||a.visibleUntil>g.t);
  return visible.length?[...g.players,...visible]:g.players;
}

function paintTexture(width,height,draw) {
  const c=document.createElement('canvas');c.width=width;c.height=height;
  draw(c.getContext('2d'));
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;
  return map;
}
function bloom(){
  return paintTexture(96,96,c=>{
    const a=c.createRadialGradient(48,48,0,48,48,48);
    for(const [r,opacity] of [[0,1],[.15,.8],[.5,.29],[.75,.08],[1,0]])a.addColorStop(r,'rgba(255,255,255,'+opacity+')');
    c.fillStyle=a;c.fillRect(0,0,96,96);
  });
}
function textMap(message,ink,badge=true) {
  const w=Math.max(72,24+message.length*21);
  const tex=paintTexture(w,52,c=>{
    if(badge){
      c.fillStyle='#081221ec';c.beginPath();c.roundRect(1,2,w-2,48,8);c.fill();
      c.fillStyle=ink;c.fillRect(4,12,4,27);
    }
    c.textAlign='center';c.textBaseline='middle';
    c.font='italic 900 32px Arial';
    if(!badge){c.lineWidth=7;c.strokeStyle='#160f29';c.strokeText(message,w/2,28);}
    c.fillStyle=ink;c.fillText(message,w/2,28,w-16);
  });
  return tex;
}
function makeScanner(map){
  // Project onto actual walkable surfaces, including both ramp directions.
  const pos=[];
  for(const a of map.tiles){
    if(a.kind==='void'||a.kind==='wall')continue;
    for(const [x,y] of [[-1,-1],[-1,1],[1,1],[-1,-1],[1,1],[1,-1]]){
      pos.push(a.x+x*.5,a.z+.022+(x*a.dx+y*a.dy)*.5,a.y+y*.5);
    }
  }
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  const uniforms={origin:{value:new T.Vector2()},time:{value:0}};
  const mat=new T.ShaderMaterial({
    transparent:true,depthWrite:false,uniforms,blending:T.AdditiveBlending,
    vertexShader:`varying vec2 point;
      void main(){point=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 point;
      uniform vec2 origin;uniform float time;
      void main(){
        float d=length(point-origin);
        if(d>3.) discard;
        vec2 f=abs(fract(point+.5)-.5);
        float grid=smoothstep(.458,.493,max(f.x,f.y));
        float band=fract(d/3.-time*1.55);
        float a=.085+.38*grid+.42*pow(band,6.)+.48*smoothstep(2.93,2.98,d);
        gl_FragColor=vec4(.08,.83,1.,a);
      }`
  });
  return new T.Mesh(geo,mat);
}

function freeResources(root){
  const geometries=new Set(),mats=new Set(),textures=new Set();
  root.traverse(o=>{
    if(o.isInstancedMesh)o.dispose();
    if(o.geometry&&!o.isSprite)geometries.add(o.geometry);
    if(o.material){mats.add(o.material);if(o.material.map)textures.add(o.material.map);}
  });
  for(const resource of [...geometries,...mats,...textures])resource.dispose();
  root.clear();
}

// Small frame-local object pool. A recycled object is visible only after it
// is requested for the current camera, including every trap and its marker.
class Pool {
  constructor(scene){
    this.scene=scene;this.groups=new Map();this.glow=bloom();this.shapes={
      circle:new T.CircleGeometry(1,36).rotateX(-pi/2),
      ring:new T.RingGeometry(.924,1,56).rotateX(-pi/2),
      thin:new T.RingGeometry(.973,1,56).rotateX(-pi/2),
      swipe:new T.RingGeometry(.81,1,32,1,0,pi*.76).rotateX(-pi/2),
      bubble:new T.IcosahedronGeometry(1,1),
      orb:new T.OctahedronGeometry(1,0),
      box:new T.BoxGeometry(),
      plane:new T.PlaneGeometry(2,2).rotateX(-pi/2),
      pointer:new T.ConeGeometry(.131,.217,4).rotateX(pi/2)
    };
    this.textures=new Map();
    this.history=new WeakMap();
    // Batch sparks, path markers and bolts in a single draw per viewport.
    this.rays=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,toneMapped:false
    }),768);
    this.rays.count=0;this.rays.frustumCulled=false;
    this.rays.renderOrder=4;
    this.rays.instanceMatrix.setUsage(T.DynamicDrawUsage);
    scene.add(this.rays);
  }
  beam(color,power,width,x,z,y,tx,tz,ty){
    const mesh=this.rays,o=particleTransform;
    if(mesh.count>=mesh.instanceMatrix.count||power<=0)return;
    line.set(tx-x,tz-z,ty-y);
    if(line.lengthSq()<1e-8)return;
    o.position.set((x+tx)/2,(z+tz)/2,(y+ty)/2);
    o.scale.set(width,line.length(),width);
    o.quaternion.setFromUnitVectors(up,line.normalize());
    o.updateMatrix();mesh.setMatrixAt(mesh.count,o.matrix);
    mesh.setColorAt(mesh.count++,hue.set(color).multiplyScalar(power*power));
  }
  flush(){
    this.rays.visible=this.rays.count>0;
    if(this.rays.visible){
      this.rays.instanceMatrix.needsUpdate=true;
      this.rays.instanceColor.needsUpdate=true;
    }
  }
  begin(){
    this.rays.count=0;
    for(const group of this.groups.values()){
      for(let i=0;i<group.count;i++)group.parts[i].visible=false;
      group.count=0;
    }
  }
  use(key,factory){
    let group=this.groups.get(key);
    if(!group){group={count:0,parts:[]};this.groups.set(key,group);}
    if(group.parts.length===group.count){const o=factory();this.scene.add(o);group.parts.push(o);}
    const obj=group.parts[group.count++];obj.visible=true;return obj;
  }
  shape(kind,color,alpha,x,h,y,r,ry=r,rz=r){
    const o=this.use(kind,()=>new T.Mesh(this.shapes[kind],new T.MeshBasicMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,map:kind==='plane'?this.glow:null
    })));
    o.material.color.set(color);o.material.opacity=alpha;
    o.position.set(x,h,y);o.scale.set(r,ry,rz);o.rotation.set(0,0,0);
    o.renderOrder=kind==='plane'?1:kind==='circle'?2:3;
    return o;
  }
  flare(color,alpha,x,h,y,size){
    const o=this.use('flare',()=>new T.Sprite(new T.SpriteMaterial({map:this.glow,blending:T.AdditiveBlending,depthWrite:false})));
    o.renderOrder=4;o.material.color.set(color);o.material.opacity=alpha;
    o.position.set(x,h,y);o.scale.setScalar(size);
  }
  label(text,color,x,h,y,size,badge=true,opacity=1){
    const key=text+'-'+color+badge;
    if(!this.textures.has(key))this.textures.set(key,textMap(text,'#'+new T.Color(color).getHexString(),badge));
    const tex=this.textures.get(key),o=this.use('label',()=>new T.Sprite(new T.SpriteMaterial({depthWrite:false,depthTest:false})));
    o.renderOrder=10;o.material.map=tex;o.material.opacity=opacity;
    o.position.set(x,h,y);o.scale.set(size*tex.image.width/tex.image.height,size,1);
  }
  dispose(){
    for(const t of this.textures.values())t.dispose();
    this.glow.dispose();
    for(const geo of Object.values(this.shapes))geo.dispose();
    this.groups.clear();
  }
}

const smooth=(start,end,t)=>T.MathUtils.smoothstep(t,start,end);
const seed=i=>T.MathUtils.euclideanModulo(Math.sin(i*114.231+31.63)*9921.7,1);

// Choose a clear footprint on this deck for the articulated fall. Prefer the
// pilot's real facing. A narrow walkway can force a roll to the opposite side.
function fallPlan(map,p){
  const start=facing(p),base=terrain(map,p);
  const turns=[0,.32,-.32,.7,-.7,1.14,-1.14,pi/2,-pi/2,pi];
  const candidates=[[0,0]];
  for(const d of [.27,.52,.83])for(let i=0;i<8;i++)candidates.push([d*Math.sin(i*pi/4),d*Math.cos(i*pi/4)]);
  let plan;
  for(const [sx,sy] of candidates){
    const x=p.x+sx,y=p.y+sy,cell=map.at(x,y);
    const shift=Math.hypot(sx,sy);
    if(plan&&plan.cost<=shift*2)break;
    if(!cell||cell.kind==='wall'||cell.kind==='void'||Math.abs(map.height(x,y)-base)>.39)continue;
    if(shift>.01&&!map.canMove(p.x,p.y,x,y,.15))continue;
    const z=map.height(x,y);
    for(const rot of turns)for(const side of [1,-1]){
      const angle=start+rot,dx=Math.sin(angle),dy=Math.cos(angle);
      let cost=shift*2+Math.abs(rot)*.56+(side<0?.035:0);
      if(plan&&cost>=plan.cost)continue;
      const local=(u,v)=>[x+dy*u*side+dx*v,y-dx*u*side+dy*v];
      for(const u of [-.44,-.15,.11,.42,.78,1.06]){
        for(const v of [-.55,-.2,.12,.54]){
          if(u>1&&Math.abs(v)>.32)continue;
          const [a,b]=local(u,v),t=map.at(a,b);
          if(!t||t.kind==='void'||t.kind==='wall')cost+=u>.5?11:6;
          else cost+=Math.abs(map.height(a,b)-z-(a-x)*cell.dx-(b-y)*cell.dy)*4;
        }
      }
      if(!plan||cost<plan.cost)plan={cost,x,y,z,angle,rot,side,dx,dy,local};
    }
  }
  // Respect raised platforms, which stay solid even when walls are cut away.
  // Try several sweeps and tilt up in a recess instead of clipping the pilot.
  let best=Infinity;
  for(const elevation of [30,44,59,73])for(const offset of [0,.67,-.67,1.26,-1.26,2.2,-2.2,pi]){
    let score=elevation*.032+Math.abs(offset)*.57;
    if(score>=best)continue;
    for(const a of [-.35,0,.35]){
      const heading=plan.angle+offset+a;
      for(const u of [-.43,.17,.75]){
        const [x,y]=plan.local(u,0);
        const z=map.height(x,y)+.18;
        for(let s=.25;s<2.4;s+=.25){
          const tx=x+Math.sin(heading)*s,ty=y+Math.cos(heading)*s,tile=map.at(tx,ty);
          if(!tile||tile.kind==='void')continue;
          const height=z+Math.tan(elevation*pi/180)*s;
          if(height<map.height(tx,ty))score+=5;
          else if(tile.kind==='wall'&&height<tile.z+1.34)score+=.08;
        }
      }
    }
    if(score<best){best=score;plan.elevation=elevation;plan.orbit=plan.angle+offset;}
  }
  return plan;
}

// Pre-integrated at 120 Hz so bounces and spark trails are identical during
// a replay or when a slow frame skips over either contact with the deck.
function fragments(map,plan,id){
  const trails=[];
  let serial=id*437;
  const rand=()=>seed(++serial);
  for(const [start,count,origin,upward,energy] of [
    [0,22,0,.87,3.55],[.74,11,.04,.12,1.94],[1.63,21,.49,.12,2.44],[1.76,9,.78,.09,1.77],[2.14,6,.38,.17,1.38]
  ]){
    for(let i=0;i<count;i++){
      const metal=i%5===0;
      const [x0,y0]=plan.local(origin,(rand()-.5)*.35);
      const angle=rand()*tau,speed=energy*(.35+rand()*.65);
      let x=x0,y=y0,z=map.height(x,y)+upward,dx=Math.sin(angle)*speed,dy=Math.cos(angle)*speed,dz=(.23+rand()*.78)*energy;
      const points=[],span=metal?1.48:.33+rand()*.57;
      for(let j=0;j<=span*120;j++){
        points.push([x,z,y]);
        const tx=x+dx/120,ty=y+dy/120,cell=map.at(tx,ty);
        const ground=!cell||cell.kind==='void'?-1.59:map.height(tx,ty);
        if((cell?.kind==='wall'&&z<cell.z+1.35)||ground>z+.09){
          dx*=-.42;dy*=-.42;
        }else{x=tx;y=ty;}
        const floor=map.at(x,y);
        const limit=(!floor||floor.kind==='void'?-1.59:map.height(x,y))+.012;
        z+=dz/120;dz-=9.8/120;
        if(z<=limit){
          z=limit;dz=Math.abs(dz)*.35;dx*=.65;dy*=.65;
          if(dz<.19){dz=0;dx=0;dy=0;}
        }
      }
      trails.push({start:start+rand()*.065,metal,points,tint:rand(),size:.008+rand()*.013});
    }
  }
  return trails;
}

const particleTransform=new T.Object3D(), hue=new T.Color(), line=new T.Vector3();
function sparks(scene){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),new T.MeshBasicMaterial({toneMapped:false}),150);
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);mesh.count=0;
  mesh.frustumCulled=false;scene.add(mesh);
  function streak(x,z,y,dx,dz,dy,r,color,power){
    const o=particleTransform;
    line.set(dx,dz,dy);
    const length=Math.max(r*2,line.length());
    o.position.set(x-dx*.5,z-dz*.5,y-dy*.5);
    o.scale.set(r,length,r);
    if(line.lengthSq()>1e-7)o.quaternion.setFromUnitVectors(up,line.normalize());
    else o.rotation.set(.3,x*9,.38);
    o.updateMatrix();
    mesh.setMatrixAt(mesh.count,o.matrix);
    mesh.setColorAt(mesh.count++,hue.set(color).multiplyScalar(power));
  }
  return {mesh,draw(plan,time){
    mesh.count=0;
    for(const a of plan.trails){
      const k=Math.floor((time-a.start)*120);
      if(k<0||k>=a.points.length)continue;
      const [x,z,y]=a.points[k], [px,pz,py]=a.points[Math.max(0,k-4)];
      const fade=1-k/a.points.length;
      if(a.metal){
        const r=a.size*2.2*Math.min(1,fade*4);
        streak(x,z,y,Math.sin(k*.154)*r,.38*r,Math.cos(k*.154)*r,r,0x617787,.82);
      }else streak(x,z,y,x-px,z-pz,y-py,a.size*Math.min(1,fade*4),a.tint>.35?0xffac44:0xffedad,fade*1.9);
    }
    for(const [start,u,v] of [[.14,.04,.23],[.87,.17,-.13],[1.72,.35,.12],[2.09,.42,-.04],[2.44,.58,.09]]){
      const k=time-start;
      if(k<0||k>.19)continue;
      const [x,y]=plan.local(u,v),z=plan.z+(start<.5?.84:start<1?.58:.29);
      let prev=[x,z,y];
      for(let n=1;n<=9;n++){
        const r=n+Math.floor(time*26)*13,phase=n/9;
        const next=[x+phase*.31+(seed(r)-.5)*.13,z-phase*.21+(seed(r+7)-.5)*.13,y+phase*.18+(seed(r+19)-.5)*.11];
        streak(...next,next[0]-prev[0],next[1]-prev[1],next[2]-prev[2],.009,0xb8fcff,1.4*(1-k/.19));prev=next;
      }
    }
    mesh.visible=mesh.count>0;
    if(mesh.visible){
      mesh.instanceMatrix.needsUpdate=true;
      mesh.instanceColor.needsUpdate=true;
    }
  }};
}
function vignette(){
  const mesh=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    transparent:true,depthWrite:false,depthTest:false,uniforms:{amount:{value:0}},
    vertexShader:`varying vec2 p;void main(){p=position.xy;gl_Position=vec4(p,0.,1.);}`,
    fragmentShader:`varying vec2 p;uniform float amount;
    void main(){gl_FragColor=vec4(.012,.02,.06,amount*smoothstep(.34,1.54,length(p)));}`
  }));
  mesh.frustumCulled=false;mesh.renderOrder=90;return mesh;
}

function bolt(pool,x,z,y,tx,tz,ty,t,power,color=cyan){
  let px=x,py=y,pz=z;
  for(let i=1;i<=7;i++){
    const k=i/7,index=Math.floor(t*27)*21+i*3,jitter=i===7?0:.21;
    const nx=x+(tx-x)*k+jitter*(seed(index)-.5);
    const ny=y+(ty-y)*k+jitter*(seed(index+1)-.5);
    const nz=z+(tz-z)*k+jitter*(seed(index+2)-.5);
    pool.beam(i%3?color:white,power,.036,px,pz,py,nx,nz,ny);
    px=nx;py=ny;pz=nz;
  }
}

// Expose impulse direction only after the owner/reveal test. Planted charges
// are compact, while the pending marker extends past the crouching pilot.
function explosiveDirection(pool,a,z,pending=false){
  const bomb=a.type==='B',d=pending?.72:.454;
  const x=a.x+d*a.dx,y=a.y+d*a.dy;
  pool.shape('pointer',0x241d27,1,x,z+.155,y,1.31,.72,1.48).rotation.y=facing(a);
  pool.shape('pointer',bomb?boostEdge:ember,1,x,z+.196,y,.92,.56,1.06).rotation.y=facing(a);
  if(bomb){
    pool.shape('box',boostTint,.98,x-.112*a.dx,z+.176,y-.112*a.dy,.24,.043,.056).rotation.y=facing(a);
  }
}
function landingMark(pool,x,y,z,t,blocked=false,boosted=false){
  const c=blocked?0xff5353:boosted?boostTint:ember;
  pool.shape('ring',c,.96,x,z+.084,y,.39);
  for(const d of [0,pi]){
    pool.shape('swipe',c,.93,x,z+.105,y,.53).rotation.y=t*4.6+d;
  }
  pool.flare(c,.38+.11*Math.cos(t*15),x,z+.18,y,1.52);
}
function deviceEffect(pool,e,map){
  const {x,y,z,u,type}=e,fade=1-u;
  if(type==='blastBoost'){
    // The short discharge identifies the charge that actually redirected
    // the pilot, even when several simultaneous bursts share a blast radius.
    const {bx,by,dx,dy}=e,h=map.height(bx,by);
    if(u<.52)bolt(pool,bx,h+.24,by,x,z+.35,y,u,1-u,boostTint);
    pool.flare(boostTint,.91*fade,x,z+.35,y,1.76);
    const r=.18+.55*(1-fade**2);
    const ring=pool.shape('ring',boostEdge,fade,x+dx*u*.91,z+.35,y+dy*u*.91,r);
    ring.rotation.set(Math.PI*.41,e.angle,0,'YXZ');
    pool.shape('thin',boostTint,.98*fade,bx,h+.13,by,.45+u*.93);
    for(let i=-2;i<=2;i++){
      const a=e.angle+i*.32,ux=Math.sin(a),uy=Math.cos(a);
      const dist=.19+u*1.28,height=z+.3+Math.sin(i*2)*u*.38;
      pool.beam(i===0?white:boostTint,fade,.034,x+ux*dist,height,y+uy*dist,
        x+ux*(dist+.29*fade),height,y+uy*(dist+.29*fade));
    }
  }else if(type==='blastLaunch'){
    const {dx,dy}=e;
    // A forward-leaning pressure wave follows the direction of the impulse.
    const rise=e.age/.33;
    if(rise<1){
      for(let i=0;i<2;i++){
        const phase=rise-i*.16;
        if(phase<0)continue;
        const ring=pool.shape('ring',i?ember:heat,1-phase,
          x+dx*phase*.83,z+.14+phase*1.4,y+dy*phase*.83,.81-.43*phase);
        ring.rotation.set(.46,e.angle,0,'YXZ');
      }
    }
  }else if(type==='land'&&e.blast){
    const radius=.3+1.02*(1-fade**3);
    pool.shape('ring',e.boosts?boostTint:heat,.83*fade,x,z+.088,y,radius);
    pool.shape('thin',ember,fade,x,z+.1,y,radius*1.24);
    pool.flare(e.boosts?boostTint:heat,.84*fade,x,z+.24,y,2.34);
    for(let i=0;i<14;i++){
      const a=i*2.4,dx=Math.sin(a),dy=Math.cos(a),r=radius*(.47+seed(i)*.61);
      const h=z+.09+u*fade*(.59+seed(i+11)*1.12);
      pool.beam(i%3?ember:heat,fade,.031,x+dx*r,h,y+dy*r,
        x+dx*(r-.19*fade),h-.079*fade,y+dy*(r-.19*fade));
    }
  }else if(type==='coil'){
    const r=(e.radius||2)*(1-fade**6);
    pool.shape('thin',cyan,fade,x,z+.14,y,r);
    pool.flare(cyan,fade,x,z+.41,y,2.32);
    for(let i=0;i<8;i++){
      const a=i*pi/4;
      bolt(pool,x,z+.57,y,x+Math.sin(a)*r,z+.11,y+Math.cos(a)*r,u+i,fade);
    }
  }else if(type==='vortex'){
    const r=e.radius||2.35;
    pool.shape('circle',0x300652,.48*fade,x,z+.056,y,r*fade);
    pool.flare(0xe658ff,.88*fade,x,z+.32,y,2.49);
    for(let i=0;i<5;i++){
      const radius=(.2+.8*fade)*r*(1-i*.16);
      const swirl=pool.shape('swipe',i%2?0xb273ff:0xff99ec,fade,x,z+.11+i*.115,y,radius);
      swirl.rotation.y=-9*u+i*1.39;
    }
  }else if(type==='spring'){
    const h=map.height(e.tx,e.ty);
    pool.shape('thin',0x6affbc,Math.min(1,fade*5),e.tx,h+.081,e.ty,.33+fade*.19);
    for(let i=0;i<3;i++){
      const k=u*1.74-i*.18;
      if(k<0||k>1)continue;
      pool.shape('ring',0x6affbc,1-k,x,z+.11+k*1.22,y,.46-.16*k);
    }
  }else{
    const wall=type==='wallHit',c=wall?0xffbe55:0xeef9ff;
    pool.shape('thin',c,.78*fade,x,z+.061,y,.37+u*.57);
    for(let i=0;i<9;i++){
      const a=i*2.4,d=(.28+seed(i)*.55)*(1-fade**3),dx=Math.cos(a),dy=Math.sin(a);
      const h=z+.05+(wall?.43:0)+(wall?2.6:1.3)*u*fade*seed(i+7);
      pool.beam(c,fade,.026,x+d*dx,h,y+d*dy,x+(d-.154)*dx,h+.035,y+(d-.154)*dy);
    }
    if(wall)pool.flare(c,fade,x,z+.41,y,1.62);
  }
}

export class View {
  constructor(canvas){
    this.canvas=canvas;
    this.gl=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
    this.gl.autoClear=false;
    this.gl.shadowMap.enabled=true;
    this.gl.shadowMap.type=T.PCFShadowMap;
    this.gl.shadowMap.autoUpdate=false;
    this.camera=this.battleCamera=new T.PerspectiveCamera(23,1,.1,140);
    this.trialCamera=new T.PerspectiveCamera(14.5,1,.1,140);
    this.world=new T.Scene();
    this.width=0;this.height=0;
  }
  reset(g){
    const scene=this.world;
    this.tracks=[null,null];this.motion=[[],[]];this.landings=[];this.fx=[];this.routes=new WeakMap();this.prev=g.t;this.plans=[];
    const ids=g.players.map(p=>p.fighter).join('-');
    const reuse=this.game?.map===g.map&&ids===this.ids;
    this.game=g;this.ids=ids;
    if(reuse)return;
    this.sun?.shadow.dispose();
    this.pool?.dispose();freeResources(scene);
    this.pool=new Pool(scene);
    scene.background=new T.Color(0x0d2039);
    const ambient=this.ambient=new T.HemisphereLight(0xebf3ff,0x7885b2,1.45);
    const sun=this.sun=new T.DirectionalLight(0xfff4e0,2.4);
    const edge=this.edge=new T.DirectionalLight(0x9cdeff,1.21);edge.position.set(4,2,6);
    const flash=this.flash=new T.PointLight(0xffbf52,0,3.9,1.6);
    sun.castShadow=true;
    sun.shadow.mapSize.set(1024,1024);
    sun.shadow.bias=-.00017;
    sun.shadow.normalBias=.012;
    sun.shadow.radius=1.7;
    scene.add(sun,sun.target,edge,ambient,flash);
    this.decorate=scenery(scene,g.map);
    this.scanner=makeScanner(g.map);scene.add(this.scanner);
    this.sparks=sparks(scene);this.tint=vignette();scene.add(this.tint);
    this.bodies=g.players.map(p=>{
      const model=makePilot(p.fighter,p.id);
      model.traverse(o=>{if(o.isMesh&&!o.material.isMeshBasicMaterial)o.castShadow=true;});
      scene.add(model);return model;
    });
  }
  lighting(g,plan,time){
    const {ambient,sun,edge,flash,gl}=this;
    const dim=plan?smooth(.15,2.75,time):0;
    ambient.intensity=1.56-dim*.66;sun.intensity=2.15-dim*.94;edge.intensity=1.04+dim*.51;
    const x=plan?.x??(g.map.w-1)*.5,y=plan?.y??(g.map.h-1)*.5;
    const span=plan?2.8:Math.max(g.map.w,g.map.h)*.735;
    const cam=sun.shadow.camera;
    if(cam.right!==span){
      Object.assign(cam,{left:-span,right:span,top:span,bottom:-span,near:.1,far:78});
      cam.updateProjectionMatrix();
    }
    sun.target.position.set(x,0,y);
    sun.position.set(x-13,28,y-9);
    gl.shadowMap.needsUpdate=true;
    flash.intensity=0;
    for(const e of this.fx){
      const strength={explosion:8,blastBoost:5.2,land:e.blast?3.8:0,unit:4,hit:1.5,shoot:e.weapon===7?3:1.3,impact:e.radius?5:1.2,coil:3.4,vortex:2.1}[e.type];
      if(!strength)continue;
      const power=strength*(e.type==='shoot'?Math.max(0,1-e.age*6):1-e.u)**4;
      if(power<=flash.intensity)continue;
      flash.color.set(e.type==='blastBoost'?boostTint:e.type==='coil'?cyan:e.type==='vortex'?0xbc52ff:
        ['shoot','impact','unit'].includes(e.type)?tint(e):0xffa443);
      flash.intensity=power;flash.position.set(e.x,e.altitude??e.z+1.07,e.y);
    }
    if(plan){
      const arc=Math.max(0,...[.13,.86,1.72,2.12,2.45].map(t=>1-Math.abs(time-t)*9));
      if(flash.intensity<arc*1.07){
        flash.color.set(0x68deff);
        flash.intensity=arc*1.07;
        flash.position.set(plan.x+.1,plan.z+.82,plan.y);
      }
    }
  }
  cinema(g,p,settings,w,h,time,index,dt){
    const plan=this.plans[p.id],cam=this.camera,m=g.map;
    const t=clamp(time/settings.ending.duration,0,1);
    const lower=smooth(.28,1.86,time),drop=smooth(1.05,1.8,time);
    const yaw=plan.orbit+plan.side*(settings.shake===false?0:-.34+.69*smooth(0,1,t));
    const angle=(plan.elevation+lower*13)*pi/180;
    const focusX=p.x+(plan.x-p.x)*lower+plan.dy*plan.side*.15*drop;
    const focusY=p.y+(plan.y-p.y)*lower-plan.dx*plan.side*.15*drop;
    const lift=(p.air||0)*(1-smooth(0,.48,time));
    const focusH=lift+terrain(m,p)*(1-lower)+plan.z*lower+.69-.43*lower;
    const hit=settings.shake===false?0:Math.max(...[0,.74,1.63,1.76].map(at=>time<at?0:Math.exp(-(time-at)*21)));
    const offX=hit*.025*Math.sin(time*123),offY=hit*.021*Math.cos(time*84);
    const ratio=w/h;
    const height=Math.max(1,1.97/ratio)*(2.37-.45*smooth(0,.63,t)+.16*smooth(.7,1,t));
    const distance=height*.5/Math.tan(cam.fov*pi/360);
    cam.aspect=ratio;
    cam.position.set(focusX+Math.sin(yaw)*distance*Math.cos(angle),focusH+distance*Math.sin(angle),focusY+Math.cos(yaw)*distance*Math.cos(angle));
    cam.lookAt(focusX+offX,focusH+offY,focusY);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    this.decorate(g.t+time,[p,plan],true,cam,index,dt,true);
    this.lighting(g,plan,time);
    this.scanner.visible=false;
    this.tint.visible=true;this.tint.material.uniforms.amount.value=.53+.24*smooth(2.3,3.6,time);
    const pool=this.pool;
    for(const actor of g.players){
      const body=this.bodies[actor.id];
      if(actor.id!==p.id){
        // Keep a distant survivor in the environment. Never let them block
        // the defeated pilot after a point-blank hit or a simultaneous KO.
        const range=Math.hypot(actor.x-p.x,actor.y-p.y);
        const direction=(actor.x-p.x)*Math.sin(yaw)+(actor.y-p.y)*Math.cos(yaw);
        const lateral=(actor.x-p.x)*Math.cos(yaw)-(actor.y-p.y)*Math.sin(yaw);
        body.visible=range>1.65&&!this.plans[actor.id]&&!(direction>0&&Math.abs(lateral)<1.3);
        continue;
      }
      const roll=smooth(.05,.79,time),x=p.x+(plan.x-p.x)*roll,y=p.y+(plan.y-p.y)*roll;
      const tile=m.at(x,y),z=m.height(x,y),orientation=facing(p)+plan.rot*roll;
      const slope=new T.Quaternion().setFromUnitVectors(up,new T.Vector3(-tile.dx,1,-tile.dy).normalize());
      body.visible=true;
      body.userData.pose({...p,dx:Math.sin(orientation),dy:Math.cos(orientation),state:'defeat',fall:time,fallSide:plan.side},g.t+time);
      body.quaternion.premultiply(slope);
      body.position.set(x,z+.003+lift,y);
      const shade=pool.shape('plane',0x030512,.87,x,z+.012,y,.49+.46*drop,.7,.52+.15*drop);
      shade.rotation.y=orientation;
      shade.quaternion.premultiply(slope);
    }
    this.effects(g,p,true);
    this.sparks.draw(plan,time);
    // Fine dust from the shoulder strike slowly disperses above the deck.
    for(let i=0;i<13;i++){
      const age=time-(i%2?.28:1.62)-seed(i+14)*.58;
      if(age<=0||age>1.73)continue;
      const u=age/1.73;
      const [x,y]=plan.local(.26+seed(i*7)*.31+u*.24,(seed(i*5)-.5)*(.19+u*.41));
      const plume=pool.use('smoke',()=>new T.Sprite(new T.SpriteMaterial({map:pool.glow,depthWrite:false,color:0x637896})));
      const surface=m.at(x,y);
      const base=surface&&surface.kind!=='wall'&&surface.kind!=='void'?m.height(x,y):plan.z;
      plume.position.set(x,base+.2+(i%2?.5:0)+u*(.65+seed(i)*.7),y);
      plume.scale.setScalar(.21+u*.68);
      plume.material.opacity=Math.sin(pi*u)*.43;
    }
  }
  pickTile(clientX,clientY){
    if(!this.game)return null;
    return pickTile(this.camera,this.canvas.getBoundingClientRect(),this.game.map,clientX,clientY);
  }
  tilePoint(x,y){
    return tilePoint(this.camera,this.canvas.getBoundingClientRect(),x,y);
  }
  frameCamera(g,p,index,settings,w,h,dt){
    const m=g.map;
    if(settings.trial){
      const scale=frameTrial(this.camera,m,w,h);
      this.fontScale=clamp(scale*17,.34,.84);
      const project=a=>tilePoint(this.camera,{left:0,top:0,width:w,height:h},a.x,a.y,.64+(a.air||0));
      return {me:project(p),enemy:project(g.players[1-index])};
    }
    const distortion=settings.shake!==false?this.fx.reduce((v,e)=>{
      if(e.type==='hit'&&e.owner===p.id)return Math.max(v,.085*(1-e.u)**4);
      if(e.type!=='explosion')return v;
      return Math.max(v,.145*(1-e.u)**3*clamp(1-Math.hypot(p.x-e.x,p.y-e.y)/6,0,1));
    },0):0;
    const cam=this.camera, ratio=w/h;
    const cameraScale=[1,.79,1.27][settings.zoom]||1;
    const width=settings.lab?Math.max(11.7,ratio*7.5)*cameraScale:Math.max(8.8,Math.min(13.65,ratio*10.1),ratio*5.95)*cameraScale*1.18;
    const height=width/ratio;
    // Follow long throws outside the seven-cell practice lane.
    const edge=Math.max(0,width*.39);
    const tx=settings.lab?clamp(9,g.players[1].x-edge,g.players[1].x+edge):p.x+clamp(((m.w-1)/2-p.x)*.42,-width*.195,width*.195);
    const ty=settings.lab?9:p.y+clamp(((m.h-1)/2-p.y)*.18,-height*.14,height*.14);
    const elevation=terrain(m,p)+.55+(p.air||0)*.32;
    const t=this.tracks[index]??={x:tx,y:ty,z:elevation};
    const blend=Math.hypot(t.x-tx,t.y-ty)>3?1:1-Math.exp(-dt*14);
    t.x+=(tx-t.x)*blend;t.y+=(ty-t.y)*blend;t.z+=(elevation-t.z)*blend;
    const x=t.x+Math.sin(g.t*171)*distortion,y=t.y+Math.cos(g.t*124)*distortion;
    const angle=(settings.lab?60:settings.zoom===1?47:settings.zoom===2?61:53)*pi/180;
    cam.aspect=ratio;
    const distance=height*.5/Math.tan(cam.fov*pi/360);
    cam.position.set(x,t.z+distance*Math.sin(angle),y+distance*Math.cos(angle));cam.lookAt(x,t.z,y);
    cam.updateProjectionMatrix();cam.updateMatrixWorld();
    this.fontScale=clamp(height/h*18,.28,.52);
    const project=o=>{
      // Keep an off-screen rival's arrow pointing forward even when a close
      // zoom puts the rival behind the camera on the longest decks.
      screenPoint.set(o.x,terrain(m,o)+(o.air||0)+.64,o.y).applyMatrix4(cam.matrixWorldInverse);
      screenPoint.z=Math.min(-.1,screenPoint.z);
      screenPoint.applyMatrix4(cam.projectionMatrix);
      return {x:(screenPoint.x+1)*w/2,y:(1-screenPoint.y)*h/2};
    };
    return {me:project(p),enemy:project(g.players[1-index])};
  }
  // Record actual contact positions so a corner or a wall impact bends the
  // wake with the pilot. Reset at teleport jumps, cuts and replay boundaries.
  trackMotion(g,p){
    const path=this.motion[p.id],t=g.t,last=path[path.length-1];
    while(path.length&&t-path[0].t>(path[0].blast?.29:.155))path.shift();
    if((!p.air&&!p.blastFlight&&p.state!=='slide'&&p.state!=='air')||last?.t===t)return;
    if(last&&Math.hypot(last.x-p.x,last.y-p.y)>Math.min(1.65,.25+(t-last.t)*16))path.length=0;
    path.push({x:p.x,y:p.y,z:terrain(g.map,p)+(p.air||0)+.27,t,air:p.air>.06,blast:!!p.blastFlight,boosted:p.blastFlight&&p.blastBoosts>0});
  }
  wake(g,p){
    const path=this.motion[p.id];
    for(let i=1;i<path.length;i++){
      const a=path[i-1],b=path[i],dx=b.x-a.x,dy=b.y-a.y;
      const d=Math.hypot(dx,dy);
      if(d<.006)continue;
      const f=1-(g.t-a.t)/(a.blast?.29:.155);
      if(a.blast){
        const c=b.boosted?boostTint:heat;
        this.pool.beam(c,.9*f,.032+.054*f,a.x,a.z,a.y,b.x,b.z,b.y);
        if(i%3===1)this.pool.flare(c,.66*f,a.x,a.z,a.y,.56+.21*f);
      }
      for(const side of [-.17,.17]){
        const ox=side*dy/d,oy=-side*dx/d;
        this.pool.beam(b.boosted?boostEdge:b.blast?ember:b.air?0x7affce:cyan,.72*f,.012+.037*f,
          a.x+ox,a.z,a.y+oy,b.x+ox,b.z,b.y+oy);
      }
    }
  }
  pilot(g,p,viewer){
    const pool=this.pool,m=g.map,t=g.t,{x,y}=p,z=terrain(m,p),team=teams[p.id],me=viewer===p;
    const slope=m.at(x,y), flat=obj=>{
      if(slope?.kind==='ramp'){
        const n=new T.Vector3(-slope.dx,1,-slope.dy).normalize();
        obj.quaternion.setFromUnitVectors(up,n);
      }
      return obj;
    };
    const air=p.air||0,height=z+air;
    flat(pool.shape('plane',0x010517,.96/(1+air),x+.065,z+.023,y+.064,.68+air*.14));
    if(slope?.kind!=='ramp'){
      pool.shape('plane',0x030714,.89/(1+air),x+.31+air*.24,z+.021,y+.19+air*.11,.73,.66,.42).rotation.y=-.6;
    }
    flat(pool.shape('ring',team,.95,x,z+.038,y,.495));
    if(me){
      const d=.65;
      const wedge=pool.shape('pointer',team,1,x+d*p.dx,z+.1+(slope?.dx*p.dx+slope?.dy*p.dy)*d,y+d*p.dy,1);
      wedge.rotation.y=facing(p);
      if(p.state!=='down'){
        const mark=pool.shape('pointer',team,1,x,height+1.83+Math.sin(t*6)*.04,y-.045,.89);
        mark.rotation.x=.88;
      }
    }
    if(p.blastFlight){
      const aim=this.landings[p.id];
      if(aim)landingMark(pool,aim.x,aim.y,terrain(m,aim),t,aim.blocked,p.blastBoosts>0);
      pool.flare(p.blastBoosts?boostTint:heat,.54,x,height+.25,y,1.5);
      for(let i=0;i<5;i++){
        const a=2.4*i,dx=Math.cos(a),dy=Math.sin(a),v=(t*3.8+i*.35)%1;
        const h=height+.58-v*.62,r=.23+v*.26;
        pool.beam(p.blastBoosts?boostEdge:ember,.76*(1-v),.027,x+r*dx,h,y+r*dy,x+r*dx,h+.125,y+r*dy);
      }
    }
    if(air>.06){
      for(let i=0;i<3;i++)pool.beam(p.blastFlight?ember:team,.77,.022,x,z+.07+air*i/3,y,x,z+.07+air*(i+.51)/3,y);
    }
    if(p.state==='stun'){
      pool.flare(cyan,.5,x,height+.8,y,1.53);
      for(let i=0;i<3;i++){
        const a=t*7+i*tau/3;
        const dx=Math.cos(a),dy=Math.sin(a);
        bolt(pool,x+.24*dx,height+.29,y+.24*dy,x+.38*dx,height+1.42,y+.38*dy,t+i,.96);
        pool.shape('orb',white,.93,x+.37*dx,height+1.56,y+.37*dy,.053,.093,.053);
      }
    }else if(p.state==='pull'){
      pool.shape('swipe',0xff8bff,.92,x,height+.58,y,.57).rotation.y=-t*15;
      pool.flare(0xe475ff,.58,x,height+.6,y,1.86);
    }
    if(p.state==='charge'){
      const r=.47+.26*p.charge;
      pool.flare(team,.77,x,z+.65,y,1.9+r);
      pool.shape('thin',white,.87,x,z+.25+(t*2%1),y,r);
      pool.shape('bubble',team,.1+.09*p.charge,x,z+.67,y,r,r*1.35,r);
    }
    if(p.invuln||p.shield){
      const c=p.shield?cyan:white;
      pool.shape('bubble',c,.11,x,height+.72,y,.62,.83,.62);
      pool.shape('ring',c,.65,x,z+.04,y,.625);
      pool.flare(c,.22,x,height+.64,y,1.7);
    }
    if(p.state==='trapped'){
      pool.shape('circle',0x090920,.92,x,z+.051,y,.56);
      for(let i=0;i<3;i++)pool.shape('thin',0xd27bff,.95,x,z+.11+i*.13,y,.51+.06*Math.sin(t*6+i));
    }
    this.wake(g,p);
    if(p.speed||p.state==='slide'&&this.motion[p.id].length<2){
      for(const s of [-1,1]){
        const a=pool.shape('box',p.speed?0xf2a4ff:cyan,.69,x-p.dx*.5+p.dy*s*.22,z+.25,y-p.dy*.5-p.dx*s*.22,.042,.041,1);
        a.rotation.y=facing(p);
      }
    }
    if(p.poison)pool.flare(0xc356f8,.49,x,height+.76,y,1.58);
  }
  // The prediction solver receives only the charges visible to this camera.
  // Cache entries must expire when a charge is placed, revealed or hidden.
  preview(g,a,key,own=true,bombs=[]){
    const pool=this.pool,m=g.map,{x,y,type}=a,z=m.height(x,y);
    const spring=type==='R',mine=type==='M';
    if(!spring&&type!=='F'){
      const radius={T:2,V:2.35,M:1.5,S:1.5,B:2,G:2.5,P:.5}[type];
      if(!radius)return;
      const c=type==='G'||type==='V'?0xe783ff:type==='T'?cyan:type==='B'?boostTint:0xffbb51;
      pool.shape('thin',c,.65,x,z+.072,y,radius);
      if(type==='T')pool.shape('thin',cyan,.43,x,z+.072,y,1.25);
      // Pulse in the propagation direction. A bomb can reach farther than a
      // mine. Only link friendly circuits on the same deck with a clear ray.
      if(own&&'MSBT'.includes(type))for(const other of g.traps){
        if(other===a||other.owner!==a.owner||!'MSBT'.includes(other.type))continue;
        const dx=other.x-x,dy=other.y-y,d=Math.hypot(dx,dy);
        if(!d||d>radius||terrain(m,other)!==z||!m.sight(x,y,other.x,other.y))continue;
        const k=.2+.5*(g.t*2%1);
        pool.beam(c,.65,.026,x,z+.25,y,other.x,z+.25,other.y);
        pool.beam(white,.96,.054,x+k*dx,z+.26,y+k*dy,x+(k+.11)*dx,z+.26,y+(k+.11)*dy);
      }
      if(!mine)return;
    }
    const revision=mine?bombs.map(b=>[b.x,b.y,b.dx,b.dy,b.armed].join(',')).join('|'):'';
    let route=this.routes.get(key);
    if(!route||route.revision!==revision){
      const path=[];
      const target=g.players[1-a.owner];
      const end=mine?blastPreview(m,a,target.fighter,path,bombs):spring?springPreview(m,a,path):forcePreview(m,a);
      if(!spring&&!mine){
        const d=Math.hypot(end.x-x,end.y-y);
        for(let k=.29;k<d;k+=.13){
          const px=x+a.dx*k,py=y+a.dy*k;
          path.push({x:px,y:py,z:m.height(px,py)});
        }
      }
      route={path,end,revision};this.routes.set(key,route);
    }
    const {path,end}=route,c=mine?heat:spring?0x54ffbd:cyan;
    for(let i=0;i<path.length-1;i++){
      if(i%4===3)continue;
      const v=path[i],w=path[i+1],phase=(i/15-g.t*1.59)%1;
      pool.beam(v.boosts?boostTint:c,.69+.26*Math.cos(phase*tau),mine?.055:.04,v.x,v.z+.138,v.y,w.x,w.z+.138,w.y);
      if(mine&&i%4===1){
        pool.beam(v.boosts?boostEdge:ember,.54,.026,v.x,v.z+.14,v.y,w.x,w.z+.14,w.y);
        pool.beam(v.boosts?boostTint:heat,.59,.022,v.x,terrain(m,v)+.075,v.y,w.x,terrain(m,w)+.075,w.y);
      }
    }
    const h=m.height(end.x,end.y)+.098;
    if(mine){
      landingMark(pool,end.x,end.y,h-.098,g.t,end.blocked,end.boosts>0);
      return;
    }
    pool.shape('ring',spring&&end.blocked?0xff7d48:c,.91,end.x,h,end.y,.345);
    pool.shape('pointer',c,1,end.x,h+.038,end.y,1.18).rotation.y=facing(a);
  }
  devices(g,viewer,settings){
    const t=g.t,m=g.map,pool=this.pool;
    if(settings.builder){
      const {cursor,lane}=settings.builder;
      for(let i=0;i<lane.length;i++){
        const x=6+i,z=m.height(x,9),color=i===cursor?0xffffff:lane[i]?teams[0]:cyan;
        pool.shape('thin',color,i===cursor?.95:.38,x,z+.055,9,.475);
        pool.label(String(i+1),color,x,z+.69,8.61,this.fontScale*.9);
      }
    }
    const trial=settings.trial;
    const plan=trial?.editing?trial.preview:null;
    if(plan){
      this.scanner.visible=false;
      // Invalid forecasts deliberately have no live trap entities. Draw a
      // ghost layout without modifying the game or its stock counters.
      const devices=plan.valid?g.traps:plan.placements;
      for(const a of devices){
        if(!m.at(a.x,a.y))continue;
        const model=pool.use('trap'+a.type+'0',()=>makeTrap(a.type,0));
        model.position.set(a.x,.023,a.y);
        model.rotation.y='FRMB'.includes(a.type)?facing(a):0;
        model.scale.setScalar(1);
        model.userData.animate?.(t,true);
        pool.shape('plane',0x030818,.96,a.x,.018,a.y,.76);
      }
      return;
    }
    if(trial?.long&&!trial.done&&g.traps.length){
      // Traps retain deployment order. Telegraph the next relay in world
      // space without refreshing the full trail texture just to pulse it.
      const a=g.traps[0],pulse=t*1.62%1;
      pool.shape('thin',a.type==='B'?boostEdge:0xfff2a8,.88*(1-pulse),a.x,.13,a.y,.48+pulse*.34);
      pool.flare(a.type==='B'?boostTint:0xffcf47,.36*(1-pulse),a.x,.28,a.y,1.52);
    }
    const scan=viewer.state==='scan';
    this.scanner.visible=scan;
    if(scan){
      const {origin,time}=this.scanner.material.uniforms;
      origin.value.set(viewer.x,viewer.y);time.value=t;
    }
    const visible=g.traps.filter(a=>a.owner===viewer.id||a.visibleUntil>t);
    const bombs=[],connected=new Set();
    for(const a of visible)if(a.type==='B'){
      // Preview the circuit the owner is assembling once its fuse is ready.
      const arming=!a.armed&&a.owner===viewer.id;
      const b=arming?{...a,armed:true}:a;
      bombs.push(b);
      if(arming)connected.add(b);
    }
    if(viewer.state==='plant'&&viewer.pending){
      const angle=Math.round(Math.atan2(viewer.dy,viewer.dx)*4/pi)*pi/4;
      const a={...viewer.pending,owner:viewer.id,dx:Math.cos(angle),dy:Math.sin(angle),armed:true};
      if(a.type==='B'){bombs.push(a);connected.add(a);}
      if(a.type==='B'||a.type==='M')explosiveDirection(pool,a,terrain(m,a),true);
      this.preview(g,a,viewer.pending,true,bombs);
    }
    // A fresh charge may extend an existing string. Follow only visible
    // links so even the decision to display a trajectory respects fog of war.
    const close=(a,b,d)=>Math.hypot(a.x-b.x,a.y-b.y)<=d&&terrain(m,a)===terrain(m,b)&&m.sight(a.x,a.y,b.x,b.y);
    for(const a of connected)for(const b of bombs)if(b.armed&&!connected.has(b)&&close(a,b,2))connected.add(b);
    for(const a of visible){
      const own=a.owner===viewer.id;
      const obj=pool.use('trap'+a.type+a.owner,()=>makeTrap(a.type,a.owner));
      const z=terrain(m,a),x=a.x,y=a.y;
      obj.position.set(x,z+.023,y);
      obj.rotation.y='FRMB'.includes(a.type)?facing(a):0;
      obj.userData.animate?.(t,a.armed);
      if(a.type==='M'||a.type==='B')explosiveDirection(pool,a,z);
      const inScan=scan&&Math.hypot(viewer.x-x,viewer.y-y)<=3;
      const linked=a.type==='M'&&[...connected].some(b=>close(a,b,1.5));
      if(!trial&&(own&&(settings.builder||!a.armed||inScan)||a.type==='M'&&(inScan||linked))){
        this.preview(g,a,a,own,bombs);
      }
      obj.scale.setScalar(a.armed?1:.87+.06*Math.sin(t*25));
      const alert=!own||a.boom!=null;
      const color=alert?0xff5661:teams[a.owner];
      pool.shape('plane',0x111221,.91,x,z+.018,y,.63);
      pool.shape('thin',color,alert?.98:.74,x,z+.048,y,.455);
      if(alert||!a.armed)pool.flare(color,.59+.34*Math.sin(t*16),x,z+.22,y,.97);
      if(settings.signs!==false&&!own){
        const text=Math.hypot(viewer.x-x,viewer.y-y)<1.55?trapNames[a.type].toUpperCase():'! '+a.type;
        pool.label(text,0xff9276,x,z+.65,y,this.fontScale);
      }
    }
    for(const s of g.shots)if(!(s.delay>0))projectile(pool,s,t,m);
    for(const a of g.clouds){
      const h=terrain(m,a),opacity=Math.min(a.left*1.7,1);
      pool.shape('thin',0xe58bff,opacity*.85,a.x,h+.072,a.y,2.5);
      pool.shape('circle',0xb143d4,opacity*.28,a.x,h+.067,a.y,2.5);
      for(let i=0;i<9;i++){
        const u=t*.51+i*2.4,r=i*.218,x=a.x+Math.cos(u)*r,y=a.y+Math.sin(u)*r;
        pool.shape('bubble',i%2?0xbf6af8:0x982de2,.147*opacity,x,h+.42+.17*Math.sin(t*2+i),y,.82,.57,.79);
        pool.flare(0xcd65ff,.43*opacity,x,h+.75,y,1.4);
      }
    }
    for(const pad of m.pads){
      const z=terrain(m,pad),u=t*1.43%1;
      pool.shape('thin',0xe895ff,1-u,pad.x,z+.06+u*.53,pad.y,.47-u*.085);
      pool.flare(0xaf52ff,.65,pad.x,z+.14,pad.y,1.49);
    }
    if(t%10>=7||t%10<.25&&t>1)for(const a of m.hazards){
      const z=terrain(m,a),flash=t%10<1;
      pool.shape('box',flash?0xffde77:0xff482e,flash?.82:.36+.27*Math.sin(t*18),a.x,z+.04,a.y,.965,flash?.63:.03,.965);
      pool.flare(0xff4929,flash?1:.62,a.x,z+.33,a.y,1.8);
    }
    if(g.nextItem&&g.nextItem.at-t<3){
      const a=g.nextItem;
      pool.shape('thin',0xa8e1ff,.81,a.x,terrain(m,a)+.04,a.y,.47-.28*(t%1));
    }
    for(const a of g.items){
      const obj=pool.use('item'+a.type,()=>makeItem(a.type));
      const z=terrain(m,a),c=pickupColors[a.type];
      obj.position.set(a.x,z+.19+.065*Math.sin(t*5),a.y);obj.rotation.y=t*1.82;
      pool.shape('ring',c,.86,a.x,z+.038,a.y,.42);
      pool.flare(c,.56,a.x,z+.49,a.y,1.63);
      pool.label(pickupNames[a.type],c,a.x,z+1.09,a.y,this.fontScale);
    }
  }
  effects(g,viewer,cinematic=false){
    const pool=this.pool;
    for(const e of this.fx){
      const {x,y,z,u,owner,type}=e;
      const fade=1-u,team=teams[owner];
      if(type==='explosion'){
        const r=e.radius||1.5;
        pool.shape('thin',0xffdd78,fade,x,z+.115,y,r*(1-fade**4));
        pool.shape('circle',0xff711f,.43*fade,x,z+.071,y,r*(1-fade**3));
        pool.flare(0xff9224,fade*.95,x,z+.52,y,r*2.94);
        if(u<.53){
          const size=(1-u/.53)*r*.71;
          pool.shape('bubble',0xff7627,.76,x,z+.39+u,y,size);
          pool.shape('bubble',0xfff6c1,.95,x,z+.41+u,y,size*.78);
        }
        for(let i=0;i<11;i++){
          const angle=i*2.4,dx=Math.sin(angle),dy=Math.cos(angle);
          const d=r*(1-fade**3)*(.61+i*.05);
          const h=z+.23+u*(1-u)*(i%3+1)*2;
          const debris=pool.shape('orb',i%3?0xffc14b:0xff6e35,fade,x+dx*d,h,y+dy*d,.055,.063,.19);
          debris.rotation.y=angle;debris.rotation.x=u*4-2;
        }
      }else if(type==='hit'){
        const text='−'+Math.round(e.amount);
        if(!cinematic)pool.label(text,owner===viewer.id?0xff8671:white,x+.52,z+1.68+u*.98,y,this.fontScale*1.19,false,Math.min(1,fade*3.4));
        if(u<.31)pool.flare(0xff4c34,1-u/.31,x,z+.8,y,1.74);
        if(!cinematic&&u<.46&&e.amount>=15){
          // Hot metal streaks retain the attack direction for one short beat.
          const angle=e.angle+pi,travel=u*1.9;
          for(let i=-2;i<=2;i++){
            const a=angle+i*.63,arc=.43+.16*Math.cos(2*i+1);
            const dx=Math.sin(a),dy=Math.cos(a),reach=.16+travel*1.11;
            const spark=pool.shape('box',i===0?white:0xffbc51,1-travel,
              x+reach*dx,z+.7+arc*travel-.7*travel*travel,y+reach*dy,.024,.024,.21*(1-travel));
            spark.rotation.order='YXZ';spark.rotation.y=a;spark.rotation.x=travel*1.3-arc;
          }
        }
      }else if(type==='melee'){
        pool.shape('swipe',team,fade,x,z+.61,y,.81+u*.65).rotation.y=e.angle-pi*.88+u*.9;
      }else if(type==='shoot'||type==='unit'){
        muzzle(pool,e,g.map);
      }else if(type==='impact'){
        impact(pool,e);
      }else if(['blastLaunch','blastBoost','land','wallHit','spring','coil','vortex'].includes(type)){
        deviceEffect(pool,e,g.map);
      }else if(type!=='plant'||owner===viewer.id){
        const c=type==='teleport'||type==='pit'?0xcb7bff:type==='plant'?team:cyan;
        pool.shape('ring',c,fade,x,z+.047+u*(type==='teleport'?1.43:.3),y,.28+u*.53);
        pool.flare(c,fade*.7,x,z+.19+u*.59,y,1.5);
      }
    }
  }
  draw(g,events=[],settings={}){
    if(this.game!==g||this.prev>g.t+(settings.ending?.elapsed||0))this.reset(g);
    const {canvas,gl,world}=this;
    const trial=settings.trial,ending=trial?null:settings.ending;
    this.camera=trial?this.trialCamera:this.battleCamera;
    const plan=trial?.editing?trial.preview:null;
    const invalid=plan&&!plan.valid;
    const w=canvas.clientWidth||1,h=canvas.clientHeight||1,count=ending?ending.losers.length:trial||settings.split===false?1:2;
    const elapsed=ending?.elapsed||0;
    if(ending)for(const id of ending.losers){
      if(this.plans[id])continue;
      const plan=this.plans[id]=fallPlan(g.map,g.players[id]);
      plan.trails=fragments(g.map,plan,id);
    }
    const dpr=Math.min(devicePixelRatio,1.65,Math.sqrt(2700000/(w*h)));
    if(this.width!==w||this.height!==h||this.dpr!==dpr){
      this.width=w;this.height=h;this.dpr=dpr;gl.setPixelRatio(dpr);gl.setSize(w,h,false);
    }
    const now=g.t+elapsed,dt=Math.max(0,now-this.prev);this.prev=now;
    for(const e of events){
      if(!fxLife[e.type])continue;
      const actor=g.players[e.owner];
      const height=terrain(g.map,e)+(e.type==='hit'||e.type==='wallHit'?actor?.air||0:0);
      const effect={...e,weapon:e.weapon??actor?.fighter??0,altitude:e.z,z:height,born:g.t,
        angle:facing(e.dx!=null&&e.dy!=null?e:actor??{dx:0,dy:1})};
      if(e.type==='blastLaunch'||e.type==='blastBoost'){
        this.landings[e.target]=null;
        if(e.type==='blastBoost')effect.z+=g.players[e.target].air||0;
      }
      if(e.type==='land'&&e.blast){
        this.fx=this.fx.filter(o=>o.type!=='blastLaunch'||o.target!==e.owner);
      }
      if(e.type==='hit'){
        // Show rapid bursts and nearby chain hits as one legible total.
        const index=this.fx.findIndex(o=>o.type==='hit'&&o.owner===e.owner&&g.t-o.born<.19);
        if(index!==-1)effect.amount+=this.fx.splice(index,1)[0].amount;
      }
      this.fx.push(effect);
    }
    this.fx=this.fx.filter(e=>{
      e.age=now-e.born;
      e.u=e.age/fxLife[e.type];
      return e.u<1;
    });
    for(const p of g.players){
      if(ending&&this.plans[p.id])continue;
      // Retarget after a real impulse, without anticipating an invisible bomb.
      const aim=this.landings[p.id];
      if(!p.blastFlight)this.landings[p.id]=null;
      else if(!aim||aim.boosts!==p.blastBoosts){
        this.landings[p.id]={...boostLanding(g.map,p),boosts:p.blastBoosts};
      }
      if(!ending&&(!trial&&!settings.lab||p.blastFlight||this.motion[p.id].length))this.trackMotion(g,p);
      const body=this.bodies[p.id];
      body.position.set(p.x,terrain(g.map,p)+.006+(p.air||0),p.y);
      body.userData.pose(p,g.t);
      const tile=g.map.at(p.x,p.y);
      if(tile?.kind==='ramp'&&!p.air){
        const slope=new T.Vector3(-tile.dx,1,-tile.dy).normalize();
        body.quaternion.premultiply(new T.Quaternion().setFromUnitVectors(up,slope));
      }
      // Never freeze the runner on the invisible frame of an immunity blink.
      body.visible=!invalid&&(!!trial||!p.invuln||g.t*11%1>.24);
    }
    // Sample the animated barrel tips once. A flash never follows the next
    // movement or a change in aim, and replays use precisely the same anchor.
    for(const e of this.fx)if(e.type==='shoot'&&!e.tips&&!ending){
      e.tips=this.bodies[e.owner]?.userData.muzzles?.map(o=>o.getWorldPosition(new T.Vector3()))||[];
    }
    const points=[];
    gl.setScissorTest(false);gl.clear();gl.setScissorTest(true);
    for(let i=0;i<count;i++){
      const p=g.players[ending?ending.losers[i]:i],size=h/count,bottom=(count-i-1)*size;
      this.pool.begin();
      if(ending){
        this.cinema(g,p,settings,w,size,elapsed,i,dt);
      }else{
        this.sparks.mesh.visible=false;this.tint.visible=false;
        if(!i)this.lighting(g,null,0);
        points.push(this.frameCamera(g,p,i,settings,w,size,dt));
        const transparent=!!trial||settings.lab||settings.transparent!==false;
        if(plan){
          // The editor is paused, so a time-based crossfade would never finish.
          // Include the runner's route to cut away obstacles at a landing.
          const points=plan.path.filter((_,j)=>j%6===0);
          points.push(...plan.placements);
          if(plan.path.length)points.push(plan.path[plan.path.length-1]);
          if(!invalid)points.push(...g.players);
          this.decorate(g.t,points,true,this.camera,i,.16);
        }else{
          this.decorate(g.t,transparent?sightTargets(g,p,!trial&&settings.lab):g.players,transparent,this.camera,i,trial?.long&&trial.done ? .16 : dt);
        }
        if(!invalid)for(const pilot of g.players)this.pilot(g,pilot,p);
        this.devices(g,p,settings);this.effects(g,p);
        if(plan||trial?.long)markTrial(this.pool,this.camera,g,trial,w,size);
      }
      gl.setViewport(0,bottom,w,size);gl.setScissor(0,bottom,w,size);
      this.pool.flush();
      gl.render(world,this.camera);
    }
    gl.setScissorTest(false);
    return points;
  }
  dispose(){
    this.sun?.shadow.dispose();this.pool?.dispose();freeResources(this.world);this.gl.dispose();
  }
}
