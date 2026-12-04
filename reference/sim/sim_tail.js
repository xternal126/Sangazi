// ===== 시뮬레이터 (게임 코드 뒤에 붙여 실행) =====
renderBattle=function(){};toast=function(){};fx=function(){};
let STAT=null;
function cloneU(u){return{...u,slots:u.slots.map(s=>({...s}))};}
function bestHit(u){let b=0;for(const e of B.enemies)b=Math.max(b,hitProb(u.slots,e.def,u.transform)*Math.min(u.dmg,e.hp)/1);return b;}
function threat(u){let r=0;for(const e of B.enemies){if(e.stunned)continue;if(enemyTarget(e)===u)r=Math.max(r,hitProb(e.slots,u.def,null)*e.dmg);}return r;}
function play(card,t){ if(applySkill(card,t)){consumeCard(card);STAT[card.id].played++;return true;}return false;}
function botSkills(){
  let again=true,guard=0;
  while(again&&guard++<10){again=false;
    for(const card of [...B.hand]){
      const d=CD(card);if(d.type!=="skill"||d.cost>B.ep)continue;
      const id=card.id;
      if(id==="vortex"){B.hand=B.hand.filter(c=>c!==card);B.exhaust.push(card);draw(1);STAT[id].played++;again=true;break;}
      if(!B.field.length||!B.enemies.length)continue;
      if(id==="additio"||id==="expansio"){ // 적 약화: 적의 현재 표적 명중률을 가장 많이 떨어뜨리는 곳
        let best=null,bg=0.08;
        for(const e of B.enemies){const t=enemyTarget(e);if(!t)continue;const before=hitProb(e.slots,t.def,null)*e.dmg;
          const f={...e,slots:e.slots.map(x=>({...x}))};applySkillSilently(id,f);if(f.slots.length===e.slots.length&&f.slots[0].die===e.slots[0].die)continue;
          const after=hitProb(f.slots,t.def,null)*e.dmg;if(before-after>bg){bg=before-after;best=e;}}
        if(best&&play(card,best)){again=true;break;}continue;
      }
      if(d.tgt==="enemy"){ // baega
        let best=null,bg=0.08;
        for(const e of B.enemies){const before=Math.max(...B.field.map(u=>hitProb(u.slots,e.def,u.transform)));const after=Math.max(...B.field.map(u=>hitProb(u.slots,e.def*2,u.transform)));if(after-before>bg){bg=after-before;best=e;}}
        if(best&&play(card,best)){again=true;break;}continue;
      }
      if(["contractio","minutio","augmentum","jegop","gyeseung","bless"].includes(id)){
        if(id==="bless"&&B.ep<3)continue;
        let best=null,bg=id==="bless"?0:0.06;
        for(const u of B.field){if(u.attacked||u.bless)continue;const c=cloneU(u);const bef=bestHit(u);
          const fake={...c};applySkillSilently(id,fake);const g=(id==="bless"?bef+0.01:bestHit(fake))-bef;
          if(g>bg){bg=g;best=u;}}
        if(best&&play(card,best)){again=true;break;}continue;
      }
      if(id==="yakbun"){let best=null,bg=0.04;for(const u of B.field){if(isPrime(u.def))continue;const t=threat(u);if(!t)continue;
          let after=0;for(const e of B.enemies)after=Math.max(after,hitProb(e.slots,u.def/minPF(u.def),null)*e.dmg);const g=t-after;if(g>bg){bg=g;best=u;}}
        if(best&&play(card,best)){again=true;break;}continue;}
      if(id==="shield"||id==="revive"){let best=null,bt=0.2;for(const u of B.field){if(u[id])continue;const t=threat(u)*(id==="revive"?(u.hp<=2?2:0.3):1);if(t>bt){bt=t;best=u;}}
        if(best&&play(card,best)){again=true;break;}continue;}
      if(id==="taunt"){ // 가장 덜 맞는 유닛에 도발 (현재 최대 위협보다 줄면)
        let cur=0;for(const u of B.field)cur+=threat(u);let best=null,bv=cur-0.15;
        for(const u of B.field){let s=0;for(const e of B.enemies){if(!e.stunned)s+=hitProb(e.slots,u.def,null)*e.dmg;}if(s<bv){bv=s;best=u;}}
        if(best&&play(card,best)){again=true;break;}continue;}
    }
  }
}
function applySkillSilently(id,t){const sv=B.last,lg=B.log.length;applySkill({id},t);B.last=sv;B.log.length=lg;}
function botDeploy(){
  while(B.field.length<3){
    const us=B.hand.filter(c=>CD(c).type==="unit"&&CD(c).cost<=B.ep);
    if(!us.length)break;
    // 남길 EP: 공격 1은 남기도록, 단 진영이 비었으면 무조건
    us.sort((a,b)=>CD(b).cost-CD(a).cost);
    let c=us.find(c=>B.ep-CD(c).cost>=1)||(B.field.length===0?us[0]:null);
    if(!c)break;
    B.ep-=CD(c).cost;B.hand=B.hand.filter(x=>x!==c);const u=c.bs||makeUnit(c);c.bs=u;B.field.push(u);STAT[c.id].played++;
  }
}
function botAttack(){
  let guard=0;
  while(B.ep>=1&&B.enemies.length&&guard++<30){
    let best=null,bs=0.07;
    for(const u of B.field){if(u.attacked||u.dazed)continue;for(const e of B.enemies){const p=hitProb(u.slots,e.def,u.transform);const s=p*(1+(e.hp<=u.dmg?1.5:0));if(s>bs){bs=s;best=[u,e];}}}
    if(!best)break;
    const[u,e]=best;B.ep-=1;const id=u.card.id;STAT[id].atk++;
    const hp0=e.hp;const res=resolveAttack(u,e,"p");
    if(res.ok){STAT[id].dmg+=Math.min(hp0,res.dmg);STAT[id].hits++;}
    if(res.bonus&&u.extra<2)u.extra++;else u.attacked=true;
    if(res.killed){killEnemy(e);STAT[id].kills++;}
  }
}
function enemyPhase(){
  B.discard.push(...B.hand);B.hand=[];
  for(const e of[...B.enemies]){if(e.poison>0){e.hp--;e.poison--;if(e.hp<=0)killEnemy(e);}}
  if(!B.enemies.length)return;
  for(const e of[...B.enemies]){
    if(!B.enemies.includes(e))continue;
    if(e.stunned){e.stunned=false;continue;}
    for(let n=0;n<2;n++){
      const t=enemyTarget(e);
      if(!t){R.hp-=e.dmg;STATB.cmdDmg+=e.dmg;if(R.hp<=0)return;break;}
      const res=resolveAttack(e,t,"e");
      if(res.ok)STAT[t.card.id].taken+=res.dmg;
      if(res.killed){killUnit(t);STAT[t.card.id].deaths++;}
      if(!res.bonus||!B.enemies.includes(e))break;
    }
  }
  if(B.kind==="boss"){B.bossTimer++;if(B.bossTimer%3===0&&B.enemies.length<3)B.enemies.push(makeEnemy("pawn2"));}
  B.field.forEach(u=>u.taunt=false);
}
let STATB;
function setDefs(m){for(const k in m)EN[k].def=m[k];}
function simBattle(ids,enc,kind,hp0){
  R={hp:hp0||30,maxHp:30,deck:ids.map((id,i)=>({uid:i+1,id}))};
  B={draw:shuffle(R.deck.map(c=>({uid:c.uid,id:c.id,slots:c.slots,bs:null}))),hand:[],discard:[],exhaust:[],field:[],
     enemies:enc.map(makeEnemy),turn:0,ep:0,epMax:0,sel:null,selCard:null,busy:false,over:false,log:[],last:"",kind,bossTimer:0};
  playerTurnStart();
  for(let t=0;t<30;t++){
    botDeploy();botSkills();botDeploy();botAttack();
    if(!B.enemies.length)return{win:1,turns:B.turn,hp:R.hp};
    enemyPhase();
    if(R.hp<=0)return{win:0,turns:B.turn,hp:0};
    if(!B.enemies.length)return{win:1,turns:B.turn,hp:R.hp};
    playerTurnStart();
  }
  return{win:0,turns:30,hp:R.hp,timeout:1};
}
function newStat(){const s={};for(const id of Object.keys(CARDS))s[id]={played:0,atk:0,hits:0,dmg:0,kills:0,taken:0,deaths:0};return s;}
const ALLENC=[...ENC.early.map(e=>[e,"battle",3]),...ENC.late.map(e=>[e,"battle",3]),...ENC.elite.map(e=>[e,"elite",2]),...ENC.boss.map(e=>[e,"boss",4])];
function evalDeck(ids,N){
  STAT=newStat();STATB={cmdDmg:0};
  let w=0,hpLost=0,turns=0,tot=0,to=0;const per={};
  for(const[enc,kind,wt]of ALLENC){
    let ww=0;
    for(let i=0;i<N*wt;i++){const r=simBattle(ids,enc,kind);ww+=r.win;w+=r.win;hpLost+=30-Math.max(0,r.hp);turns+=r.turns;tot++;to+=r.timeout||0;}
    per[enc.join("+")]=ww/(N*wt);
  }
  return{win:w/tot,hpLost:hpLost/tot,turns:turns/tot,timeout:to/tot,per,stat:STAT};
}
function setCard(id,o){Object.assign(CARDS[id],o);}
function pickReward(deck,choices){ // 봇 보상 선택: 유닛이 6장 미만이면 가장 비싼 유닛, 아니면 고급 이상 아무거나
  const us=choices.filter(id=>CARDS[id].type==="unit").sort((a,b)=>CARDS[b].cost-CARDS[a].cost);
  const nUnits=deck.filter(id=>CARDS[id].type==="unit").length;
  if(us.length&&(nUnits<7||CARDS[us[0]].cost>=4))return us[0];
  const sk=choices.filter(id=>CARDS[id].type==="skill"&&!["vortex","augmentum"].includes(id));
  return sk[0]||null;
}
function simRun(){
  // 지도 한 경로 근사: 전투 3(초반) → 상점/휴식 → 전투 2(후반) + 정예 1 → 휴식 → 보스
  let deck=[...STARTER];let hp=30;const seq=["e","e","e","rest","l","elite","l","rest","boss"];
  for(const step of seq){
    if(step==="rest"){hp=Math.min(30,hp+9);continue;}
    const enc=step==="e"?pick(ENC.early):step==="l"?pick(ENC.late):step==="elite"?pick(ENC.elite):ENC.boss[0];
    const kind=step==="elite"?"elite":step==="boss"?"boss":"battle";
    const r=simBattle(deck,enc,kind,hp);
    if(!r.win)return{win:0,stage:step,deck};
    hp=r.hp;
    if(step!=="boss"){const ch=rollChoices(3,kind==="elite"?"elite":"normal");const p=pickReward(deck,ch);if(p)deck.push(p);}
  }
  return{win:1,hp,deck};
}
module.exports={simRun,setCard,setDefs,evalDeck,STARTER,CARDS,ENC,hitProb,EN,divisors};
