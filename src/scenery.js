// Geometry stays in world space. One deck atlas and a handful of instanced
// materials keep both cameras affordable, including on integrated graphics.
import * as T from 'three';

const themes = [
  ['#425875','#657d92','#ced8cd','#062441','#147d95'],
  ['#685858','#887163','#f4d7ab','#392633','#c66336'],
  ['#526782','#7893a7','#e4eced','#092546','#27a5b3'],
  ['#514952','#746362','#df8961','#270e26','#cd4326'],
  ['#5d526c','#83718c','#f7ceba','#2c1941','#bc456b'],
  ['#4f596f','#778699','#d0e0e8','#252850','#5963ae'],
  ['#3f415c','#666384','#b7adc7','#110e34','#503784'],
  ['#375561','#568184','#c1e1d4','#132338','#208981'],
];

const pi = Math.PI, dark='#112135', caution='#ffb942';
const pairs=[[1,0],[0,1],[-1,0],[0,-1]];
const seed=(x,y)=>((x*3647 + 8101*y + x*y*1237) >>> 0) % 173;
function deckSurface(map,palette,accent){
  const d=Math.min(96,Math.floor(2450/Math.max(map.w,map.h))), canvas=document.createElement('canvas');
  canvas.width=d*map.w; canvas.height=d*map.h;
  const c=canvas.getContext('2d',{alpha:false});
  const rect=(color,x,y,w,h)=>{c.fillStyle=color;c.fillRect(x,y,w,h);};
  const near=(x,y,set)=>set.some(o=>o.x===x&&o.y===y);
  function arrow(color,x,y,w,h){
    c.beginPath();c.moveTo(x-w,y+h);c.lineTo(x,y);c.lineTo(x+w,y+h);
    c.strokeStyle=color;c.lineCap='square';c.lineWidth=5;c.stroke();
  }
  const pos=[],uv=[];
  rect('#152132',0,0,canvas.width,canvas.height);
  for(const {x,y,z,kind,dx=0,dy=0} of map.tiles){
    if(kind==='void'||kind==='wall')continue;
    const ramp=kind==='ramp', tint=seed(x,y);
    c.save();c.translate(x*d,y*d);c.scale(d/100,d/100);
    const panel=c.createLinearGradient(0,0,100,100);
    const color=new T.Color(palette[ramp?0:z>.55?1:0]).multiplyScalar(.86+tint*.00125);
    panel.addColorStop(0,'#'+color.getHexString());panel.addColorStop(1,'#'+color.multiplyScalar(.81).getHexString());
    rect(panel,0,0,100,100);
    rect('#0d1b3259',0,0,100,1.8); rect('#fffefd26',0,1.8,100,1.2);
    rect('#0d1b3259',0,0,1.8,100);rect('#fffefd1e',1.8,0,1,100);
    // A few faint machined scratches. Seeded per plate, no animation noise.
    for(let j=0;j<9;j++){
      const v=seed(x+j*3,y+7*j);
      rect(j%2?'#0b223112':'#fffce811',v%84,(v*13)%98,3+(v%14),.8);
    }
    if(!ramp){
      for(let i=0;i<4;i++){
        c.save();c.translate(50,50);c.rotate(i*pi/2);
        rect('#e5f6ff52',-47,-47,6,1.4);rect('#e5f6ff52',-47,-47,1.4,6);
        c.restore();
      }
      // Sparse maintenance panels, directional markings and stenciled lane IDs.
      if(tint%13===0){
        rect('#04132755',11,22,78,56);
        for(let i=0;i<5;i++){rect('#07152d8a',15,27+10*i,70,5);rect('#cdeaff35',15,32+10*i,70,1.5);}
        rect('#475471',47,24,5,52);
      }else if(tint%21===1){
        c.fillStyle='#dee9f94a';c.font='italic 900 28px Arial';c.fillText('P'+String(y).padStart(2,'0'),17,55);
        for(let i=0;i<7;i++)rect(c.fillStyle,18+9*i,63,4,4);
      }else if(x===Math.floor(map.w/2)||y===Math.floor(map.h/2)){
        if(x===Math.floor(map.w/2)){rect('#ffffff38',9,0,2,100);rect('#ffffff74',13,12,3,32);}
        else {rect('#ffffff38',0,9,100,2);rect('#ffffff74',12,13,32,3);}
      }
    }else{
      c.save();c.translate(50,50);c.rotate(Math.atan2(dx,-dy));
      for(let i=0;i<8;i++)rect('#05162f77',-45,-48+i*12.5,90,3);
      for(let i of [-1,1]){rect(dark,43*i-5,-50,10,100);rect(accent,43*i-1.7,-50,3.4,100);}
      for(const off of [-30,-3,24])arrow('#cceffc',0,off,19,10);
      c.restore();
    }
    if(kind==='pad'){
      rect('#292249',3,3,94,94);
      c.lineWidth=2.5;c.strokeStyle='#c783ff';c.strokeRect(7,7,86,86);
      for(const off of [27,49])arrow('#ebc5ff',50,off,16,9);
    }else if(near(x,y,map.hazards)){
      rect('#5a2c38',1,1,99,99);
      c.strokeStyle='#ef7952';c.lineWidth=3;c.strokeRect(5,5,90,90);
      for(let i=0;i<2;i++){
        for(let j=0;j<5;j++){rect('#f27a44',13+15*j,8,9,6);}
        c.translate(100,100);c.rotate(pi);
      }
      c.fillStyle='#ffbd7a';c.beginPath();c.moveTo(26,71);c.lineTo(49,22);c.lineTo(74,71);c.closePath();c.fill();
      c.fillStyle='#482c37';c.font='bold 37px Arial';c.fillText('!',44,65);
    }else if(near(x,y,map.drops)){
      c.strokeStyle='#8dd4f797';c.lineWidth=3;
      c.setLineDash([9,6]); c.beginPath();c.arc(50,50,34,0,pi*2);c.stroke();
      rect('#8dd4f797',47,37,6,26);rect('#8dd4f797',37,47,26,6);
    }else if(near(x,y,map.spawns)){
      c.save();c.translate(50,50);c.rotate(-pi/4);c.lineWidth=3;
      c.strokeStyle='#dcfbff66';c.strokeRect(-30,-30,60,60);c.restore();
    }
    // Project the top silhouette of nearby obstacles onto the receiver.
    // A local mask keeps the shadow at constant opacity where two overlap.
    c.save();c.beginPath();c.rect(0,0,100,100);c.clip();c.beginPath();
    for(const [a,b] of [[-1,0],[0,-1],[-1,-1]]){
      const n=map.at(x+a,y+b);
      if(!n||n.kind==='void'||n.kind==='ramp')continue;
      const rise=n.z+(n.kind==='wall'?1.31:0)-z;
      if(rise<.29)continue;
      const u=a*100,v=b*100,l=rise*49,h=rise*31;
      c.moveTo(u,v);c.lineTo(u+100,v);c.lineTo(u+100+l,v+h);
      c.lineTo(u+100+l,v+100+h);c.lineTo(u+l,v+100+h);c.lineTo(u,v+100);c.closePath();
    }
    c.fillStyle='#0b163055';c.fill();c.restore();
    // Ambient contact shadows and perimeter paint are baked at arena load.
    for(let i=0;i<4;i++){
      const [a,b]=pairs[i], n=map.at(x+a,y+b);
      const edge=!n||n.kind==='void',wall=n?.kind==='wall';
      if(!edge&&!wall&&(ramp||n.kind==='ramp'||Math.abs(n.z-z)<.51))continue;
      c.save();c.translate(50,50);c.rotate(i*pi/2);
      if(!edge&&(wall||n.z>z)){
        const shade=c.createLinearGradient(i===3?0:18,0,50,0);
        shade.addColorStop(0,'#05112900');shade.addColorStop(.81,'#05112878');shade.addColorStop(1,'#060e2099');rect(shade,0,-50,50,100);
      }else{
        rect(dark,37,-50,13,100);
        if(edge){
          for(let j=0;j<5;j++){
            c.beginPath();c.moveTo(40,-49+j*20);c.lineTo(48,-43+j*20);
            c.lineTo(48,-34+j*20);c.lineTo(40,-40+j*20);c.fillStyle=caution;c.fill();
          }
        }else{rect(accent,40,-49,3.5,98);rect('#d5ffff',45,-14,2.5,28);}
      }
      c.restore();
    }
    c.restore();
    for(let [a,b] of [[0,0],[0,1],[1,1],[0,0],[1,1],[1,0]]){
      pos.push(x+a-.5,z+(ramp?(a-.5)*dx+(b-.5)*dy:0),y+b-.5);
      uv.push((x+a)/map.w,1-(y+b)/map.h);
    }
  }
  const vignette=c.createRadialGradient(canvas.width*.45,canvas.height*.44,85,canvas.width*.5,canvas.height*.5,canvas.width*.75);
  vignette.addColorStop(0,'#eaffff07');vignette.addColorStop(.47,'#0a193007');vignette.addColorStop(1,'#020b263b');
  rect(vignette,0,0,canvas.width,canvas.height);
  const tex=new T.CanvasTexture(canvas);
  tex.colorSpace=T.SRGBColorSpace;tex.anisotropy=4;
  const geo=new T.BufferGeometry();
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3));geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2));geo.computeVertexNormals();
  const floor=new T.Mesh(geo,new T.MeshLambertMaterial({map:tex}));
  floor.receiveShadow=true;
  return floor;
}

function water(palette){
  const mat=new T.ShaderMaterial({
    uniforms:{time:{value:0},deep:{value:new T.Color(palette[3])},light:{value:new T.Color(palette[4])}},
    vertexShader:`varying vec2 p;
    void main(){vec4 world=modelMatrix*vec4(position,1.0);p=world.xz;gl_Position=projectionMatrix*viewMatrix*world;}`,
    fragmentShader:`varying vec2 p;
    uniform float time;uniform vec3 deep,light;
    void main(){
      float t=time*0.9;
      vec2 q=vec2(p.x,p.y*2.);
      q+=.24*vec2(sin(q.y*1.2+t)+sin(q.x*1.6-t),sin(q.x*1.1+t)+cos(q.y*.6+t));
      float f=0.5+0.24*sin(q.y*4.+t+sin(q.x*.8+t))+0.26*cos(q.y*5.+q.x*.67+t*1.5);
      float s=0.5+0.5*cos(q.x*1.1+q.y*1.4-t);
      float swell=.5+.5*cos(p.x*1.2+sin(p.y*.67+t)+t*.5);
      vec3 col=mix(deep,light,.06+f*.25+s*.1+step(.79,f)*.14+step(.93,f)*.17+swell*.12);
      col+=vec3(.37,.46,.49)*step(.985,f)*smoothstep(.4,.9,s);
      col+=light*.36*step(.962,cos(q.y*11.+sin(q.x*2.+t)*.66+t)) * smoothstep(.89,1.,swell)*s;
      gl_FragColor=vec4(col,1.);
      #include <colorspace_fragment>
    }`
  });
  const mesh=new T.Mesh(new T.PlaneGeometry(120,120),mat);
  mesh.rotation.x=-pi/2;mesh.position.y=-1.6;return mesh;
}

const tmp=new T.Object3D();
function batch(root,boxList,lit){
  const zones=new Map();
  for(const box of boxList){
    const key=Math.floor(box[0]/9)+64*Math.floor(box[2]/9);
    if(!zones.has(key))zones.set(key,[]);
    zones.get(key).push(box);
  }
  for(const zone of zones.values())meshBatch(root,zone,lit);
}
function meshBatch(root,boxList,lit){
  if(!boxList.length)return;
  const mesh=new T.InstancedMesh(new T.BoxGeometry(),lit?new T.MeshLambertMaterial():new T.MeshBasicMaterial(),boxList.length);
  for(const [i,[x,y,z,sx,sy,sz,color,tilt=0,turn=0]] of boxList.entries()){
    tmp.position.set(x,y,z);tmp.scale.set(sx,sy,sz);tmp.rotation.set(0,turn,tilt);tmp.updateMatrix();
    mesh.setMatrixAt(i,tmp.matrix);mesh.setColorAt(i,new T.Color(color));
  }
  mesh.computeBoundingSphere();root.add(mesh);
}

// Intersect a ray from the pilot's feet to this camera with the expanded wall
// box. The small margin accounts for body width while moving around corners.
function occludes(wall,ray){
  const x=(wall.x-ray.x)*ray.rx, y=(wall.y-ray.y)*ray.ry;
  const low=Math.max(0,x-ray.ex,y-ray.ey,(wall.z-ray.h)*ray.rh);
  return low<=Math.min(x+ray.ex,y+ray.ey,(wall.z+1.36-ray.h)*ray.rh);
}

// Batch each opacity level independently. Only nonempty batches issue draws.
// Each camera owns its fade progress so player two never inherits cutaways.
function barriers(root,map,palette,accent){
  const walls=[], types=[];
  const capacity=map.tiles.filter(t=>t.kind==='wall').length||1;
  const frustum=new T.Frustum(), vp=new T.Matrix4(), sphere=new T.Sphere(new T.Vector3(),1.19);
  for(let k=0;k<3;k++){
    const parts=[],box=new T.BoxGeometry().toNonIndexed();
    const body=k===1?'#1f3653':k===2?'#293b52':palette[2];
    const stripe=k===0?'#24405a':k===1?accent:caution;
    const add=(x,y,z,sx,sy,sz,color,tilt=0)=>{
      const geo=box.clone().scale(sx,sy,sz).rotateZ(tilt).translate(x,y,z);
      const col=new T.Color(color);
      for(let i=0;i<geo.attributes.position.count;i++){
        const a=geo.attributes.position,b=geo.attributes.normal;
        parts.push(a.getX(i),a.getY(i),a.getZ(i),b.getX(i),b.getY(i),b.getZ(i),col.r,col.g,col.b);
      }
      geo.dispose();
    };
    add(0,.56,0,.992,1.16,.992,dark);
    add(0,.63,0,.963,.92,1,body);add(0,.63,0,1,.92,.963,body);
    add(0,1.22,0,.978,.15,.978,body);
    add(0,1.31,0,.852,.036,.852,k===1?dark:body);
    add(0,.33,0,1.003,.094,1.003,stripe);
    if(k===1){
      for(let i=-2;i<=2;i++)add(0,1.34,i*.14,.68,.026,.065,'#43566b');
      add(0,.86,.506,.56,.129,.024,dark);add(0,.86,.521,.4,.04,.01,accent);
    }else{
      add(-.211,1.34,0,.129,.024,.836,stripe);add(-.06,1.34,0,.038,.022,.836,stripe);
      for(let i=0;i<3;i++)add(.17,.851-i*.082,.504,.33,.036,.016,stripe);
      if(k===2)add(.24,1.34,.25,.22,.024,.17,'#e2e7dc');
    }
    for(let sign of [-1,1]){
      add(sign*.43,.56,.498,.069,.83,.027,dark);
      add(sign*.37,1.34,.36,.06,.021,.06,dark);
      add(sign*.37,1.34,-.36,.06,.021,.06,dark);
    }
    box.dispose();
    const geo=new T.BufferGeometry();const buf=new T.InterleavedBuffer(new Float32Array(parts),9);
    ['position','normal','color'].forEach((name,i)=>geo.setAttribute(name,new T.InterleavedBufferAttribute(buf,3,i*3)));
    const group=[];
    for(const opacity of [1,.7,.51,.38,.30,.23,.17]){
      const mat=new T.MeshLambertMaterial({vertexColors:true,transparent:opacity<1,opacity,depthWrite:opacity===1});
      const mesh=new T.InstancedMesh(geo,mat,capacity);
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
      mesh.frustumCulled=false;mesh.count=0;root.add(mesh);group.push(mesh);
    }
    types.push(group);
  }
  for(const tile of map.tiles)if(tile.kind==='wall'){
    const {x,y,z}=tile;
    const style=seed(x,y)%10;
    walls.push({...tile,matrix:new T.Matrix4().makeTranslation(x,z,y),group:types[style<6?0:style>8?2:1],fade:[null,null]});
  }
  return (players,transparent,cam,index,dt,ending)=>{
    const camera=cam.position;
    frustum.setFromProjectionMatrix(vp.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse));
    const rays=players.map(({x,y})=>{
      const rx=1/(camera.x-x||.00001),ry=1/(camera.z-y||.00001),h=map.height(x,y)+.08;
      return {x,y,h,rx,ry,rh:1/(camera.y-h),ex:Math.abs(rx)*(ending?1.13:.82),ey:Math.abs(ry)*(ending?1.13:.66)};
    });
    for(const group of types)for(const mesh of group)mesh.count=0;
    for(const wall of walls){
      sphere.center.set(wall.x,wall.z+.66,wall.y);
      if(!frustum.intersectsSphere(sphere))continue;
      const hide=transparent&&rays.some(ray=>occludes(wall,ray));
      if(hide&&ending)continue;
      const prior=wall.fade[index]??Number(hide);
      const fade=wall.fade[index]=Math.min(1,Math.max(0,prior+(hide?1:-1)*dt/.15));
      const inst=wall.group[Math.round(fade*(wall.group.length-1))];
      inst.setMatrixAt(inst.count++,wall.matrix);
    }
    for(const group of types)for(const mesh of group){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0,mesh.count*16);
      mesh.instanceMatrix.needsUpdate=true;
    }
  };
}

export function scenery(scene,map){
  const palette=themes[map.themeId]??themes[0], accent=map.accent||'#63e4ff';
  const sea=water(palette);
  scene.add(sea,deckSurface(map,palette,accent));
  const solids=[],lights=[],fans=[];
  for(const {x,y,z,kind,dx,dy} of map.tiles){
    if(kind==='void')continue;
    const ramp=kind==='ramp';
    const top=ramp?z-.255:z-.005;
    // Buried supports are invisible. Keep only exposed skirts, ramp feet and
    // columns directly under walls (their tops aren't part of the deck).
    if(ramp||kind==='wall'||pairs.some(([a,b])=>{
      const n=map.at(x+a,y+b);
      return !n||n.kind==='void'||n.z<top;
    }))solids.push([x,(top-1.95)*.5,y,1,1.95+top,1,dark]);
    for(const [a,b] of pairs){
      const adjacent=map.at(x+a,y+b);
      const outside=!adjacent||adjacent.kind==='void';
      const step=!outside&&adjacent.kind!=='ramp'&&adjacent.z<top-.45;
      if(!outside&&!step)continue;
      const sx=b?1:.044,sz=a?1:.044;
      solids.push([x+a*.49,top-.285,y+b*.49,sx,.37,sz,'#2c4560']);
      lights.push([x+a*.503,top-.11,y+b*.503,sx*.84,.064,sz*.84,accent]);
      solids.push([x+a*.46,top-1,y+b*.46,.105,1.79,.105,'#3c5970']);
      if(outside){
        lights.push([x+a*.53,-1.585,y+b*.53,b?1:.09,.022,a?1:.09,palette[4]]);
        if(seed(x,y)%6===0)solids.push([x+a*.57,-.85,y+b*.57,.29,1.55,.29,palette[2]]);
      }
    }
    if(ramp){
      // Side skirts cover the small triangular gap under the sloping deck.
      for(let i=0;i<8;i++){
        const r=(i+.5)/8-.5;
        solids.push([x+Math.sign(dx||0)*r,z+r*.5-.153,y+Math.sign(dy||0)*r,dx?.125:1,.237,dy?.125:1,'#314967']);
      }
    }
  }
  // Offshore substations. Keep their silhouette outside the playable perimeter.
  for(let edge=0;edge<4;edge++){
    const [ax,ay]=pairs[edge],len=ax?map.w:map.h;
    for(let n=1;n<len;n+=6){
      const s=seed(edge,n), offset=2.9+(s%3)*.65;
      const x=ax?(ax>0?map.w-1+offset:-offset):n, y=ay?(ay>0?map.h-1+offset:-offset):n;
      const height=((s%4)*.28)-.15;
      solids.push([x,-1.12,y,2.34,1.68,2.34,dark],[x,-.22,y,2.1,.18,2.1,'#284467'],[x,height-.62,y,1.72,1.3,1.72,'#1c334e']);
      lights.push([x,-.36,y,2.21,.072,2.21,accent]);
      for(let i of [-1,1]){
        solids.push([x+.99*i,-.95,y+1.18,.115,1.39,.17,'#4f6982'],
          [x+1.17*i,-1.05,y,.065,.11,2.44,palette[2]],
          [x+i*.95,-.12,y,.135,.085,1.94,'#435873']);
        lights.push([x+.99*i,-.27,y+1.18,.11,.08,.18,caution]);
      }
      solids.push([x,-.68,y+1.17,1.47,.269,.08,'#2d4664']);
      for(let i=-3;i<=3;i++){
        solids.push([x+i*.17,-.68,y+1.224,.071,.139,.036,dark,.48]);
      }
      if(s%2===0){
        for(let i=-1;i<=1;i++)solids.push([x+i*.49,height+.28,y,.36,1.27,.84,palette[2]],[x+i*.49,height+.88,y,.38,.14,.87,dark]);
        lights.push([x,height+.82,y+.46,1.36,.073,.03,caution]);
      }else{
        const fan=new T.Group(),geo=new T.BoxGeometry(1.37,.051,.17),mat=new T.MeshLambertMaterial({color:'#7b91a3'});
        for(let i=0;i<4;i++){const blade=new T.Mesh(geo,mat);blade.rotation.y=i*pi/4;fan.add(blade);}
        fan.position.set(x,height+.08,y);scene.add(fan);fans.push(fan);
        const shroud=new T.Mesh(new T.TorusGeometry(.783,.084,6,18),mat);
        shroud.position.copy(fan.position);shroud.rotation.x=pi/2;scene.add(shroud);
        solids.push([x,height+.12,y,.36,.14,.36,dark]);
        lights.push([x,height+.21,y,.13,.052,.13,accent]);
      }
      if(n+6<len){
        const delta=((seed(edge,n+6)%3)-(s%3))*.65;
        const tx=x+(ay?3:ax*delta*.5),ty=y+(ax?3:ay*delta*.5);
        solids.push([tx,-1.21,ty,ay?6.12:.53,.39,ax?6.12:.53,'#253e58']);
        lights.push([tx,-.991,ty,ay?6.12:.045,.049,ax?6.12:.045,accent]);
        for(let i=-2;i<=2;i++)solids.push([tx+(ay?i:0),-.98,ty+(ax?i:0),ay?.07:.49,.11,ax?.07:.49,dark]);
      }
      if(n+3<len){
        const bx=ax?(ax>0?map.w+.62:-1.62):n+3,by=ay?(ay>0?map.h+.62:-1.62):n+3;
        solids.push([bx,-1.06,by,.36,1.27,.36,dark],[bx,-.38,by,.3,.19,.3,caution],
          [bx,-1.29,by,.65,.34,.65,'#344e69'],[bx,-1.04,by,.42,.14,.42,caution]);
        lights.push([bx,-.23,by,.21,.095,.21,'#ffdd81']);
      }
    }
  }
  batch(scene,solids,true);batch(scene,lights,false);
  const walls=barriers(scene,map,palette,accent);
  return (time,players,transparent,camera,index,dt,ending=false)=>{
    sea.material.uniforms.time.value=time;
    for(const fan of fans)fan.rotation.y=time*2.2+fan.position.x;
    walls(players,transparent,camera,index,dt,ending);
  };
}
