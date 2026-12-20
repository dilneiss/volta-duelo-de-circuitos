import test from 'node:test'
import assert from 'node:assert/strict'
import {sightTargets} from '../src/view.js'

test('wall cutaways never reveal a hidden device in the other viewport',()=>{
 const [a,b]=[{id:0},{id:1}]
 const own={x:5,y:6,owner:0,visibleUntil:0}
 const rival={x:4,y:6,owner:1,visibleUntil:0}
 const g={players:[a,b],traps:[own,rival],t:1}
 assert.deepEqual(sightTargets(g,a,false),[a,b,own])
 assert.deepEqual(sightTargets(g,b,false),[a,b,rival])
 rival.visibleUntil=9
 assert.deepEqual(sightTargets(g,a,false),[a,b,own,rival])
 g.t=9
 assert.deepEqual(sightTargets(g,a,false),[a,b,own])
 const lane=sightTargets(g,a,true).slice(2)
 assert.ok([6,7,8,9,10,11,12].every(x=>lane.some(p=>p.x===x&&p.y===9)))
})
