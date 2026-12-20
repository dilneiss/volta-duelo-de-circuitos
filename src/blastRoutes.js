// Points are in world cells and default to contact mines. A point explicitly
// marked null is just the final landing spot. A side bomb adds two cells in
// its planted direction (0 east, 1 south, 2 west, 3 north) during the flight.
function route(id,name,hint,points,bombs=[]){
  const [x,y]=points[0]
  const layout=[]
  for(const [i,[px,py,type='M']] of points.entries()){
    if(type===null) continue
    let turn=0
    if(type==='M'||type==='R'||type==='F'){
      const [nx,ny]=points[i+1]
      turn=nx>px?0:ny>py?1:nx<px?2:3
    }
    layout.push({type,dx:px-x,dy:py-y,turn})
  }
  for(const [bx,by,turn=0] of bombs) layout.push({type:'B',dx:bx-x,dy:by-y,turn})
  const kit=[...new Set([...layout.map(t=>t.type),'R','F'])].slice(0,3)
  return {id,name,hint,anchor:{x,y,r:0},kit,layout,long:true,blast:true}
}

export const blastRoutes=[
  route(105,'Volta de fogo','Doze minas levam o alvo de volta ao ponto de partida. Cada voo cobre três casas.',[
    [6,3],[9,3],[12,3],[12,6],[12,9],[12,12],[9,12],[6,12],[3,12],[3,9],[3,6],[6,6],[6,3,null]
  ]),
  route(106,'Escada para o fosso','Seis lançamentos em ângulos retos. A última explosão leva o alvo ao fosso.',[
    [6,3],[6,6],[9,6],[9,9],[12,9],[12,12],[9,12,'P']
  ]),
  route(107,'Choque de retorno','Duas bombas apontam em sentidos opostos. Os impulsos se anulam e o alvo cai sobre a bobina.',[
    [9,3],[12,3],[12,6],[12,9],[12,12],[9,12],[6,12],[6,9],[9,9,'T']
  ],[[6,8,1],[6,10,3]]),
  route(108,'Três faixas','O alvo cruza a pista três vezes. O último salto retorna à faixa do meio.',[
    [5,5],[8,5],[11,5],[14,5],[14,8],[11,8],[8,8],[5,8],[2,8],[2,11],[5,11],[8,11],[11,11],[14,11],[14,8,null]
  ]),
  route(109,'Revezamento aéreo','Sete minas passam o alvo a três molas, que completam o trajeto até o fosso.',[
    [6,6],[6,3],[9,3],[12,3],[12,6],[12,9],[12,12],[9,12,'R'],[6,12,'R'],[6,9,'R'],[9,9,'P']
  ]),
  route(110,'Pista de pouso','As minas desenham duas retas no ar. Os painéis levam o alvo rente ao chão até o fosso.',[
    [4,5],[7,5],[10,5],[13,5],[13,8],[10,8],[7,8],[4,8,'F'],[1,8,'F'],[1,11,'F'],[14,11,'P']
  ]),
  route(111,'Anel de impacto','As explosões percorrem as quatro bordas da arena e fecham o anel pelo centro.',[
    [8,2],[11,2],[11,5],[14,5],[14,8],[14,11],[11,11],[11,14],[8,14],
    [5,14],[5,11],[2,11],[2,8],[2,5],[5,5],[5,8],[8,8],[8,5],[8,2,null]
  ]),
  route(112,'Rajada na queda','Duas bombas se compensam. A terceira soma duas casas ao último salto e o alvo cai no fosso a cinco casas da mina.',[
    [5,5],[8,5],[11,5],[14,5],[14,8],[14,11],[11,11],[8,11],[5,11],[5,8],[10,8,'P']
  ],[[5,7,1],[4,8,0],[5,9,3]]),
  route(113,'Norte e sul','O salto inicial leva ao lado norte. A sequência desce pelo centro e termina na borda oposta.',[
    [6,4],[6,1],[9,1],[9,4],[12,4],[12,7],[15,7],[15,10],[12,10],[9,10],[9,7],[6,7],[3,7],[3,10],[6,10],[6,13],[3,13,null]
  ]),
  route(114,'Descarga no centro','O alvo contorna a pista em duas direções e cai sobre a bobina no centro.',[
    [8,14],[11,14],[11,11],[14,11],[14,8],[11,8],[11,5],[11,2],[8,2],
    [5,2],[5,5],[2,5],[2,8],[2,11],[5,11],[8,11],[8,8,'T']
  ]),
  route(115,'Do ar ao trilho','A volta aérea termina em uma sequência de painéis. O fosso interrompe a última reta.',[
    [6,3],[9,3],[12,3],[12,6],[15,6],[15,9],[12,9],[12,12],[9,12],[9,15],[6,15],[6,12],[3,12],[3,9],
    [3,6,'F'],[10,6,'F'],[10,10,'F'],[4,10,'F'],[4,4,'F'],[11,4,'F'],[11,11,'F'],[5,11,'F'],[5,7,'F'],[9,7,'P']
  ]),
  route(116,'Dezenove detonações','Dezenove minas, uma após a outra. O alvo viaja 57 casas só com a força das explosões.',[
    [6,3],[9,3],[12,3],[12,6],[15,6],[15,9],[12,9],[12,12],[9,12],[9,15],
    [6,15],[6,12],[3,12],[3,9],[3,6],[6,6],[6,9],[9,9],[9,6],[9,3,null]
  ])
]
