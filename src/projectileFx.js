// Tracer histories live in the view. Neither the replay nor the deterministic
// simulation owns render-frame state. Coordinates here use world order X,Z,Y.
const pi=Math.PI,white=0xfff9e9;
const tracers=[0xffcf78,0xff8639,0x42fbff,0xff85fe,0xffbb39,0x75beff,0x80ffb0,0xff6239,0xc582ff];
export const tint=s=>s.unit||s.type==='unit'?0x65faff:
  s.weapon===8&&s.index===1?0xff8fcf:tracers[s.weapon]??tracers[0];
const pulse=(t,hz)=>.5+.5*Math.sin(t*hz);

function trail(pool,s,t,c,width,span){
  let path=pool.history.get(s);
  if(!path)pool.history.set(s,path=[]);
  // A split-screen frame visits a shot twice. Do not double its trail, and
  // don't draw a line through the wall immediately after a disc ricochet.
  if(path.length&&path[0].bounces!==s.bounces)path.length=0;
  if(path[0]?.t!==t){
    path.unshift({x:s.x,y:s.y,z:s.z,t,bounces:s.bounces});
    while(path.length>1&&t-path[path.length-1].t>span)path.pop();
  }
  if(path.length===1){
    const back=Math.min(s.travel??.4,span*s.speed*.55,.8);
    pool.beam(c,1,width,s.x,s.z,s.y,s.x-s.dx*back,s.z-(s.dz||0)*back,s.y-s.dy*back);
    return;
  }
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],f=1-(t-b.t)/span;
    pool.beam(c,f,width*(.16+.84*f),a.x,a.z,a.y,b.x,b.z,b.y);
  }
}

export function projectile(pool,s,t,map){
  const {x,y,z,dx,dy,unit}=s,weapon=s.weapon??0,c=tint(s),slope=s.dz||0;
  const angle=Math.atan2(dx,dy),pitch=-Math.atan(slope);
  function part(shape,color,opacity,back,r,height,length){
    const o=pool.shape(shape,color,opacity,x-dx*back,z-slope*back,y-dy*back,r,height,length);
    o.rotation.set(pitch,angle,0,'YXZ');
    return o;
  }
  const ground=map.at(x,y);
  if((unit||[4,5,7].includes(weapon))&&ground&&ground.kind!=='void'&&ground.kind!=='wall'){
    const h=map.height(x,y);
    // A separate contact shadow makes reading the arrow's vertical arc easier.
    pool.shape('plane',0x070b1a,.72/(1+.24*Math.abs(z-h)),x,h+.018,y,.34,.34,.55).rotation.y=angle;
  }
  if(unit){
    trail(pool,s,t,c,.14,.26);
    pool.flare(c,1,x,z,y,2.05);
    part('bubble',white,1,0,.18,.18,.28);
    for(const d of [-1,1])pool.shape('ring',d<0?c:white,.87,x,z,y,.41).rotation.set(pi*.28,d*t*9,d*.44);
    return;
  }
  const halo=[.62,.38,1.14,.66,.62,1.02,.66,1.44,.84][weapon];
  pool.flare(c,.96,x,z,y,halo);
  switch(weapon){
    case 0: // Brass jacket and hot core
      part('orb',white,1,0,.067,.067,.19);
      part('box',c,.95,.36,.056,.056,.62);
      break;
    case 1: // Five separate pellets share one muzzle flash
      part('orb',white,1,0,.053,.053,.087);
      pool.beam(c,1,.042,x,z,y,x-dx*.32,z-slope*.32,y-dy*.32);
      break;
    case 2: { // Accelerating ion lance and contracting compression ring
      const r=.16+.078*pulse(t,31);
      trail(pool,s,t,c,.071,.076);
      part('orb',white,1,0,.089,.089,.23);
      part('ring',c,1,.25,r,r,r).rotation.x+=pi/2;
      break;
    }
    case 3:
      part('orb',s.index?0xffd4f8:white,1,0,.064,.064,.14);
      part('box',s.index?0xff62ac:c,.91,.29,.061,.055,.51);
      break;
    case 4: { // Broadhead, shaft and swept fletching in the same pitch plane
      const d=.76/Math.hypot(1,slope);
      part('pointer',white,1,0,.9,.54,1.32);
      part('box',c,1,d*.5,.045,.045,.76);
      for(const side of [-1,1])pool.beam(c,1,.052,x-dx*d*.68,z-slope*d*.68,y-dy*d*.68,
        x-dx*d+side*dy*.12,z-slope*d,y-dy*d-side*dx*.12);
      break;
    }
    case 5:
      trail(pool,s,t,c,.066,.092);
      pool.shape('circle',0x112b50,.98,x,z,y,.215);
      pool.shape('ring',c,1,x,z+.01,y,.248);
      pool.shape('orb',white,1,x,z+.044,y,.08,.046,.08);
      for(const a of [0,pi])pool.shape('swipe',white,.96,x,z+.022,y,.266).rotation.y=t*28+a;
      break;
    case 6:
      part('orb',white,1,0,.074,.074,.124);
      for(const d of [-1,1])pool.beam(c,1,.042,x,z,y,x-dx*.4+dy*d*.083,z-slope*.4,y-dy*.4-dx*d*.083);
      break;
    case 7:
      trail(pool,s,t,0xff7837,.117,.107);
      part('bubble',0x642e29,1,0,.155,.155,.239);
      part('ring',0xffdd66,1,.043,.169,.169,.169).rotation.x+=pi/2;
      part('orb',0xffcb70,1,.32,.105,.105,.25);
      for(let i=1;i<4;i++)pool.flare(c,.77-i*.15,x-dx*i*.25,z-slope*i*.25,y-dy*i*.25,.67);
      break;
    case 8: {
      const r=.101+.051*pulse(t,38);
      trail(pool,s,t,c,.077,.162);
      part('bubble',c,.7,0,r,r,r);
      part('orb',white,1,0,.075,.075,.09);
      pool.shape('thin',c,.97,x,z,y,r*1.6);
      break;
    }
  }
}

function casing(pool,e,map,side,time){
  // Initial kick, free fall under gravity, then one short bounce.
  if(time<0||time>.75)return;
  const dx=Math.sin(e.angle),dy=Math.cos(e.angle),x=e.x+.38*dx-side*dy*(.25+time*1.36),
    y=e.y+.38*dy+side*dx*(.25+time*1.36),tile=map.at(x,y);
  if(!tile||tile.kind==='wall'||tile.kind==='void')return;
  const floor=map.height(x,y)+.038;
  const z=Math.max(floor,e.z+.81+1.58*time-4.9*time*time,floor+1.12*(time-.59)-6.8*(time-.59)**2);
  const r=e.weapon===1?.052:.038;
  pool.shape('box',e.weapon===1?0xe56837:0xffc96e,Math.min(1,(.75-time)*8),x,z,y,r,r,r*2.44)
    .rotation.set(time*16,time*11,side*.57);
}

export function muzzle(pool,e,map){
  const w=e.weapon,unit=e.type==='unit'||e.unit,dx=Math.sin(e.angle),dy=Math.cos(e.angle);
  const c=tint(e),size=unit?1.93:[.91,1.46,1.13,.77,.58,.98,.8,1.76,1.08][w];
  const life=unit?.26:w===6?.072:w===7?.2:.13;
  for(let i=0;i<(!unit&&w===6?3:1);i++){
    const t=e.age-i*4/60;
    for(const side of (!unit&&w===3?[1,-1]:[1])){
      if(!unit&&[0,1,3,6].includes(w))casing(pool,e,map,side,t);
      if(t<0||t>life)continue;
      const fade=1-t/life,off=unit?0:side*.265;
      const ahead=unit?.76:[.77,1,.83,.73,.76,.8,.92,1.05,.8][w];
      const tip=e.tips?.[side===1?0:1];
      const x=tip?.x??e.x+dx*ahead-dy*off,y=tip?.z??e.y+dy*ahead+dx*off,z=tip?.y??e.altitude??e.z+.86;
      pool.flare(c,fade,x,z,y,size*1.48);
      pool.shape('orb',white,fade,x,z,y,.118*size,.118*size,.33*size*fade).rotation.y=e.angle;
      if(unit||[2,5,7,8].includes(w)){
        pool.shape('ring',c,fade,x,z,y,(.46-.34*fade)*size).rotation.set(pi/2,e.angle,0,'YXZ');
      }else if(w!==4){
        for(let k=-2;k<=2;k++){
          const a=e.angle+k*.42,d=fade*size*(k%2?.43:.31);
          pool.beam(c,fade,.034,x,z,y,x+Math.sin(a)*d,z+.072*Math.cos(k*3),y+Math.cos(a)*d);
        }
      }
    }
  }
}

export function impact(pool,e){
  const {x,y,u,kind,angle}=e,z=e.altitude??e.z+.56;
  const fade=1-u,dist=1-fade**3,c=kind==='shield'?0x60faff:tint(e);
  const scale=e.unit?1.95:e.weapon===7?1.67:e.weapon===1?.64:kind==='bounce'?1.31:1;
  const ground=kind==='ground',reverse=kind==='wall'||kind==='bounce'||kind==='shield';
  pool.flare(c,fade**2,x,z,y,1.43*scale);
  if(e.radius){
    pool.shape('ring',c,fade,x,e.z+.09,y,e.radius*dist);
    pool.shape('circle',0xff5524,.29*fade,x,e.z+.075,y,e.radius*dist);
    pool.shape('bubble',0xffcb67,.58*fade,x,z,y,e.radius*.53*dist);
  }
  if(kind==='shield'||e.unit||[2,5,8].includes(e.weapon)){
    const ring=pool.shape('ring',c,fade,x,z,y,scale*(.08+.46*dist));
    if(!ground)ring.rotation.set(pi/2,angle,0,'YXZ');
  }
  for(let i=0;i<Math.round(8*scale);i++){
    const a=reverse?angle+pi+1.43*Math.sin(i*7.1):i*2.4,dx=Math.sin(a),dy=Math.cos(a);
    const speed=(.26+.47*pulse(i,19.87))*scale,d=dist*speed,tail=.146*fade*scale;
    const v=.36+.75*pulse(i,25.77),h=z+u*(v-u*.97),slope=(v-1.94*u)*.065*fade;
    pool.beam(i%3?c:white,fade,.028*fade+.008,x+d*dx,h,y+d*dy,x+(d-tail)*dx,h-slope,y+(d-tail)*dy);
  }
}
