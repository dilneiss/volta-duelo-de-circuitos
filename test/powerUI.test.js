import test from 'node:test'
import assert from 'node:assert/strict'
import {buildTestMap} from '../src/catalog.js'
import {aimBombs,bombFaces,turnBomb,byId,reviewGroup,rotatePose} from '../src/sequences.js'
import {forecast} from '../src/trials.js'
import {readReviews,writeReview,report} from '../src/assessments.js'

test('one bomb rotates independently, previews change and the original preset stays intact',()=>{
 const map=buildTestMap(),base=byId.get(117)
 let e=base
 for(const [i,r] of [5,Math.sqrt(13),1,Math.sqrt(13),5].entries()){
  assert.equal(bombFaces(e),String(i%4))
  assert.equal(bombFaces(base),'0')
  let pose=e.anchor
  for(let j=0;j<4;j++){
   const f=forecast(map,e,[0,1],pose)
   assert.equal(f.full,i%4===0)
   assert.ok(Math.abs(f.maxRange-r)<1e-6)
   assert.equal(f.boosts,1)
   pose=rotatePose(map,e,pose)
  }
  if(i<4)e=turnBomb(e,1)
 }
 assert.deepEqual(e,base)
 assert.equal(turnBomb(e,0),e)
 for(const bad of [null,[],{},'4','12','-1','',2])assert.equal(aimBombs(e,bad),e)
 const multi=turnBomb(byId.get(120),3)
 assert.equal(bombFaces(multi),'0010')
 assert.deepEqual(aimBombs(byId.get(120),'0010'),multi)
 assert.equal(reviewGroup('power').length,16)
 assert.equal(reviewGroup('long').length,40)
})
test('saved feedback reconstructs direction, range and the missed pit',t=>{
 let saved
 const before=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:()=>saved,setItem:(_,v)=>{saved=v}}})
 t.after(()=>{if(before)Object.defineProperty(globalThis,'localStorage',before);else delete globalThis.localStorage})
 const entry=byId.get(117),map=buildTestMap(),e=turnBomb(entry,1),picks=[0,1],pose=e.anchor
 const f=forecast(map,e,picks,pose)
 const run={...f,picks,pose,faces:bombFaces(e),ranges:f.flights.map(a=>a.range)}
 assert.ok(writeReview({},117,{status:'adjust',note:'Desvio',run}))
 run.ranges[0]=9
 const review=readReviews()[117]
 assert.equal(review.run.faces,'1')
 assert.equal(review.run.full,false)
 assert.deepEqual(aimBombs(entry,review.run.faces),e)
 assert.match(report(entry,review),/#117[\s\S]+B↓[\s\S]+1 impulso de bomba · Maior alcance 3,6 casas[\s\S]+Alcance por voo em casas · 3,6[\s\S]+Desvio/)
})
