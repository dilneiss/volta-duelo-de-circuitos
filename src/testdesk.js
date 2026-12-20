import {icon,traps,$,load,save} from './common.js'
import {createGame} from './sim.js'
import {getLoadout} from './armory.js'
import {byId,allEntries as catalog,reviewGroup,rotatePose,closestStart,distanceLabel,bombFaces,aimBombs,turnBomb} from './sequences.js'
import {powerRoutes} from './powerRoutes.js'
import {TEST_ANCHOR,buildTestMap} from './catalog.js'
import {advanceTrial,createTrial,forecast} from './trials.js'
import {readReviews,writeReview,report,code} from './assessments.js'
import {findEntries,panelMarkup,listMarkup} from './testpanel.js'

const metrics=t=>({distance:t.distance,peak:t.peak,...(t.blast?{
 throws:t.throws,landings:t.landings,shortThrows:t.shortThrows,
 boosts:t.boosts,maxRange:t.maxRange,ranges:t.flights.map(f=>f.range)
}:{})})
const arrow=a=>a.dx>0?'→':a.dx<0?'←':a.dy>0?'↓':'↑'
function deviceMark(a,i,canAim,running){
 const name=traps[a.type]+' · '+a.x+', '+a.y
 if(a.type==='B'&&canAim){
  const action='Girar bomba '+(i+1)+' em 90° · '+arrow(a)+' · '+a.x+', '+a.y
  return '<button data-test="turn/'+i+'" class="node node-B'+(a.valid?'':' blocked')+'" title="'+action+'" aria-label="'+action+'"'+
   (running?' disabled':'')+'><small>'+(i+1)+'</small><b>'+arrow(a)+'</b></button>'
 }
 const content='FRM'.includes(a.type)?'<b>'+arrow(a)+'</b>':icon(a.type)
 return '<div class="node node-'+a.type+(a.valid?'':' blocked')+'" title="'+name+'" aria-label="'+name+'">'+
   '<small>'+(i+1)+'</small>'+content+'</div>'
}
const control=k=>$('[data-test="'+k+'"]')
const label={approved:'Aprovado',adjust:'Ajustar',pending:'Pendente'}
const directions=['Leste','Sul','Oeste','Norte']
const same=(a,b)=>a?.x===b?.x&&a?.y===b?.y&&a?.r===b?.r
const matches=(run,picks,pose,faces)=>run&&(run.faces||'')===faces&&same(run.pose,pose)&&run.picks.every((n,i)=>picks[i]===n)
const text=(sel,v)=>{const el=$(sel);if(el.textContent!==v)el.textContent=v}
const entryMetricChanged=(old,run)=>['distance','peak','throws','landings','shortThrows','maxRange','boosts'].some(key=>old[key]!==run[key])
const formatOrder=order=>order.map(k=>traps[k]).join(' → ')

// The preset number is independent of the filter, placement and pilot.
// No test can advance the campaign or record a match.
export class TestDesk {
 constructor(view,sound,playEvents,picks,options,globalAction,draftKit,exit){
  this.view=view
  this.sound=sound
  this.playEvents=playEvents
  this.exit=exit
  this.options=options
  this.globalAction=globalAction
  this.picks=[...picks]
  this.map=buildTestMap()
  this.reviews=readReviews()
  this.cache=new Map()
  this.speed=1
  this.el=$('#tests')
  this.el.innerHTML=panelMarkup(picks,options.mute)
  this.el.dataset.drawer='closed'
  this.controller=new AbortController()
  this.canvas=view.canvas
  $('#td-arena').append(this.canvas)
  this.sound.music('menu')
  this.bind()
  this.list()
  const last=byId.get(load('last-test',powerRoutes[0].id))||catalog[0]
  const fromKit=draftKit&&findEntries('','mine',{},draftKit)[0]
  this.select(fromKit||last,!!fromKit)
  this.frame(0)
 }
 bind(){
  const on=(el,name,fn)=>el.addEventListener(name,fn,{signal:this.controller.signal})
  on(this.el,'click',e=>{
   const b=e.target.closest('button[data-test]')
   if(b)this.act(b.dataset.test)
  })
  on($('#td-query'),'input',()=>this.list())
  on($('#td-filter'),'change',()=>this.list())
  for(const i of [0,1])on($('#td-p'+i),'change',e=>{
   this.picks[i]=Number(e.target.value)
   this.edit(this.pose)
   this.list()
  })
  on($('#td-note'),'input',e=>{
   this.store({note:e.target.value})
  })
  on(this.canvas,'pointermove',e=>{
   if(this.phase==='edit'&&e.pointerType!=='touch')this.pointer={x:e.clientX,y:e.clientY}
  })
  on(this.canvas,'pointerleave',e=>{
   if(e.pointerType==='mouse'&&this.phase==='edit'){
    this.pointer=null
    if(!same(this.anchor,this.pose))this.edit(this.anchor)
   }
  })
  on(this.canvas,'click',e=>{
   if(this.phase!=='edit')return
   this.pointer=null
   if(!this.hover(e.clientX,e.clientY))return
   if(e.pointerType==='touch'&&!same(this.touched,this.pose)){
    this.touched={...this.pose}
    return
   }
   this.run()
  })
  on(this.canvas,'contextmenu',e=>{
   e.preventDefault()
   if(this.phase==='edit')this.act('rotate')
  })
  on(window,'resize',()=>{this.dirty=true})
 }
 close(){
  this.controller.abort()
  $('#stage').prepend(this.canvas)
  this.el.hidden=true
  this.el.replaceChildren()
 }
 list(){
  const items=this.filtered=findEntries($('#td-query').value,$('#td-filter').value,this.reviews,
    getLoadout(this.picks[0],load('kits',{})?.['0-'+this.picks[0]]).kit)
  const filter=$('#td-filter').value
  control('longs').setAttribute('aria-pressed',String(filter==='long'))
  control('powers').setAttribute('aria-pressed',String(filter==='power'))
  control('blasts').setAttribute('aria-pressed',String(filter==='blast'))
  const el=$('#td-entries'),scroll=el.scrollTop
  el.innerHTML=listMarkup(items,this.reviews)
  el.scrollTop=scroll
  text('#td-total',String(items.length))
  this.mark()
  const counts=Object.values(this.reviews)
  const approved=counts.filter(r=>r.status==='approved').length
  const adjust=counts.filter(r=>r.status==='adjust').length
  $('#td-count').innerHTML='<b>'+approved+'</b> aprovados <em>'+adjust+'</em> para ajustar <span>'+(catalog.length-approved-adjust)+' pendentes</span>'
  control('next').disabled=reviewGroup(filter).every(e=>(this.reviews[e.id]?.status||'pending')!=='pending')
  control('batch').disabled=!counts.some(r=>r.status!=='pending'||r.note)
 }
 mark(scroll=false){
  const box=$('#td-entries')
  box.querySelector('.chosen')?.classList.remove('chosen')
  const row=box.querySelector('[data-id="'+this.entry?.id+'"]')
  if(row){
   row.classList.add('chosen')
   if(scroll){
    const r=row.getBoundingClientRect(),b=box.getBoundingClientRect()
    if(r.bottom>b.bottom||r.top<b.top)box.scrollTop+=r.top-b.top
   }
  }
 }
 select(entry,play=true){
  if(!entry)return
  this.entry=entry
  this.el.dataset.long=String(!!entry.long)
  this.el.dataset.blast=String(!!entry.blast)
  this.el.dataset.power=String(!!entry.power)
  this.el.dataset.dense=String(entry.layout.length>30)
  this.el.dataset.drawer='closed'
  save('last-test',entry.id)
  this.mark(true)
  text('#td-name',entry.name)
  text('#td-id',code(entry.id))
  const record=this.reviews[entry.id]
  this.variant=aimBombs(entry,record?.run?.faces)
  $('#td-note').value=record?.note||''
  text('#td-saved','')
  this.touched=null
  const pose=record?.run?.pose??entry.anchor??TEST_ANCHOR
  this.edit(pose)
  if(play)this.run()
 }
 predict(pose){
  const key=[this.entry.id,this.faces,...this.picks,pose.x,pose.y,pose.r].join('/')
  if(!this.cache.has(key)){
   if(this.cache.size>=160)this.cache.delete(this.cache.keys().next().value)
   this.cache.set(key,forecast(this.map,this.variant,this.picks,pose))
  }
  return this.cache.get(key)
 }
 prepare(){
  return createTrial(this.map,this.variant,this.picks,this.pose)
 }
 edit(pose,moving=false){
  if(!moving)this.anchor={...pose}
  if(this.alternative)text('#td-saved','')
  this.pointer=null
  this.alternative=null
  this.stopAt=null
  this.phase='edit'
  this.pose={...pose}
  this.faces=bombFaces(this.variant)
  this.changedAim=this.faces!==bombFaces(this.entry)
  this.plan=this.predict(this.pose)
  this.suggestion=this.entry.long&&!this.changedAim&&(!this.plan.valid||this.entry.blast&&!this.plan.full)?
   closestStart(this.map,this.pose,this.plan,p=>this.predict(p)):null
  this.trial=null
  this.g=this.prepare()?.g??createGame({map:this.map,fighters:this.picks,kits:[this.entry.kit]})
  this.dirty=true
  this.details()
 }
 hover(x,y){
  const tile=this.view.pickTile(x,y)
  if(!tile)return false
  const next={x:tile.x,y:tile.y,r:this.pose.r}
  if(!same(next,this.pose))this.edit(next,true)
  return true
 }
 run(){
  if(!this.plan.valid){this.sound.play('back');return}
  this.trial=this.prepare()
  if(!this.trial)return
  this.g=this.trial.g
  this.pointer=null
  this.phase='running'
  this.stopAt=null
  this.alternative=null
  this.acc=0
  this.dirty=true
  this.sound.loadout(this.picks)
  this.sound.play('go')
  this.details()
 }
 finish(){
  const {hits,damage,order,full}=this.trial
  this.stopAt=null
  this.phase='done'
  const run={pose:this.pose,picks:this.picks,hits,damage,order,full}
  if(this.entry.long)Object.assign(run,metrics(this.trial))
  if(this.faces)run.faces=this.faces
  const previous=this.reviews[this.entry.id]
  // Preserve the manual verdict on a replay of exactly the same test.
  const old=previous?.run
  const keep=matches(old,this.picks,this.pose,this.faces)&&old.damage===damage&&old.hits===hits&&old.full===full&&
   old.order.join()===order.join()&&(!entryMetricChanged(old,run))
  // An experimental rotation must not silently delete a human decision.
  // Promote this new configuration only on an explicit verdict.
  if(!keep&&previous?.run&&previous.status!=='pending'){
   this.alternative=run
   text('#td-saved','Avalie para substituir a posição salva.')
  }else{
   this.store({run},false)
  }
  this.details()
 }
 advanceTo(action){
  const boost=action==='boost'
  if(!this.entry.blast||(boost&&!this.entry.power)||control(action).disabled)return
  if(this.phase==='edit'||this.phase==='done')this.run()
  if(!this.trial)return
  this.phase='running'
  const metric=boost?'boosts':'landings'
  this.stopAt=this.trial[metric]<this.plan[metric]?metric:null
  this.details()
 }
 pause(){
  this.stopAt=null
  if(this.phase==='running'){
   this.phase='paused'
   this.details()
  }
 }
 frame(dt){
  if(document.hidden)return
  if(this.pointer){
   const {x,y}=this.pointer
   this.pointer=null
   this.hover(x,y)
  }
  const events=[]
  if(this.phase==='running'){
   this.acc+=dt*this.speed
   while(this.acc>=1/60&&!this.trial.done){
    // A simultaneous group is indivisible. Pause after the whole simulation tick.
    const before=this.stopAt&&this.trial[this.stopAt]
    advanceTrial(this.trial)
    events.push(...this.g.events)
    this.acc-=1/60
    if(this.stopAt&&this.trial[this.stopAt]>before){
     this.acc=0
     this.pause()
     break
    }
   }
   if(this.trial.done){
    const {trapChain:chain,id:owner}=this.g.players[1]
    if(chain>=8)events.push({type:'chainEnd',chain,owner})
    this.finish()
   }
   this.playEvents(events)
   this.update()
   this.dirty=true
  }
  if(!this.dirty)return
  const editing=this.phase==='edit'
  const trial={editing,pose:this.pose,suggestion:this.suggestion,preview:editing?this.plan:null,
   long:!!this.entry.long,blast:!!this.entry.blast,power:!!this.entry.power,path:this.trial?.path??[],placements:this.plan.placements,
   hits:this.trial?.hits??0,progress:this.trial?.progress??0,done:this.phase==='done'}
  this.view.draw(this.g,events,{trial,split:false,shake:false,transparent:true,signs:true})
  this.dirty=false
 }
 details(){
  const {phase,plan,entry}=this
  const editing=phase==='edit',live=phase==='running'||phase==='paused'
  this.el.dataset.phase=phase
  this.el.dataset.valid=String(plan.valid)
  text('#td-state',({edit:'Prévia',running:'Em teste',paused:'Pausa',done:'Concluído'})[phase])
  text('#td-angle',directions[this.pose.r]+' · '+this.pose.r*90+'°')
  $('#td-devices').innerHTML=entry.long?plan.placements.map((a,i)=>deviceMark(a,i,entry.power,phase==='running')).join(''):plan.placements.map((a,i)=>
   '<div class="'+(a.valid?'':'blocked')+'"><small>'+(i+1)+'</small>'+icon(a.type)+
   '<b>'+traps[a.type]+'</b><span>'+a.x+', '+a.y+'</span></div>').join('')
  const count=plan.placements.length
  const emptyBomb=entry.kit.includes('B')&&!entry.kit.some(k=>'SMT'.includes(k))
  const verdict=plan.valid?plan.full?'Completa':plan.hits?'Parcial':'Sem acertos':'Posição inválida'
  $('.td-forecast').dataset.color=plan.valid?plan.full?'green':'amber':'red'
  text('#td-verdict',verdict+(plan.valid?' · '+plan.hits+'/'+count+' no alvo':''))
  text('#td-reason',!plan.valid?plan.reason:emptyBomb?'Bomba sem gatilho. Este kit não tem mina, bobina ou detonador.':
   plan.full?formatOrder(plan.order):'Nem todas atingem o alvo. Tente mudar a posição ou girar o kit.')
  text('#td-estimate',plan.valid?String(plan.damage):'—')
  if(entry.long&&plan.valid){
   text('#td-verdict',verdict+' · '+distanceLabel(plan.distance)+(plan.distance===1?' casa':' casas'))
   const failed=plan.shortThrows?'Uma parede interrompe o voo.':'O alvo aciona '+plan.hits+' de '+count+' armadilhas.'
   const retry=this.changedAim?'Ajuste as setas ou use B para restaurar.':'Experimente girar ou restaurar a posição.'
   const custom='Nova direção. Cada bomba que atingir o alvo no ar desloca o pouso duas casas na direção da seta.'
   text('#td-reason',plan.full?(this.changedAim?custom:entry.hint):failed+' '+retry)
  }
  if(entry.power&&!plan.valid)text('#td-faces','')
  const instruction=editing?(plan.valid?'Mova o mouse e clique no piso para testar.':'Escolha uma área livre para o kit inteiro.'):
    live?'O alvo segue até o início da sequência.':'Avalie o resultado ou reposicione o kit.'
  const touch=navigator.maxTouchPoints>0||matchMedia('(pointer:coarse)').matches
  const guide=this.suggestion?'Mire no círculo verde para encaixar a rota completa.':
   editing&&entry.power?'Gire as setas roxas · I avança por impulso · N por pouso · B restaura':
   editing&&touch?'Toque para posicionar e toque outra vez para testar.':instruction
  text('#td-instruction',guide)
  control('play').innerHTML=icon(live||phase==='done'?'replay':'play')+(editing?'Testar':'Repetir')
  control('play').disabled=!plan.valid
  control('pause').disabled=!live
  control('pause').innerHTML=icon(phase==='paused'?'play':'pause')
  control('tempo').textContent=String(this.speed).replace('.',',')+'×'
  this.verdict()
  this.update()
 }
 update(){
  const t=this.trial
  text('#td-actual',t?String(t.damage):'—')
  if(this.entry.long){
   const total=this.plan.placements.length
   if(t){
    const nodes=$('#td-devices').children
    t.devices.forEach((a,i)=>nodes[i].classList.toggle('hit',t.affected.has(a.id)))
    const travel=distanceLabel(t.distance)+' casas · '+t.hits+'/'+total+' acertos · '
    text('#td-instruction',travel+(this.entry.blast?t.throws+(t.throws===1?' arremesso':' arremessos'):'Combo máximo '+t.peak+'×'))
   }
   if(this.entry.blast){
    const current=t?.landings??0
    const expected=this.plan.landings
    const done=this.phase==='done'
    const finishedFlights=!done&&expected>0&&current>=expected
    const button=control('land')
    button.disabled=!this.plan.valid||!expected||!!this.stopAt||(finishedFlights&&this.phase==='running')
    const power=!!this.entry.power
    const caption=finishedFlights?'Concluir teste':power?(done?'Rever pouso':'Pouso '+current+'/'+expected):'Próximo pouso'
    if(power){
     const boost=control('boost'),n=done?0:(t?.boosts??0)
     boost.disabled=!this.plan.valid||!!this.stopAt||n>=this.plan.boosts
     const label=done?'Rever impulso':'Impulso '+n+'/'+this.plan.boosts
     if(boost.dataset.label!==label){
      boost.dataset.label=label
      boost.innerHTML=icon('B')+' '+label
     }
     if(this.plan.valid)text('#td-faces',(t?.boosts??this.plan.boosts)+'/'+this.plan.placements.filter(a=>a.type==='B').length+' no alvo')
     const pilot=this.g.players[1]
     if(this.phase==='paused'&&pilot.blastFlight&&pilot.blastBoosts>0){
      const cells=distanceLabel(pilot.blastRange)+(pilot.blastRange===1?' casa':' casas')
      text('#td-instruction','Voo '+t.throws+' · Alcance atual '+cells+' · Destino ('+distanceLabel(pilot.blastX)+', '+distanceLabel(pilot.blastY)+')')
     }
    }
    if(button.dataset.label!==caption){
     button.dataset.label=caption
     button.innerHTML=icon('play')+' '+caption
     button.title=caption+' (N)'
     button.setAttribute('aria-label',button.title)
    }
    text('#td-landing',this.plan.valid?'Pousos '+current+'/'+expected:'Sem rota')
    const data=t||this.plan
    const count=data.boosts
    if(this.entry.power||count){
     const max=Math.max(data.maxRange,t?.takeoff?this.g.players[1].blastRange:0)
     const range=max?distanceLabel(max)+(Math.abs(max-1)<1e-5?' casa':' casas'):'—'
     const summary=count+(count===1?' impulso':' impulsos')+' · Alcance máx. '+range
     text('#td-order',!this.plan.valid?'Ajuste a posição':t&&!t.hits?'Alvo a caminho…':summary)
    }else{
     text('#td-order',!t?this.plan.full?this.plan.throws+' lançamentos de 3 casas':'Ajuste a posição':
      t.hits?'Combo '+t.peak+'× · '+(current-t.shortThrows)+(current-t.shortThrows===1?' pouso':' pousos')+' a 3 casas':'Alvo a caminho…')
    }
   }
   $('#td-track div').style.transform='scaleX('+(t?.progress??0)+')'
   if(!this.entry.blast)text('#td-order',!t?total+' armadilhas · '+(this.plan.valid?'Previsão de '+this.plan.peak+'×':'Ajuste a posição'):
    t.hits?t.hits+' de '+total+' · '+traps[t.hitOrder.at(-1)]+' · '+distanceLabel(t.distance)+' casas':
    this.phase==='done'?'Nenhum acerto':'Alvo a caminho…')
   return
  }
  text('#td-order',!t?'Aguardando o teste':t.order.length?formatOrder(t.order):
   this.phase==='done'?'Nenhuma ativação':'Alvo a caminho…')
 }
 verdict(){
  const current=this.reviews[this.entry.id]
  const status=this.alternative?'pending':current?.status||'pending'
  const ready=!!this.alternative||!!current?.run&&matches(current.run,this.picks,this.pose,this.faces)&&['edit','done'].includes(this.phase)
  text('#td-status',this.alternative?'Novo teste':label[status])
  $('#td-status').dataset.status=status
  for(const [key,value] of [['approve','approved'],['adjust','adjust']]){
   const b=control(key)
   b.disabled=!ready
   b.setAttribute('aria-pressed',String(status===value))
   b.title=ready?'Clique novamente para voltar a pendente':'Conclua o teste nesta posição para avaliar.'
  }
  control('copy').disabled=!current?.run&&!current?.note
 }
 store(patch,message=true){
  const ok=writeReview(this.reviews,this.entry.id,patch)
  text('#td-saved',ok?(message?'Salvo neste navegador':''):'Sem armazenamento. Copie seu feedback.')
  this.verdict()
  control('batch').disabled=!Object.values(this.reviews).some(r=>r.status!=='pending'||r.note)
 }
 rate(status){
  if(control(status==='approved'?'approve':'adjust').disabled)return
  const old=this.reviews[this.entry.id]?.status
  const patch=this.alternative?{run:this.alternative,status}:{status:old===status?'pending':status}
  this.alternative=null
  this.store(patch)
  this.list()
 }
 async copy(batch){
  const selected=batch?catalog.filter(e=>{
   const r=this.reviews[e.id]
   return r&&(r.status!=='pending'||r.note)
  }):[this.entry]
  const content=selected.map(e=>{
   const review=this.reviews[e.id]
   return report(e,!batch&&this.alternative?{...review,status:'pending',run:this.alternative}:review)
  }).join('\n\n')
  if(!content)return
  try{
   await navigator.clipboard.writeText(content)
   text('#td-saved',batch?'Avaliações copiadas':'Feedback copiado')
  }catch{
   if(this.el.hidden)return
   const area=$('#td-export textarea')
   area.value=content
   $('#td-export').showModal()
   area.select()
  }
 }
 step(n){
  const items=this.filtered
  if(!items.length)return
  const i=items.indexOf(this.entry)
  this.select(items[i<0?0:(i+n+items.length)%items.length])
 }
 act(action){
  const [k,id]=action.split('/')
  const e=byId.get(+id)
  this.sound.play('nav')
  switch(k){
   case 'exit':return this.exit()
   case 'mute':
    this.globalAction(k)
    control(k).innerHTML=icon(this.options.mute?'muted':'sound')
    return
   case 'full':return this.globalAction(k)
   case 'list':this.el.dataset.drawer=this.el.dataset.drawer==='open'?'closed':'open';return
   case 'longs':case 'blasts':case 'powers':{
    const filter=$('#td-filter'),group=k==='powers'?'power':k==='blasts'?'blast':'long'
    filter.value=filter.value===group?'all':group
    $('#td-query').value=''
    this.list()
    $('#td-entries').scrollTop=0
    if(filter.value===group&&!this.filtered.includes(this.entry))this.select(this.filtered[0],false)
    else this.mark(true)
    return
   }
   case 'run':return this.select(e)
   case 'place':return e?this.select(e,false):this.edit(this.pose)
   case 'rotate':return this.edit(rotatePose(this.map,this.entry,this.pose))
   case 'turn':{
    if(!this.entry.power||this.phase==='running')return
    this.variant=turnBomb(this.variant,+id)
    this.edit(this.pose)
    control(action)?.focus({preventScroll:true})
    return
   }
   case 'reset':
    this.variant=this.entry
    return this.edit(this.entry.anchor??TEST_ANCHOR)
   case 'play':return this.run()
   case 'land':case 'boost':return this.advanceTo(k)
   case 'pause':
    if(this.phase==='paused'){this.phase='running';this.details()}
    else this.pause()
    return
   case 'tempo':this.speed=({1:.5,.5:2,2:1})[this.speed];return this.details()
   case 'approve':return this.rate('approved')
   case 'adjust':return this.rate('adjust')
   case 'copy':case 'batch':return this.copy(k==='batch')
   case 'close':return $('#td-export').close()
   case 'next':{
    const group=reviewGroup($('#td-filter').value)
    const i=group.indexOf(this.entry)+1
    const next=[...group.slice(i),...group.slice(0,i)].find(t=>(this.reviews[t.id]?.status||'pending')==='pending')
    if(next){
     if(!this.filtered.includes(next)){
      $('#td-query').value='';$('#td-filter').value='all';this.list()
     }
     this.select(next)
    }
   }
  }
 }
 key(e){
  if($('#td-export').open||e.ctrlKey||e.metaKey||e.altKey)return
  if(e.target.matches?.('textarea,input,select')){
   if(e.code==='Escape'){e.preventDefault();e.target.blur()}
   if(e.target.id==='td-query'&&e.code==='Enter'&&this.filtered.length){
    e.preventDefault();e.target.blur();this.select(this.filtered[0])
   }
   return
  }
  if(e.code==='Escape'){
   if(this.el.dataset.drawer==='open')this.el.dataset.drawer='closed'
   else this.exit()
   return
  }
  if(e.repeat)return
  if(e.code==='Enter'&&e.target.matches?.('button'))return
  const cmd={KeyP:'place',KeyN:'land',KeyI:'boost',KeyR:'rotate',KeyT:'tempo',KeyB:'reset',Enter:'play',
    Space:['running','paused'].includes(this.phase)?'pause':'play'}[e.code]
  if(cmd){e.preventDefault();return this.act(cmd)}
  if(['ArrowUp','ArrowDown'].includes(e.code)){
   e.preventDefault();this.step(e.code==='ArrowUp'?-1:1)
  }
 }
 gamepad(pressed){
  if(pressed(1))return this.exit()
  if(pressed(4)||pressed(5))this.step(pressed(4)?-1:1)
  if(pressed(0))this.run()
  if(pressed(2))this.act('rotate')
  if(pressed(9))this.act('pause')
 }
 snapshot(){
  const {id}=this.entry,{plan,g}=this
  return {screen:'tests',id,long:!!this.entry.long,blast:!!this.entry.blast,power:!!this.entry.power,faces:this.faces,phase:this.phase,pose:{...this.pose},tick:g.tick,
   review:this.alternative?'pending':this.reviews[id]?.status||'pending',items:this.filtered.length,
   inFlight:g.players[1].blastFlight?{range:g.players[1].blastRange,tx:g.players[1].blastX,ty:g.players[1].blastY}:null,
   target:{x:g.players[1].x,y:g.players[1].y,air:g.players[1].air},
   projection:{valid:plan.valid,order:[...plan.order],damage:plan.damage,full:plan.full,hits:plan.hits,...(this.entry.long?metrics(plan):{})},
   result:this.trial&&{order:[...this.trial.order],damage:this.trial.damage,hits:this.trial.hits,full:this.trial.full,...(this.entry.long?metrics(this.trial):{})},
   suggestion:this.suggestion&&this.view.tilePoint(this.suggestion.x,this.suggestion.y),
   center:this.view.tilePoint(8,8),wall:this.view.tilePoint(3,2),
   cells:plan.placements.map(({type,x,y})=>({type,x,y}))}
 }
}
