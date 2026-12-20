import test from 'node:test'
import assert from 'node:assert/strict'
import {findEntries,listMarkup} from '../src/testpanel.js'
import {fighters} from '../src/fighters.js'
import {templates} from '../src/armory.js'
import {catalog} from '../src/catalog.js'
const ids=(...args)=>findEntries(...args).map(e=>e.id)
test('number lookup is exact and keeps the same IDs in every filter',()=>{
 assert.deepEqual(ids('#1'),[1])
 assert.deepEqual(ids(' 092 '),[92])
 assert.deepEqual(ids('#002','kits'),[])
 assert.deepEqual(ids('','guided'),[1,2,3,4,5,6,7,8])
 assert.equal(ids('','kits').length,84)
 const reviews={1:{status:'approved'},86:{status:'adjust'}}
 assert.deepEqual(ids('','approved',reviews),[1])
 assert.deepEqual(ids('','adjust',reviews),[86])
 assert.equal(ids('','pending',reviews).length,130)
 assert.deepEqual(ids('','long'),Array.from({length:40},(_,i)=>i+93))
 assert.deepEqual(ids('','power'),Array.from({length:16},(_,i)=>117+i))
 assert.deepEqual(ids('amplificacao'),ids('','power'))
 assert.deepEqual(ids('104'),[104])
 assert.deepEqual(ids('','blast'),Array.from({length:12},(_,i)=>105+i))
 assert.deepEqual(ids('explosoes'),ids('','blast'))
 assert.deepEqual(ids('#116','blast'),[116])
 assert.equal(ids('','sets').length,6)
})
test('pilot kits, preset labels, unordered trap codes and accents are searchable',()=>{
 for(const f of fighters){
  assert.deepEqual(ids(f.name,'pilot'),ids('','mine',{},f.kit))
  assert.equal(ids(f.name,'pilot').length,1)
 }
 for(const [n,k] of templates){
  assert.deepEqual(ids(n,'sets'),ids('','mine',{},[...k]))
  assert.deepEqual(ids([...k].reverse().join(''),'kits'),ids(k,'kits'))
 }
 assert.ok(ids('vortice bobina').includes(2))
 assert.match(listMarkup(catalog,{}),/data-test="run\/92"/)
})
