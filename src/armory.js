import {fighters} from './fighters.js'

export const deviceCatalog={
 M:{name:'Mina',max:3,kind:'Direcional',hint:'Ao pisar, o alvo voa três casas na direção do plantio. Aponte para a próxima mina.'},
 S:{name:'Detonador',max:2,kind:'Manual',hint:'Acione todos os seus detonadores de longe. Saia do raio antes de ativar.'},
 B:{name:'Bomba',max:4,kind:'Direcional',hint:'Uma explosão acende a bomba. Ao atingir um alvo lançado, ela desvia o pouso duas casas na direção da seta.'},
 F:{name:'Impulso',max:3,kind:'Direcional',hint:'Desliza pela faixa até bater ou acionar outra armadilha. Plante virado para o destino.'},
 P:{name:'Fosso',max:3,kind:'Contato',hint:'Prende por 3 segundos. Aproveite para atirar ou liberar gás.'},
 G:{name:'Gás',max:2,kind:'Temporizada',hint:'Após 2,5 segundos, cria uma nuvem tóxica que afeta ambos os pilotos.'},
 R:{name:'Mola',max:3,kind:'Direcional',hint:'Lança o rival por três casas. Ele pode passar sobre armadilhas e aciona a da chegada.'},
 T:{name:'Bobina',max:2,kind:'Elétrica',hint:'Atordoa e dispara minas, bombas, detonadores e outras bobinas a até duas casas.'},
 V:{name:'Vórtice',max:2,kind:'Proximidade',hint:'Puxa o rival por até 2,35 casas. Plante uma mina no caminho. Use o radar para se aproximar.'}
}
export const templates=[
 ['Salto minado','RMB'],['Circuito','TVB'],['Contenção','FPT'],
 ['Atração','VMP'],['Sobrecarga','TBG'],['Corredor','FMG']
]
export const validKit=kit=>Array.isArray(kit)&&kit.length===3&&new Set(kit).size===3&&[...kit].every(k=>typeof k==='string'&&Object.prototype.hasOwnProperty.call(deviceCatalog,k))
export function getLoadout(index,override,longChains=false){
 const pilot=fighters[index]
 const kit=[...(validKit(override)?override:pilot.kit)]
 const caps=kit.map(k=>{
  const base=pilot.caps[pilot.kit.indexOf(k)]??deviceCatalog[k].max
  if(longChains&&(k==='F'||k==='M'))return Math.max(24,base)
  if(longChains&&(k==='R'||k==='B'))return Math.max(12,base)
  return base
 })
 return {kit,caps}
}
export const isCircuit=s=>!!s.circuit&&(s.mode==='cpu'||s.mode==='local')
export function selectedKit(s,id){
 const index=s.picks[id]
 if(isCircuit(s))return getLoadout(index,s.circuit==='power'?['M','B','R']:['F','R','M'],true)
 const override=s.mode==='story'&&id===1?null:s.custom?.[id+'-'+index]
 return getLoadout(index,override)
}
export function sequenceHint(kit){
 const has=k=>kit.includes(k)
 if(has('B')&&!kit.some(k=>'MST'.includes(k)))return 'Sem gatilho próprio. A bomba dependerá de uma explosão rival.'
 if(has('M')&&has('B'))return 'Aponte a mina e a bomba na mesma direção para lançar o alvo por cinco casas. Vire a bomba para desviar o voo.'
 if(has('R')&&has('M'))return 'Plante a mina três casas à frente da mola para atingir o rival na aterrissagem.'
 if(has('V')&&has('M'))return 'Deixe uma mina a uma casa do vórtice para interceptar quem for puxado.'
 if(has('V')&&has('T'))return 'Coloque a bobina entre o rival e o vórtice para paralisar durante a atração.'
 if(has('T')&&has('B'))return 'Monte uma linha de bombas a partir da bobina. Cada salto leva 0,12 s.'
 if(has('F')&&has('P'))return 'Aponte um painel de impulso para o fosso e ataque enquanto o rival está preso.'
 if(has('F')&&has('M'))return 'Coloque a mina na direção do impulso, mantendo a faixa livre.'
 if(has('P')&&has('G'))return 'Solte gás ao lado do fosso para prolongar o dano.'
 if(has('B')&&has('S'))return 'Ligue as bombas ao detonador e recue antes de iniciar a reação.'
 if(has('M'))return 'Vire para o destino e plante. A mina lança o rival três casas até a próxima armadilha.'
 return 'Combine controle de terreno com ataques à distância.'
}
