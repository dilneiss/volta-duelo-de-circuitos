import {customLesson,scenarios} from './lab.js'
import {selectedKit} from './armory.js'
import {$,btn,icon,traps} from './common.js'

export const CUSTOM='custom'
export function newLesson(s,index,editing){
 if(index===null)return null
 const slow=s.lab?.slow??true
 if(index!==CUSTOM)return {index,scenario:scenarios[index],events:[],total:scenarios.length,slow}
 const {kit,caps}=selectedKit(s,0),key=s.picks[0]+kit.join('')
 if(s.bench?.key!==key)s.bench={key,cursor:0,lane:Array(7).fill(null)}
 const {lane}=s.bench
 return {index,scenario:customLesson(kit,lane),caps,events:[],editing,bench:s.bench,slow}
}
export function cycleCell(lab,n){
 const {lane}=lab.bench,{kit}=lab.scenario,types=[null,...kit]
 const from=types.indexOf(lane[n])
 for(let i=1;i<=types.length;i++){
  const k=types[(from+i)%types.length]
  if(!k||lane.filter(t=>t===k).length<lab.caps[kit.indexOf(k)]){
   lane[n]=k
   lab.bench.cursor=n
   return
  }
 }
}
const control=(a,label,title)=>btn(a,label,'outline',title)
const examples=()=>control('lab','Exemplos')
const create=()=>control('createcombo','Criar combo','Criar combo com o kit de P1 (B)')
function cells(l){
 return l.bench.lane.map((k,i)=>btn('cell/'+i,'<small>'+(i+1)+'</small>'+(k?icon(k):'+')+'<b>'+(k?traps[k]:'Livre')+'</b>',
  (k?'filled ':'')+(l.bench.cursor===i?'cursor':''),'Casa '+(i+1)+' · '+(k?traps[k]:'Livre'))).join('')
}
export function labPanel(l){
 const {index,total,scenario,editing}=l
 const {custom,kit}=scenario
 const title=custom?scenario.name:'#'+String(index+1).padStart(3,'0')+' &nbsp; · &nbsp; '+scenario.name
 const header='<div class="lab-heading"><small>'+title+'</small><strong id="lab-loss"></strong></div>'
 if(editing)return `<section id="lesson" class="builder">${header}
 <div class="lab-hint">Toque nas casas ou use 1 a 7 para trocar a armadilha. O alvo corre para a direita.</div>
 <div id="lane">${cells(l)}</div>
 <div class="lab-controls">${examples()}${control('usekit','Editar kit')}${control('clearlane','Limpar')}${control('testlane','Testar combo '+icon('right'),'Testar combo (Espaço)')}</div></section>`
 const detonate=custom&&kit.includes('S')?control('trigger','Detonar','Detonar (I)'):''
 return `<section id="lesson">${header}
 <div id="lab-sequence"></div><div class="lab-hint">${scenario.hint}</div>
 <div class="lab-controls">${custom?examples():control('labstep/-1',icon('left'),'Combo anterior')}
 ${control('restart',icon('replay')+' Repetir','Repetir (Espaço)')}${control('speed','0,65×','Velocidade (T)')}
 ${custom?detonate+control('createcombo','Editar pista'):control('usekit','Usar kit')+create()+control('labstep/1','Próximo'+icon('right'),'Próximo combo')}</div></section>`
}

export function updateLab(g,events,l){
 const label=$('#lab-loss')
 if(l.editing){
  if(!label.textContent)label.textContent=l.scenario.placements.length+' / 7'
  $('#lesson [data-act="testlane"]').disabled=!l.scenario.placements.length
  const cells=$('#lane').children
  for(let i=0;i<cells.length;i++)cells[i].classList.toggle('cursor',i===l.bench.cursor)
  return
 }
 for(const e of events)if(['explosion','coil','vortex','spring','pit','force','gas'].includes(e.type))l.events.push(e.device)
 const p=g.players[1]
 const loss=(p.maxHp-p.hp)+' DANO'
 if(label.textContent!==loss)label.textContent=loss
 const speed=$('#lesson [data-act="speed"]'),rate=l.slow?'0,65×':'1×'
 if(speed.textContent!==rate)speed.textContent=rate
 const sequence=$('#lab-sequence')
 const observed=l.events.join('')||(g.t>4?'miss':'ready')
 if(sequence.dataset.observed!==observed){
  sequence.dataset.observed=observed
  sequence.innerHTML=l.events.length?l.events.map(k=>'<span>'+icon(k)+' '+traps[k]+'</span>').join('<i>→</i>'):
    g.t>4?'Nenhuma ativação':'Preparando a sequência…'
 }
}

export function labKeys(l){
 if(l.editing)return '<span><kbd>1–7</kbd> Trocar</span><span><kbd>Espaço</kbd> Testar</span>'
 if(l.scenario.custom)return '<span><kbd>B</kbd> Editar pista</span><span><kbd>Espaço</kbd> Repetir</span>'
 return '<span><kbd>←</kbd> <kbd>→</kbd> Combo</span><span><kbd>T</kbd> Ritmo</span><span><kbd>Espaço</kbd> Repetir</span><span><kbd>B</kbd> Criar</span>'
}

