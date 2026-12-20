import {byId,distanceLabel,aimBombs} from './sequences.js'
import {deviceCatalog} from './armory.js'
import {fighters} from './fighters.js'

const storageKey = 'volta1.combo-reviews.v1'
const labels = {approved:'Aprovado', adjust:'Ajustar', pending:'Pendente'}
const hasKey = (table,key) => typeof key === 'string' && Object.prototype.hasOwnProperty.call(table,key)
const count = n => Number.isSafeInteger(n) && n >= 0
const record = v => v && typeof v === 'object' && !Array.isArray(v)
export const code = id => '#' + String(id).padStart(3,'0')

function validId(id) {
  if (typeof id === 'string' && String(Number(id)) === id) id = Number(id)
  return byId.has(id)
}

// Keep only a reproducible result. The live test can keep moving its pose,
// changing its pilots and accumulating events after this review is saved.
function snapshot(run) {
  if (!record(run)) return null
  const {pose,picks,order,hits,damage,full} = run
  if (!record(pose) || !count(pose.x) || !count(pose.y) || !count(pose.r) || pose.r > 3 ||
      !Array.isArray(picks) || picks.length !== 2 ||
      ![...picks].every(i => count(i) && i < fighters.length) ||
      !Array.isArray(order) || ![...order].every(k => hasKey(deviceCatalog,k)) ||
      !count(hits) || !count(damage) || typeof full !== 'boolean') return null
  const {x,y,r} = pose
  const extra = Number.isFinite(run.distance) && run.distance>=0 && count(run.peak)
    ? {distance:run.distance,peak:run.peak} : {}
  if([run.throws,run.landings,run.shortThrows].every(count)&&run.shortThrows<=run.landings&&run.landings<=run.throws){
    Object.assign(extra,{throws:run.throws,landings:run.landings,shortThrows:run.shortThrows})
  }
  if(Number.isFinite(run.maxRange)&&run.maxRange>=0&&count(run.boosts)){
    Object.assign(extra,{boosts:run.boosts,maxRange:run.maxRange})
    if(Array.isArray(run.ranges)&&run.ranges.length===run.landings&&run.ranges.every(r=>Number.isFinite(r)&&r>=0))
      extra.ranges=run.ranges.slice()
  }
  if(typeof run.faces==='string'&&/^[0-3]{1,12}$/.test(run.faces))extra.faces=run.faces
  return {pose:{x,y,r}, picks:[...picks], order:[...order], hits, damage, full, ...extra}
}

function reviewOf({status,note,run}) {
  return {
    status:hasKey(labels,status) ? status : 'pending',
    note:typeof note === 'string' ? [...note].slice(0,500).join('') : '',
    run:snapshot(run)
  }
}

export function readReviews() {
  const records = {}
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey))
    if (record(saved)) for (const [id,value] of Object.entries(saved)) {
      if (validId(id) && record(value)) records[id] = reviewOf(value)
    }
  } catch {
    // Offline pages can run with storage disabled. Leave other saves alone.
  }
  return records
}

export function writeReview(records,id,patch) {
  if (!validId(id) || !record(patch)) return false
  // A successful run never sets the user's verdict. Preserve fields not
  // being edited and keep the in-memory change even if persistence fails.
  records[id] = reviewOf({...records[id],...patch})
  try {
    localStorage.setItem(storageKey,JSON.stringify(records))
    return true
  } catch {
    return false
  }
}

export function report(entry,review) {
  const {status,note,run} = reviewOf(review ?? {})
  const name = k => deviceCatalog[k].name
  const lines = [
    code(entry.id)+' · '+entry.name+' · '+labels[status],
    'Kit '+entry.kit.join('')+' · '+entry.kit.map(name).join(', ')
  ]
  if (entry.layout?.length) {
    const positions = aimBombs(entry,run?.faces).layout.map(({type,dx,dy,turn}) => {
      const arrow=entry.long&&'FRMB'.includes(type)?'→↓←↑'[turn??0]:''
      return type+arrow+'('+dx+', '+dy+')'
    })
    lines.push('Posições relativas · '+positions.join('  '))
  }
  if (run) {
    const {pose,picks,order,hits,damage,full} = run
    lines.push(
      'Piloto '+fighters[picks[0]].name+' → alvo '+fighters[picks[1]].name+
        ' · Origem ('+pose.x+', '+pose.y+') · Rotação '+pose.r*90+'°',
      order.length ? 'Ativações · '+order.map(name).join(' → ') : 'Nenhuma ativação',
      hits+(hits === 1 ? ' acerto' : ' acertos')+' · '+damage+' de dano · '+
        (full ? 'Sequência completa' : 'Sequência incompleta')
    )
    if(entry.long&&run.distance!=null) lines.push(distanceLabel(run.distance)+' casas · Combo máximo '+run.peak+'×')
    if(entry.blast&&run.throws!=null&&run.boosts!=null&&(entry.power||run.boosts)){
      lines.push(run.throws+(run.throws===1?' arremesso':' arremessos')+' · '+run.boosts+
        (run.boosts===1?' impulso':' impulsos')+' de bomba · Maior alcance '+distanceLabel(run.maxRange)+(run.maxRange===1?' casa':' casas'))
      if(run.ranges?.length)lines.push('Alcance por voo em casas · '+run.ranges.map(distanceLabel).join(' → '))
      if(run.shortThrows)lines.push('Voos interrompidos por parede · '+run.shortThrows)
    }else if(entry.blast&&run.throws!=null) lines.push(run.throws+' arremessos · '+(run.landings-run.shortThrows)+' pousos a 3 casas · '+run.shortThrows+' voos curtos')
  } else lines.push('Sem execução registrada')
  if (note.trim()) lines.push('Observação · '+note.trim())
  return lines.join('\n')
}
