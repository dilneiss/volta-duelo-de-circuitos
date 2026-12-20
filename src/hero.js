import * as T from 'three'
import {makePilot,makeTrap} from './models.js'

export class Gallery {
  constructor(canvas){
    this.canvas=canvas
    this.gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'})
    this.gl.autoClear=false
    this.gl.setClearColor(0,0)
    this.camera=new T.PerspectiveCamera(30,1,.02,30)
    this.library=new Map()
    this.scene=new T.Scene()
    this.scene.add(new T.HemisphereLight(0xfff9ed,0x6978b5,1.65))
    for(const [color,power,x,y,z] of [[0xfff0d8,2.3,-4,7,3],[0x5ce4ff,4.3,5,1,-3],[0xff8527,4,-2,3,-4]]){
      const light=new T.DirectionalLight(color,power)
      light.position.set(x,y,z)
      this.scene.add(light)
    }
    this.mx=0;this.my=0
    window.addEventListener('pointermove',e=>{
      this.mx=e.clientX/innerWidth-.5
      this.my=e.clientY/innerHeight-.5
    })
  }
  render(t,slots){
    const gl=this.gl,w=innerWidth,h=innerHeight
    if(this.w!==w||this.h!==h){
      gl.setPixelRatio(Math.min(devicePixelRatio,1.75))
      gl.setSize(w,h,false);this.w=w;this.h=h
    }
    gl.setScissorTest(false);gl.clear()
    gl.setScissorTest(true)
    for(const {index,side,device,rect,angle=side?-.36:.36,focus=.96,scale=1.04,low=false} of slots){
      const [left,top,width,height]=rect
      if(width<=0||height<=0||top>=h||left>=w||top+height<=0||left+width<=0)continue
      const key=(device||index)+'-'+side
      if(!this.library.has(key))this.library.set(key,device?makeTrap(device,side):makePilot(index,side))
      const body=this.library.get(key)
      this.scene.add(body)
      body.userData.animate?.(t,true)
      body.userData.pose?.({state:'hero',dx:0,dy:1,id:side},t+side*2)
      body.rotation.y=device?-.46+.28*Math.sin(.7*t)+this.mx*.5:angle+.09*Math.sin(t*.65+side)+this.mx*.35
      body.rotation.z=low?(side?-.06:.045):0
      gl.setViewport(left,h-top-height,width,height)
      gl.setScissor(Math.max(0,left),Math.max(0,h-top-height),Math.min(w,left+width)-Math.max(0,left),Math.min(h,top+height)-Math.max(0,top))
      gl.clearDepth()
      const cam=this.camera
      cam.aspect=width/height
      const distance=Math.max(scale, .86/cam.aspect)*1.866
      if(device)cam.position.set(0,focus+distance*.67,distance*.74)
      else cam.position.set(0,focus+(low?-.24:0)+this.my*.15,distance)
      cam.lookAt(0,focus,0);cam.updateProjectionMatrix()
      gl.render(this.scene,cam)
      this.scene.remove(body)
    }
  }
}
