import {icon,traps,paths} from './common.js'
import {fighters} from './fighters.js'
import {templates} from './armory.js'
import {allEntries as catalog,longRoutes} from './sequences.js'
import {powerRoutes} from './powerRoutes.js'
import {blastRoutes} from './blastRoutes.js'
import {code} from './assessments.js'

Object.assign(paths,{
 tick:'M4 12l5 5L20 6',copy:'M9 9h12v12H9z M15 6V3H3v12h3',
 rotate:'M20 12a8 8 0 1 1-2.34-5.66L21 10 M21 3v7h-7',
 pin:'M12 2v5m0 10v5M2 12h5m10 0h5 M12 5a7 7 0 1 1 0 14 7 7 0 1 1 0-14 M12 11v2',
 find:'M10 3a7 7 0 1 1 0 14 7 7 0 0 1 0-14 M15 15l6 6',
 flag:'M5 22V3h12l-2 4 3 5H5',
 reset:'M3 3v6h6 M3 9a9 9 0 1 1 0 6',
 list:'M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1'
})
const button=(key,label,title='',cls='')=>'<button data-test="'+key+'" class="'+cls+'"'+(title?' title="'+title+'" aria-label="'+title+'"':'')+'>'+label+'</button>'
const option=(val,label)=>'<option value="'+val+'">'+label+'</option>'
const pilotSelect=(id,name,pick)=>'<label>'+name+'<select id="td-p'+id+'">'+fighters.map((f,i)=>'<option value="'+i+'"'+(pick===i?' selected':'')+'>'+f.name+'</option>').join('')+'</select></label>'
const kitKey=kit=>[...kit].sort().join('')
const fold=text=>text.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const index=catalog.map(entry=>{
 const key=kitKey(entry.kit)
 const pilots=fighters.filter(p=>kitKey(p.kit)===key).map(p=>p.name)
 const sets=templates.filter(([,k])=>kitKey(k)===key).map(([label])=>label)
 return {entry,key,pilots,sets,search:fold([entry.name,entry.power?'amplificação amplificada potência direção alcance direcionais':entry.blast?'explosivo explosões série arremesso voo':'',entry.kit.join(''),...entry.kit.map(k=>traps[k]),...pilots,...sets].join(' '))}
})
export function findEntries(query='',group='all',records={},currentKit=[]){
 const q=fold(query.trim()).replace(/^#/,'')
 const number=/^\d+$/.test(q)?+q:null
 const matchPilot=group==='pilot'&&fighters.some(f=>fold(f.name)===q)
 const matchSet=group==='sets'&&templates.some(([name])=>fold(name)===q)
 const words=q.split(/\s+/)
 return index.filter(({entry:e,key,pilots,sets,search})=>{
  if(matchPilot&&!pilots.some(name=>fold(name)===q))return false
  if(matchSet&&!sets.some(name=>fold(name)===q))return false
  const codeMatch=/^[msbfpgrtv]{3}$/.test(q)&&kitKey(q.toUpperCase())===key
  if(number!==null?e.id!==number:!codeMatch&&!words.every(w=>search.includes(w)))return false
  const status=records[e.id]?.status||'pending'
  switch(group){
   case 'all':return true
   case 'long':return e.long
   case 'blast':return e.blast&&!e.power
   case 'power':return e.power
   case 'guided':return e.id<=8
   case 'kits':return !e.long&&e.id>8
   case 'pilot':return !e.long&&e.id>8&&pilots.length>0
   case 'sets':return !e.long&&e.id>8&&sets.length>0
   case 'mine':return !e.long&&e.id>8&&key===kitKey(currentKit)
   default:return group===status
  }
 }).map(item=>item.entry)
}
export function listMarkup(items,records){
 return items.map(e=>{
  const status=records[e.id]?.status||'pending'
  const mark=status==='approved'?'tick':status==='adjust'?'flag':'play'
  const mines=e.layout.filter(t=>t.type==='M').length
  const bombs=e.layout.filter(t=>t.type==='B').length
  const extras=[...new Set(e.layout.map(t=>t.type).filter(t=>t!=='B'))].map(k=>traps[k])
  const summary=e.power?bombs+(bombs===1?' bomba':' bombas')+' · '+extras.join(' · '):
   e.blast?mines+' minas · '+(mines===e.layout.length?mines*3+' casas':e.layout.length+' armadilhas'):e.long?e.layout.length+' armadilhas · '+e.kit.map(k=>traps[k]).join(' · '):e.layout.map(a=>traps[a.type]).join(' · ')
  return '<div class="td-row" data-id="'+e.id+'" data-status="'+status+'">'+
   button('run/'+e.id,'<b>'+code(e.id)+'</b><span><strong>'+e.name+'</strong><small>'+summary+'</small></span>'+icon(mark),'Testar '+code(e.id)+' · '+e.name+' · '+summary,'td-run')+
   button('place/'+e.id,icon('pin'),'Posicionar '+code(e.id),'td-pin')+'</div>'
 }).join('')||'<p class="td-empty">Nenhuma sequência encontrada. Tente outro número ou filtro.</p>'
}
export function panelMarkup(picks,muted){
 const filters=[['all','Todas as sequências'],['power','Bombas direcionais'],['blast','Explosões em série'],['long','Combos longos'],['guided','8 demonstrações'],['kits','84 kits completos'],['pilot','Kits de pilotos'],['sets','Kits prontos'],['mine','Kit atual de P1'],['pending','Pendentes'],['approved','Aprovados'],['adjust','Para ajustar']]
 return `<header class="td-header">
  ${button('exit',icon('back')+'<span>Voltar</span>','Voltar ao menu (Esc)')}
  <h1>Testes de combos</h1><div id="td-count"></div>
  ${button('mute',icon(muted?'muted':'sound'),'Alternar som')}${button('full',icon('full'),'Tela cheia')}
 </header>
 <div class="td-body">
  <aside class="td-library">
   <div class="td-filters">
    <div class="td-label">Sequências <span id="td-total"></span></div>
    ${button('powers',icon('B')+' Bombas direcionais <strong>'+powerRoutes.length+'</strong>','Filtrar bombas direcionais')}
    ${button('blasts',icon('M')+' Explosões em série <strong>'+blastRoutes.length+'</strong>','Filtrar explosões em série')}
    ${button('longs',icon('F')+' Combos longos <strong>'+longRoutes.length+'</strong>','Filtrar combos longos')}
    <label class="td-search">${icon('find')}<input type="search" autocomplete="off" placeholder="Nº, armadilha ou piloto" aria-label="Buscar por número, armadilha ou piloto" id="td-query"></label>
    <select id="td-filter" aria-label="Filtrar sequências">${filters.map(f=>option(...f)).join('')}</select>
   </div>
   <div id="td-entries" aria-label="Lista de sequências"></div>
   <div class="td-hint">${icon('play')} Testar ${icon('pin')} Posicionar</div>
  </aside>
  <section class="td-board">
   <div class="td-title">${button('list',icon('list'),'Ver sequências')}<span id="td-id"></span><h2 id="td-name"></h2><b id="td-state"></b></div>
   <div id="td-arena"></div>
   <div class="td-tools">
    <div id="td-instruction"></div>
    <div class="td-actions">
     ${button('place',icon('pin')+'<span>Posicionar</span>','Posicionar o kit (P)')}
     ${button('rotate',icon('rotate')+'<span>Girar</span>','Girar 90° (R)')}
     ${button('reset',icon('reset'),'Restaurar posição inicial')}
     ${button('tempo','1×','Velocidade do teste')}
     ${button('pause',icon('pause'),'Pausar ou continuar (Espaço)')}
     ${button('play',icon('play')+' Testar','','td-primary')}
    </div>
   </div>
  </section>
  <aside class="td-review">
   <div class="td-pilots">${pilotSelect(0,'Piloto',picks[0])}${pilotSelect(1,'Alvo',picks[1])}</div>
   <section class="td-plan">
    <div class="td-label">Posições <span id="td-angle"></span></div>
    <div id="td-devices"></div>
    <div id="td-aim"><span>${icon('rotate')} Gire cada bomba</span><div id="td-faces"></div></div>
    <div class="td-forecast" role="status"><b id="td-verdict"></b><p id="td-reason"></p></div>
    <div class="td-metrics">
     <div><small>Previsto</small><b id="td-estimate"></b></div><div><small>Dano real</small><b id="td-actual"></b></div>
    </div>
    <div id="td-order"></div>
    <div class="td-flight"><b id="td-landing"></b>${button('boost',icon('B')+' Impulso','Avançar até a próxima onda de bombas (I)')}${button('land',icon('play')+' Próximo pouso','Avançar até o próximo pouso (N)')}</div>
    <div id="td-track"><div></div></div>
   </section>
   <section class="td-rating">
    <div class="td-label">Avaliação <span id="td-status"></span></div>
    <div class="td-judge">${button('approve',icon('tick')+' Aprovar')}${button('adjust',icon('flag')+' Ajustar')}</div>
    <textarea id="td-note" rows="2" maxlength="500" placeholder="Sua observação para este combo…" aria-label="Observação para o combo"></textarea>
    <div class="td-copy">${button('copy',icon('copy')+' Copiar feedback')}${button('batch',icon('list'),'Copiar todas as avaliações')}</div>
    <small id="td-saved" aria-live="polite"></small>
    ${button('next','Próximo pendente '+icon('right'),'Testar próximo pendente','td-next')}
   </section>
  </aside>
 </div>
 <dialog id="td-export"><h3>Feedback</h3><textarea readonly aria-label="Texto do feedback"></textarea><p>Selecione e copie o texto.</p>${button('close','Fechar')}</dialog>`
}
