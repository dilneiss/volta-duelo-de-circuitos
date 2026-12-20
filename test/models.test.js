import test from 'node:test'
import assert from 'node:assert/strict'
import {Box3, Quaternion, Vector3} from 'three'
import {makePilot,makeTrap} from '../src/models.js'
import {fighters} from '../src/fighters.js'

function measure(pilot) {
  pilot.updateMatrixWorld(true)
  return new Box3().setFromObject(pilot,true)
}

test('All pilots fall on either side, meet the deck and remain still at shutdown',()=>{
  for(const [i,pilot] of fighters.entries()) for(const side of [1,-1]){
    const body=makePilot(i,i%2)
    const pose=t=>body.userData.pose({state:'defeat',fall:t,fallSide:side},17+t)
    const label=pilot.name+' / '+side
    for(const t of [0,.15,.48,.74,1.31,1.63,1.76,1.95,2.62,3.6]){
      pose(t)
      const box=measure(body)
      assert.ok(Math.abs(box.min.y-.003)<.0001,label+' floor at '+t)
      if(t===.74) assert.ok(body.children[0].position.y<.42,label+' knees')
      if(t===3.6) {
        assert.ok(box.max.y<.74,label+' at rest')
        assert.ok(box.min.x> -1.22&&box.max.x<1.22&&box.min.z>-.97&&box.max.z<.97,label+' camera')
        const head=body.getObjectByName('p'+i+(i%2)+'head')
        assert.ok(head.getWorldPosition(new Vector3()).x*side>.54,label+' direction')
        const settled=head.matrixWorld.clone()
        pose(5)
        body.updateMatrixWorld(true)
        assert.deepEqual(head.matrixWorld.elements,settled.elements)
      }
    }
  }
})

test('Independent pilot lights fade, remain off and reset for the next match',()=>{
  const a=makePilot(0,0), b=makePilot(0,0)
  const light=pilot=>pilot.getObjectByProperty('isMesh',true).parent.children.find(m=>m.userData.lamp).material.color.r
  a.userData.pose({state:'defeat',fall:3.6},4)
  assert.ok(light(a)<.02)
  assert.equal(light(b),1)
  a.userData.pose({state:'idle'},5)
  assert.equal(light(a),1)
})

test('Velocity controls gait and heading while the shot applies a decaying kick',()=>{
  const p=makePilot(1,0), pose=p.userData.pose
  const foot=p.getObjectByName('p10foot')
  const gun=p.getObjectByName('p10weapon')
  const angles=[]
  for(let i=0;i<=60;i++){
    pose({state:'move',vx:4.3,vy:0,dx:0,dy:1},i/60)
    angles.push(foot.rotation.x)
  }
  assert.ok(Math.max(...angles)-Math.min(...angles)>.45)
  assert.ok(Math.abs(p.rotation.y-Math.PI/2)<.01)
  const frozen=foot.quaternion.clone()
  pose({state:'move',vx:4.3,vy:0,dx:0,dy:1},1)
  assert.ok(foot.quaternion.angleTo(frozen)<1e-6)
  pose({state:'shoot',dx:1,dy:0},1.1)
  const kick=gun.quaternion.angleTo(new Quaternion())
  pose({state:'shoot',dx:1,dy:0},1.25)
  assert.ok(gun.quaternion.angleTo(new Quaternion())<kick*.25)
})

test('The defeat animation preserves limb continuity throughout contact and recovery',()=>{
  for(const side of [1,-1]){
    const pilot=makePilot(3,0)
    const joints=[]
    pilot.traverse(n=>{if(n.isGroup)joints.push([n,n.quaternion.clone()])})
    let y=pilot.children[0].position.y
    for(let i=0;i<216;i++){
      pilot.userData.pose({state:'defeat',fall:i/60,fallSide:side},i/60)
      for(const [joint,last] of joints){
        assert.ok(joint.quaternion.angleTo(last)<.24,joint.name+' on frame '+i)
        last.copy(joint.quaternion)
      }
      assert.ok(Math.abs(pilot.children[0].position.y-y)<.055,'impact displacement on frame '+i)
      y=pilot.children[0].position.y
    }
  }
})

test('The nine weapon frames have distinct silhouettes and animated muzzle anchors',()=>{
  const dimensions=new Set()
  for(const [i,c] of fighters.entries()){
    const body=makePilot(i,0), pose=body.userData.pose
    const weapon=body.getObjectByName('p'+i+'0weapon')
    const muzzles=body.userData.muzzles
    assert.equal(muzzles.length,c.weapon==='Dupla'?2:1)
    pose({state:'shoot',dy:1},.3)
    for(const muzzle of muzzles){
      const tip=muzzle.getWorldPosition(new Vector3())
      assert.ok(tip.z>.48&&tip.y>.7&&tip.y<1.5,c.weapon)
    }
    const frame=weapon.children[0]
    const local=new Box3()
    for(const mesh of frame.children){
      if(!mesh.isMesh)continue
      mesh.geometry.computeBoundingBox()
      local.union(mesh.geometry.boundingBox)
    }
    dimensions.add(local.getSize(new Vector3()).toArray().map(v=>v.toFixed(2)).join(','))
    pose({state:'idle',reload:c.load/2},.6)
    const loading=weapon.quaternion.clone()
    pose({state:'idle'},2)
    assert.ok(loading.angleTo(weapon.quaternion)>.2,c.weapon+' reload')
  }
  assert.equal(dimensions.size,9)
})

test('Spring, vortex, shock and airborne knockdown use separate poses and apply altitude once',()=>{
  const body=makePilot(4,0),pose=body.userData.pose
  const head=body.getObjectByName('p40head'),points=[]
  for(const [i,state] of ['air','pull','stun','down'].entries()){
    const air=state==='air'||state==='down' ? .67:0
    body.position.y=air
    pose({state,air},i+1)
    pose({state,air},i+1.25)
    assert.ok(Math.abs(measure(body).min.y-air-.003)<.0001,state)
    const pos=head.getWorldPosition(new Vector3())
    assert.ok(points.every(p=>p.distanceTo(pos)>.05),state)
    points.push(pos)
  }
})

test('All devices fit one tile and mechanical animations replay identically in split screen',()=>{
  for(const type of 'MSBFPGRVT'){
    const trap=makeTrap(type,0)
    if('RVT'.includes(type)){
      const part=trap.children.at(-1)
      const frame=t=>{
        trap.userData.animate(t,true)
        trap.updateMatrixWorld(true)
        return part.matrixWorld.clone().elements
      }
      const first=frame(.14)
      assert.notDeepEqual(frame(.5),first)
      assert.deepEqual(frame(.14),first)
    }
    const box=measure(trap)
    assert.ok(box.min.y>=0&&box.min.y<.02,type+' base')
    assert.ok(box.max.x<.5&&box.min.x>-.5&&box.max.z<.5&&box.min.z>-.5,type+' footprint')
  }
})
