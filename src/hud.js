import {labPanel,updateLab,labKeys} from './workbench.js'
import {fighters} from './fighters.js'
import {$,icon,colors,traps,clock,btn,drawMap,keyLabel} from './common.js'
import {FeedbackController} from '../vendor/GameFeel.js'
const commands=[['shoot','Atacar'],['plant','Plantar'],['scan','Radar'],['switch','Detonar'],['unit','Especial']]
const states={air:'No ar',pull:'Atraído',stun:'Atordoado',down:'Derrubado',retrieve:'Recolhendo',scan:'Radar',slide:'Impulso',trapped:'Preso',charge:'Carregando'}
const show=(el,v)=>{if(el.textContent!==v)el.textContent=v}
const html=(el,v)=>{if(el._v!==v){el.innerHTML=v;el._v=v}}
const percent=n=>100*Math.max(0,Math.min(1,n))+'%'
const feedback=[new FeedbackController(),new FeedbackController()]
const isTouch=matchMedia('(pointer:coarse)').matches || navigator.maxTouchPoints>0
const lab=(p,s)=>p.id===0?'P1':s.mode==='tutorial'?'ALVO':s.mode==='local'?'P2':'CPU'
let hud,alerts,points
export function setupHud(g,s){
 const {split}=s.play
 $('#game').className=split?'split':'single'
 $('#rail').innerHTML=g.players.map((p,i)=>{
  const c=fighters[p.fighter]
  return `<section class="kit" id="kit${i}" style="--pc:${colors[i]}">
  <div class="kname"><b>${lab(p,s)}</b> ${c.name}<small class="change"></small></div>
  <div class="stocks">${p.kit.map((type,n)=>'<div>'+icon(type)+'<b></b><small>'+traps[type]+'</small></div>').join('')}</div>
  <div class="ammo"><span>${icon('aim')}${c.weapon}</span><b></b><span>${icon('bolt')}<b></b></span></div>
  <div class="magazine" style="--rounds:${c.mag}">${'<i></i>'.repeat(c.mag)}</div>
  <div class="keys"></div></section>`
 }).join('')+`<section class="radar"><div class="readout">${g.map.name}</div><canvas id="minimap" width="320" height="320"></canvas>
 <div class="chrono">${btn('pause',icon('pause'),'tool','Pausa')}<strong id="clock"></strong>${btn('zoom',icon('full'),'tool','Mudar câmera')}</div></section>`
 $('#overlay').innerHTML=`<div id="life" ${s.play.life?'':'hidden'}>${g.players.map((p,i)=>'<div class="vital" style="--pc:'+colors[i]+'"><strong>'+lab(p,s)+' &nbsp; '+fighters[p.fighter].name+'</strong><div class="meter"><em></em><i></i></div><b></b></div>').join('')}</div>
 <div id="count"></div>`+g.players.slice(0,split?2:1).map((p,i)=>`<div class="viewport" id="vp${i}" style="--pc:${colors[i]};--them:${colors[1-i]}"><div class="pointer">➤</div><div class="buff"></div><div class="msg"></div><div class="qte"></div><div class="combo" hidden></div><div class="impact"></div></div>`).join('')+(s.lab?labPanel(s.lab):s.mode==='tutorial'?'<div id="tip"></div>':'')
 $('#touch').innerHTML=isTouch&&!s.lab?`<div id="stick"><i></i></div><div id="buttons">${[['prev','‹'],['next','›'],['switch','Detonar'],['unit','Especial'],['scan','Radar'],['plant','Plantar'],['shoot','Atacar']].map(([a,l])=>'<button data-press="'+a+'">'+l+'</button>').join('')}</div>`:''
 hud=g.players.map((p,i)=>{
  feedback[i].setPreferences({enabled:s.play.shake})
  const r=$('#kit'+i),v=$('#vp'+i),life=$('#life').children[i]
  return {mag:r.querySelector('.magazine'),rounds:Array.from(r.querySelector('.magazine').children),streak:v?.querySelector('.combo'),stocks:[...r.querySelector('.stocks').children],keys:r.querySelector('.keys'),ammo:r.querySelectorAll('.ammo b'),swap:r.querySelector('.change'),bar:life.querySelector('i'),trail:life.querySelector('em'),hp:life.querySelector('b'),notice:'',until:0,health:1,
  v,msg:v?.querySelector('.msg'),qte:v?.querySelector('.qte'),pointer:v?.querySelector('.pointer'),impact:v?.querySelector('.impact'),buff:v?.querySelector('.buff')}
 })
 alerts=[];points=null
}
function drawRadar(g){
 const canvas=$('#minimap')
 drawMap(canvas,g.map,g)
 const ctx=canvas.getContext('2d'),u=canvas.width/g.map.w
 alerts=alerts.filter(a=>a.expires>g.t)
 for(const a of alerts){
  ctx.beginPath();ctx.arc((a.x+.5)*u,(a.y+.5)*u,(1.1+a.expires-g.t)*u,0,6.29)
  ctx.lineWidth=4;ctx.strokeStyle='#ffb632';ctx.stroke()
 }
}
function track(p,pt,g,h){
 const {v,pointer}=h,{enemy,me}=pt,w=v.clientWidth,b=v.clientHeight
 const dx=enemy.x-me.x,dy=enemy.y-me.y
 const off=enemy.x<10||enemy.x>w-10||enemy.y<b*.09||enemy.y>b*.91
 pointer.hidden=!off
 if(!off)return
 const k=Math.max(0,Math.min((dx>0?w-22-me.x:me.x-22)/Math.max(.001,Math.abs(dx)),(dy>0?b*.85-me.y:me.y-b*.15)/Math.max(.001,Math.abs(dy))))
 pointer.style.left=me.x+dx*k+'px'
 pointer.style.top=me.y+dy*k+'px'
 const rival=g.players[1-p.id]
 pointer.style.transform='translate(-50%,-50%) rotate('+Math.atan2(dy,dx)+'rad) scale('+(Math.hypot(p.x-rival.x,p.y-rival.y)<6?1.28:1)+')'
 show(pointer,Math.abs(g.map.height(p.x,p.y)-g.map.height(rival.x,rival.y))>.6?'➤➤':'➤')
}
function practice(g,p,key){
 const target=g.players[1]
 const hints=[
 [!p.stats.placed,'Plante uma armadilha com '+key('plant')+'. Troque com '+key('prev')+' e '+key('next')+'.'],
 [!p.tutorialScan,'Segure '+key('scan')+' para varrer o piso. Solte e repita perto de um dispositivo.'],
 [!p.stats.damage,'Aproxime-se do alvo vermelho e segure '+key('shoot')+' para atacar.'],
 [p.units===3,'Segure '+key('unit')+' até disparar o especial.'],
 [true,'Treino livre • '+Math.round(target.hp)+' de vida no alvo. Esc abre o manual.']
 ]
 return hints.find(([ok])=>ok)[1]
}
export function updateHud(g,events,coords,s,dt,pads,count){
 points=coords||points
 for(const e of events){
  const h=hud[e.owner]
  if(e.type==='notice'&&h){h.notice=e.text;h.until=g.t+1.45}
  if(e.type==='scan'&&e.owner===0)g.players[0].tutorialScan=true
  if(e.type==='hit')feedback[e.owner].trigger({strength:.2,fovKick:e.amount>=80?3:1,duration:.33})
  if(e.type==='explosion')alerts.push({...e,expires:g.t+.6})
 }
 if(s.lab)updateLab(g,events,s.lab)
 show($('#clock'),clock(s.lab?Math.floor(g.t):Math.ceil(g.left)))
 drawRadar(g)
 const counter=$('#count')
 show(counter,count);counter.hidden=!count
 for(const p of g.players){
  const i=p.id,h=hud[i],c=fighters[p.fighter],cpu=i===1&&s.mode!=='local',key=a=>keyLabel(i,a,!!pads[i])
  const ratio=p.hp/p.maxHp
  h.hp.parentElement.classList.toggle('critical',ratio<=.25)
  h.rounds.forEach((bullet,n)=>bullet.classList.toggle('loaded',n<p.ammo))
  h.mag.classList.toggle('loading',p.reload>0)
  if(p.reload)h.mag.style.setProperty('--refill',percent(1-p.reload/c.load))
  h.health=Math.max(ratio,h.health-dt*.32)
  h.bar.style.width=percent(ratio);h.trail.style.width=percent(h.health)
  show(h.hp,Math.ceil(p.hp)+'')
  h.stocks.forEach((el,n)=>{
    el.classList.toggle('selected',n===p.slot);show(el.querySelector('b'),String(p.stock[n]))
  })
  show(h.ammo[0],p.reload?'↻ '+p.reload.toFixed(1):p.ammo+'/'+c.mag)
  show(h.ammo[1],String(p.units))
  show(h.swap,cpu||s.lab?'':key('prev')+' ‹ › '+key('next'))
  html(h.keys,s.lab?(i?'Alvo de teste':labKeys(s.lab)):cpu?(s.mode==='tutorial'?'Alvo fixo':['','Iniciante','Normal','Veterano'][g.cpu]):commands.map(([a,n])=>'<span class="'+(p.keys[a]?'held':'')+'"><kbd>'+key(a)+'</kbd> '+n+'</span>').join(''))
  if(!h.v)continue
  const rival=g.players[1-i]
  const combo=rival.trapWindow>0 && rival.trapChain>1
  h.streak.hidden=!combo
  if(combo){
   const power=rival.blastFlight&&rival.blastBoosts>0
   const label=power?rival.blastRange.toFixed(1).replace(/\.0$/,'').replace('.',',')+(rival.blastRange===1?' CASA':' CASAS'):rival.trapDamage+' DANO'
   show(h.streak,rival.trapChain+'×  ·  '+label)
  }
  const fx=feedback[i].update(dt)
  h.impact.style.opacity=String(fx.fovKick*.28)
  if(points?.[i])track(p,points[i],g,h)
  const q=p.qte
  h.qte.hidden=!q
  if(q){
   html(h.qte,'<small>Desarmar &nbsp; '+q.left.toFixed(1)+' s</small><div>'+q.seq.map((a,j)=>'<kbd class="'+(j<q.index?'done':j===q.index?'current':'')+'">'+key(a)+'</kbd>').join('')+'</div><i style="width:'+percent(q.left/q.total)+'"></i>')
  }
  const nearby=g.traps.some(a=>a.owner!==i&&a.visibleUntil>g.t&&Math.hypot(a.x-p.x,a.y-p.y)<=1.2)
  const message=q?'':h.until>g.t?h.notice:nearby&&!cpu?key('scan')+' · Desarmar':p.state==='charge'?'Especial '+Math.round(p.charge*100)+'%':states[p.state]||''
  h.msg.hidden=!message;show(h.msg,message)
  const status=[['shield','Escudo'],['speed','Turbo'],['poison','Veneno']].filter(([k])=>p[k]>0).map(([k,label])=>label+' '+Math.ceil(p[k])+'s').join('  ·  ')
  h.buff.hidden=!status;show(h.buff,status)
  if(!i&&!s.lab&&s.mode==='tutorial')show($('#tip'),practice(g,p,key))
 }
}
