const G=require('./load.js');const N=+process.argv[2]||30;
const ens=Object.keys(G.EN);
const units=Object.keys(G.CARDS).filter(i=>G.CARDS[i].type==='unit');
const rows=[];
for(const id of units){const c=G.CARDS[id];let a=0,d=0;for(const e of ens){a+=G.hitProb(c.slots,G.EN[e].def,null);d+=G.hitProb(G.EN[e].slots,c.def,null);}a/=ens.length;d/=ens.length;
  const r=G.evalDeck(Array(6).fill(id),N);rows.push([id,c.cost,a,d,r.turns,r.win,r.per['boss+pawn2']]);}
rows.sort((x,y)=>x[1]-y[1]||x[4]-y[4]);
for(const r of rows)console.log(r[0].padEnd(10),'c'+r[1],(r[2]*100).toFixed(0).padStart(3)+'%',(r[3]*100).toFixed(0).padStart(3)+'%','턴',r[4].toFixed(1).padStart(5),'승',r[5].toFixed(2),'보스',r[6].toFixed(2));
const by={};for(const r of rows)(by[r[1]]=by[r[1]]||[]).push(r[4]);
console.log('코스트별 평균 턴:',Object.entries(by).map(([c,v])=>'c'+c+' '+(v.reduce((a,b)=>a+b)/v.length).toFixed(1)).join(' / '));
const base=G.evalDeck(G.STARTER,N);console.log('\n시작덱 전투:',Object.entries(base.per).map(([k,v])=>k+' '+v.toFixed(2)).join(', '));
const sk=[];for(const id of Object.keys(G.CARDS)){if(G.CARDS[id].type!=='skill')continue;const r=G.evalDeck([...G.STARTER,id,id],N);sk.push([id,r.turns-base.turns,r.win-base.win,r.stat[id].played]);}
sk.sort((a,b)=>a[1]-b[1]);console.log('\n주문 카드 2장 추가 시 (턴 변화, 승률 변화, 사용횟수)');for(const k of sk)console.log(k[0].padEnd(10),k[1].toFixed(2),(k[2]*100).toFixed(1)+'%',k[3]);
let w=0;const st={};const RUNS=+process.argv[3]||300;for(let i=0;i<RUNS;i++){const r=G.simRun();w+=r.win;if(!r.win)st[r.stage]=(st[r.stage]||0)+1;}
console.log('\n원정 승률',(w/RUNS).toFixed(2),'패배 지점',JSON.stringify(st));
