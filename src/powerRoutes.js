// Cardinal turns are relative to the route. Bomb orientation is independent
// of the mine: the simulation adds each impulse only if its blast reaches
// the airborne target. These fixtures supply placements, never a landing.
const E=0,S=1,W=2,N=3
const mine=(x,y,turn)=>({type:'M',x,y,turn})
const bomb=(x,y,turn)=>({type:'B',x,y,turn})
const panel=(x,y,turn)=>({type:'F',x,y,turn})
const spring=(x,y,turn)=>({type:'R',x,y,turn})
const pit=(x,y)=>({type:'P',x,y,turn:E})

function route(id,name,hint,devices){
  const [{x,y}]=devices
  const layout=devices.map(t=>({type:t.type,dx:t.x-x,dy:t.y-y,turn:t.turn}))
  const kit=[...new Set(layout.map(t=>t.type))]
  return {id,name,hint,anchor:{x,y,r:0},kit,layout,long:true,blast:true,power:true}
}

// Keep the launch cell, heading and approach identical for these four tests.
function comparison(id,count,name,hint){
  const bank=[bomb(4,7,E),bomb(4,9,E),bomb(5,7,E),bomb(5,9,E)]
  return route(id,name,hint,[mine(4,8,E),...bank.slice(0,count),pit(4+3+2*count,8)])
}

export const powerRoutes=[
  comparison(117,1,'Uma bomba · 5 casas','A mina lança por três casas. Uma bomba acrescenta duas até o fosso.'),
  comparison(118,2,'Duas bombas · 7 casas','As duas bombas apontam no sentido da mina e somam quatro casas ao voo.'),
  comparison(119,3,'Três bombas · 9 casas','A terceira bomba prolonga o voo por mais duas casas. O alvo atravessa o centro.'),
  comparison(120,4,'Quatro bombas · 11 casas','As quatro bombas alinhadas levam o alvo até a última casa livre da pista.'),

  route(121,'Vento cruzado','Duas bombas laterais desviam o voo em quatro casas. O alvo cai na diagonal.',[
    mine(6,5,E),bomb(6,4,S),bomb(7,4,S),pit(9,9)
  ]),
  route(122,'Equilíbrio de forças','Os dois pares de bombas apontam em sentidos opostos. O alcance volta às três casas da mina.',[
    mine(5,8,E),bomb(5,7,E),bomb(5,9,W),bomb(6,7,N),bomb(6,9,S),pit(8,8)
  ]),
  route(123,'Marcha à ré','As quatro bombas invertem o arremesso. O pouso acontece cinco casas atrás da mina.',[
    mine(9,8,E),bomb(9,7,W),bomb(9,9,W),bomb(10,7,W),bomb(10,9,W),pit(4,8)
  ]),
  route(124,'Arco do trovão','Uma bomba prolonga o salto e quatro desviam o alvo até a bobina.',[
    mine(6,11,N),bomb(5,11,N),bomb(7,11,E),bomb(5,10,E),bomb(7,10,E),bomb(6,10,E),
    {type:'T',x:14,y:6,turn:E}
  ]),
  route(125,'Pavio em série','O alvo encontra quatro explosões sucessivas ao longo do mesmo voo.',[
    mine(4,8,E),bomb(5,8,E),bomb(7,8,E),bomb(8,8,E),bomb(10,8,E),pit(15,8)
  ]),
  route(126,'Curva em dois tempos','O primeiro voo cobre cinco casas. A segunda mina muda o rumo e dispara três bombas.',[
    mine(4,5,E),bomb(4,6,E),mine(9,5,S),bomb(8,5,S),bomb(10,5,S),bomb(9,6,S),pit(9,14)
  ]),
  route(127,'Trampolim em órbita','Três lançamentos com bombas levam o alvo a um anel de doze molas.',[
    mine(5,5,E),bomb(5,6,S),mine(8,7,S),bomb(9,7,E),mine(10,10,W),bomb(10,11,W),
    spring(5,10,S),spring(5,13,E),spring(8,13,E),spring(11,13,N),
    spring(11,10,N),spring(11,7,N),spring(11,4,W),spring(8,4,W),
    spring(5,4,S),spring(5,7,W),spring(2,7,S),spring(2,10,E)
  ]),
  route(128,'Travessia de 164 casas','O primeiro voo atravessa a arena. Vinte painéis conduzem o alvo a um novo lançamento.',[
    mine(4,5,E),bomb(4,4,E),bomb(5,4,E),bomb(4,6,E),
    panel(13,5,S),panel(13,13,W),panel(3,13,N),panel(3,4,E),
    panel(12,4,S),panel(12,12,W),panel(4,12,N),panel(4,7,E),
    panel(11,7,S),panel(11,10,W),panel(5,10,N),panel(5,3,E),
    panel(10,3,S),panel(10,11,W),panel(2,11,N),panel(2,6,E),
    panel(15,6,S),panel(15,9,W),panel(1,9,N),panel(1,8,E),
    mine(14,8,W),bomb(14,7,W)
  ]),
  route(129,'Nuvem na chegada','Duas minas com bombas desviam o alvo até a nuvem que se abre durante o segundo voo.',[
    mine(5,8,E),bomb(5,7,E),mine(10,8,S),bomb(11,8,S),{type:'G',x:10,y:13,turn:E}
  ]),
  route(130,'Entre dois vórtices','O primeiro vórtice arrasta o alvo até a segunda mina. O outro encerra o terceiro voo.',[
    mine(5,5,E),bomb(5,6,E),{type:'V',x:12,y:5,turn:E},mine(11,5,S),bomb(12,6,S),
    mine(11,10,W),bomb(12,10,W),{type:'V',x:4,y:10,turn:E}
  ]),
  route(131,'Bumerangue remoto','A mina envia o alvo sete casas adiante. No pouso, o detonador o lança de volta para a origem.',[
    mine(6,8,E),bomb(6,7,E),bomb(6,9,E),{type:'S',x:13,y:8,turn:W},bomb(13,7,W),bomb(13,9,W)
  ]),
  route(132,'A grande travessia','Três bombas prolongam os voos. Os painéis levam à última mina.',[
    mine(6,3,E),mine(9,3,E),mine(12,3,S),mine(12,6,E),mine(15,6,S),mine(15,9,W),
    mine(12,9,S),mine(12,12,W),mine(9,12,S),mine(9,15,W),mine(6,15,N),mine(6,12,W),
    mine(3,12,N),bomb(3,11,N),mine(3,7,E),bomb(3,6,E),mine(8,7,S),mine(8,10,W),
    mine(5,10,E),bomb(5,9,E),panel(10,10,E),panel(14,10,N),panel(14,5,W),
    panel(2,5,S),panel(2,11,E),panel(13,11,N),panel(13,4,W),panel(5,4,S),
    panel(5,8,E),panel(11,8,S),panel(11,13,W),panel(3,13,N),panel(3,9,E),
    panel(10,9,N),panel(10,6,W),panel(4,6,S),panel(4,12,E),panel(7,12,N),
    panel(7,7,E),panel(15,7,S),panel(15,11,W),panel(1,11,N),mine(1,5,S)
  ])
]
