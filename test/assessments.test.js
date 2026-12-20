import test from 'node:test'
import assert from 'node:assert/strict'
import {code,readReviews,writeReview,report} from '../src/assessments.js'

const key = 'volta1.combo-reviews.v1'
const entry = {id:1,name:'Salto minado',kit:[...'RMB'],layout:[
  {type:'R',dx:0,dy:0},{type:'M',dx:3,dy:0},{type:'B',dx:4,dy:-1}
]}
const attempt = () => ({
  pose:{x:6,y:8,r:3}, picks:[0,1], order:[...'RMB'], hits:3, damage:346, full:true
})

function storage(t,descriptor) {
  const before = Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const data = new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,...(descriptor ?? {value:{
    getItem:k => data.get(k) ?? null,
    setItem:(k,v) => data.set(k,v)
  }})})
  t.after(()=>{
    if (before) Object.defineProperty(globalThis,'localStorage',before)
    else delete globalThis.localStorage
  })
  return data
}

test('all catalog IDs persist independently and a full run never approves itself',t=>{
  const data = storage(t)
  const records = readReviews()
  assert.deepEqual(records,{})
  for (let id=1;id<=132;id++) {
    assert.match(code(id),/^#\d{3}$/)
    assert.equal(writeReview(records,id,{run:attempt()}),true)
    assert.equal(records[id].status,'pending')
  }
  assert.equal(writeReview(records,1,{status:'approved'}),true)
  assert.equal(writeReview(records,92,{status:'adjust',note:'Menos alcance'}),true)
  const restored = readReviews()
  assert.equal(Object.keys(restored).length,132)
  assert.deepEqual(restored[1],{status:'approved',note:'',run:attempt()})
  assert.deepEqual(restored[92],{status:'adjust',note:'Menos alcance',run:attempt()})
  assert.deepEqual(restored,records)
  assert.deepEqual([...data.keys()],[key])
})

test('stored results are detached from changing controls, replay and notes',t=>{
  storage(t)
  const records = {}, run = attempt()
  run.extra = 'not saved'
  writeReview(records,10,{run,note:'a'.repeat(499)+'🧪b'})
  run.pose.x++
  run.picks.reverse()
  run.order.pop()
  run.damage = 0
  assert.deepEqual(records[10].run,attempt())
  assert.equal(records[10].note,'a'.repeat(499)+'🧪')
  assert.deepEqual(readReviews(),records)
  writeReview(records,10,{note:'Corrigir a trajetória'})
  assert.deepEqual(readReviews()[10].run,attempt())
  writeReview(records,10,{run:null})
  assert.deepEqual(readReviews()[10],{status:'pending',note:'Corrigir a trajetória',run:null})
})

test('bad save data is isolated by ID and a broken snapshot never reaches the UI',t=>{
  const data = storage(t)
  for (const bad of ['','{','null','true','[{},{}]','"text"']) {
    data.set(key,bad)
    assert.deepEqual(readReviews(),{})
  }
  const records = {}
  for (const id of [0,133,-1,2.1,'1e0','01','__proto__','constructor',null]) {
    assert.equal(writeReview(records,id,{status:'approved'}),false)
  }
  assert.deepEqual(records,{})
  for (const invalid of [
    {pose:null},{pose:{x:3,y:2,r:4}},{pose:{x:0,r:1}},{picks:[-1,0]},{picks:[0,9]},
    {picks:[3]},{order:['constructor']},{order:'RMB'},{hits:-1},{damage:1.2},{full:1}
  ]) {
    data.set(key,JSON.stringify({
      1:{run:{...attempt(),...invalid},note:'a'.repeat(510),status:'constructor'},
      2:{run:attempt(),status:'approved',note:5}, 3:null, 4:[], 199:{}, ['__proto__']:{}
    }))
    assert.deepEqual(readReviews(),{
      1:{run:null,note:'a'.repeat(500),status:'pending'},
      2:{run:attempt(),note:'',status:'approved'}
    })
  }
})

test('disabled storage and quota failures preserve feedback in memory',async t=>{
  const fail = () => {throw new Error('unavailable')}
  for (const descriptor of [{get:fail},{value:{getItem:()=>null,setItem:fail}}]) {
    await t.test(descriptor.get ? 'storage blocked' : 'quota exceeded',t=>{
      storage(t,descriptor)
      const records = readReviews()
      assert.deepEqual(records,{})
      const review = {status:'adjust',note:'Mudar o dano',run:attempt()}
      assert.equal(writeReview(records,1,review),false)
      assert.deepEqual(records[1],review)
    })
  }
})

test('plain-text feedback identifies the exact trial, including repeated devices and misses',()=>{
  const text = report(entry,{status:'adjust',run:attempt(),note:'Trocar a bomba'})
  for (const part of ['#001','Salto minado','Ajustar','RMB','Mola, Mina, Bomba',
      'B(4, -1)','Raia','Lastro','(6, 8)','270°','Mola → Mina → Bomba','3 acertos',
      '346 de dano','Sequência completa','Trocar a bomba']) assert.ok(text.includes(part),part)
  const missed = report(entry,{run:{...attempt(),order:[],hits:0,damage:0,full:false}})
  assert.match(missed,/Nenhuma ativação\n0 acertos · 0 de dano · Sequência incompleta/)
  const repeated = report(entry,{run:{...attempt(),order:[...'RBB']}})
  assert.match(repeated,/Mola → Bomba → Bomba/)
  const pending = report({...entry,id:92})
  assert.match(pending,/^#092 · Salto minado · Pendente/)
  assert.match(pending,/Sem execução registrada/)
  assert.doesNotMatch(pending,/dano|acertos|undefined/)
})

test('long routes preserve distance, peak, directions and individual verdicts',t=>{
  storage(t)
  const run={...attempt(),distance:72.82,peak:12}
  writeReview({},93,{status:'approved',run})
  const saved=readReviews()[93]
  assert.deepEqual(saved.run,run)
  const text=report({...entry,id:93,long:true,layout:[{type:'F',dx:1,dy:2,turn:3}]},saved)
  assert.match(text,/F↑\(1, 2\)/)
  assert.match(text,/72,8 casas · Combo máximo 12×/)
})

test('blast verdict records actual three-cell flights separately from hits',t=>{
  storage(t)
  const run={...attempt(),distance:57,peak:19,throws:19,landings:19,shortThrows:0}
  writeReview({},116,{status:'adjust',run})
  const saved=readReviews()[116]
  assert.deepEqual(saved.run,run)
  const text=report({...entry,id:116,long:true,blast:true,layout:[{type:'M',dx:0,dy:3,turn:2}]},saved)
  assert.match(text,/M←/)
  assert.match(text,/19 arremessos · 19 pousos a 3 casas · 0 voos curtos/)
})
