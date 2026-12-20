import {navigation} from './maps.js'
import {scenarios} from './lab.js'

export const TEST_ANCHOR={x:6,y:8,r:0}

// The test deck uses the same tile and navigation interfaces as a normal duel.
// The open strip between both sets of columns makes rotations easy to inspect.
export function buildTestMap() {
  const w=17
  const index=(x,y)=>x<0||y<0||x>=w||y>=w?-1:x+y*w
  const tiles=Array.from({length:w*w},(_,i)=>{
    const x=i%w,y=Math.floor(i/w)
    const u=Math.min(x,w-1-x),v=Math.min(y,w-1-y)
    const wall=!u||!v||(v===2&&(u===3||u===4))||(v===1&&u===4)
    return {x,y,kind:wall?'wall':'floor',z:0,dx:0,dy:0}
  })
  const at=(x,y)=>tiles[index(Math.round(x),Math.round(y))]??null
  const height=()=>0
  const dirs=[[1,0],[0,1],[-1,0],[0,-1]]
  const edges=tiles.map(({kind,x,y})=>dirs.map(([dx,dy])=>
    kind==='floor'&&at(x+dx,y+dy)?.kind==='floor'?index(x+dx,y+dy):-1))
  return {
    id:36,name:'Pista de testes',theme:'Eclipse',themeId:6,accent:'#9987ff',variant:1,
    compact:true,w,h:w,tiles,at,height,pads:[],drops:[],hazards:[],
    spawns:[{x:8,y:4},{x:3,y:8}],...navigation(w,tiles,at,index,edges,height)
  }
}

// Import the original teaching patterns verbatim, relative to their first trap.
function guided(id,code){
  const {name,kit,placements,switchAt,hint}=scenarios.find(s=>s.kit.join('')===code)
  const anchor=placements[0][1]
  const layout=placements.map(([type,x])=>({type,dx:x-anchor,dy:0}))
  return {id,name,kit:[...kit],layout,hint,...(switchAt==null?{}:{switchAt:switchAt-anchor})}
}

function plan(id,name,first,second,third,switchAt) {
  const layout=[[first,0],second,third].map(([type,dx,dy=0])=>({type,dx,dy}))
  return {id,name,kit:layout.map(t=>t.type),layout,...(switchAt==null?{}:{switchAt})}
}

// Permanent identifiers. Entries 9–92 each use one distinct three-device set.
// Offsets are in cells, positive X towards the landing, positive Y to the right.
export const catalog=[
  guided(1,'RMB'),guided(2,'TVB'),guided(3,'FPT'),guided(4,'VMP'),
  guided(5,'TBG'),guided(6,'FRM'),guided(7,'SBM'),guided(8,'FPG'),
  plan( 9,'Triângulo de fogo', 'M',['S',0,-1],['B',-1]),
  plan(10,'Trilho minado',     'F',['M',3],['S',3,-1]),
  plan(11,'Saída minada',      'P',['M',1],['S',2]),
  plan(12,'Cortina de fogo',   'M',['S',0,1],['G',3]),
  plan(13,'Pouso explosivo',   'R',['M',3],['S',4]),
  plan(14,'Ignição elétrica',  'T',['M',-1,1],['S',0,-1]),
  plan(15,'Centro minado',     'V',['M',-1],['S',-1,-1]),
  plan(16,'Trilho de bombas',  'F',['M',3],['B',2]),
  plan(17,'Armadilha na saída','P',['M',1],['B',0,-1]),
  plan(18,'Fumaça e estilhaços','M',['B',-1],['G',5]),
  plan(19,'Pavio sob o salto', 'R',['M',3],['B',2]),
  plan(20,'Carga cruzada',     'T',['M',-1,-1],['B',1]),
  plan(21,'Atração explosiva', 'V',['M',-1],['B',-2]),
  plan(22,'Queda no trilho',   'F',['P',2],['M',3]),
  plan(23,'Corredor tóxico',   'F',['M',3],['G',6]),
  plan(24,'Salto no trilho',   'R',['F',3],['M',5]),
  plan(25,'Trilho elétrico',   'F',['T',3],['M',2,-1]),
  plan(26,'Tração e impacto',  'F',['V',3],['M',2]),
  plan(27,'Saída tóxica',      'P',['M',1],['G',0,1]),
  plan(28,'Salto no fosso',    'R',['P',3],['M',4]),
  plan(29,'Choque na saída',   'P',['T',1],['M',0,-1]),
  plan(30,'Fosso no remoinho', 'V',['P',-1],['M',1]),
  plan(31,'Pouso na névoa',    'R',['M',3],['G',6]),
  plan(32,'Carga tóxica',      'T',['M',-1,-1],['G',1,3]),
  plan(33,'Espiral minada',    'V',['M',-1],['G',2]),
  plan(34,'Pouso eletrizado',  'R',['T',3],['M',2]),
  plan(35,'Catapulta minada',  'V',['R',-1],['M',2]),
  plan(36,'Campo magnético',   'V',['T',-1],['M',-2,-1]),

  plan(37,'Carga no trilho',   'F',['S',3],['B',2]),
  plan(38,'Carga no fosso',    'P',['S',0,-1],['B',1]),
  plan(39,'Ignição na névoa',  'S',['B',-1],['G',-2]),
  plan(40,'Salto com pavio',   'R',['S',3],['B',2]),
  plan(41,'Descarga dupla',    'T',['S',0,1],['B',-1]),
  plan(42,'Pavio na espiral',  'V',['S',0,-1],['B',-1]),
  plan(43,'Fosso detonado',    'F',['P',3],['S',3,-1]),
  plan(44,'Trilho de fumaça',  'F',['S',3],['G',0,1],2.4),
  plan(45,'Salto remoto',      'F',['R',1],['S',4]),
  plan(46,'Freio elétrico',    'F',['T',3],['S',2,1]),
  plan(47,'Impacto no centro', 'F',['V',3],['S',3,1]),
  plan(48,'Cerco tóxico',      'P',['S',0,1],['G',0,-3]),
  plan(49,'Queda detonada',    'R',['P',3],['S',3,1]),
  plan(50,'Saída sob tensão',  'P',['T',1],['S',2]),
  plan(51,'Disparo no fosso',  'V',['P',-1],['S',-1,-1]),
  plan(52,'Gatilho na névoa',  'R',['S',3],['G',6]),
  plan(53,'Fumaça elétrica',   'T',['S',0,1],['G',0,-1]),
  plan(54,'Centro tóxico',     'V',['S',0,1],['G',0,-3]),
  plan(55,'Salto sob tensão',  'R',['T',3],['S',2]),
  plan(56,'Catapulta remota',  'V',['R',-1],['S',2]),
  plan(57,'Gatilho magnético', 'V',['T',-1],['S',-1,1]),

  // A bomb needs an explosive or coil to start. Unprimed examples deliberately
  // leave it in the lane so the forecast can explain the missing trigger.
  plan(58,'Bomba no trilho',   'F',['P',3],['B',2]),
  plan(59,'Névoa na parede',   'F',['G',7],['B',4]),
  plan(60,'Salto sobre a carga','R',['F',3],['B',1]),
  plan(61,'Ignição no trilho', 'F',['T',2],['B',1]),
  plan(62,'Trilho magnético',  'F',['V',3],['B',2]),
  plan(63,'Fosso na fumaça',   'P',['G',1],['B',0,-1]),
  plan(64,'Salto sobre a bomba','R',['P',3],['B',2]),
  plan(65,'Pavio elétrico',    'P',['T',1],['B',1,-1]),
  plan(66,'Queda na espiral',  'V',['P',-1],['B',-2]),
  plan(67,'Salto na fumaça',   'R',['G',3],['B',2]),
  plan(68,'Névoa sob tensão',  'T',['B',-1],['G',1]),
  plan(69,'Névoa em espiral',  'V',['G',1],['B',-1]),
  plan(70,'Ignição no pouso',  'R',['T',3],['B',2]),
  plan(71,'Catapulta e carga', 'V',['R',-1],['B',2]),
  plan(72,'Bobina na espiral', 'V',['T',-1],['B',-2]),

  plan(73,'Trilho para o gás', 'F',['P',2],['G',1]),
  plan(74,'Pouso no impulso',  'R',['F',3],['P',5]),
  plan(75,'Barreira elétrica', 'F',['P',2],['T',3]),
  plan(76,'Funil para o fosso','F',['V',3],['P',2]),
  plan(77,'Salto na nuvem',    'F',['R',2],['G',5]),
  plan(78,'Trilho sob tensão', 'F',['T',2],['G',2,1]),
  plan(79,'Funil tóxico',      'F',['V',3],['G',2]),
  plan(80,'Trilho de choque',  'R',['F',3],['T',4]),
  plan(81,'Funil de lançamento','F',['V',3],['R',2]),
  plan(82,'Funil elétrico',    'F',['V',3],['T',2]),
  plan(83,'Fosso na nuvem',    'R',['P',3],['G',2]),
  plan(84,'Prisão elétrica',   'P',['T',1],['G',0,1]),
  plan(85,'Fosso sufocante',   'V',['P',-1],['G',-2]),
  plan(86,'Queda sob tensão',  'R',['P',3],['T',4]),
  plan(87,'Catapulta e queda', 'V',['R',-1],['P',2]),
  plan(88,'Espiral de choque', 'V',['P',-1],['T',1]),
  plan(89,'Arco elétrico',     'R',['T',3],['G',2]),
  plan(90,'Catapulta tóxica',  'V',['R',-1],['G',2]),
  plan(91,'Espiral tóxica',    'V',['T',-1],['G',-2]),
  plan(92,'Catapulta elétrica','V',['R',-1],['T',2])
]
