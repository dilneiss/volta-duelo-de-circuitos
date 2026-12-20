// Authored in tile coordinates, in activation order. Every waypoint is an
// actual trap. The outgoing segment determines each panel or spring's facing.
// The trial runner only walks to the first one. No steering during the route.
function route(id,name,hint,points){
  const [x,y]=points[0]
  const layout=points.map(([px,py,type='F',facing=0],i)=>{
    let turn=facing
    if(type==='F'||type==='R'){
      const [nx,ny]=points[i+1]
      turn=nx>px?0:ny>py?1:nx<px?2:3
    }
    return {type,dx:px-x,dy:py-y,turn}
  })
  return {long:true,id,name,hint,anchor:{x,y,r:0},
    kit:[...new Set(layout.map(t=>t.type))],layout}
}

export const routes=[
  route(93,'Órbita explosiva','Uma volta por fora, um salto para o centro e uma mina na reta de volta.',[
    [6,3],[13,3],[13,13],[3,13],[3,5],[10,5,'R'],[10,8],
    [6,8],[6,11],[12,11],[12,4],[5,4,'M']
  ]),
  route(94,'Oito infinito','A primeira mola salta sobre a segunda. Na volta, a segunda lança o alvo para o fosso.',[
    [6,3],[13,3],[13,8],[10,8,'R'],[7,8],[3,8],[3,13],
    [9,13],[9,8,'R'],[9,5],[6,5,'P']
  ]),
  route(95,'Serpente elétrica','O zigue-zague percorre quatro faixas até a bobina que dispara as duas bombas.',[
    [6,5],[15,5],[15,7],[1,7],[1,9],[15,9],[15,11],[1,11,'T'],[2,11,'B'],[3,11,'B']
  ]),
  route(96,'De polo a polo','Os painéis percorrem a arena de cima a baixo. Duas molas levam ao choque final.',[
    [5,8],[5,1],[11,1],[11,15],[5,15],[5,11,'R'],[8,11],[8,4],[6,4,'R'],[6,7,'T']
  ]),
  route(97,'Doze saltos','Doze molas em sequência contornam a pista. A última devolve o alvo aos painéis.',[
    [6,8],[13,8,'R'],[13,5,'R'],[10,5,'R'],[7,5,'R'],[4,5,'R'],[1,5,'R'],
    [1,8,'R'],[1,11,'R'],[4,11,'R'],[7,11,'R'],[10,11,'R'],[13,11],
    [15,11,'R'],[15,8],[15,6],[1,6,'M']
  ]),
  route(98,'Olho do furacão','Na saída da espiral, o vórtice puxa o alvo direto para o fosso.',[
    [7,3],[13,3],[13,13],[4,13],[4,11],[10,11],[10,5],[6,5],[6,8],[1,8,'V'],[2,8,'P']
  ]),
  route(99,'Curto-circuito','A trajetória cruza o próprio rastro. A bobina dispara a mina ao lado da pista.',[
    [8,4],[13,4],[13,12],[3,12],[3,7],[11,7],[11,10],[5,10],[5,5],[9,5,'T'],[8,6,'M']
  ]),
  route(100,'Cem casas','A espiral fecha uma casa por volta. O salto final completa cem casas até o fosso.',[
    [6,3],[13,3],[13,13],[3,13],[3,4],[12,4],[12,12],[4,12],
    [4,5],[11,5],[11,11],[5,11],[5,6],[10,6,'R'],[10,9,'P']
  ]),
  route(101,'Quatro pontas','Os quatro braços da pista levam às bordas antes de voltar à bobina e à bomba.',[
    [9,1],[10,1],[10,6],[15,6],[15,10],[10,10],[10,15],[6,15],
    [6,10],[1,10],[1,6],[6,6],[6,4,'T'],[7,4,'B']
  ]),
  route(102,'Trama de fogo','Depois das voltas pelo centro, a mina e as duas bombas apontam para o mesmo lado. O voo final cobre sete casas.',[
    [6,4],[13,4],[13,12],[3,12],[3,6],[11,6],[11,10],[5,10],[5,8],
    [15,8],[15,5],[1,5],[1,11],[14,11],[14,7],[2,7,'M'],[2,6,'B'],[2,8,'B']
  ]),
  route(103,'Escada aérea','A primeira mola passa por cima de um painel. Ele fica à espera na segunda metade da rota.',[
    [6,3],[7,3,'R'],[7,6,'R'],[10,6,'R'],[10,9,'R'],[13,9,'R'],[13,12],
    [4,12,'R'],[4,9,'R'],[7,9],[7,4],[12,4],[12,10],[2,10],[2,5],[13,5,'T']
  ]),
  route(104,'Varredura total','Onze retas cobrem a arena. Os impulsos das quatro bombas se anulam em pares e o alvo voa três casas.',[
    [6,3],[13,3],[13,4],[3,4],[3,5],[15,5],[15,6],[1,6],[1,7],[15,7],[15,8],
    [1,8],[1,9],[15,9],[15,10],[1,10],[1,11],[13,11],[13,12],[3,12],[3,13],
    [13,13,'M',2],[12,12,'B',0],[12,13,'B',2],[11,12,'B',0],[11,13,'B',2]
  ])
]
