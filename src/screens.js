import {fighters} from './sim.js'
import {planCircuits} from './circuits.js'
import {selectedKit,isCircuit} from './armory.js'
import {armoryPage} from './loadout.js'
import {arenas} from './maps.js'
import {$,$$,icon,drawMap,colors,traps,two,clock,btn} from './common.js'
export const story=[
 ['Maré de partida',3,0,'Névoa','O cabo submarino caiu. Só uma das nossas equipes vai passar pelo bloqueio.','Vença Névoa e restabeleça a primeira conexão.'],
 ['Ruído no canal',2,9,'Brisa','Interceptaram seu sinal. Se quiser subir à torre, descubra por onde eu passei.','Atravesse as linhas de impulso e derrote Brisa.'],
 ['Carga pesada',1,19,'Lastro','Você ouve o estalo do detonador? É a última coisa que vai ouvir aqui.','Saia do raio das bombas e vença Lastro.'],
 ['Acima das nuvens',6,13,'Ápice','O sinal vem da central. Alguém está desligando os geradores por dentro.','Derrube Ápice para abrir a rota de manutenção.'],
 ['Curto-circuito',7,27,'Titan','Se eu liberar a rede agora, a sobrecarga chega a toda a costa.','Vença Titan e redirecione a energia.'],
 ['Última volta',8,35,'Íris','Um duelo pela chave da rede. Se você vencer, devolvemos a luz à cidade.','Derrote Íris e reconecte o arquipélago.']
]
export const quotes=['A corrente sempre encontra um caminho.','Um impacto basta.','Você piscou. Eu passei.','Toda rota deixa um rastro.','Ninguém passa pelo meu bloqueio.','Achei a abertura.','Um passo acima.','O chão ainda está tremendo.','Agora a cidade acende.']
export const defaults={minutes:5,compact:false,cpu:2,hp1:100,hp2:100,units:3,preset:false,signs:true,life:true,split:true,transparent:true,shake:!matchMedia('(prefers-reduced-motion: reduce)').matches,zoom:0,music:40,sfx:80,mute:false}
export const rules=[
 ['minutes','Duração',[1,3,5,7,10,15,30,60],v=>v+' min'],['cpu','Nível da CPU',[1,2,3],v=>['','Iniciante','Normal','Veterano'][v]],
 ['hp1','Vida de P1',[50,75,100,125,150,200],v=>v+'%'],['hp2','Vida de P2 / CPU',[50,75,100,125,150,200],v=>v+'%'],
 ['units','Especiais iniciais',[0,1,2,3,4,5]],['preset','Armadilhas iniciais'],['split','Dividir tela contra CPU'],['life','Barras de vida'],['zoom','Câmera',[0,1,2],v=>['Normal','Próxima','Aberta'][v]],['transparent','Paredes translúcidas'],['signs','Sinais de armadilha'],['shake','Impacto visual'],
 ['compact','Tamanho da arena',[false,true],v=>v?'Compacta':'Ampliada'],
 ...[['sfx','Efeitos'],['music','Trilha sonora']].map(([k,n])=>[k,n,Array.from({length:11},(_,i)=>10*i),v=>v+'%'])
]
export const cycle=(a,k,n=1)=>(a+n+k)%n
export function adjust(o,k,d){
 const [, ,choices]=rules.find(a=>a[0]===k)
 o[k]=choices?choices[cycle(choices.indexOf(o[k]),d,choices.length)]:!o[k]
}
const menu=[['cpu','Duelo contra CPU'],['local','Dois jogadores'],['story','Campanha'],['tutorial','Treino livre'],['tests','Testes de combos'],['records','Recordes'],['options','Opções']]
const wordmark=`<svg class="wordmark" viewBox="0 0 552 130" aria-label="Volta" fill="currentColor">
 <g transform="translate(30 4) skewX(-13)" fill-rule="evenodd">
 <path d="M0 0H44L62 78L86 0H128L78 118H32Z"/>
 <path d="M146 0H216L232 17V96L211 118H137L121 101V23ZM163 30V87H191V30Z"/>
 <path d="M242 0H284V85H330V118H242Z"/>
 <path d="M300 0H417V33H380V118H338V33H300Z"/>
 <path d="M382 118L433 0H489L524 118H481L477 98H434L426 118ZM461 31L445 70H472Z"/>
 </g><path d="M402 74h51l-4 8h-51z" fill="#111b33"/></svg>`
const brand='<span class="badge"><b></b><b></b><b></b></span> CIRCUITO ATLÂNTICO'
const back=()=>btn('back',icon('back')+' Voltar','back')
const next=(act='start',caption='Iniciar duelo')=>btn(act,caption+icon('right'),'primary')
const swap=(k,v,cls='')=>'<div class="swap '+cls+'">'+btn(k+'/-1',icon('left'),'arrow','Anterior')+'<b>'+v+'</b>'+btn(k+'/1',icon('right'),'arrow','Próximo')+'</div>'
const hints='<span><kbd>↑</kbd> <kbd>↓</kbd> Navegar</span><span><kbd>Enter</kbd> Confirmar</span><span><kbd>Esc</kbd> Voltar</span>'
const tag=s=>'<span class="tag">'+s+'</span>'
export function scenery(){
 let s='',lights=''
 for(let i=0;i<96;i++){
  const x=i*14,h=30+Math.sin(i**2+2)*32+(i%7)*12
  s+='<path d="M'+x+' 200v-'+h+'h4v-6h6v6h6V200z"/>'
  if(i%4===0)lights+='<rect fill="#ff6655" width="2" height="3" x="'+(x+4)+'" y="'+(189-h)+'"/>'
 }
 $('#city').innerHTML='<svg preserveAspectRatio="none" viewBox="0 0 1344 200" fill="#152343">'+s+lights+'</svg>'
 $('.sparks').innerHTML=Array.from({length:65},(_,i)=>'<i style="left:'+((i*37)%103)+'%;top:'+((i*i*31)%101)+'%;animation-delay:-'+(i%15)+'s"></i>').join('')
}
function pilot(s,id,locked){
 const idx=s.picks[id],p=fighters[idx],{kit,caps}=selectedKit(s,id)
 const edit=isCircuit(s)?'<small class="fixed-kit circuit-kit">Kit temporário · <span></span></small>':locked?'<small class="fixed-kit">Kit da campanha</small>':btn('editkit/'+id,icon('edit')+' Editar kit','edit-kit')
 return `<section class="pilot" style="--pc:${colors[id]}"><div class="bio"><span class="num">${two(idx+1)}</span><div class="portrait" data-idx="${idx}" data-side="${id}"></div></div>
 ${locked?'<h3>'+p.name+'</h3>':swap('fighter'+id,p.name,'choose')}
 <div class="facts"><small>VIDA <b>${p.hp}</b></small><small>VEL. <b>${p.speed.toLocaleString('pt-BR',{maximumFractionDigits:2})}</b></small><small>ARMA <b>${p.weapon}</b></small></div>
 <div class="gear">${kit.map((k,i)=>'<span>'+icon(k)+traps[k]+' ×'+caps[i]+'</span>').join('')}</div>${edit}</section>`
}
function setup(s){
 const {arena,mode,o,stage}=s
 const a=arenas[arena],campaign=mode==='story',solo=mode!=='local',train=mode==='tutorial'
 const episode=story[stage]
 const circuit=train||campaign?'':[
  ['circuit','F','Combos longos','Começar com rotas de painéis, molas e minas'],
  ['blast','M','Explosivos','Começar com minas que lançam o rival três casas até a próxima explosão'],
  ['power','B','Bombas','Combinar minas, bombas direcionais e molas em uma rota pronta']
 ].map(([action,type,label,hint])=>btn(action,icon(type)+label+'<b>'+(s.circuit===action?'Sim':'Não')+'</b>',
   'outline circuit-switch',hint)).join('')
 return `<div class="setup">
 <div>${tag('P1 &nbsp; / &nbsp; SEU PILOTO')}${pilot(s,0)}</div>
 <div class="location">${tag('ARENA '+two(arena+1)+' / '+arenas.length+' &nbsp; · &nbsp; <span id="dimensions"></span>')}
 <div class="preview" style="--accent:${a.accent}"><canvas width="360" height="360" id="preview"></canvas></div>
 ${campaign?'<h3>'+a.name+'</h3>':swap('arena',a.name)}
 <div class="setting size">Área${swap('rule/compact',o.compact?'Compacta':'Ampliada')}</div>
 ${campaign?'<p><strong>'+episode[3]+'</strong> &nbsp; “'+episode[4]+'”</p><p>'+episode[5]+'</p>':
 train?'<p>Todos os pilotos estão disponíveis. Avalie os kits na pista de testes.</p>'+btn('tests',icon('aim')+' Testes de combos','edit-kit lab-entry'):
 '<div class="setting">Tempo'+swap('rule/minutes',o.minutes+' min')+'</div>'+(solo?'<div class="setting">CPU'+swap('rule/cpu',rules[1][3](o.cpu))+'</div>':'<small>TECLADO LOCAL OU CONTROLES</small>')}
 </div>
 <div>${tag(train?'ALVO DE TREINO':solo?'CPU &nbsp; / &nbsp; ADVERSÁRIO':'P2 &nbsp; / &nbsp; RIVAL')}${pilot(s,1,campaign)}</div></div>
 <div class="actions">${btn('help',icon('tutorial')+' Controles','outline')}${circuit}${train?btn('lab',icon('lab')+' Laboratório de combos','outline lab-entry'):''}${next('start',train?'Iniciar treino':campaign?'Iniciar etapa':'Iniciar duelo')}</div>`
}
function settings(o){
 return '<div class="rules">'+rules.map(([k,n,choices,fmt])=>'<div class="setting">'+n+swap('rule/'+k,fmt?fmt(o[k]):choices?o[k]:o[k]?'Sim':'Não')+'</div>').join('')+'</div><div class="actions">'+btn('reset','Restaurar padrão','outline')+next('back','Concluído')+'</div>'
}
export function guide(){
 return `<div class="guide"><section><h3>Comandos</h3><table><thead><tr><th>Ação</th><th>P1</th><th>P2</th><th>Controle</th></tr></thead><tbody>
 ${[['Mover','WASD','Setas','Analógico'],['Atirar / golpear','J','1','B'],['Plantar','K','2','X'],['Escanear','L','3','Y'],['Detonar','I','5','A'],['Especial','U','0','RT'],['Trocar','Q / E','7 / 9¹','LB / RB'],['Câmera','C','C','R3'],['Pausa','Esc','Esc','Start']].map(row=>'<tr>'+row.map(c=>'<td>'+c+'</td>').join('')+'</tr>').join('')}</tbody></table><p>¹ No teclado numérico, use 4 e 6. Em dupla, o primeiro controle assume P2. Com dois controles, cada um assume um piloto.</p></section>
 <section><h3>Domine a arena</h3>
 <p>Vença zerando a vida rival ou termine com a maior porcentagem. A mira é automática com visão livre. Segure o especial por 0,75 s.</p>
 <p>Segure o scanner para revelar dispositivos. Solte e aperte novamente ao lado do alvo para repetir a sequência de desarme. Um erro ativa a armadilha. Segure sobre a sua para recolhê-la.</p>
 <div class="manual">${Object.entries({M:'Arremessa três casas na direção do plantio.',S:'Ative de longe.',B:'Desvia o voo duas casas na direção da seta.',P:'Prende por 3 s.',F:'Lança na direção escolhida.',G:'Intoxica os dois pilotos.',R:'Salta três casas.',T:'Atordoa e inicia cadeias.',V:'Atrai o rival até o centro.'}).map(([k,d])=>'<div>'+icon(k)+'<span><b>'+traps[k]+'</b><br>'+d+'</span></div>').join('')}</div><p>Escolha uma rota pronta no duelo. Em Explosivos, cada mina lança o rival três casas até a próxima. Em Bombas, alinhe as setas para ir mais longe ou vire uma bomba para mudar o pouso. O limite por voo é de 11 casas.</p></section></div>`
}
// Reuse the selected deck when changing pilots or toggling a route.
// A new match still builds its own mutable map.
let cachedPreview
function previewMap(id,compact){
 if(cachedPreview?.id!==id||cachedPreview?.compact!==compact){
  cachedPreview={id,compact,map:arenas[id].build({compact})}
 }
 return cachedPreview.map
}
export function page(s){
 const {screen,o,records,stage}=s
 const home=screen==='home'
 const title=screen==='setup'?(s.mode==='story'?two(stage+1)+' / '+story[stage][0]:menu.find(([k])=>k===s.mode)[1]):({armory:'Armadilhas',options:'Opções',help:'Manual de campo',records:'Recordes'})[screen]
 const content=home?`<div class="home"><div class="logo">${wordmark}<div class="subtitle"><i></i>Duelo de circuitos<i></i></div></div><nav>${menu.map(([id,n])=>btn(id,icon(id==='tests'?'lab':id)+'<span>'+n+'</span>'+icon('right'),'menuitem')).join('')}</nav></div>
 <div class="caption"><small>01 &nbsp; / &nbsp; RAIA</small><i></i><small>02 &nbsp; / &nbsp; LASTRO</small></div>`:
 '<section class="sheet"><header>'+back()+'<h1>'+title+'</h1>'+(screen==='setup'&&s.mode==='story'&&stage?btn('newstory','Reiniciar campanha','outline'):'')+'</header>'+
 (screen==='armory'?armoryPage(s):screen==='setup'?setup(s):screen==='options'?settings(o):screen==='help'?guide()+'<div class="actions">'+next('back','Entendi')+'</div>':
 '<div class="records"><div>'+Object.entries({'Duelos':records.games,'Vitórias de P1':records.wins,'Melhor combo':records.best+'×','Pilotos':(6+records.unlock)+'/9'}).map(([label,val])=>'<section>'+tag(label)+'<h2>'+val+'</h2></section>').join('')+'</div><h3>Últimos duelos</h3>'+(records.log.map(r=>'<p><b>'+r.names+'</b><span>'+r.arena+'</span><span>'+r.winner+' · '+r.finish+'</span>'+clock(r.time)+'</p>').join('')||'<p>Complete um duelo para registrar o resultado.</p>')+'<p>Campanha · '+(records.completed?'Concluída':'Etapa '+(stage+1)+' de 6')+' &nbsp; / &nbsp; Libere novos pilotos ao vencer as etapas 3, 4 e 5.</p></div>')+'</section>'
 $('#shell').className=home?'home':'sub'
 $('#page').innerHTML=`<div class="bar"><div class="brand">${brand}</div><div class="tools">${btn('mute',icon(o.mute?'muted':'sound'),'tool',o.mute?'Ativar som':'Silenciar')}${btn('full',icon('full'),'tool','Tela cheia')}</div></div>${content}<footer><div>${home?'<span class="live"></span> PRONTO PARA JOGAR':hints}</div><div>${home?hints:'VOLTA &nbsp; / &nbsp; 01'}</div></footer>`
 if(screen==='setup'){
  const preview=previewMap(s.arena,o.compact)
  $('#dimensions').textContent=preview.w+' × '+preview.h
  const blast=s.circuit==='blast',power=s.circuit==='power'
  const routes=isCircuit(s)?planCircuits(preview,power?'power':blast):[]
  for(const el of $$('.circuit-switch'))el.setAttribute('aria-pressed',String(s.circuit===el.dataset.act))
  drawMap($('#preview'),preview,null,routes)
  if(routes.length){
   const {tiles,distance}=routes[0]
   $('#dimensions').textContent=distance.toLocaleString('pt-BR',{maximumFractionDigits:1})+' casas'
   for(const tag of $$('.circuit-kit span'))tag.textContent=tiles.length+(blast?' minas':' já armadas')
  }
 }
}
export function portraits(s){
 if(s.screen==='home'){
  const w=innerWidth,h=innerHeight,narrow=w/h<1.04
  const d=narrow?Math.min(h*.48,w*1.04):Math.min(w*.69,h*1.08)
  const x=narrow?w*.53:Math.min(w*.744,w-d*.30),y=narrow?h*.28:h*.57
  return [{index:1,side:1,rect:[x-.31*d,y-.56*d,.83*d,.9*d],angle:.48,focus:1.03,scale:1.24,low:true},{index:0,side:0,rect:[x-.65*d,y-.43*d,d,d],angle:-.59,focus:1.03,scale:1.17,low:true}]
 }
 return $$('.portrait').map(el=>{
   const {left,top,width,height}=el.getBoundingClientRect()
   if(el.dataset.device)return {device:el.dataset.device,side:+el.dataset.side,rect:[left,top,width,height],focus:.16,scale:1.18}
   return {index:+el.dataset.idx,side:+el.dataset.side,angle:el.dataset.side==='1'?-.5:.5,rect:[left,top,width,height],scale:1.09,focus:1.035}
 })
}
