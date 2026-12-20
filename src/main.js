import {page,portraits,scenery,defaults,story,quotes,guide,adjust,cycle} from './screens.js'
import {Highlight,endingFor} from './replay.js'
import {seedCircuits} from './circuits.js'
import {selectedKit,isCircuit} from './armory.js'
import {editAction,inspectDevice} from './loadout.js'
import {CUSTOM,newLesson,cycleCell} from './workbench.js'
import {createLab,labInput} from './lab.js'
import {TestDesk} from './testdesk.js'
import {Gallery} from './hero.js'
import {Sound} from './sound.js'
import {View} from './view.js'
import {createGame,step,fighters} from './sim.js'
import {arenas} from './maps.js'
import {setupHud,updateHud} from './hud.js'
import {$,$$,btn,icon,clock,keys,alt,traps,load,save} from './common.js'

const records=load('scores',{games:0,wins:0,best:0,unlock:0,stage:0,completed:false,log:[]})
const s={circuit:false,custom:{...load('kits',{})},lab:null,screen:'home',stage:records.stage,arena:0,picks:[0,1],mode:'cpu',o:{...defaults,...load('options',{})},records}
const sound=new Sound()
const held=new Set(),taps=new Set(),touch=new Set(),presses=new Set()
let analog={x:0,y:0},view,g,gallery,focus='',previous='home',last=0,paint=-1,count=0,acc=0
let lastPads=[],nextStage=false,dirty=true
let desk,clip,ending,bonus,reviewing=false
const cinematic=()=>s.screen==='ending'||s.screen==='replay'
const playing=()=>s.screen==='playing'
const modal=()=>!$('#dialog').hidden
const buttons=()=> $$(modal()?'#dialog button':s.screen==='home'?'nav button':'#page .sheet button')
function select(action,quiet=false,scroll=false){
 const items=buttons(),el=items.find(b=>b.dataset.act===action)||items[0]
 if(!el)return
 if(!quiet&&focus!==el.dataset.act)sound.play('nav')
 focus=el.dataset.act
 if(s.screen==='armory')inspectDevice(focus)
 for(const b of items)b.classList.toggle('focused',b===el)
 if(scroll)el.scrollIntoView({block:'nearest'})
}
function volume(){
 const {mute,music,sfx}=s.o
 sound.volume(mute?0:sfx/100,mute?0:music/100)
 save('options',s.o)
}
function show(name,action){
 clip=null;ending=null;reviewing=false
 s.lab=null;s.screen=name;$('#dialog').hidden=true;$('#game').hidden=true;$('#shell').hidden=false
 page(s);dirty=true
 select(action||({home:'cpu',help:'back',options:'rule/minutes/1',setup:'start',armory:'slot/0'})[name],true)
 if(!action)$('#shell').scrollTop=0
 else if(name==='setup'&&action.startsWith('editkit/'))buttons().find(b=>b.dataset.act===action)?.scrollIntoView({block:'nearest'})
 sound.music('menu')
}
function clear(){
 held.clear();taps.clear();touch.clear();presses.clear();analog={x:0,y:0}
 const stick=$('#stick i');if(stick)stick.style.transform=''
}
function dialog(name,html,defaultBtn,wide=false){
 clear();s.screen=name
 $('#dialog').innerHTML='<div class="modal'+(wide?' wide':'')+'">'+html+'</div>'
 $('#dialog').hidden=false;$('#dialog').scrollTop=0
 select(defaultBtn,true)
}
function configure(mode){
 s.mode=mode
 if(mode!=='tutorial'&&s.picks[0]>=6+records.unlock)s.picks[0]=0
 if(mode==='story'){
  s.picks[1]=story[s.stage][1];s.arena=story[s.stage][2]
 }else if(mode!=='tutorial'&&s.picks[1]>=6+records.unlock)s.picks[1]=1
 show('setup')
}
function openTests(){
 const origin=s.screen
 clear()
 s.screen='tests'
 $('#shell').hidden=$('#game').hidden=$('#dialog').hidden=true
 $('#tests').hidden=false
 view??=new View($('#world'))
 const draft=origin==='armory'?s.edit:null
 const picks=draft?.id?[s.picks[1],s.picks[0]]:s.picks
 desk=new TestDesk(view,sound,playEvents,picks,s.o,action,draft?.kit,()=>{
  desk.close()
  desk=null
  clear()
  show(origin,'tests')
 })
 last=performance.now()
}
function start(lesson=null,editing=false){
 const circuit=isCircuit(s),blast=circuit&&s.circuit==='blast',power=circuit&&s.circuit==='power'
 clear();clip=new Highlight(blast||power?14:circuit?10:2.5);ending=null;reviewing=false;bonus=""
 const o=s.o,train=s.mode==='tutorial',campaign=s.mode==='story'
 const board=s.lab&&lesson!==null?g.map:null
 s.lab=newLesson(s,lesson,editing)
 s.play={...o,circuit,blast,power,lab:!!s.lab,builder:editing?s.bench:null,arena:s.lab?6:s.arena,zoom:s.lab?0:o.zoom,split:s.mode==='local'||(!train&&o.split),life:o.life||train}
 g=s.lab?createLab(lesson,s.picks,s.lab.scenario):createGame({kits:[0,1].map(i=>selectedKit(s,i).kit),map:arenas[s.arena].build({compact:o.compact}),fighters:s.picks.slice(),
   cpu:campaign?1+Math.floor(s.stage/2):s.mode==='cpu'?o.cpu:0,
   seconds:train?3600:campaign?300:o.minutes*60,hp:train||campaign?[1,1]:[o.hp1/100,o.hp2/100],
   units:train||campaign?3:o.units,longChains:circuit,preset:train||(!campaign&&!circuit&&o.preset),seed:Math.floor(Math.random()*4294967295)})
 if(circuit)g.circuits=seedCircuits(g,power?'power':blast)
 if(board)g.map=board
 s.screen='playing';$('#dialog').hidden=true;$('#game').hidden=false;$('#shell').hidden=true
 view??=new View($('#world'))
 setupHud(g,s);acc=0;count=train?0:2.45;nextStage=false
 sound.loadout(s.picks);sound.tension(0);sound.music('battle');if(!editing)sound.play(train?'go':'count')
 draw([],0,gamepads());last=performance.now()
}
function pause(){
 if(!playing())return
 sound.music('off');sound.play('pause')
 dialog('pause','<small class="tag">'+g.map.name+' &nbsp; / &nbsp; '+clock(g.left)+'</small><h2>Pausa</h2><div class="pausemenu">'+
 [['resume','Continuar'],['manual','Controles e armadilhas'],['restart',s.lab?'Repetir combo':'Reiniciar duelo'],['choose',s.lab?'Voltar ao treino':'Trocar pilotos'],['home','Menu principal']].map(([a,n])=>btn(a,n,'outline')).join('')+'</div>','resume')
}
function resume(){
 clear();$('#dialog').hidden=true;s.screen='playing';last=performance.now();sound.music('battle')
}
function settle(){
 const win=g.result.winner===0, campaign=s.mode==='story'
 const names=g.players.map(p=>fighters[p.fighter].name)
 if(s.mode==='tutorial')return
 records.games++
 if(win)records.wins++
 records.best=Math.max(records.best,...g.players.slice(0,s.mode==='local'?2:1).map(p=>p.stats.combo))
 const {winner,finish}=g.result
 records.log.unshift({names:names.join(' × '),arena:g.map.name,winner:winner<0?'—':names[winner],finish,time:g.t})
 records.log.length=Math.min(records.log.length,5)
 if(campaign&&win){
  if(s.stage>=2&&s.stage<=4&&s.stage-1>records.unlock){
   records.unlock=s.stage-1;bonus='Piloto liberado · '+fighters[5+records.unlock].name
  }
  nextStage=s.stage+1<story.length
  records.stage=nextStage?s.stage+1:0
  if(!nextStage){records.completed=true;bonus='Campanha concluída. Os geradores voltaram e a cidade se iluminou.'}
 }
 save('scores',records)
}
function playEvents(events){
 for(const e of events)sound.play(e.type==='hit'&&e.source==='Gás'?'poison':e.type,e.owner,e.depth,e)
}
function beginEnding(state,events){
 clear()
 s.screen='ending';ending=endingFor(state)
 const {losers}=ending
 $('#game').classList.remove('review')
 $('#game').classList.add('cinema')
 if(losers.length){
  sound.knockout(losers.length===2?-1:losers[0])
  view.draw(state,events,{...s.play,ending})
 }else{
  sound.music('off')
  $('#game').classList.add('expired')
  view.draw(state,events,s.play)
 }
}
function beginReplay(){
 if(s.screen!=='finish'||!clip?.length)return
 clear();sound.music('off')
 s.screen='replay';reviewing=true;clip.rewind()
 $('#dialog').hidden=true
 $('#game').classList.remove('expired')
 $('#game').classList.add('review')
 last=performance.now()
}
function runFilm(dt){
 if(document.hidden)return
 if(s.screen==='replay'){
  const {state,events,done}=clip.advance(dt)
  playEvents(events)
  if(done)beginEnding(state,events)
  else view.draw(state,events,s.play)
  return
 }
 // Keep the simulation stopped. Only the pose, camera and effects advance.
 ending.elapsed=Math.min(ending.duration,ending.elapsed+dt)
 const state=reviewing?clip.state:g
 if(ending.losers.length)view.draw(state,[],{...s.play,ending})
 if(ending.elapsed>=ending.duration)finish()
}
function finish(){
 const {winner,finish}=g.result,win=winner===0,train=s.mode==='tutorial',campaign=s.mode==='story',local=s.mode==='local'
 const names=g.players.map(p=>fighters[p.fighter].name),p=g.players[winner<0?0:winner]
 const symbol=Object.keys(traps).find(k=>traps[k]===finish)||({Especial:'bolt',Impacto:'F',Descarga:'bolt'})[finish]||'aim'
 const title=train?'Fim do treino':winner<0?'Empate':local?'Vitória de P'+(winner+1):win?'Vitória':'Derrota'
 $('#game').classList.remove('expired','review')
 reviewing=false
 if(win||local||train)sound.music('win')
 else{sound.music('off');sound.play('lose')}
 dialog('finish',`<div class="finish-mark" style="--result:${winner===1?'#ff6b4b':'#ffcf39'}">${icon(symbol)}</div>
 <span class="tag">${g.map.name} &nbsp; / &nbsp; ${clock(g.t)}</span>
 <h2 class="outcome">${title}</h2>
 ${winner>=0&&!train?'<p><strong>'+names[winner]+'</strong> &nbsp; “'+quotes[p.fighter]+'”</p>':''}
 <div class="facts"><small>Golpe final<b>${finish}</b></small><small>Dano<b>${p.stats.damage}</b></small><small>Combo<b>×${p.stats.combo}</b></small></div>
 ${train?'':'<div class="scoreline">'+g.players.map((player,i)=>'<div><b>P'+(i+1)+' &nbsp; '+names[i]+'</b><span>'+Math.ceil(player.hp)+' PV</span><span>'+player.stats.placed+' plantadas</span><span>'+player.stats.disarmed+' desarmes</span></div>').join('')+'</div>'}
 ${bonus?'<p>'+bonus+'</p>':''}
 <div class="actions end-actions">${btn('replay',icon('replay')+' Rever lance','outline')}${btn('home','Menu','outline')}${btn('choose','Pilotos','outline')}${btn(nextStage?'next':'restart',(nextStage?'Próxima etapa':train?'Novo treino':'Revanche')+icon('right'),'primary')}</div>`,nextStage?'next':'restart')
}
function back(){
 if(cinematic())return
 if(s.screen==='playing')return pause()
 if(s.screen==='pause')return resume()
 if(s.screen==='manual'){s.screen='playing';return pause()}
 if(s.screen==='help')return show(previous)
 if(s.screen==='armory')return s.edit.fromLane?start(CUSTOM,true):show('setup','editkit/'+s.edit.id)
 if(s.screen==='home')return
 s.stage=records.stage;show('home')
}
function action(a){
 if(!a)return
 sound.start()
 if(a==='full'){
  if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})
  else document.documentElement.requestFullscreen?.().catch(()=>{})
  return
 }
 if(a==='mute'){s.o.mute=!s.o.mute;volume()
   if(!$('#shell').hidden)show(s.screen,focus)
   return
 }
 if(cinematic()||desk)return
 if(a==='zoom'&&playing()){s.play.zoom=(s.play.zoom+1)%3;return}
 if(a==='pause'){pause();return}
 sound.play(a==='back'?'back':a.includes('/')?'nav':'confirm')
 const [key,x,d]=a.split('/')
 if(key==='editkit'||s.screen==='armory'&&['slot','equip','template','applykit','stockkit'].includes(key)){
   return editAction(s,key,x,key==='applykit'&&s.edit?.fromLane?()=>start(CUSTOM,true):show)
 }
 if(s.lab&&playing()){
  const {index,total,scenario}=s.lab
  if(a==='createcombo')return start(CUSTOM,true)
  if(s.lab.editing){
   if(key==='cell'){cycleCell(s.lab,+x);return start(CUSTOM,true)}
   if(a==='clearlane'){s.bench.lane.fill(null);return start(CUSTOM,true)}
   if(a==='testlane'&&scenario.placements.length)return start(CUSTOM)
   if(key==='labstep'){s.bench.cursor=cycle(s.bench.cursor,+x,7);return}
  }
  if(a==='trigger'){s.lab.detonate=true;return}
  if(key==='labstep')return start(scenario.custom?0:cycle(index,+x,total))
  if(a==='speed'){s.lab.slow=!s.lab.slow;return}
  if(a==='usekit'){
   s.edit={id:0,kit:[...scenario.kit],slot:0,fromLane:!!scenario.custom}
   clear();return show('armory')
  }
 }
 if(key==='rule'){adjust(s.o,x,+d);volume();return show(s.screen,a)}
 if(key==='arena'||key.startsWith('fighter')){
   if(key==='arena')s.arena=cycle(s.arena,+x,arenas.length)
   else{const i=+key.at(-1);s.picks[i]=cycle(s.picks[i],+x,s.mode==='tutorial'?9:6+records.unlock)}
   return show('setup',a)
 }
 switch(a){
  case 'replay':return beginReplay()
  case 'home':s.stage=records.stage;return show('home')
  case 'back':return back()
  case 'cpu':case 'local':case 'tutorial':case 'story':return configure(a)
  case 'records':case 'options':return show(a)
  case 'help':previous=s.screen;return show('help')
  case 'manual':return dialog('manual',guide()+'<div class="actions">'+btn('back','Voltar à pausa','primary')+'</div>','back',true)
  case 'reset':s.o={...defaults};volume();return show('options','reset')
  case 'tests':return openTests()
  case 'lab':return start(0)
  case 'circuit':case 'blast':case 'power':s.circuit=s.circuit===a?false:a;return show('setup',a)
  case 'start':return start()
  case 'restart':return start(s.lab?.index??null,s.lab?.editing)
  case 'next':s.stage=records.stage;return configure('story')
  case 'newstory':s.stage=0;return configure('story')
  case 'choose':s.stage=records.stage;return configure(s.mode)
  case 'resume':return resume()
 }
}
function nav(code){
 if(cinematic())return
 if(code==='Escape'){back();return}
 if(playing())return
 if(code==='Enter'||code==='Space'){action(focus);return}
 const items=buttons(),current=items.findIndex(b=>b.dataset.act===focus)
 if(!items.length)return
 const horizontal=['ArrowRight','ArrowLeft'].includes(code)
 const dir=['ArrowDown','ArrowRight'].includes(code)?1:-1
 if(horizontal&&/^(fighter[01]|arena|rule)\//.test(focus))return action(focus.slice(0,focus.lastIndexOf('/')+1)+dir)
 const list=horizontal?items:items.filter(b=>!b.dataset.act.endsWith('/-1'))
 const index=horizontal?current:Math.max(0,list.findIndex(b=>b.dataset.act===focus.replace('/-1','/1')))
 select(list[cycle(index,dir,list.length)].dataset.act,false,true)
}
function keydown(e){
 if(desk)return desk.key(e)
 if(e.metaKey||e.ctrlKey||e.altKey)return
 if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Space','Enter','Escape'].includes(e.code))e.preventDefault()
 if(e.repeat)return
 sound.start()
 if(e.code==='KeyM')return action('mute')
 if(e.code==='KeyF')return action('full')
 if(cinematic())return
 if(e.code==='Escape')return back()
 if(e.code==='F1' && !playing() && !modal() && s.screen!=='help'){e.preventDefault();return action('help')}
 if(playing()){
   if(s.lab){
    if(s.lab.editing){
     if(/^(Digit|Numpad)[1-7]$/.test(e.code))return action('cell/'+(+e.code.at(-1)-1))
     if(e.code==='Enter')return action('cell/'+s.bench.cursor)
     if(e.code==='Space')return action('testlane')
    }
    const trigger={KeyB:'createcombo',KeyI:'trigger',Space:'restart',KeyR:'restart',ArrowRight:'labstep/1',ArrowLeft:'labstep/-1',KeyT:'speed',Enter:'usekit'}[e.code]
    if(trigger)return action(trigger)
   }
   if(e.code==='KeyC')return action('zoom')
   held.add(e.code);taps.add(e.code)
 }else if(['ArrowDown','ArrowUp','ArrowLeft','ArrowRight','Space','Enter'].includes(e.code))nav(e.code)

}
function gamepads(){
 const pads=[...(navigator.getGamepads?.()||[])].filter(Boolean)
 return s.mode==='local'&&pads.length===1?[null,pads[0]]:pads
}
function poll(pads){
 const now=pads.map(p=>p?.buttons.map(b=>b.pressed)||[])
 const before=lastPads;lastPads=now
 for(const [i,buttons] of now.entries()){
   if(!buttons)continue
   const pressed=k=>buttons[k]&&!before[i]?.[k]
   if(desk){desk.gamepad(pressed);continue}
   if(pressed(9))return nav(playing()||modal()?'Escape':'Enter')
   if(playing()&&s.lab){
    for(const [n,act] of [[0,s.lab.editing?'testlane':'restart'],[1,'createcombo'],[2,s.lab.editing?'cell/'+s.bench.cursor:'usekit'],[3,'speed'],[4,'labstep/-1'],[5,'labstep/1'],[7,'trigger']])if(pressed(n))return action(act)
   }
   if(playing()){if(pressed(11))action('zoom');continue}
   for(const [n,code] of [[0,'Enter'],[1,'Escape'],[12,'ArrowUp'],[13,'ArrowDown'],[14,'ArrowLeft'],[15,'ArrowRight']]){
    if(pressed(n)){nav(code);return}
   }
 }
}
function input(id,pad){
 if(id===1&&s.mode!=='local')return {}
 const down=k=>held.has(k)||taps.has(k)
 const button=k=>pad?.buttons[k]?.pressed
 const on=a=>down(keys[id][a])||(id===1?!!alt[a]&&down(alt[a]):touch.has(a)||presses.has(a))
 const axis=v=>Math.abs(v)>.17?v:0
 const data={x:Number(!!on('right'))-Number(!!on('left'))||axis(pad?.axes[0])||Number(!!button(15))-Number(!!button(14))||(!id?analog.x:0),
 y:Number(!!on('down'))-Number(!!on('up'))||axis(pad?.axes[1])||Number(!!button(13))-Number(!!button(12))||(!id?analog.y:0)}
 for(const [n,k] of ['switch','shoot','plant','scan','prev','next',null,'unit'].entries())if(k)data[k]=!!(on(k)||button(n))
 return data
}
function bind(){
 addEventListener('keydown',keydown)
 addEventListener('keyup',e=>held.delete(e.code))
 addEventListener('resize',()=>{dirty=true})
 addEventListener('blur',()=>{clear();desk?.pause();if(playing())pause()})
 document.addEventListener('visibilitychange',()=>{if(document.hidden)desk?.pause();if(document.hidden&&playing())pause()})
 document.addEventListener('pointerover',e=>{
  const b=e.target.closest('button')
  if(b&&buttons().includes(b)&&e.pointerType==='mouse'&&b.dataset.act!==focus)select(b.dataset.act)
 })
 document.addEventListener('click',e=>action(e.target.closest('[data-act]')?.dataset.act))
 document.addEventListener('focusin',e=>{if(buttons().includes(e.target))select(e.target.dataset.act,true)})
 document.addEventListener('pointerdown',e=>{
  sound.start()
  const k=e.target.closest('[data-press],#stick')
  if(!playing()||!k)return
  k.setPointerCapture(e.pointerId)
  if(k.id==='stick')stick(k,e)
  else{touch.add(k.dataset.press);presses.add(k.dataset.press)}
 })
 function stick(k,e){
  const r=k.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,l=Math.max(r.width*.31,Math.hypot(x,y))
  analog={x:x/l,y:y/l}
  k.firstChild.style.transform='translate('+analog.x*r.width*.31+'px,'+analog.y*r.width*.31+'px)'
 }
 document.addEventListener('pointermove',e=>{if(e.target.id==='stick'&&e.target.hasPointerCapture(e.pointerId))stick(e.target,e)})
 for(const event of ['pointerup','pointercancel','lostpointercapture'])document.addEventListener(event,e=>{
  if(e.target.id==='stick'){analog={x:0,y:0};e.target.firstChild.style.transform=''}
  if(e.target.dataset?.press)touch.delete(e.target.dataset.press)
 })
}
function draw(events,dt,pads){
 const coords=view.draw(g,events,s.play)
 updateHud(g,events,coords,s,dt,pads,count>.4?String(Math.ceil((count-.4)/.7)):count>0?'JÁ!':'')
}
function frame(ms){
 const dt=Math.min(.15,Math.max(0,(ms-last)/1000));last=ms
 const pads=gamepads();poll(pads)
 if(desk){desk.frame(dt);requestAnimationFrame(frame);return}
 if(cinematic()){runFilm(dt);requestAnimationFrame(frame);return}
 if(playing()){
  const events=[]
  if(count>.4){taps.clear();presses.clear()}
  if(count>0){
   const old=count;count=Math.max(0,count-dt)
   if(old>.4&&count<=.4)sound.play('go')
   else if(Math.ceil((old-.4)/.7)!==Math.ceil((count-.4)/.7))sound.play('count')
  }
  if(count<=.4){
   acc+=dt*(s.lab?.slow ? .65 : 1)
   while(acc>=1/60&&!g.result){
    if(s.lab&&(s.lab.editing||g.tick>=780)){acc=0;break}
    step(g,s.lab?labInput(g,s.lab.index,s.lab.scenario,s.lab.detonate):[input(0,pads[0]),input(1,pads[1])])
    if(s.lab)s.lab.detonate=false
    if(!s.lab)clip.capture(g)
    taps.clear();presses.clear()
    events.push(...g.events)
    acc-=1/60
   }
  }
  playEvents(events)
  sound.tension(Math.max(1-Math.min(...g.players.map(p=>p.hp/p.maxHp)),1-g.left/60))
  if(g.result){
   settle()
   beginEnding(g,events)
  }else draw(events,dt,pads)
 }else if(!$('#shell').hidden&&(dirty||ms-paint>=33)){
  gallery.render(ms*.001,portraits(s));dirty=false;paint=ms
 }
 requestAnimationFrame(frame)
}
function fatal(e){
 $('#error').hidden=false;$('#error').textContent='Não foi possível iniciar o gráfico 3D. Use o Chrome ou Edge com aceleração de hardware. '+e.message
}
addEventListener('error',e=>{if(e.error)fatal(e.error)})
try{
 scenery();gallery=new Gallery($('#hero'));volume();bind();show('home')
 requestAnimationFrame(frame)
}catch(e){fatal(e);console.error(e)}
// Read-only snapshot for automated input / layout checks.
window.voltaState=()=>desk?desk.snapshot():({screen:s.screen,lesson:s.lab?.index??null,editing:!!s.lab?.editing,mode:s.mode,stage:s.stage,arena:s.arena,focus,count,ending,reviewing,mapWidth:g?.map.w,clock:g?.left,compact:s.o.compact,tick:g?.tick,players:g?.players.map(({x,y,state,hp,slot,ammo,stats,kit,air,trapChain})=>({x,y,state,hp,slot,ammo,air,trapChain,kit:[...kit],stats:{...stats}})),blast:!!s.play?.blast,power:!!s.play?.power,circuits:g?.circuits?.map(r=>({count:r.tiles.length,distance:r.distance})),traps:g?.traps.length,result:g?.result,split:s.play?.split})

