
"use strict";
/* ================= 데이터 ================= */
const SLOT_FX={
  prime_extra_atk:{l:"소수→추가공격",c:"fx-atk"},
  even_ep:{l:"짝수→EP+1",c:"fx-ep"},
  square_heal:{l:"제곱수→HP+1",c:"fx-heal"},
  max_dmg_boost:{l:"큰눈(상위¼)→피해+1",c:"fx-atk"},
  stun:{l:"명중+소수→마비",c:"fx-deb"},
  lifesteal:{l:"명중→HP+1",c:"fx-heal"},
  poison:{l:"명중→독",c:"fx-deb"},
  prime_dmg:{l:"소수→피해+1",c:"fx-atk"},
};
const fxList=s=>s.fx?(Array.isArray(s.fx)?s.fx:[s.fx]):[];
const CFX={fib:"피보나치 눈(1·2·3·5·8)→피해+1"};
const RAR=["","◆","◆◆"];
// r: 희귀도 0 일반 / 1 고급 / 2 희귀
const CARDS={
  par:{type:"unit",name:"Par",cost:1,def:24,slots:[{die:"1d12"}],hp:3,dmg:1,r:0},
  impar:{type:"unit",name:"Impar",cost:1,def:45,slots:[{die:"1d10"}],hp:3,dmg:1,r:0},
  numerus:{type:"unit",name:"Numerus",cost:2,def:20,slots:[{die:"1d8"}],hp:4,dmg:1,r:0},
  compositus:{type:"unit",name:"Compositus",cost:2,def:36,slots:[{die:"1d8"}],hp:5,dmg:1,r:0},
  quadratum:{type:"unit",name:"Quadratum",cost:2,def:16,slots:[{die:"1d8",fx:["square_heal"]}],hp:4,dmg:1,r:0},
  euclid:{type:"unit",name:"유클리드호제법",cost:3,def:21,slots:[{die:"1d6",fx:["prime_extra_atk"]}],hp:5,dmg:1,r:1},
  fta:{type:"unit",name:"산술기본정리",cost:3,def:30,slots:[{die:"1d6",fx:["even_ep","prime_dmg"]}],hp:5,dmg:1,r:1},
  perfect:{type:"unit",name:"완전수의증명",cost:3,def:28,slots:[{die:"1d6",fx:["square_heal","lifesteal"]}],hp:6,dmg:1,r:1},
  lcm:{type:"unit",name:"최소공배수",cost:3,def:24,slots:[{die:"1d6"}],hp:4,dmg:2,r:1},
  fermat:{type:"unit",name:"페르마의소정리",cost:3,def:13,slots:[{die:"1d6",fx:["max_dmg_boost"]}],hp:4,dmg:1,r:1},
  erato:{type:"unit",name:"에라토스테네스",cost:4,def:17,slots:[{die:"1d4",fx:["prime_extra_atk","stun"]}],hp:6,dmg:1,r:2},
  fibo:{type:"unit",name:"피보나치",cost:4,def:55,slots:[{die:"1d6",fx:["poison"]}],hp:6,dmg:1,cfx:"fib",r:2},
  pascal:{type:"unit",name:"파스칼",cost:4,def:35,slots:[{die:"1d4",fx:["lifesteal","square_heal"]}],hp:7,dmg:2,r:2},
  gauss:{type:"unit",name:"가우스",cost:4,def:91,slots:[{die:"1d6",fx:["lifesteal"]}],hp:7,dmg:2,r:2},
  twin19:{type:"unit",name:"쌍둥이소수-19",cost:5,def:19,slots:[{die:"1d4",fx:["prime_extra_atk","prime_dmg"]}],hp:9,dmg:2,r:2},
  mersenne:{type:"unit",name:"메르센소수-31",cost:5,def:31,slots:[{die:"1d4",fx:["max_dmg_boost"]}],hp:9,dmg:3,r:2},
  amicable:{type:"unit",name:"친화수-220",cost:5,def:220,slots:[{die:"1d4",fx:["even_ep","poison"]}],hp:10,dmg:2,r:2},
  additio:{type:"skill",name:"Additio",cost:1,tgt:"enemy",text:"적에게 1d4 슬롯 추가 — 합이 커져 '1' 열쇠를 잃음",r:0},
  expansio:{type:"skill",name:"Expansio",cost:1,tgt:"enemy",text:"적 첫 슬롯 주사위 한 단계 확장 (d6→d8) — 명중률 하락",r:0},
  contractio:{type:"skill",name:"Contractio",cost:1,tgt:"ally",text:"아군 주사위 한 단계 축소 (d8→d6) — 명중률 상승 (최소 d4)",r:1},
  baega:{type:"skill",name:"배가",cost:0,tgt:"enemy",text:"적 방어 수 ×2 — 약수가 늘어남",r:0},
  yakbun:{type:"skill",name:"약분",cost:1,tgt:"ally",text:"아군 방어 수 ÷ 최소 소인수 — 약수가 줄어 맞기 어려워짐 (합성수만)",r:0},
  shield:{type:"skill",name:"완전제곱의방패",cost:1,tgt:"ally",text:"받는 공격 합이 완전제곱수면 무효 (1회) 🛡️",r:0},
  taunt:{type:"skill",name:"방패벽",cost:1,tgt:"ally",text:"다음 적 턴, 적이 이 유닛만 노림 🏹",r:0},
  revive:{type:"skill",name:"부활의서약",cost:1,tgt:"ally",text:"다음 치명상을 HP 1로 버팀 💎",r:0},
  vortex:{type:"skill",name:"덱의소용돌이",cost:0,tgt:"none",text:"카드 1장 뽑기 · 이번 전투에서 소멸",r:0},
  jegop:{type:"skill",name:"소인수의문",cost:1,tgt:"ally",text:"이번 턴 이 유닛의 공격: 합이 적 방어 수의 최소 소인수의 배수여도 명중 ✨",r:1},
  gyeseung:{type:"skill",name:"계승의문",cost:1,tgt:"ally",text:"이번 턴 이 유닛의 공격: 합과 방어 수가 서로소가 아니면 명중 ✨",r:1},
  bless:{type:"skill",name:"소수의축복",cost:2,tgt:"ally",text:"이번 전투: 굴림에 소수 눈이 있으면 추가 공격 🔷",r:1},
};
const STARTER=["par","par","impar","impar","numerus","additio","baega","taunt"];
const POOL=[[],[],[]];
for(const[id,c]of Object.entries(CARDS))POOL[c.r].push(id);

const EN={
  pawn2:{name:"짝수 졸병",def:12,slots:[{die:"1d4"}],hp:3,dmg:1},
  pawn3:{name:"홀수 졸병",def:15,slots:[{die:"1d6"}],hp:3,dmg:1},
  sentry:{name:"소수 파수꾼",def:7,slots:[{die:"1d6"}],hp:4,dmg:1},
  squareguard:{name:"제곱 방패병",def:36,slots:[{die:"1d4"}],hp:5,dmg:1,shield:true},
  archer:{name:"독침 궁수",def:25,slots:[{die:"1d8",fx:"poison"}],hp:3,dmg:1},
  golem:{name:"합성 골렘",def:60,slots:[{die:"2d6"}],hp:7,dmg:2},
  knight13:{name:"13의 기사",def:13,slots:[{die:"1d12"}],hp:5,dmg:2},
  twinA:{name:"쌍둥이 형 11",def:11,slots:[{die:"1d12",fx:"stun"}],hp:6,dmg:1},
  twinB:{name:"쌍둥이 아우 13",def:13,slots:[{die:"1d12",fx:"prime_extra_atk"}],hp:6,dmg:1},
  perfectg:{name:"완전수 수호자",def:28,slots:[{die:"1d8"},{die:"1d8",fx:"square_heal"}],hp:9,dmg:2},
  boss:{name:"메르센 31",def:31,slots:[{die:"1d8",fx:"prime_extra_atk"},{die:"1d4"}],hp:8,dmg:2,boss:true},
};
const ENC={
  early:[["pawn2","pawn3"],["sentry","pawn2"],["archer","pawn3"],["pawn2","pawn2","pawn3"]],
  late:[["golem","pawn3"],["knight13","archer"],["sentry","sentry","pawn2"],["squareguard","knight13"],["golem","archer"]],
  elite:[["twinA","twinB"],["perfectg","pawn2"]],
  boss:[["boss","pawn2"]],
};
const FACES=[4,6,8,10,12,20];

/* ================= 수학 유틸 ================= */
const rnd=n=>Math.floor(Math.random()*n);
const pick=a=>a[rnd(a.length)];
function shuffle(a){const b=[...a];for(let i=b.length-1;i>0;i--){const j=rnd(i+1);[b[i],b[j]]=[b[j],b[i]];}return b;}
function parseDie(s){const m=s.match(/^(\d+)d(\d+)([+-]\d+)?$/);return{count:+m[1],faces:+m[2],mod:m[3]?+m[3]:0};}
function dieStr(c,f,m){return `${c}d${f}`+(m?(m>0?"+":"")+m:"");}
function stepFace(s,dir){const{count,faces,mod}=parseDie(s);let i=FACES.indexOf(faces);if(i<0)i=1;i=Math.max(0,Math.min(FACES.length-1,i+dir));return dieStr(count,FACES[i],mod);}
function adjustMod(s,d){const{count,faces,mod}=parseDie(s);const nm=Math.max(-3,Math.min(3,mod+d));return dieStr(count,faces,nm);}
function isPrime(n){if(n<2)return false;for(let d=2;d*d<=n;d++)if(n%d===0)return false;return true;}
function isSquare(n){if(n<=0)return false;const r=Math.round(Math.sqrt(n));return r*r===n;}
const FIB=new Set([1,2,3,5,8,13,21,34,55,89]);
function gcd(a,b){while(b){[a,b]=[b,a%b];}return a;}
function minPF(n){if(n<2)return n;for(let d=2;d*d<=n;d++)if(n%d===0)return d;return n;}
function divisors(n){const o=[];for(let d=1;d<=n;d++)if(n%d===0)o.push(d);return o;}
function range(slots){let mn=0,mx=0;for(const s of slots){const{count,faces,mod}=parseDie(s.die);mn+=count+mod;mx+=count*faces+mod;}return{min:mn,max:mx};}
const distCache=new Map();
function distOf(sl){
  const k=sl.map(s=>s.die).join("+");
  if(distCache.has(k))return distCache.get(k);
  let comb=new Map([[0,1]]);
  for(const s of sl){
    const{count,faces,mod}=parseDie(s.die);
    for(let i=0;i<count;i++){const nx=new Map();for(const[v,w]of comb)for(let f=1;f<=faces;f++)nx.set(v+f,(nx.get(v+f)||0)+w);comb=nx;}
    if(mod){const nx=new Map();for(const[v,w]of comb)nx.set(v+mod,w);comb=nx;}
  }
  let tot=0;for(const w of comb.values())tot+=w;
  const r={comb,tot};distCache.set(k,r);return r;
}
// 판정: 합이 방어 수의 약수면 명중
function judge(sum,def,tr){
  if(sum<=0)return false;
  if(tr==="min_prime")return def%sum===0||sum%minPF(def)===0;
  if(tr==="gcd")return def%sum===0||gcd(sum,def)>1;
  return def%sum===0;
}
function hitProb(sl,def,tr){const{comb,tot}=distOf(sl);let h=0;for(const[v,w]of comb)if(judge(v,def,tr))h+=w;return h/tot;}
const pct=p=>Math.round(p*100)+"%";
function rollSlots(sl){
  let total=0;const per=[],vals=[];
  for(const s of sl){
    const{count,faces,mod}=parseDie(s.die);const v=[];
    for(let i=0;i<count;i++)v.push(1+rnd(faces));
    const sum=v.reduce((a,b)=>a+b,0)+mod;total+=sum;vals.push(...v);
    per.push({slot:s,v,mod,sum,max:count*faces+mod});
  }
  return{total,per,vals};
}

/* ================= 저장 ================= */
const SAVE_KEY="sangaji_v3_run";
let R=null,B=null,UI={ov:null,rules:false};
function save(){try{localStorage.setItem(SAVE_KEY,JSON.stringify(R));}catch(e){}}
function loadSave(){try{const s=localStorage.getItem(SAVE_KEY);return s?JSON.parse(s):null;}catch(e){return null;}}
function clearSave(){try{localStorage.removeItem(SAVE_KEY);}catch(e){}}

/* ================= 런 ================= */
const CD=c=>CARDS[c.id];
const cardSlots=c=>c.slots||CD(c).slots;
function newRun(){
  R={hp:30,maxHp:30,gold:50,deck:[],nextUid:1,map:genMap(),pos:null,path:[],screen:"map",reward:null,shop:null};
  for(const id of STARTER)addCard(id);
  save();go();
}
function addCard(id){R.deck.push({uid:R.nextUid++,id});}
function genMap(){
  const rows=[];
  for(let r=0;r<7;r++){
    const row=[];
    for(let c=0;c<3;c++){
      let t;
      if(r===0)t="battle";else if(r===6)t="rest";
      else{const x=Math.random();t=x<0.5?"battle":(x<0.66&&r>=2)?"elite":x<0.82?"shop":"rest";}
      row.push({t,enc:t==="battle"?pick(r<=2?ENC.early:ENC.late):t==="elite"?pick(ENC.elite):null});
    }
    rows.push(row);
  }
  if(!rows.slice(1,6).some(rw=>rw.some(n=>n.t==="shop")))rows[3][1]={t:"shop",enc:null};
  rows.push([null,{t:"boss",enc:ENC.boss[0]},null]);
  const edges=[];
  for(let r=0;r<6;r++){
    const E=[[],[],[]];
    for(let c=0;c<3;c++){const o=shuffle([c-1,c,c+1].filter(x=>x>=0&&x<3));E[c]=o.slice(0,Math.random()<0.4?2:1);}
    for(let c=0;c<2;c++){ // 교차 제거
      if(E[c].includes(c+1)&&E[c+1].includes(c)){E[c+1]=E[c+1].filter(x=>x!==c);if(!E[c+1].length)E[c+1].push(c+1);}
    }
    for(let nc=0;nc<3;nc++){if(!E.some(a=>a.includes(nc))&&!E[nc].includes(nc))E[nc].push(nc);}
    edges.push(E);
  }
  return{rows,edges};
}
function curNode(){return R.map.rows[R.pos.r][R.pos.c];}
function reachable(r,c){
  if(!R.pos)return r===0;
  if(r!==R.pos.r+1)return false;
  if(r===7)return true;
  return R.map.edges[R.pos.r][R.pos.c].includes(c);
}
function rollChoices(n,kind){
  const out=[];let guard=0;
  while(out.length<n&&guard++<100){
    const x=Math.random();
    const r=kind==="elite"?(x<0.55?1:x<0.9?2:0):kind==="shop"?(x<0.5?0:x<0.85?1:2):(x<0.6?0:x<0.9?1:2);
    const id=pick(POOL[r]);if(!out.includes(id))out.push(id);
  }
  return out;
}
function genShop(){
  const ids=rollChoices(5,"shop");
  return{items:ids.map(id=>({id,price:[40,70,110][CARDS[id].r]+rnd(11)-5,sold:false})),removed:false,modded:false};
}

/* ================= 전투 ================= */
let euid=1;
function makeEnemy(id){const t=EN[id];return{uid:"e"+(euid++),id,name:t.name,def:t.def,baseDef:t.def,slots:t.slots.map(s=>({...s})),hp:t.hp,maxHp:t.hp,dmg:t.dmg,shield:!!t.shield,stunned:false,poison:0,transform:null,revive:false};}
function makeUnit(card){const d=CD(card);return{uid:"u"+card.uid,card,name:d.name,def:d.def,slots:cardSlots(card).map(s=>({...s})),hp:d.hp,maxHp:d.hp,dmg:d.dmg,cfx:d.cfx||null,attacked:false,extra:0,shield:false,taunt:false,revive:false,transform:null,bless:false,stunned:false,dazed:false,poison:0};}
function startBattle(){
  const n=curNode();
  B={draw:shuffle(R.deck.map(c=>({uid:c.uid,id:c.id,slots:c.slots,bs:null}))),hand:[],discard:[],exhaust:[],field:[],
     enemies:n.enc.map(makeEnemy),turn:0,ep:0,epMax:0,sel:null,selCard:null,busy:false,over:false,log:[],last:"",kind:n.t,bossTimer:0};
  log(n.t==="boss"?"👑 보스전!":n.t==="elite"?"☠ 정예 전투!":"⚔ 전투 시작");
  playerTurnStart();
}
function log(m){B.log.push(m);if(B.log.length>40)B.log.shift();}
function draw(n){
  for(let i=0;i<n;i++){
    if(!B.draw.length){if(!B.discard.length)break;B.draw=shuffle(B.discard);B.discard=[];}
    if(B.hand.length>=10)break;
    B.hand.push(B.draw.pop());
  }
}
function heal(u,n){u.hp=Math.min(u.maxHp,u.hp+n);}
function killUnit(u){B.field=B.field.filter(x=>x!==u);B.exhaust.push(u.card);log(`💀 ${u.name} 파괴`);}
function killEnemy(e){B.enemies=B.enemies.filter(x=>x!==e);log(`💀 ${e.name} 격파`);}

function playerTurnStart(){
  B.turn++;B.epMax=Math.min(6,2+B.turn);B.ep=B.epMax;
  for(const u of[...B.field]){
    if(u.poison>0){u.hp--;u.poison--;log(`🩸 ${u.name} 독 -1`);if(u.hp<=0)killUnit(u);}
  }
  for(const u of B.field){u.extra=0;u.transform=null;if(u.stunned){u.stunned=false;u.dazed=true;u.attacked=true;}else{u.dazed=false;u.attacked=false;}}
  draw(5);
  B.busy=false;
  renderBattle();
}
function enemyTarget(e){
  const all=B.field.filter(u=>u.hp>0);if(!all.length)return null;
  const tt=all.filter(u=>u.taunt);const pool=tt.length?tt:all;
  let best=null,bp=-1;
  for(const u of pool){const p=hitProb(e.slots,u.def,null);if(p>bp+1e-9||(Math.abs(p-bp)<1e-9&&u.hp<best.hp)){best=u;bp=p;}}
  if(bp<=0&&!tt.length)return null; // 맞힐 수 있는 유닛이 없으면 지휘관을 노림
  return best;
}
function resolveAttack(a,t,side){
  const roll=rollSlots(a.slots);
  const tr=a.transform;if(side!=="p")a.transform=null;
  let ok=judge(roll.total,t.def,tr);
  const note=tr==="min_prime"?` ✨${minPF(t.def)}의 배수 허용`:tr==="gcd"?` ✨gcd ${roll.total>0?gcd(roll.total,t.def):1}`:"";
  let shielded=false;
  if(ok&&t.shield&&isSquare(roll.total)){ok=false;shielded=true;t.shield=false;}
  let dmg=a.dmg,bonus=false,stun=false,poison=false,ep=0;
  for(const p of roll.per)for(const fx of fxList(p.slot)){
    const s=p.sum;
    if(fx==="prime_extra_atk"&&isPrime(s))bonus=true;
    if(fx==="even_ep"&&s%2===0)ep++;
    if(fx==="max_dmg_boost"&&s>p.max*0.75)dmg++;
    if(fx==="square_heal"&&isSquare(s))heal(a,1);
    if(fx==="stun"&&ok&&isPrime(s))stun=true;
    if(fx==="lifesteal"&&ok)heal(a,1);
    if(fx==="poison"&&ok)poison=true;
    if(fx==="prime_dmg"&&isPrime(s))dmg++;
  }
  if(a.cfx==="fib"&&roll.vals.some(v=>FIB.has(v)))dmg++;
  if(a.bless&&roll.vals.some(isPrime))bonus=true;
  if(side==="p"&&ep)B.ep+=ep;
  let killed=false,saved=false;
  if(ok){
    t.hp-=dmg;if(stun)t.stunned=true;if(poison)t.poison=Math.min(4,t.poison+2);
    if(t.hp<=0){if(t.revive){t.hp=1;t.revive=false;saved=true;}else{t.hp=0;killed=true;}}
  }
  const rt=roll.per.map(p=>`[${p.v.join(",")}]${p.mod?(p.mod>0?"+":"")+p.mod:""}`).join("+");
  let txt=`<b>${a.name}</b> 🎲${rt}=<b>${roll.total}</b> → ${t.name}(${t.def})${note}: `;
  if(shielded)txt+="🛡️ 방패로 무효";
  else if(ok)txt+=`<b class="hitc">명중 -${dmg}</b>${stun?" 😵마비":""}${poison?" 🩸독":""}${saved?" 💎버팀":""}${killed?" 💀":""}`;
  else txt+="빗나감";
  if(side==="p"&&ep)txt+=` ⚡EP+${ep}`;
  if(bonus&&!killed)txt+=" ⟳추가공격";
  return{ok,dmg,bonus,killed,txt};
}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function fx(uid,ok,txt){
  const el=document.querySelector(`[data-fx="${uid}"]`);if(!el)return;
  const r=el.getBoundingClientRect();
  const f=document.createElement("div");f.className="flash "+(ok?"hit":"miss");
  Object.assign(f.style,{left:r.left+"px",top:r.top+"px",width:r.width+"px",height:r.height+"px"});
  document.body.appendChild(f);setTimeout(()=>f.remove(),750);
  const p=document.createElement("div");p.className="pop "+(ok?"hit":"miss");p.textContent=txt;
  Object.assign(p.style,{left:(r.left+r.width/2)+"px",top:(r.top+r.height/2)+"px"});
  document.body.appendChild(p);setTimeout(()=>p.remove(),1050);
}
async function playerAttack(u,e){
  B.ep-=1;
  const res=resolveAttack(u,e,"p");
  B.last=res.txt;log(res.txt);
  if(res.bonus&&u.extra<2){u.extra++;if(B.ep<1)B.sel=null;}
  else{u.attacked=true;B.sel=null;}
  B.busy=true;renderBattle();
  fx(e.uid,res.ok,res.ok?`-${res.dmg}`:"✕");
  await sleep(res.killed?600:200);
  if(res.killed)killEnemy(e);
  B.busy=false;
  if(!B.enemies.length){victory();return;}
  renderBattle();
}
async function endTurn(){
  if(B.busy||B.over)return;
  B.busy=true;B.sel=null;B.selCard=null;
  B.discard.push(...B.hand);B.hand=[];
  renderBattle();await sleep(350);
  for(const e of[...B.enemies]){
    if(e.poison>0){e.hp--;e.poison--;log(`🩸 ${e.name} 독 -1`);fx(e.uid,true,"🩸-1");if(e.hp<=0)killEnemy(e);}
  }
  if(!B.enemies.length){victory();return;}
  renderBattle();
  for(const e of[...B.enemies]){
    if(!B.enemies.includes(e))continue;
    if(e.stunned){e.stunned=false;log(`😵 ${e.name} 마비로 행동 불가`);continue;}
    for(let n=0;n<2;n++){
      const t=enemyTarget(e);
      if(!t){
        R.hp-=e.dmg;B.last=`<b>${e.name}</b> → 진영을 우회해 지휘관 직격 <b class="hitc">-${e.dmg}</b>`;log(B.last);
        renderBattle();fx("cmd",true,`-${e.dmg}`);await sleep(800);
        if(R.hp<=0){lose();return;}
        break;
      }
      const res=resolveAttack(e,t,"e");
      B.last=res.txt;log(res.txt);renderBattle();
      fx(t.uid,res.ok,res.ok?`-${res.dmg}`:"✕");
      await sleep(950);
      if(res.killed){killUnit(t);renderBattle();}
      if(!res.bonus||!B.enemies.includes(e))break;
    }
  }
  if(B.kind==="boss"){
    B.bossTimer++;
    if(B.bossTimer%3===0&&B.enemies.length<3){B.enemies.push(makeEnemy("pawn2"));log("👑 메르센 31이 짝수 졸병을 소환!");}
  }
  B.field.forEach(u=>u.taunt=false);
  playerTurnStart();
}
function victory(){
  B.over=true;B.busy=true;renderBattle();
  const n=curNode();
  setTimeout(()=>{
    if(n.t==="boss"){R.screen="win";save();go();return;}
    const elite=n.t==="elite";
    const gold=elite?35+rnd(11):15+rnd(11);
    R.gold+=gold;
    R.reward={gold,cards:rollChoices(3,elite?"elite":"normal")};
    R.screen="reward";save();go();
  },700);
}
function lose(){B.over=true;R.screen="dead";save();go();}
function applySkill(card,t){
  const id=card.id;
  switch(id){
    case"additio":if(t.slots.length>=3){toast("슬롯은 3개까지");return false;}t.slots.push({die:"1d4"});break;
    case"expansio":case"contractio":{
      const b=t.slots[0].die;
      const n=id==="expansio"?stepFace(b,1):id==="contractio"?stepFace(b,-1):adjustMod(b,id==="minutio"?-1:1);
      if(n===b){toast("더 바꿀 수 없습니다");return false;}
      t.slots[0].die=n;break;}
    case"baega":if(t.def>=500){toast("더 키울 수 없음");return false;}t.def*=2;break;
    case"yakbun":if(isPrime(t.def)){toast("소수는 약분할 수 없음");return false;}t.def=t.def/minPF(t.def);break;
    case"jegop":t.transform="min_prime";break;
    case"gyeseung":t.transform="gcd";break;
    case"bless":t.bless=true;break;
    case"shield":t.shield=true;break;
    case"taunt":t.taunt=true;break;
    case"revive":t.revive=true;break;
  }
  log(`✦ ${CARDS[id].name} → ${t.name}`);B.last=`✦ <b>${CARDS[id].name}</b> → ${t.name}`;
  return true;
}
function consumeCard(card){B.ep-=CD(card).cost;B.hand=B.hand.filter(c=>c!==card);B.discard.push(card);B.selCard=null;}

/* ================= 그림 (코드 생성 SVG) ================= */
const svgCache=new Map();
function emblemSVG(n,col){
  const k="e"+n+col;if(svgCache.has(k))return svgCache.get(k);
  const ds=divisors(n),c=50,r=36;
  const pt=i=>{const a=-Math.PI/2+i*2*Math.PI/ds.length;return[(c+r*Math.cos(a)).toFixed(1),(c+r*Math.sin(a)).toFixed(1)];};
  let g=`<circle cx="50" cy="50" r="45" fill="none" stroke="${col}" stroke-width="1" opacity=".4"/>`;
  for(let i=0;i<ds.length;i++)for(let j=i+1;j<ds.length;j++)if(ds[j]%ds[i]===0){const a=pt(i),b=pt(j);g+=`<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${col}" stroke-width=".9" opacity=".6"/>`;}
  const rr=ds.length>12?2.2:ds.length>8?2.8:3.8;
  ds.forEach((d,i)=>{const[x,y]=pt(i);g+=`<circle cx="${x}" cy="${y}" r="${rr}" fill="${col}"/>`;});
  const out=`<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${g}</svg>`;svgCache.set(k,out);return out;
}
// 산가지 표기(보조): 일·백의 자리는 세로, 십·천의 자리는 가로
function rodSVG(n,col){
  const k="r"+n+col;if(svgCache.has(k))return svgCache.get(k);
  const str=String(n),h=12,w=7.5;let x=0,g="";
  [...str].forEach((ch,i)=>{
    const d=+ch,pos=str.length-1-i,vert=pos%2===0,kk=d>5?d-5:d;
    if(d===0)g+=`<circle cx="${x+w/2}" cy="${h/2}" r="2.2" fill="none" stroke="${col}" stroke-width="1"/>`;
    else if(vert){const gap=w/(kk+1);for(let j=1;j<=kk;j++)g+=`<line x1="${x+gap*j}" y1="${d>5?h*.32:0}" x2="${x+gap*j}" y2="${h}" stroke="${col}" stroke-width="1.3"/>`;
      if(d>5)g+=`<line x1="${x+.5}" y1="${h*.12}" x2="${x+w-.5}" y2="${h*.12}" stroke="${col}" stroke-width="1.3"/>`;}
    else{const gap=h/(kk+1);for(let j=1;j<=kk;j++)g+=`<line x1="${x+(d>5?w*.35:0)}" y1="${gap*j}" x2="${x+w}" y2="${gap*j}" stroke="${col}" stroke-width="1.3"/>`;
      if(d>5)g+=`<line x1="${x+w*.15}" y1="1" x2="${x+w*.15}" y2="${h-1}" stroke="${col}" stroke-width="1.3"/>`;}
    x+=w+2.5;
  });
  const W=x-2.5;
  const out=`<svg class="rods" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${g}</svg>`;svgCache.set(k,out);return out;
}
const INK="#232019",RED="#7c2029";

/* ================= 렌더 ================= */
const app=document.getElementById("app");
let toastT=null;
function toast(m){const t=document.getElementById("toast");t.textContent=m;t.classList.add("on");clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove("on"),1500);}
function slotChip(s){const fl=fxList(s);if(!fl.length)return `<span class="chip">${s.die}</span>`;return `<span class="chip">${s.die}</span>`+fl.map(k=>`<span class="chip ${SLOT_FX[k].c}">${SLOT_FX[k].l}</span>`).join("");}
function cardHTML(card,o={}){
  const d=CD(card);
  const attrs=(o.a?` data-a="${o.a}"`:"")+` data-uid="${card.uid}"`+(o.attrs||"");
  const cls=`cc ${d.type}${d.type==="skill"?" t-"+d.tgt:""} ${o.cls||""}`;
  if(d.type==="unit"){
    const sl=card.bs?card.bs.slots:cardSlots(card);const rg=range(sl);
    const hp=card.bs?`${card.bs.hp}/${card.bs.maxHp}`:d.hp;
    const art=o.wm?`<div class="wm">${emblemSVG(d.def,INK)}</div>`:`<div class="emb">${emblemSVG(d.def,INK)}</div>`;
    return `<div class="${cls}"${attrs}><div class="cost">${d.cost}</div><div class="rar">${RAR[d.r]}</div>
      ${o.wm?art:""}<div class="cn">${d.name}${card.slots?' <span class="mod">✚</span>':""}</div>${o.wm?"":art}
      <div class="urow"><span><span class="defc">${d.def}</span>${rodSVG(d.def,"#a6303c")}</span><span class="st">❤${hp} ⚔${d.dmg}</span></div>
      <div class="chips">${sl.map(slotChip).join("")}</div>${d.cfx?`<div class="cfx">${CFX[d.cfx]}</div>`:""}
      <div class="rng">합 ${rg.min}~${rg.max}</div>${o.extra||""}</div>`;
  }
  const tg={ally:"→ 아군",enemy:"→ 적",none:"즉시"}[d.tgt];
  return `<div class="${cls}"${attrs}><div class="cost">${d.cost}</div><div class="rar">${RAR[d.r]}</div>
    <div class="cn">${d.name}</div><div class="tg">${tg}</div><div class="tx">${d.text}</div>${o.extra||""}</div>`;
}
function unitHTML(u,side,atk,sc){
  const isE=side==="e";
  let cls="u "+side;
  if(!isE&&B.sel===u.uid)cls+=" sel";
  if(!isE&&(u.attacked||u.dazed))cls+=" done";
  if(u.taunt)cls+=" taunt";
  if(sc){const tg=CD(sc).tgt;if((tg==="ally"&&!isE)||(tg==="enemy"&&isE))cls+=" tg";}
  else if(isE&&atk)cls+=" tg";
  const defTxt=u.def!==(isE?u.baseDef:CARDS[u.card.id].def)?`${u.def}<small>*</small>`:u.def;
  const icons=(u.shield?"🛡️":"")+(u.taunt?"🏹":"")+(u.revive?"💎":"")+(u.transform?"✨":"")+(u.bless?"🔷":"")+(u.poison>0?`🩸${u.poison}`:"")+((u.stunned||u.dazed)?"😵":"")+(!isE&&u.extra?`⟳${u.extra}`:"");
  let below="";
  if(isE){
    if(u.stunned)below=`<div class="intent">😵 다음 턴 행동 불가</div>`;
    else{const t=enemyTarget(u);below=t?`<div class="intent">→ ${t.name} <b>${pct(hitProb(u.slots,t.def,null))}</b> · 피해${u.dmg}</div>`:`<div class="intent">→ <b>지휘관 직격 -${u.dmg}</b></div>`;}
    if(atk){
      const tr=atk.transform;const p=hitProb(atk.slots,u.def,tr);
      const rg=range(atk.slots);
      const dv=divisors(u.def).map(d=>`<span class="${d>=rg.min&&d<=rg.max?"in":""}">${d}</span>`).join("");
      below+=`<div class="prob ${p===0?"z":""}">명중 ${pct(p)}</div><div class="dv">${dv}</div>`;
    }
  }else{
    let risk=-1;
    for(const e of B.enemies){if(e.stunned)continue;if(enemyTarget(e)===u)risk=Math.max(risk,hitProb(e.slots,u.def,null));}
    below=`<div class="intent">${risk>=0?`🎯 피격 위험 <b>${pct(risk)}</b>`:"안전"}</div>`;
  }
  const col=isE?RED:INK;
  const bits=(isE&&EN[u.id]&&EN[u.id].boss)?`<div class="bits">${[...u.baseDef.toString(2)].map(b=>`<i class="${b==="1"?"on":""}"></i>`).join("")}</div>`:"";
  return `<div class="${cls}" data-a="${isE?"enemy":"unit"}" data-uid="${u.uid}" data-fx="${u.uid}">
    <div class="wm">${emblemSVG(u.def,col)}</div>
    <div class="un">${u.name}</div>${bits}
    <div class="urow"><span><span class="defc">${defTxt}</span>${rodSVG(u.def,"#a6303c")}</span><span class="dm">⚔${u.dmg}</span></div>
    <div class="hpb"><i style="width:${Math.max(0,u.hp/u.maxHp*100)}%"></i><span>${u.hp}/${u.maxHp}</span></div>
    <div class="chips">${u.slots.map(slotChip).join("")}</div>${u.cfx?`<div class="cfx">${CFX[u.cfx]}</div>`:""}
    <div class="ico">${icons}</div>${below}</div>`;
}
function renderBattle(){
  const handEl=document.querySelector(".hand");const sx=handEl?handEl.scrollLeft:0;
  const atk=B.sel?B.field.find(u=>u.uid===B.sel):null;
  const sc=B.selCard!=null?B.hand.find(c=>c.uid===B.selCard):null;
  let hint;
  if(B.over)hint="전투 종료";
  else if(B.busy)hint="…";
  else if(sc)hint=`${CD(sc).name}: ${CD(sc).tgt==="ally"?"아군 유닛":"적 유닛"}을 탭하세요`;
  else if(atk)hint=`${atk.name} 공격 태세 — 적을 탭 (1EP) · 초록 약수가 사정거리 안`;
  else hint="손패 유닛을 내거나(코스트), 내 유닛을 탭해 공격 준비";
  const pips="●".repeat(Math.max(0,Math.min(B.ep,B.epMax)))+"○".repeat(Math.max(0,B.epMax-B.ep))+(B.ep>B.epMax?" +"+(B.ep-B.epMax):"");
  const empties=Math.max(0,3-B.field.length);
  app.innerHTML=`
  <div class="bar"><span data-fx="cmd">지휘관 ❤ ${R.hp}/${R.maxHp}</span><span>${{battle:"전투",elite:"정예",boss:"보스"}[B.kind]} · ${B.turn}턴</span><span>💰${R.gold}</span></div>
  <div class="zl">적 진영</div>
  <div class="field">${B.enemies.map(e=>unitHTML(e,"e",atk,sc)).join("")}</div>
  <div class="mid"><div class="ep">EP ${pips}</div><div class="hint">${hint}</div><div class="last">${B.last||"&nbsp;"}</div></div>
  <div class="zl">내 진영 (${B.field.length}/3)</div>
  <div class="field">${B.field.map(u=>unitHTML(u,"p",atk,sc)).join("")}${'<div class="slot0">빈 칸</div>'.repeat(empties)}</div>
  <div class="hand">${B.hand.map(c=>cardHTML(c,{a:"hand",wm:true,cls:(B.selCard===c.uid?"sel":"")+(B.ep<CD(c).cost?" na":"")})).join("")||'<span class="hint">손패 없음</span>'}</div>
  <div class="btns">
    <button data-a="retreat" ${atk&&B.ep>=1&&!B.busy?"":"disabled"}>퇴각 1EP</button>
    <button data-a="cancel" class="ghost" ${(atk||sc)?"":"disabled"}>취소</button>
    <button data-a="pile" class="ghost">덱${B.draw.length}·버림${B.discard.length}</button>
    <button data-a="endturn" class="end" ${B.busy||B.over?"disabled":""}>턴 종료</button>
  </div>
  <div class="log">${B.log.slice(-4).map(l=>`<div>${l}</div>`).join("")}</div>`;
  const h2=document.querySelector(".hand");if(h2)h2.scrollLeft=sx;
}
function renderMap(){
  const W=300,H=560,X=[50,150,250],Y=r=>(7-r)*68+40;
  const lines=[];
  const onPath=(r1,c1,r2,c2)=>R.path.some((p,i)=>i>0&&R.path[i-1][0]===r1&&R.path[i-1][1]===c1&&p[0]===r2&&p[1]===c2);
  for(let r=0;r<6;r++)for(let c=0;c<3;c++)for(const nc of R.map.edges[r][c]){
    const op=onPath(r,c,r+1,nc);
    lines.push(`<line x1="${X[c]}" y1="${Y(r)}" x2="${X[nc]}" y2="${Y(r+1)}" stroke="${op?"#a6303c":"#b5a780"}" stroke-width="${op?3:2}" stroke-dasharray="${op?"":"5,5"}" vector-effect="non-scaling-stroke"/>`);
  }
  for(let c=0;c<3;c++){const op=onPath(6,c,7,1);lines.push(`<line x1="${X[c]}" y1="${Y(6)}" x2="${X[1]}" y2="${Y(7)}" stroke="${op?"#a6303c":"#b5a780"}" stroke-width="${op?3:2}" stroke-dasharray="${op?"":"5,5"}" vector-effect="non-scaling-stroke"/>`);}
  const nodes=[];
  R.map.rows.forEach((row,r)=>row.forEach((n,c)=>{
    if(!n)return;
    const icon={battle:"⚔",elite:"☠",rest:"🔥",shop:"💰",boss:"👑"}[n.t];
    const lbl=n.enc?n.enc.map(id=>EN[id].def).join("·"):{rest:"휴식",shop:"상점"}[n.t];
    const isCur=R.pos&&R.pos.r===r&&R.pos.c===c;
    const past=R.path.some(p=>p[0]===r&&p[1]===c)&&!isCur;
    const av=reachable(r,c);
    nodes.push(`<div class="node ${n.t==="boss"?"boss":""} ${av?"av":""} ${isCur?"cur":""} ${past?"past":""}" ${av?`data-a="node" data-r="${r}" data-c="${c}"`:""} style="left:${X[c]/W*100}%;top:${Y(r)/H*100}%">${icon}<span class="nl">${lbl}</span></div>`);
  }));
  app.innerHTML=`
  <div class="bar"><span>❤ ${R.hp}/${R.maxHp}</span><span>💰${R.gold}</span><button data-a="deck">덱 ${R.deck.length}장</button><button data-a="dex" class="ghost">도감</button><button data-a="menu" class="ghost">메뉴</button></div>
  <div class="hint" style="text-align:center">반짝이는 칸으로 이동 · 숫자는 그 칸 적들의 방어 수</div>
  <div class="map"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${lines.join("")}</svg>${nodes.join("")}</div>`;
  const av=document.querySelector(".node.av");if(av)av.scrollIntoView({block:"center"});
}
function renderTitle(){
  const has=!!loadSave();
  app.innerHTML=`<h1>算 산가지결투</h1><div class="sub">약수로 자물쇠를 여는 덱빌딩 로그라이크</div>
  ${has?'<button class="big" data-a="continue">이어하기</button>':""}
  <button class="big ${has?"ghost":""}" data-a="new">새 원정</button>
  <button class="big ghost" data-a="rules">규칙</button>
  <button class="big ghost" data-a="dex">카드 도감</button>`;
}
function renderRules(){
  app.innerHTML=`<h2>규칙</h2><div class="panel rules" style="text-align:left">
  <b>명중</b>: 공격 유닛의 모든 슬롯 주사위를 굴린 <b>합</b>이 대상 <b>방어 수의 약수</b>면 명중. 방어 수가 크다고 단단한 게 아니라, 약수가 적을수록(소수일수록) 맞히기 어렵습니다. 합 1은 모든 수의 약수입니다.<br>
  <b>크기</b>: 주사위는 작을수록 잘 맞히고, 방어 수는 약수가 적을수록 잘 버팁니다. 비싼 유닛일수록 작은 주사위와 단단한 방어 수, 여러 효과를 가집니다.<br>
  <b>EP</b>: 매 턴 3부터 1씩 늘어 최대 6. 유닛 출격은 코스트만큼, 공격은 1, 퇴각은 1.<br>
  <b>턴</b>: 매 턴 5장을 뽑고, 턴 종료 시 손패는 버림 더미로. 진영의 유닛은 남습니다(최대 3).<br>
  <b>적 의도</b>: 적은 자기 주사위로 가장 맞히기 쉬운 내 유닛을 노립니다. 진영이 비었거나 맞힐 수 있는 유닛이 하나도 없으면 지휘관을 직격합니다(도발 유닛이 있으면 예외).<br>
  <b>파괴된 유닛</b>은 이번 전투에서 제외됩니다. 전투가 끝나면 덱은 원래대로 돌아옵니다.<br>
  <b>지도</b>: 전투 칸의 숫자는 그 적들의 방어 수입니다. 보스는 처음부터 보입니다 — 미리 열쇠를 준비하세요.<br>
  <b>개조</b>: 휴식처나 상점에서 유닛 카드의 주사위를 영구히 줄이거나(면▼) 보정할 수 있습니다.</div>
  <button class="big" data-a="back">돌아가기</button>`;
}
function renderReward(){
  const rw=R.reward;
  app.innerHTML=`<h2>승리!</h2><div class="panel">💰 +${rw.gold} (보유 ${R.gold}) · ❤ ${R.hp}/${R.maxHp}</div>
  <div class="hint" style="text-align:center">카드 1장을 골라 덱에 추가</div>
  <div class="grid">${rw.cards.map((id,i)=>cardHTML({uid:"r"+i,id},{a:"pickReward",attrs:` data-i="${i}"`})).join("")}</div>
  <button class="big ghost" data-a="skipReward">건너뛰기</button>`;
}
function renderShop(){
  const s=R.shop;
  app.innerHTML=`<div class="bar"><span>💰 상점</span><span>보유 💰${R.gold}</span><button data-a="deck">덱 ${R.deck.length}장</button></div>
  <div class="grid">${s.items.map((it,i)=>cardHTML({uid:"s"+i,id:it.id},{a:it.sold?"":"buy",attrs:` data-i="${i}"`,cls:it.sold||R.gold<it.price?"na":"",extra:`<div class="price">${it.sold?"판매됨":"💰"+it.price}</div>`})).join("")}</div>
  <div class="panel">
    <button data-a="shopRemove" ${s.removed||R.gold<50?"disabled":""}>카드 제거 💰50</button>
    <button data-a="shopMod" ${s.modded||R.gold<60?"disabled":""}>주사위 개조 💰60</button>
  </div>
  <button class="big" data-a="leave">떠나기</button>`;
}
function renderRest(){
  const h=Math.ceil(R.maxHp*0.3);
  app.innerHTML=`<h2>🔥 휴식처</h2><div class="panel">❤ ${R.hp}/${R.maxHp}</div>
  <button class="big" data-a="restHeal">쉬기 — 지휘관 HP +${h}</button>
  <button class="big" data-a="restMod">개조 — 유닛 주사위 1회 영구 변경</button>
  <button class="big ghost" data-a="deck">덱 보기</button>`;
}
function renderEnd(win){
  app.innerHTML=`<h1>${win?"🏆 1층 돌파":"💀 원정 실패"}</h1>
  <div class="panel">${win?"메르센 31을 쓰러뜨렸습니다.<br>(프로토타입은 1층까지입니다)":"지휘관이 쓰러졌습니다."}<br>덱 ${R.deck.length}장 · 💰${R.gold}</div>
  <button class="big" data-a="new">새 원정</button><button class="big ghost" data-a="deck">최종 덱 보기</button>`;
}
function renderOverlay(){
  const ov=document.getElementById("ov");const o=UI.ov;
  if(!o){ov.style.display="none";ov.innerHTML="";return;}
  ov.style.display="block";
  let h="";
  if(o.mode==="dex"){
    const sec=(t,f)=>{const ids=Object.keys(CARDS).filter(id=>f(CARDS[id])).sort((a,b)=>CARDS[a].cost-CARDS[b].cost);
      return `<div class="zl">${t} (${ids.length})</div><div class="grid">${ids.map(id=>cardHTML({uid:"x"+id,id})).join("")}</div>`;};
    h=`<h2>카드 도감</h2><div class="hint" style="text-align:center">◆ 고급 · ◆◆ 희귀 · 시작 덱: ${[...new Set(STARTER)].map(id=>CARDS[id].name).join(", ")}</div>
    ${sec("유닛 · 일반",c=>c.type==="unit"&&c.r===0)}${sec("유닛 · 고급 ◆",c=>c.type==="unit"&&c.r===1)}${sec("유닛 · 희귀 ◆◆",c=>c.type==="unit"&&c.r===2)}
    ${sec("주문 · 아군 대상",c=>c.type==="skill"&&c.tgt==="ally")}${sec("주문 · 적 대상",c=>c.type==="skill"&&c.tgt==="enemy")}${sec("주문 · 즉시",c=>c.type==="skill"&&c.tgt==="none")}`;
  }else if(o.mode==="view"){
    h=`<h2>덱 (${R.deck.length}장)</h2><div class="grid">${sortDeck(R.deck).map(c=>cardHTML(c)).join("")}</div>`;
  }else if(o.mode==="pile"){
    const sec=(t,arr)=>`<div class="zl">${t} (${arr.length})</div><div class="grid">${arr.map(c=>cardHTML(c)).join("")||'<span class="hint">없음</span>'}</div>`;
    h=`<h2>더미</h2>${sec("뽑을 덱 (순서 비공개)",sortDeck(B.draw))}${sec("버림",B.discard)}${sec("파괴됨",B.exhaust)}`;
  }else if(o.mode==="remove"){
    h=`<h2>제거할 카드 선택</h2><div class="hint" style="text-align:center">💰50 · 유닛은 최소 3장 유지</div><div class="grid">${sortDeck(R.deck).map(c=>cardHTML(c,{a:"ovRemove"})).join("")}</div>`;
  }else if(o.mode==="mod"){
    h=`<h2>개조할 유닛 선택</h2><div class="grid">${sortDeck(R.deck.filter(c=>CD(c).type==="unit")).map(c=>cardHTML(c,{a:"ovModPick"})).join("")}</div>`;
  }else if(o.mode==="modSlots"){
    const c=R.deck.find(x=>x.uid===o.uid);const sl=cardSlots(c);
    h=`<h2>${CD(c).name} 개조</h2><div class="grid">${cardHTML(c)}</div>
    <div class="hint" style="text-align:center">한 가지를 골라 영구 적용 · 작은 주사위일수록 약수를 맞히기 쉬움 · 보스 방어 31</div>
    ${sl.map((s,i)=>`<div class="modrow">${slotChip(s)}
      <button data-a="modOp" data-i="${i}" data-op="down">면▼ (강화)</button>
      <button data-a="modOp" data-i="${i}" data-op="plus">+1</button><button data-a="modOp" data-i="${i}" data-op="minus">−1</button></div>`).join("")}
`;
  }
  ov.innerHTML=`<div class="box">${h}<button class="big ghost" data-a="closeOv">닫기</button></div>`;
}
function sortDeck(arr){return[...arr].sort((a,b)=>{const A=CD(a),Bc=CD(b);return(A.type===Bc.type?0:A.type==="unit"?-1:1)||A.cost-Bc.cost||A.name.localeCompare(Bc.name);});}
function go(){
  if(UI.rules){renderRules();renderOverlay();return;}
  if(!R){renderTitle();renderOverlay();return;}
  switch(R.screen){
    case"map":renderMap();break;
    case"battle":if(!B||B.over)startBattle();else renderBattle();break;
    case"reward":renderReward();break;
    case"shop":renderShop();break;
    case"rest":renderRest();break;
    case"win":renderEnd(true);break;
    case"dead":renderEnd(false);break;
  }
  renderOverlay();
}

/* ================= 입력 ================= */
const ACT={
  continue(){R=loadSave();B=null;
    // 이전 버전 저장 호환: 없어진 카드 제거
    R.deck=R.deck.filter(c=>CARDS[c.id]);
    if(R.reward)R.reward.cards=R.reward.cards.filter(id=>CARDS[id]);
    if(R.shop)R.shop.items=R.shop.items.filter(it=>CARDS[it.id]);
    go();window.scrollTo(0,0);},
  new(){if(loadSave()&&R&&!["win","dead"].includes(R.screen)&&!confirm("진행 중인 원정을 버리고 새로 시작할까요?"))return;if(!R&&loadSave()&&!confirm("저장된 원정을 버리고 새로 시작할까요?"))return;UI.ov=null;B=null;newRun();},
  rules(){UI.rules=true;go();},
  back(){UI.rules=false;go();},
  menu(){if(confirm("타이틀로 돌아갈까요? (진행은 저장됩니다)")){R=null;B=null;go();}},
  deck(){UI.ov={mode:"view"};renderOverlay();},
  dex(){UI.ov={mode:"dex"};renderOverlay();},
  pile(){UI.ov={mode:"pile"};renderOverlay();},
  closeOv(){UI.ov=null;renderOverlay();},
  node(d){
    const r=+d.r,c=+d.c;if(!reachable(r,c))return;
    R.pos={r,c};R.path.push([r,c]);const n=curNode();
    if(["battle","elite","boss"].includes(n.t)){R.screen="battle";save();B=null;go();}
    else if(n.t==="rest"){R.screen="rest";save();go();}
    else{R.shop=genShop();R.screen="shop";save();go();}
    window.scrollTo(0,0);
  },
  hand(d){
    if(!B||B.busy||B.over)return;
    const card=B.hand.find(c=>String(c.uid)===d.uid);if(!card)return;
    const def=CD(card);
    if(B.selCard===card.uid){B.selCard=null;renderBattle();return;}
    if(B.ep<def.cost){toast(`EP 부족 (필요 ${def.cost})`);return;}
    if(def.type==="unit"){
      if(B.field.length>=3){toast("진영이 가득 찼습니다 (최대 3)");return;}
      B.ep-=def.cost;B.hand=B.hand.filter(c=>c!==card);
      const u=card.bs||makeUnit(card);card.bs=u;B.field.push(u);
      B.sel=null;B.selCard=null;B.last=`<b>${u.name}</b> 출격`;log(B.last);renderBattle();
    }else if(def.tgt==="none"){
      B.hand=B.hand.filter(c=>c!==card);B.exhaust.push(card);B.selCard=null;draw(1);B.last=`✦ <b>${def.name}</b>: 1장 뽑기 (소멸)`;log(B.last);renderBattle();
    }else{
      if(def.tgt==="ally"&&!B.field.length){toast("진영에 유닛이 없습니다");return;}
      B.selCard=card.uid;B.sel=null;renderBattle();
    }
  },
  unit(d){
    if(!B||B.busy||B.over)return;
    const u=B.field.find(x=>x.uid===d.uid);if(!u)return;
    if(B.selCard!=null){
      const card=B.hand.find(c=>c.uid===B.selCard);
      if(card&&CD(card).tgt==="ally"){if(applySkill(card,u))consumeCard(card);renderBattle();}
      else toast("적 유닛을 탭하세요");
      return;
    }
    if(B.sel===u.uid){B.sel=null;renderBattle();return;}
    if(u.dazed){toast("마비 상태 — 이번 턴 공격 불가");return;}
    if(u.attacked){toast("이번 턴 이미 공격했습니다");return;}
    if(B.ep<1){toast("EP 부족 (공격 1EP)");return;}
    B.sel=u.uid;renderBattle();
  },
  enemy(d){
    if(!B||B.busy||B.over)return;
    const e=B.enemies.find(x=>x.uid===d.uid);if(!e)return;
    if(B.selCard!=null){
      const card=B.hand.find(c=>c.uid===B.selCard);
      if(card&&CD(card).tgt==="enemy"){if(applySkill(card,e))consumeCard(card);renderBattle();}
      else toast("아군 유닛을 탭하세요");
      return;
    }
    const u=B.sel?B.field.find(x=>x.uid===B.sel):null;
    if(!u){toast("먼저 내 유닛을 탭해 공격을 준비하세요");return;}
    if(B.ep<1){toast("EP 부족");return;}
    playerAttack(u,e);
  },
  retreat(){
    const u=B.sel?B.field.find(x=>x.uid===B.sel):null;if(!u||B.ep<1)return;
    if(B.hand.length>=10){toast("손패가 가득 찼습니다");return;}
    B.ep-=1;B.field=B.field.filter(x=>x!==u);B.hand.push(u.card);B.sel=null;
    B.last=`<b>${u.name}</b> 퇴각 (HP·강화 유지, 턴 종료 시 버림 더미로)`;log(B.last);renderBattle();
  },
  cancel(){B.sel=null;B.selCard=null;renderBattle();},
  endturn(){endTurn();},
  pickReward(d){addCard(R.reward.cards[+d.i]);R.reward=null;R.screen="map";save();go();},
  skipReward(){R.reward=null;R.screen="map";save();go();},
  buy(d){
    const it=R.shop.items[+d.i];if(it.sold)return;
    if(R.gold<it.price){toast("💰 부족");return;}
    R.gold-=it.price;it.sold=true;addCard(it.id);save();go();toast(`${CARDS[it.id].name} 구입`);
  },
  shopRemove(){UI.ov={mode:"remove"};renderOverlay();},
  shopMod(){UI.ov={mode:"mod",src:"shop"};renderOverlay();},
  leave(){R.shop=null;R.screen="map";save();go();},
  restHeal(){const h=Math.ceil(R.maxHp*0.3);R.hp=Math.min(R.maxHp,R.hp+h);R.screen="map";save();go();toast(`HP +${h}`);},
  restMod(){UI.ov={mode:"mod",src:"rest"};renderOverlay();},
  ovRemove(d){
    const c=R.deck.find(x=>String(x.uid)===d.uid);if(!c)return;
    if(CD(c).type==="unit"&&R.deck.filter(x=>CD(x).type==="unit").length<=3){toast("유닛은 최소 3장 필요");return;}
    R.deck=R.deck.filter(x=>x!==c);R.gold-=50;R.shop.removed=true;UI.ov=null;save();go();toast(`${CD(c).name} 제거`);
  },
  ovModPick(d){UI.ov={mode:"modSlots",uid:+d.uid,src:UI.ov.src};renderOverlay();},
  modOp(d){
    const c=R.deck.find(x=>x.uid===UI.ov.uid);
    const sl=cardSlots(c).map(s=>({...s}));const i=+d.i;const before=JSON.stringify(sl);
    if(d.op==="add")sl.push({die:"1d4"});
    else if(d.op==="up")sl[i].die=stepFace(sl[i].die,1);
    else if(d.op==="down")sl[i].die=stepFace(sl[i].die,-1);
    else if(d.op==="plus")sl[i].die=adjustMod(sl[i].die,1);
    else if(d.op==="minus")sl[i].die=adjustMod(sl[i].die,-1);
    if(JSON.stringify(sl)===before){toast("더 바꿀 수 없습니다");return;}
    c.slots=sl;
    const src=UI.ov.src;UI.ov=null;
    if(src==="shop"){R.gold-=60;R.shop.modded=true;}
    else R.screen="map";
    save();go();toast(`${CD(c).name} 개조 완료`);
  },
};
document.addEventListener("click",e=>{
  const el=e.target.closest("[data-a]");if(!el||!el.dataset.a)return;
  if(el.disabled)return;
  const f=ACT[el.dataset.a];if(f)f(el.dataset,el);
});
go();
