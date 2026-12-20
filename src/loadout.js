import {fighters} from './fighters.js'
import {deviceCatalog,templates,getLoadout,selectedKit,sequenceHint} from './armory.js'
import {$,btn,colors,icon,save,two} from './common.js'

const weapons=[
 'Tiros precisos em linha reta.', 'Cinco chumbos por disparo. Aproxime-se.', 'Projéteis que aceleram em voo.',
 'Duas pistolas com tiros convergentes.', 'Flecha em arco sob efeito da gravidade.', 'Ricocheteia uma vez e perde potência.',
 'Rajada de três disparos em sequência.', 'Explosão de área e recuo pesado.', 'Dois pulsos em trajetória helicoidal.'
]
export function armoryPage(s){
 const {id,slot,kit}=s.edit,idx=s.picks[id],p=fighters[idx],{caps}=getLoadout(idx,kit)
 const rack=kit.map((k,i)=>btn('slot/'+i,
  '<small>'+two(i+1)+'</small>'+icon(k)+deviceCatalog[k].name+'<b>×'+caps[i]+'</b>','rack-slot'+(slot===i?' current':''))).join('')
 const cards=Object.entries(deviceCatalog).map(([k,d])=>{
  const n=kit.indexOf(k)
  return btn('equip/'+k,
   '<div class="portrait" data-device="'+k+'" data-side="'+id+'"></div>'+
   (n<0?'':'<i>'+two(n+1)+'</i>')+'<b>'+d.name+'</b><small>'+d.kind+'</small>',
   'device'+(n<0?'':' mounted'),d.name+' · '+d.hint)
 }).join('')
 const presets=templates.map(([name,k],i)=>btn('template/'+i,name,'preset'+(kit.join('')===k?' current':''))).join('')
 return `<div class="armory" style="--pc:${colors[id]}">
 <section><div class="device-grid">${cards}</div><p id="device-info">${deviceCatalog[kit[slot]].hint}</p></section>
 <section class="rack"><span class="tag">P${id+1} &nbsp; / &nbsp; ${p.name} · ${p.weapon}</span><p>${weapons[idx]}</p>
 <div class="loadout">${rack}</div>
 <p>Escolha uma posição e depois a armadilha. Se ela já estiver no kit, as duas trocam de lugar.</p>
 <span class="tag">Kits prontos</span><div class="presets">${presets}</div>
 <p class="hint">${sequenceHint(kit)}</p></section></div>
 <div class="actions">${btn('stockkit','Kit original','outline')}${btn('tests',icon('lab')+' Testar este kit','outline lab-entry')}${btn('applykit','Aplicar kit'+icon('right'),'primary')}</div>`
}
export function inspectDevice(focus){
 const [action,k]=focus.split('/')
 if(action==='equip'&&deviceCatalog[k])$('#device-info').textContent=deviceCatalog[k].hint
}
export function editAction(s,key,x,show){
 if(key==='editkit'){
  if(s.mode==='story'&&x==='1')return
  s.edit={id:+x,slot:0,kit:selectedKit(s,+x).kit}
  show('armory');return
 }
 const draft=s.edit,{kit,slot,id}=draft
 const index=s.picks[id]
 switch(key){
  case 'slot':draft.slot=+x;break
  case 'equip':{
   const other=kit.indexOf(x)
   if(other!==-1)kit[other]=kit[slot]
   kit[slot]=x
   draft.slot=(slot+1)%3
   break
  }
  case 'template':draft.kit=[...templates[+x][1]];draft.slot=0;break
  case 'stockkit':draft.kit=getLoadout(index).kit;draft.slot=0;break
  case 'applykit':
   s.custom[id+'-'+index]=[...kit]
   save('kits',s.custom)
   return show('setup','editkit/'+id)
  default:return
 }
 show('armory',x===undefined?key:key+'/'+x)
}
