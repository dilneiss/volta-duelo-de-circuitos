// Pilot data. Timings use seconds, distances use arena tiles.
const RUN_SCALE = 0.85;
function pilot(name,hp,baseSpeed,weapon,damage,mag,rate,load,burst,velocity,gunRange,strike,range,push,kit,caps) {
  const speed = Number((baseSpeed * RUN_SCALE).toFixed(3));
  const mass = hp / 1000;
  return {name,hp,speed,mass,weapon,damage,mag,rate,load,burst,velocity,gunRange,strike,range,push,kit:[...kit],caps};
}
export const fighters = [
  pilot('Raia',1000,5,'Pistola',40,6,.32,1.6,1,22,16,85,1.2,2.2,'MSB',[4,4,4]),
  pilot('Lastro',1120,4.3,'Escopeta',17,4,.65,2.1,5,19,7,110,1.3,3,'SBG',[2,6,2]),
  pilot('Brisa',900,5.8,'Íons',30,7,.24,1.4,1,15,15,70,1.1,1.8,'FPS',[4,4,3]),
  pilot('Névoa',960,5.4,'Dupla',22,6,.35,1.7,2,21,14,75,1.2,2,'MGF',[3,3,3]),
  pilot('Dique',1050,4.3,'Arco',50,5,.48,1.8,1,14,9,95,1.2,2.5,'PMG',[6,3,2]),
  pilot('Fenda',920,5.8,'Disco',32,6,.22,1.3,1,27,16,95,1.4,2.4,'MFP',[3,2,3]),
  pilot('Ápice',940,5.4,'Tripla',20,5,.4,1.8,3,23,16,80,1.2,2,'MSB',[4,4,4]),
  pilot('Titan',1180,4.1,'Canhão',85,4,.72,2.2,1,17,14,120,1.4,3.2,'SBG',[1,8,2]),
  pilot('Íris',960,5.7,'Pulsar',28,6,.3,1.5,2,23,15,100,1.5,2.5,'FMP',[3,3,3])
];
