import {arenas} from './maps.js'
import {createGame, deploy} from './sim.js'
import {templates, validKit, sequenceHint} from './armory.js'

// Coordinates are tile centres on the same level corridor of compact Quadrante.
// Repeated devices spend separate charges from the selected pilot's real stock.
function lesson(code, hint, placements, name, switchAt) {
  return {name:name ?? templates.find(([,kit])=>kit===code)[0],
    kit:[...code], hint, placements, switchAt}
}
export const scenarios = [
  lesson('RMB','A mola lança o alvo três casas até a mina. A bomba acrescenta duas casas ao segundo salto, que chega a cinco.',
    [['R',7],['M',10],['B',11]]),
  lesson('TVB','O vórtice puxa o alvo para a bobina. O choque detona a bomba.',
    [['V',9],['T',8],['B',7]]),
  lesson('FPT','O impulso alinha o alvo com o fosso e o prende por três segundos.',
    [['F',7],['P',11]]),
  lesson('VMP','Coloque a mina entre o alvo e o vórtice para interceptar a atração.',
    [['V',9],['M',8]]),
  lesson('TBG','A bobina dispara duas bombas. A primeira lança o alvo e a segunda desloca o ponto de pouso em duas casas.',
    [['T',7],['B',6],['B',8]]),
  lesson('FRM','Aponte o impulso para a mola e deixe a mina na aterrissagem.',
    [['F',7],['R',9],['M',12]],'Salto em série'),
  lesson('SBM','O detonador lança o alvo para trás. A bomba aponta para a frente e reduz o salto a uma casa.',
    [['S',9],['B',8]],'Controle remoto',8.15),
  lesson('FPG','Prenda o alvo no fosso durante a contagem do gás para prolongar o dano.',
    [['F',8],['P',11],['G',10]],'Nuvem tóxica')
]

export function customLesson(kit,lane) {
  if (!validKit(kit)) throw new RangeError('Escolha três armadilhas diferentes.')
  const placements=[]
  for (let i=0;i<7;i++) if (kit.includes(lane[i])) placements.push([lane[i],i+6])
  const types=placements.map(([type])=>type)
  let hint='O alvo corre para a direita. Mude a posição das armadilhas e compare o dano.'
  if (types.includes('S')) hint='Acione o detonador com I quando o alvo entrar no raio da explosão.'
  else if (types.includes('B') && !types.some(t=>'MT'.includes(t))) {
    hint='A bomba sozinha não explode. Adicione uma mina, uma bobina ou um detonador.'
  } else if (types.includes('M')&&types.includes('B')) hint='A mina lança o alvo três casas. Cada bomba que o atingir no ar soma duas casas à direita.'
  else if (types.includes('R')) hint='A mola salta três casas. Experimente pôr uma armadilha na chegada.'
  else if (new Set(types).size>1) hint=sequenceHint(types)
  return {name:'Sua sequência',kit:[...kit],hint,placements,custom:true}
}

export function createLab(index, picks=[0,1], lesson=scenarios[index]) {
  const {kit,placements,custom}=lesson
  const map=arenas[6].build({compact:true})
  // Isolate trap damage and keep the final reading stable between replays.
  map.hazards=[]
  map.drops=[]
  const g=createGame({map,fighters:picks,kits:[kit],seconds:3600})
  const [owner,target]=g.players
  // Keep P1 outside the gas radius even when it occupies a central tile.
  Object.assign(owner,{x:custom?9:8.4,y:custom?6.4:7,dx:1,dy:0})
  Object.assign(target,{x:custom?4:6,y:9,dx:1,dy:0})
  for (const [type,x] of placements) deploy(g,owner,{type,x,y:9},type!=='G')
  // Gas uses its normal fuse. Setup is not a player action.
  owner.stats.placed=0
  g.events=[]
  owner.dx=0
  owner.dy=1
  return g
}

export function labInput(g,index,lesson=scenarios[index],detonate=false) {
  const {placements,switchAt,custom}=lesson
  if (custom) {
    const target=g.players[1]
    // Poison ticks and missed blasts leave the runner in control. After a
    // launch, stun or knockdown, the demonstration ends where physics took it.
    if (target.x>=13 || !['idle','move'].includes(target.state)) g.labStopped=true
    const run=g.tick>=42 && !g.labStopped
    return [detonate?{switch:true}:{},run?{x:1}:{}]
  }
  // Allow time to inspect the lane. Once a trap fires, let physics take over.
  if (g.tick<42 || g.traps.length<placements.length) return [{},{}]
  if (switchAt!=null && g.players[1].x>=switchAt) return [{switch:true},{}]
  return [{},{x:1}]
}
