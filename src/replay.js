// Only render data is retained. Playing a clip never advances the simulation,
// touches the bot's RNG or calls the match scoring code.
const cloneList=list=>list.map(p=>({...p}))
const copyPilot=p=>({...p,stock:[...p.stock],stats:{...p.stats},keys:{...p.keys},
  pending:p.pending&&{...p.pending},qte:p.qte&&{...p.qte,seq:[...p.qte.seq]}})
export const KNOCKOUT_TIME=3.6
export function endingFor(g){
 const losers=g.players.filter(p=>p.hp<=0).map(p=>p.id)
 return {elapsed:0,duration:losers.length?KNOCKOUT_TIME:1.25,losers}
}

export class Highlight {
 constructor(seconds=2.5){
  this.frames=new Array(Math.round(seconds*60)+1)
  this.length=0
  this.next=0
 }
 capture(g){
  this.frames[this.next]={map:g.map,t:g.t,tick:g.tick,left:g.left,players:g.players.map(copyPilot),
   traps:cloneList(g.traps),shots:cloneList(g.shots),clouds:cloneList(g.clouds),items:cloneList(g.items),
   nextItem:g.nextItem&&{...g.nextItem},result:g.result&&{...g.result},events:cloneList(g.events)}
  this.next=(this.next+1)%this.frames.length
  this.length=Math.min(this.length+1,this.frames.length)
 }
 rewind(){
  this.cursor=-1;this.time=0;this.state={}
  this.duration=(this.length-1)/60
 }
 advance(dt){
  // Decelerate just before the final hit. Deliver all intervening sounds/VFX
  // once if the display refreshes more slowly than the simulation.
  const rate=this.duration-this.time<.56?.54:.94
  this.time=Math.min(this.duration,this.time+dt*rate)
  const end=Math.min(this.length-1,Math.floor(this.time*60+1e-6))
  const events=[]
  while(this.cursor<end){
   const i=(this.next-this.length+(++this.cursor)+this.frames.length)%this.frames.length
   const frame=this.frames[i]
   Object.assign(this.state,frame)
   events.push(...frame.events)
  }
  return {state:this.state,events,done:this.cursor===this.length-1}
 }
}
