import * as THREE from 'three'
import solids from './solids.js'
import {fighters} from './fighters.js'

// One vertex-coloured draw per rigid part, plus unlit lenses and signal lamps.
const paint = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.58, metalness:.08})
const lamps = new THREE.MeshBasicMaterial({vertexColors:true})
const die = Object.fromEntries(Object.entries(solids).map(([name,[points,indices]]) => {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(points.map(n=>n/10000),3))
  return [name,g.setIndex(indices).toNonIndexed()]
}))
die.disc = new THREE.CylinderGeometry(.5,.5,1,12).toNonIndexed()
die.ring = new THREE.TorusGeometry(.5,.04,5,18).rotateX(Math.PI/2).toNonIndexed()
die.tip = new THREE.ConeGeometry(.5,1,6).toNonIndexed()
die.brick = new THREE.BoxGeometry().toNonIndexed()
die.gem = new THREE.OctahedronGeometry(.5)
const black = 0x0a1223, navy = 0x24334d, steel = 0x657490, white = 0xfff4dd
const yellow = 0xffc426, red = 0xff432c, pi = Math.PI, half = pi/2
const team = id => id === 0 ? yellow : red
const teamLight = id => id === 0 ? 0xffeb80 : 0xff7661
const lights = [0x52f6ff,0x96ff92,0xa3fff0,0xff85ff,0xffb348,0x9dc8ff,0x80ffcf,0xff9b51,0xb994ff]
const sides = [-1,1]

function group(parent,x=0,y=0,z=0) {
  const node = new THREE.Group()
  node.position.set(x,y,z)
  parent?.add(node)
  return node
}

// Cache geometry, never animated transforms. Each match/menu gets its own pose.
const cache = new Map()
function part(key,parent,x,y,z,draw) {
  const node = group(parent,x,y,z)
  node.name=key
  if (!cache.has(key)) {
    const batches = [{p:[],c:[]},{p:[],c:[]}]
    const point = new THREE.Vector3(), rotation = new THREE.Euler()
    const add = (name,color,x=0,y=0,z=0,sx=1,sy=1,sz=1,rx=0,ry=0,rz=0,lit=false) => {
      const batch = batches[+lit], ink = new THREE.Color(color)
      const pos = die[name].attributes.position
      const orient = new THREE.Quaternion().setFromEuler(rotation.set(rx,ry,rz))
      for(let i=0;i<pos.count;i++) {
        point.fromBufferAttribute(pos,i)
        point.set(point.x*sx,point.y*sy,point.z*sz).applyQuaternion(orient)
        batch.p.push(point.x+x,point.y+y,point.z+z)
        batch.c.push(ink.r,ink.g,ink.b)
      }
    }
    draw(add)
    cache.set(key,batches.map(({p,c})=>{
      if(!p.length) return null
      const g = new THREE.BufferGeometry()
      g.setAttribute('position',new THREE.Float32BufferAttribute(p,3))
      g.setAttribute('color',new THREE.Float32BufferAttribute(c,3))
      g.computeVertexNormals()
      return g
    }))
  }
  cache.get(key).forEach((geometry,i)=>{
    if(!geometry) return
    const mesh = new THREE.Mesh(geometry,i?lamps:paint)
    if (i) mesh.userData.lamp=true
    mesh.castShadow = !i
    node.add(mesh)
  })
  return node
}

function helmet(add,i,color,glow) {
  const accent = [white,steel,white,0xb278f2,0xdc8959,navy,white,steel,white][i]
  add('jaw',navy)
  add('lens',black)
  add('cowl',[color,color,white,0x544674,color,navy,color,steel,white][i])
  // Faceted visor and split optical seam wrap to the curved edges of the helmet.
  add('panel',black,0,-.021,.208,.236,.089,.03,.08)
  if ([1,5,6].includes(i)) {
    for (const s of sides) {
      add('panel',glow,s*.065,-.018,.224,.094,.028,.009,.08,0,s*.23,true)
      add('brick',white,s*.065,-.012,.229,.079,.007,.004,0,0,s*.23,true)
    }
  } else if (i===3||i===8) {
    add('disc',i===8?accent:color,0,-.017,.233,.135,.049,.135,half)
    add('disc',black,0,-.017,.262,.107,.024,.107,half)
    add('disc',glow,0,-.017,.277,.074,.01,.074,half,0,0,true)
    add('disc',white,.012,-.004,.284,.021,.007,.021,half,0,0,true)
  } else {
    add('panel',glow,0,-.021,.224,.201,i===7 ? .048:.026,.008,.08,0,0,true)
    add('brick',white,0,-.015,.229,.145,.005,.003,0,0,0,true)
  }
  add('chunk',accent,0,-.123,.182,.113,.072,.065,-.36)
  for (let n=-1;n<=1;n++) add('brick',black,n*.022,-.121,.215,.011,.036,.008,-.36)
  const stripe = [2,5,7,8].includes(i)?color:accent
  add('panel',stripe,0,.177,.008,.067,.011,.207)
  add('panel',stripe,0,.116,.185,.067,.012,.136,.85)
  add('panel',stripe,0,.055,.212,.067,.012,.066,half)
  add('panel',black,0,.029,.203,.287,.021,.047,.1)
  add('panel',navy,0,.064,-.193,.19,.061,.035,-.26)
  add('brick',glow,0,.059,-.213,.117,.012,.006,0,0,0,true)
  for(const s of sides) {
    add('brick',glow,s*.132,-.016,.191,.091,.023,.012,0,s*.83,s*.05,true)
    add('disc',black,s*.177,-.018,.013,.183,.055,.183,0,0,half)
    add('disc',accent,s*.2,-.018,.013,.151,.034,.151,0,0,half)
    add('disc',navy,s*.22,-.018,.013,.112,.014,.112,0,0,half)
    add('disc',glow,s*.228,-.018,.013,.061,.007,.061,0,0,half,true)
    add('panel',color,s*.127,-.103,.114,.073,.062,.146,-.22,s*-.62)
    add('disc',black,s*.09,.057,.216,.024,.012,.024,half)
    add('disc',steel,s*.09,.057,.224,.012,.009,.012,half)
    if(i===2||i===5||i===8) {
      add('blade',i===5?navy:accent,s*.188,.068,-.103,.035,.093,.298,.55,0,-s*.45)
      add('blade',glow,s*.19,.091,-.13,.039,.021,.212,.55,0,-s*.45,true)
    }
    if(i===4||i===7) add('panel',black,s*.128,.035,.169,.063,.075,.112,0,s*.5)
    if(i===2) {
      add('blade',white,s*.19,.136,.033,.037,.222,.157,-.72,0,-s*.48)
      add('blade',color,s*.19,.154,.065,.041,.137,.069,-.72,0,-s*.48)
    }
    if(i===5) add('blade',color,s*.135,.116,.127,.028,.232,.087,.17,0,-s*.55)
    if(i===7) {
      add('panel',color,s*.16,-.051,.099,.127,.153,.169,.02,0,s*.2)
      for(let j=0;j<3;j++) add('brick',black,s*.161,-.024-j*.029,.185,.062,.015,.009,0,0,s*.2)
    }
    if(i===6||i===3) add('disc',accent,s*.134,.14,-.109,.025,.24,.025,-.55)
  }
  if(i===0||i===3) {
    add('panel',navy,-.173,.087,-.078,.027,.234,.04,-.24)
    add('brick',glow,-.174,.196,-.105,.023,.03,.026,-.24,0,0,true)
    add('panel',accent,0,.088,.201,.078,.02,.032,.33)
  }
  if(i===1) {
    add('panel',accent,0,.063,.216,.401,.064,.101,.16)
    for(let j=-2;j<=2;j++) add('brick',color,j*.036,.063,.267,.014,.043,.004,.16,0,.41)
  }
  if(i===4) {
    add('disc',navy,0,-.106,.231,.145,.09,.145,half)
    add('coupler',accent,0,-.106,.273,.85,.42,.85,half)
    add('disc',glow,0,-.106,.279,.066,.009,.066,half,0,0,true)
  }
  if(i===5||i===6) add('blade',i===6?white:color,0,.176,-.056,.063,.151,.362,.33)
  if(i===7) {
    add('panel',navy,0,.165,0,.171,.035,.29)
    add('panel',color,0,.188,.003,.128,.024,.187)
    add('panel',navy,0,-.11,.214,.216,.092,.072)
    for(let j=-2;j<=2;j++) add('brick',steel,j*.034,-.11,.253,.014,.056,.011)
  }
  if(i===8) add('coupler',glow,0,.202,.016,2.34,.3,2.34,.17,0,0,true)
}

// Local +Z follows the bore, the grip pivots at the knuckles. Store muzzle
// sockets on this same rig so flashes also follow recoil and animation.
const boreLight=[0xffcf78,0xff8639,0x42fbff,0xff85fe,0xffbb39,0x75beff,0x80ffb0,0xff6239,0xc582ff]
const muzzleZ=[.304,.462,.408,.258,.38,.37,.415,.506,.44]
const kickScale=[.7,1.34,.31,.48,.23,.42,.87,1.66,.6]
function makeWeapon(hand,key,i,color){
  const pivot=group(hand,0,-.191,0)
  pivot.name=key+'weapon'
  const glow=boreLight[i]
  const gun=part(key+'frame',pivot,0,0,0,add=>{
    const pipe=(x,y,z,width,length,tint)=>add('disc',tint,x,y,z,width,length,width,half)
    const barrel=(x,y,width,base)=>{
      const end=muzzleZ[i]
      pipe(x,y,(base+end)/2,width,end-base,black)
      pipe(x,y,end-.034,width*1.18,.054,steel)
      add('ring',glow,x,y,end,width*.73,width,width*.73,half,0,0,true)
    }
    const stock=(w,l,c)=>{
      add('receiver',c,0,.107,l/2-.086,w,1,l/.335)
      add('panel',black,0,.168,l/2-.086,.074,.034,l*.87)
      for(const s of sides){
        add('panel',color,s*.056*w,.11,.037,.018,.086,.172)
        add('brick',glow,s*(.056*w+.011),.109,.037,.004,.018,.109,0,0,0,true)
      }
    }
    add('panel',navy,0,-.01,-.002,.087,.231,.093,.12)
    if(i===0||i===3){ // Single pistol and short, ported machine pistols
      stock(i===0?1:.9,i===0?.314:.269,i===0?white:0x8657c8)
      add('panel',steel,0,-.12,.006,.103,.035,.102)
      add('panel',color,0,.198,muzzleZ[i]-.097,.031,.039,.037)
      barrel(0,.11,i===0?.092:.078,.164)
      if(i===3)add('disc',navy,0,.024,.157,.116,.14,.116,0,0,half)
    } else if(i===1){ // Side-by-side shotgun, lower pump and ribbed fore-end
      stock(1.71,.263,steel)
      for(const s of sides)barrel(s*.058,.115,.103,.124)
      pipe(0,.033,.236,.084,.32,steel)
      for(let n=0;n<5;n++)add('panel',n%2?black:color,0,.018,.164+n*.035,.162,.074,.032)
      add('panel',white,0,.18,.399,.022,.029,.045)
    } else if(i===2){ // Open ion rails and transparent gap around the beam
      stock(1.25,.256,white)
      for(const s of sides) {
        add('blade',white,s*.095,.103,.274,.061,.14,.283,0,-s*.126)
        add('blade',glow,s*.078,.103,.293,.052,.051,.237,0,-s*.126,0,true)
      }
      add('gem',glow,0,.103,.24,.109,.115,.23,0,0,0,true)
    } else if(i===4){ // Compound bow, cables, eccentric cams, nocked arrow
      for(const s of sides) {
        add('panel',color,0,s*.149,.062,.072,.159,.068,s*.76)
        add('blade',navy,0,s*.281,.047,.064,.217,.064,-s*.55)
        add('panel',white,0,s*.287,.074,.038,.193,.024,-s*.55)
        add('disc',steel,0,s*.372,-.014,.091,.075,.091,0,0,half)
        add('disc',glow,0,s*.372,-.014,.042,.079,.042,0,0,half,true)
        add('brick',glow,0,s*.204,-.12,.012,.399,.012,s*.56,0,0,true)
        add('blade',color,s*.018,.059,-.164,.038,.041,.09,0,s*.18)
      }
      pipe(0,.059,.053,.023,.58,white)
      add('tip',glow,0,.059,.327,.088,.106,.088,half,0,0,true)
    } else if(i===5){ // Saw magazine held between two forked guides
      stock(1.35,.24,navy)
      for(const s of sides)add('panel',color,s*.123,.077,.199,.067,.106,.207,0,s*.25)
      add('disc',steel,0,.135,.218,.279,.036,.279)
      add('ring',glow,0,.156,.218,.21,.21,.21,0,0,0,true)
      add('disc',black,0,.156,.218,.086,.035,.086)
      for(let n=0;n<10;n++){
        const a=n*pi/5
        add('blade',white,.142*Math.sin(a),.136,.218+.142*Math.cos(a),.062,.024,.076,0,a+.64)
      }
    } else if(i===6){ // Triangular barrel cluster with a reinforced brace
      stock(1.55,.27,white)
      for(let n=0;n<3;n++){
        const a=n*2*pi/3
        barrel(.069*Math.sin(a),.11+.069*Math.cos(a),.08,.141)
      }
      add('coupler',color,0,.11,.308,1.63,.91,1.63,half)
      add('ring',glow,0,.11,.289,.241,.24,.241,half,0,0,true)
    } else if(i===7){ // Heavy sleeved cannon with a flared muzzle brake
      stock(1.93,.31,steel)
      pipe(0,.11,.256,.227,.324,black)
      for(let n=0;n<4;n++)pipe(0,.11,.156+.052*n,.248,.032,n%2?steel:color)
      add('coupler',navy,0,.11,.433,1.99,2.1,1.99,half)
      pipe(0,.11,.438,.199,.088,black)
      add('ring',glow,0,.11,.49,.168,.17,.168,half,0,0,true)
      for(const s of sides)add('panel',color,s*.145,.11,.427,.049,.104,.112)
    } else { // Pulsar resonator and concentric luminous emitters
      stock(1.21,.272,white)
      add('gem',glow,0,.11,.279,.166,.166,.312,0,0,0,true)
      for(let n=0;n<3;n++){
        const d=.308-n*.043
        add('ring',n===1?glow:white,0,.11,.215+n*.098,d,d,d,half,0,0,n===1)
      }
      for(const s of sides)add('blade',color,s*.108,.11,.272,.049,.077,.319,0,-s*.108)
    }
  })
  gun.rotation.x=half
  pivot.userData.muzzle=group(gun,0,i===4?.059:i===5?.135:.11,muzzleZ[i])
  return pivot
}

// Use the actual support points of each rigid part. Oversized shoulder pads,
// fins and gun barrels can be the first surfaces to touch the deck.
const supports = new WeakMap()
function supportSolver(rig) {
  const parts=[]
  rig.traverse(node=>{
    if (!node.isMesh) return
    const g=node.geometry
    if(!supports.has(g)){
      const points=[],seen=new Set(),a=g.getAttribute('position').array
      for(let i=0;i<a.length;i+=3){
        const k=a[i]+','+a[i+1]+','+a[i+2]
        if(!seen.has(k)) { seen.add(k); points.push(a[i],a[i+1],a[i+2]) }
      }
      supports.set(g,new Float32Array(points))
    }
    parts.push([node,supports.get(g)])
  })
  const inverse=new THREE.Matrix4(), local=new THREE.Matrix4()
  return () => {
    rig.position.y=0
    rig.updateWorldMatrix(true,true)
    inverse.copy(rig.parent.matrixWorld).invert()
    let floor=Infinity
    for(const [mesh,pos] of parts) {
      const m=local.multiplyMatrices(inverse,mesh.matrixWorld).elements
      for(let j=0;j<pos.length;j+=3) {
        const y=m[1]*pos[j]+m[5]*pos[j+1]+m[9]*pos[j+2]+m[13]
        if(y<floor)floor=y
      }
    }
    rig.position.y=.003-floor
  }
}

const clamp01 = x=>Math.min(1,Math.max(0,x))
function smooth(t,a,b) {
  const x=clamp01((t-a)/(b-a))
  return x*x*(3-2*x)
}

// Two-link leg solver. In stance the sole travels backwards exactly as fast
// as the chassis advances. In the airborne interval the heel clears the deck.
function runLeg({thigh,leg,foot,s},phase,speed,height,turn,weight){
  const cycle=1.28+.132*Math.min(6,speed)
  const stance=.31-.011*Math.min(speed,6), span=stance*cycle
  const u=(phase+(s>0 ? .5:0))%1
  const v=clamp01((u-stance)/(1-stance))
  const toe=Math.sin(v*pi)
  const z=u<stance ? span*(.5-u/stance) : span*(smooth(v,.06,.91)-.5-.17*Math.sin(v*2*pi))
  const y=height-.129-.155*weight*toe*toe
  const a=.222,b=.212
  const bend=Math.acos(THREE.MathUtils.clamp((y*y+z*z-a*a-b*b)/(2*a*b),-.99,1))
  const angle=Math.atan2(-z,y)-Math.atan2(b*Math.sin(bend),a+b*Math.cos(bend))
  thigh.rotation.set(angle,turn*.42,s*.085)
  leg.rotation.set(bend,0,0)
  foot.rotation.set(.52*toe*toe-angle-bend,0,-s*.085)
  return 2*z/span
}

export function makePilot(index,playerId) {
  const color = team(playerId), glow = lights[index], key = 'p'+index+playerId
  const trim = [white,navy,white,0x8657c8,0xb97358,navy,white,steel,white][index]
  const heavy = [1,4,7].includes(index)
  const root = group(), rig = group(root,0,.573,0)
  rig.scale.setScalar(heavy?1.06:1)
  const chest = part(key+'body',rig,0,.294,0,add=>{
    add('armour',[color,color,white,0x544674,navy,navy,color,navy,white][index])
    add('panel',black,0,-.174,0,.233,.213,.187)
    add('panel',navy,0,-.274,0,.331,.132,.212)
    add('panel',steel,0,-.251,.109,.134,.072,.035)
    add('brick',glow,0,-.25,.127,.068,.016,.003,0,0,0,true)
    add('disc',black,0,.111,0,.274,.107,.274)
    add('disc',white,0,.114,0,.31,.048,.31)
    if([3,4,7,8].includes(index)) {
      add('disc',black,0,.008,.15,.172,.059,.172,half)
      add('coupler',trim,0,.008,.174,.98,.46,.98,half)
      add('disc',glow,0,.008,.181,.079,.013,.079,half,0,0,true)
    } else {
      add('panel',black,0,.033,.141,.23,.079,.039,.06)
      add('panel',glow,0,.033,.162,.122,.018,.003,0,0,0,true)
      for(const s of sides) add('brick',steel,s*.083,.033,.162,.017,.039,.004)
    }
    add('panel',navy,0,.015,-.147,.246,.304,.124)
    add('panel',color,0,.019,-.21,.177,.204,.023)
    for (let n=0;n<3;n++) add('brick',black,0,.058-n*.044,-.224,.112,.021,.009)
    for (const s of sides) {
      const inverted = [1,4,7].includes(index)
      add('panel',[2,3,4,5,7,8].includes(index)?color:trim,s*.072,inverted ? .043:-.052,.153,.161,.045,.029,0,0,s*(inverted?-.55:.45))
      if(index===1||index===7) {
        add('panel',steel,s*.105,-.04,.159,.098,.104,.046,0,0,-s*.2)
        for(let j=-1;j<=1;j++)add('brick',black,s*.105,-.04+j*.026,.184,.065,.014,.007,0,0,-s*.2)
      }
      add('panel',color,s*.133,-.237,.068,.093,.097,.119,.09,0,-s*.15)
      add('disc',heavy?white:navy,s*.134,.001,-.151,.108,.324,.108)
      add('disc',glow,s*.134,-.144,-.151,.11,.029,.11,0,0,0,true)
    }
  })
  // Retractable fins and launch tubes fold on impact. They would otherwise
  // hold the pilot's boots and shoulders well above the floor at rest.
  const fins=index===2||index===6
  const pack=fins||index===1||index===7 ? part(key+'pack',chest,0,.102,-.198,add=>{
    for(const s of sides) {
      if(fins) add('blade',color,s*.192,.014,-.004,.039,.148,.402,.63,0,-s*.4)
      else add('panel',navy,s*.182,0,0,.126,.338,.186,-.33)
    }
  }) : null
  const head = part(key+'head',chest,0,.309,.018,add=>helmet(add,index,color,glow))
  head.scale.set(heavy?1.16:1.075,index===7?1:1.075,1.075)
  const limbs = sides.map(s=>{
    const arm = part(key+'arm'+s,chest,s*.251,.031,0,add=>{
      add('panel',navy,0,-.114,0,.124,.23,.144)
      add('disc',black,0,-.186,0,.137,.149,.137,0,0,half)
      const pad = heavy?1.41:index===5||index===2 ? .91:1
      add('wing',color,s*.018,-.007,0,pad,pad,pad,0,0,-s*.16)
      add('panel',trim,s*.023,.072*pad,0,.078,.026,.177,0,0,-s*.16)
      add('panel',trim,s*.018,.001,.122*pad,.113,.054,.027,.12,0,-s*.16)
      if(index===7) add('wing',steel,s*.012,.064,-.012,1.19,.74,1.34,0,0,-s*.2)
      if(index===8||index===2) add('blade',white,s*.074,.062,-.048,.038,.128,.211,.31,0,-s*.91)
      add('panel',navy,s*.121*pad,-.012,0,.041,.089,.136,0,0,-s*.22)
      for(let k=-1;k<=1;k++) add('brick',glow,s*.144*pad,-.017,k*.032,.006,.052,.014,.24,0,0,true)
    })
    const hand = part(key+'hand'+s,arm,0,-.186,0,add=>{
      add('chunk',white,0,-.089,0,.153,.143,.163)
      add('panel',color,s*.052,-.089,0,.071,.128,.176)
      add('panel',navy,0,-.143,0,.153,.036,.161)
      add('chunk',black,0,-.208,0,.141,.116,.141)
      for(let k=-1;k<=1;k++) add('panel',steel,s*.058,-.207+k*.031,0,.036,.023,.1)
    })
    const weapon=s<0||index===3 ? makeWeapon(hand,key,index,color) : null
    const thigh = part(key+'thigh'+s,rig,s*.105,0,0,add=>{
      add('panel',navy,0,-.124,0,.158,.241,.164)
      add('panel',white,s*.011,-.119,.048,.155,.152,.103)
      add('disc',black,0,-.222,0,.153,.181,.153,0,0,half)
    })
    const leg = part(key+'leg'+s,thigh,0,-.222,0,add=>{
      add('calf',white,0,-.119,0)
      add('chunk',color,0,-.032,.077,.159,.145,.115,-.17)
      add('panel',navy,0,-.126,.103,.09,.114,.031)
    })
    const foot = part(key+'foot',leg,0,-.212,0,add=>{
      add('boot',black,0,-.129,0)
      add('panel',color,0,-.063,.134,.19,.083,.147,.183)
      add('panel',steel,0,-.083,-.06,.173,.069,.102)
      add('brick',glow,0,-.081,-.113,.122,.018,.004,0,0,0,true)
    })
    return {s,arm,hand,leg,thigh,foot,weapon}
  })
  root.userData.muzzles=limbs.flatMap(l=>l.weapon?[l.weapon.userData.muzzle]:[])
  const deck = supportSolver(rig)
  const power=lamps.clone()
  rig.traverse(o=>{if(o.userData.lamp)o.material=power})
  const target = new THREE.Quaternion(), axes = new THREE.Euler(), parentRotation = new THREE.Quaternion()
  const lastPose=[]
  function defeat(t,side) {
    const recoil=smooth(t,0,.15)*(1-smooth(t,.15,.5))
    const buckle=smooth(t,.16,.78)
    const wobble=smooth(t,.74,.83)*(1-smooth(t,.83,1.08))
    const tip=clamp01((t-1.04)/.59)**2
    const roll=smooth(t,1.32,1.76)
    const settle=smooth(t,1.63,2.13)
    const impact=Math.max(0,t-1.63)
    const bounce=Math.exp(-7*impact)*Math.sin(21*impact)*(1-smooth(t,2.04,2.36))
    const bank=.07*buckle+1.49*tip-.09*bounce+.024*settle
    const twist=.08*buckle+1.41*roll
    rig.position.set(side*(.056*buckle+.088*tip),0,-.04*buckle-.086*recoil)
    rig.quaternion.setFromEuler(axes.set(0,-side*twist,-side*bank,'ZYX'))
    // Shoulder and helmet are delayed relative to the centre of mass.
    chest.position.set(.026*side*tip,.294-.032*buckle,.082*buckle-.042*recoil)
    chest.rotation.set(-.05-.39*recoil+.49*buckle-.43*tip-.103*wobble,
      side*(.148*recoil-.25*tip+.18*settle),-side*(.074*buckle+.163*tip))
    if(pack) {
      const retract=smooth(t,.22,.87)
      pack.rotation.x=(fins ? .91:.33)*retract
      pack.position.z=-.198+.083*retract
    }
    head.rotation.set(-.09-.29*recoil+.32*buckle-.21*roll-.074*bounce+((index===2||index===5||index===8) ? .28*roll:0),
      side*(.155*recoil+.29*settle),side*(.16*tip-.42*smooth(t,1.63,1.76)+.09*bounce))
    parentRotation.copy(rig.quaternion).multiply(chest.quaternion).invert()
    const tuck=.62*Math.sin(pi*clamp01((t-1.26)/.45))**2
    for(const {s,arm,hand,leg,thigh,foot,weapon} of limbs){
      const near=s===side
      const drop=clamp01((t-(near ? .16:.22))/.52)
      const knee=drop**1.65
      const drag=smooth(t,1.4,near?1.72:1.79)
      thigh.rotation.set((s*.15-.154)*(1-knee)-.52*knee-tuck-.24*Math.sin(pi*drop)+
        (near ? .329:.034)*drag, s*.19*drag, s*(.13+.086*buckle-.17*drag))
      leg.rotation.set(.235+2.15*knee-.043*wobble-(near?1.94:1.63)*drag,0,0)
      foot.rotation.set(.12*buckle-.21*drag,0,-s*.053)
      const brace=smooth(t,near ? .88:1.11,near?1.42:1.57)
      arm.rotation.set(.24-.61*recoil-.34*buckle-.86*brace,0,
        s*(.225+.58*recoil+.17*buckle+.11*brace))
      hand.rotation.set(-.61-.35*recoil+.36*brace-(weapon ? .78*buckle*(1-brace) : 0),0,0)
      // Place the outstretched arms in arena space as the body rolls over.
      // The leading elbow hits first, the opposite wrist swings across later.
      const armSettle=smooth(t,near?1.29:1.54,near?1.69:2.01)
      target.setFromEuler(axes.set(near?-1.51:-1.45,side*(near?-.72:-2.28),0,'YXZ'))
      target.premultiply(parentRotation)
      arm.quaternion.slerp(target,armSettle)
      hand.rotation.x+=armSettle*(near ? .103:.138)
      if(weapon)weapon.rotation.set(.36*recoil-.32*brace-.022*armSettle-.14*bounce,
        index===4?1.38*brace:0,index===7?.37*armSettle:0)
    }
    // Preserve the last running or combat pose as the impact starts.
    if(t<.135) {
      const weight=1-smooth(t,0,.135)
      for(const [joint,location,rotation] of lastPose){
        joint.position.lerp(location,weight)
        joint.quaternion.slerp(rotation,weight)
      }
    }
    deck()
    const voltage=1-smooth(t,1.83,2.62)
    power.color.setScalar(.012+.988*voltage*(1-.65*Math.sin(34*t)**2*smooth(t,.42,1.95)))
  }
  let standingHeight
  let previous, start = 0, last=0, phase=0, yaw=0, lean=0
  root.userData.pose = (p,t) => {
    const state = p.state
    const dt=THREE.MathUtils.clamp(t-last,0,.1)
    last=t
    if (state !== previous) {
      lastPose.length=0
      if(state==='defeat')rig.traverse(joint=>{
        if(joint.isGroup)lastPose.push([joint,joint.position.clone(),joint.quaternion.clone()])
      })
      previous = state; start = t
    }
    const age = t-start
    const speed=Math.hypot(p.vx||0,p.vy||0)
    const hero = state==='hero', run = (state==='move'||state==='scan') && speed>.01
    const facing=Math.atan2(p.dx||0,p.dy||0)
    const drive=run?Math.atan2(p.vx,p.vy):facing
    const delta=Math.atan2(Math.sin(drive-yaw),Math.cos(drive-yaw))
    const turn=run ? THREE.MathUtils.clamp(delta,-.98,.98):0
    lean+=(turn-lean)*(1-Math.exp(-dt*15))
    yaw=run?yaw+delta*(1-Math.exp(-dt*25)):drive
    root.rotation.set(0,yaw,0)
    if(state==='defeat') return defeat(Math.max(0,p.fall??age),p.fallSide===-1?-1:1)
    power.color.setScalar(1)
    if(pack) { pack.rotation.x=0; pack.position.z=-.198 }
    const ready = state==='shoot'||state==='charge'
    const duck = ['plant','disarm','retrieve','trapped'].includes(state)
    const down = state==='down', slide = state==='slide'
    const swing = state==='melee'? Math.sin(Math.min(1,age/.32)*pi):0
    const recoil = state==='shoot' ? Math.exp(-age*15)*kickScale[index] : 0
    const load=p.reload>0&&!ready&&(state==='idle'||run)
      ? Math.sin(pi*clamp01(p.reload/fighters[index].load))**2:0
    const air=smooth(p.air||0,0,.48)
    const spring=state==='air' ? .19+.81*air:0
    const pull=state==='pull' ? smooth(age,0,.095):0
    const shock=state==='stun' ? .76+.24*Math.sin(45*age):0
    const scale=heavy?1.06:1
    const velocity=speed/scale
    const effort=clamp01(speed/5)
    const cycle=1.28+.132*Math.min(6,velocity)
    if(run)phase=(phase+dt*velocity/cycle)%1
    const stride = run ? Math.sin(phase*2*pi)*effort : 0, breath = Math.sin(t*2.7)
    const crouch = duck ? Math.min(1,age*12) : 0
    const collapse = down?Math.max(air*.78,Math.min(1,age*6,Math.max(0,(p.lock??(1.1-age))*4))):0
    const hip=.506-.028*effort*Math.sin(phase*4*pi)
    rig.rotation.set(-collapse*(half-air*.32)-spring*.24-pull*.28,0,
      slide?-.24:.19*spring-.14*pull+shock*.09*Math.sin(32*age))
    rig.position.set(0,standingHeight??0,0)
    chest.rotation.set(duck ? .91*crouch:run ? .26:slide?-.28:-.05-.17*recoil,hero?-.18:stride*.16+swing*1.18,hero ? .06:0)
    chest.position.y = .294+.009*breath-.071*crouch
    chest.rotation.z-=lean*.29
    chest.rotation.x+=run ? .14*(effort-.65):0
    chest.position.x=0
    chest.position.z = .119*crouch-.038*recoil
    head.rotation.set(hero ? .123+.024*breath:run?-.31:duck?-.13:-.087,hero ? .21+Math.sin(t*1.42)*.087:-chest.rotation.y*.65,hero?-.12:0)
    chest.rotation.x+=.23*spring+.36*shock-.17*pull+.17*load
    head.rotation.x+=.29*spring+.29*shock+.31*load
    for(const limb of limbs) {
      const {s,arm,hand,leg,thigh,foot,weapon}=limb
      const gun = s<0||index===3
      const beat=run?runLeg(limb,phase,velocity,hip,lean,effort):0
      if(!run) {
        thigh.rotation.set(duck?-1.18*crouch:s*.15-.154,0,s*(hero ? .255:.13))
        leg.rotation.set(duck?1.56*crouch:.235,0,0)
        foot.rotation.set(0,0,0)
      }
      const displayGun = hero && s<0
      arm.rotation.y=0
      arm.rotation.z = s*(displayGun ? .37:ready ? .1:slide ? .81:duck ? .31:.225)
      arm.rotation.x = displayGun?-.46:ready&&gun?-.98:duck?-.8*crouch:swing>0?-1.2*swing:run?-.36+beat*.62*effort:.24
      hand.rotation.x = displayGun?-2.52+breath*.049:ready&&gun?-.58-recoil*.46:duck?(gun?-1.53:-.49):run?-1.02:-.61-swing*.2
      hand.rotation.y = displayGun ? .34:0
      hand.rotation.z = s*(displayGun ? .19:0)
      const lift=spring+air*collapse
      thigh.rotation.x+=(-.54+s*.43)*lift-.41*shock+s*.38*pull
      leg.rotation.x+=.95*lift+.63*shock+.24*pull
      foot.rotation.x+=.21*lift
      arm.rotation.z+=s*(.74*lift+.55*shock+.27*pull+.1*load)
      arm.rotation.x+=.58*pull-.36*lift-.4*shock-.42*load
      hand.rotation.x+=.4*lift-.65*load-.16*shock
      if(weapon){
        // Cock the wrist upwards during reload. Cant the bow outboard while
        // running and when down so the lower limb cannot prop up the torso.
        const cant=index===4 ? (hero ? .42:ready ? .27:1.2):0
        weapon.rotation.set(-.071*recoil-.23*load,cant+s*.26*load,0)
        if(ready) {
          arm.rotation.x-=index===4?.35:0
          hand.rotation.x=-half-arm.rotation.x-chest.rotation.x-.15*recoil
          arm.rotation.y=-s*.16
        }
      }else if(ready){
        arm.rotation.x=index===4?-.88:-.56
        arm.rotation.y=-s*.55
        hand.rotation.x=index===4?-.96:-1.14
        hand.rotation.z=-s*.33
      }
    }
    // Only the feet can touch the deck in the standard standing stance.
    if(standingHeight===undefined){
      deck()
      standingHeight=rig.position.y
    }else if(run||down||duck||spring||shock||pull||hero||slide) deck()
    if(run)rig.position.y=Math.max(rig.position.y,hip*scale)
  }
  root.userData.pose({state:'idle'},0)
  return root
}

export function makeTrap(type,owner) {
  const color = team(owner), glow = teamLight(owner)
  const key='trap'+type+owner
  const base=part(key,null,0,0,0,add=>{
    if(type==='R') {
      add('panel',navy,0,.05,0,.786,.09,.812)
      for(const s of sides){
        add('panel',color,s*.355,.074,0,.077,.119,.81)
        add('disc',steel,s*.214,.161,0,.095,.193,.095)
        for(let j=0;j<4;j++)add('ring',j%2?white:color,s*.214,.121+j*.042,0,.217,.258,.217,.117)
      }
    } else if(type==='T'){
      add('plate',navy,0,.064,0)
      add('collar',color,0,.092,0,.96,.78,.96)
      add('disc',black,0,.244,0,.24,.36,.24)
      for(let j=0;j<5;j++)add('ring',0xe38544,0,.158+j*.055,0,.277,.52,.277)
      add('disc',steel,0,.419,0,.384,.091,.384)
      add('disc',0x61f4ff,0,.47,0,.29,.033,.29,0,0,0,true)
      for(const s of sides){
        add('panel',color,s*.263,.21,0,.093,.212,.098)
        add('gem',white,s*.263,.341,0,.1,.12,.1,0,0,0,true)
      }
    } else if(type==='V'){
      add('disc',navy,0,.059,0,.818,.105,.818)
      add('disc',black,0,.111,0,.704,.024,.704)
      add('ring',0xe480ff,0,.133,0,.367,.267,.367,0,0,0,true)
      for(let n=0;n<4;n++){
        const a=n*half
        add('panel',color,.358*Math.sin(a),.118,.358*Math.cos(a),.212,.099,.104,0,a)
      }
    } else if(type==='F') {
      add('panel',navy,0,.049,0,.83,.095,.88)
      for(const s of sides) add('panel',color,s*.375,.101,0,.063,.073,.823)
      for(let i=-1;i<=1;i++) add('arrow',i===1?white:glow,0,.101,i*.233,1,.86,.63,0,0,0,true)
    } else if(type==='P') {
      add('collar',color,0,.058,0,1.15,1,1.15)
      add('disc',black,0,.03,0,.702,.058,.702)
      add('collar',0xa889fd,0,.068,0,.82,.28,.82,0,0,0,true)
      for(let i=0;i<8;i++) {
        const a = i*pi/4
        add('blade',white,Math.sin(a)*.31,.123,Math.cos(a)*.31,.061,.078,.132,0,a)
      }
    } else {
      add('plate',navy,0,.064,0)
      add('collar',color,0,.094,0,.96,.76,.96)
      if(type==='G') {
        for(const x of [-.134,.134]) {
          add('can',0x9f5cf3,x,.114,0)
          add('disc',0xe29afe,x,.284,0,.195,.087,.195,0,0,0,true)
          add('disc',steel,x,.46,0,.121,.078,.121)
          add('panel',navy,x,.501,0,.178,.034,.05)
          add('disc',glow,x,.521,0,.045,.017,.045,0,0,0,true)
        }
      } else if(type==='S') {
        add('panel',color,0,.169,0,.411,.114,.33)
        add('brick',black,0,.229,0,.253,.01,.206)
        add('disc',glow,0,.246,0,.134,.03,.134,0,0,0,true)
        add('disc',steel,.143,.305,-.122,.034,.326,.034)
        add('gem',glow,.143,.482,-.122,.093,.093,.093,0,0,0,true)
      } else if(type==='B') {
        for(let i=-1;i<=1;i++) add('disc',i===0?white:color,i*.139,.193,0,.132,.491,.132,half)
        for (const z of [-.14,.14]) add('panel',black,0,.202,z,.453,.165,.073)
        add('panel',black,0,.276,0,.219,.042,.097)
        for(let n=-1;n<=1;n++)add('brick',glow,n*.062,.302,0,.034,.012,.064,0,0,0,true)
      } else {
        add('disc',color,0,.147,0,.51,.119,.51)
        add('disc',black,0,.213,0,.362,.046,.362)
        add('disc',glow,0,.238,0,.199,.033,.199,0,0,0,true)
        for (let i=0;i<6;i++) {
          const a = i*pi/3
          add('panel',white,Math.cos(a)*.28,.15,Math.sin(a)*.28,.106,.09,.077,0,-a)
        }
      }
    }
  })
  // The pooled mesh may be visited twice per frame in split screen.
  // Absolute time keeps both views in sync, including during replays.
  if(type==='R'){
    const pad=part(key+'pad',base,0,.285,0,add=>{
      add('panel',color,0,0,0,.703,.062,.725)
      add('panel',black,0,.033,0,.587,.017,.612)
      add('arrow',0xaaff65,0,.046,.003,.85,1,.92,0,0,0,true)
      for(let i=0;i<2;i++)add('brick',white,0,.055,-.159-i*.077,.25,.023,.037,0,0,0,true)
    })
    base.userData.animate=(t,armed)=>{pad.position.y=armed ? .284+.026*Math.sin(6*t):.249}
  }else if(type==='T'){
    const spark=part(key+'spark',base,0,.487,0,add=>{
      add('gem',0x79fcff,0,.059,0,.118,.16,.118,0,0,0,true)
      for(const s of sides) {
        add('brick',0x56e8ff,s*.096,.044,0,.17,.024,.024,0,0,-s*.38,true)
        add('brick',white,s*.168,-.007,0,.035,.024,.147,0,0,0,true)
      }
    })
    base.userData.animate=(t,armed)=>{
      spark.visible=armed
      spark.rotation.y=3*t
      spark.scale.y=1+.35*Math.cos(41*t)
    }
  }else if(type==='V'){
    const rotor=part(key+'rotor',base,0,.17,0,add=>{
      add('gem',0xcb80ff,0,.047,0,.205,.246,.205,0,0,0,true)
      for(let n=0;n<6;n++){
        const a=n*pi/3
        add('blade',n%2?white:0xbc68fa,Math.sin(a)*.213,0,Math.cos(a)*.213,.093,.088,.213,0,a+.63,0,true)
      }
    })
    base.userData.animate=(t,armed)=>{rotor.rotation.y=armed?-3*t:0}
  }
  return base
}

export function makeItem(type) {
  const color = {heal:0x66ffa1,speed:0xffeb63,shield:0x71e9ff,trap:0xff9854,unit:0xe699ff}[type]
  return part('item'+type,null,0,0,0,add=>{
    add('chunk',navy,0,.24,0,.484,.48,.484)
    for(const y of [.069,.411]) add('panel',color,0,y,0,.43,.025,.43,0,0,0,true)
    // Symbols on top and both broad faces keep drops readable as they spin.
    for(const angle of [0,-half,-pi]) {
      const stamp = (x,y,w,h,z=0) => add('brick',color,x,.24+y*Math.cos(angle)-.246*Math.sin(angle),.246*Math.cos(angle)+y*Math.sin(angle),w,h,.01,angle,0,z,true)
      if(type==='heal') { stamp(0,0,.077,.248);stamp(0,0,.248,.077) }
      if(type==='speed') for(const x of [-.052,.052]) stamp(x,0,.062,.212,-.49)
      if(type==='unit') { stamp(.02,.043,.083,.187,-.54);stamp(-.02,-.043,.083,.187,-.54) }
      if(type==='trap') for(const x of [-.063,.063]) for(const y of [-.063,.063]) stamp(x,y,.094,.094)
      if(type==='shield') { stamp(0,.029,.22,.154);stamp(0,-.05,.137,.137,pi/4) }
    }
  })
}
