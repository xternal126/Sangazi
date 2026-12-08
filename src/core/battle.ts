/**
 * 전투 진행. DOM 의존 없음. 상태는 JSON 직렬화 가능하고 난수는 상태 안의 시드로 재현된다.
 * 모든 행동 함수는 상태를 직접 바꾸고 이벤트 목록을 돌려준다.
 */
import { boardFull, canPay, countClass, fitBoard, goldbachSplit, fibIndex, longestRun, lowestAlly, payCandidates, place, removeAt } from "./board";
import { roll, stepFace } from "./dice";
import { effectTriggers } from "./effects";
import { hitProb, judge } from "./judge";
import { collatzStep, FIB_LIST, isPow2, isPrime, nextTriangular, primeFactors } from "./numtheory";
import { createRng, nextInt, shuffle } from "./rng";
import { applyOp, OP_SIDE, SpellCtx } from "./spells";
import type {
  ActionResult,
  BattleCard,
  BattleEvent,
  BattleState,
  CardInstance,
  Combatant,
  Enemy,
  EnemyScale,
  EffectAction,
  GameContent,
  SkillDef,
  SpellCardDef,
  SpellTarget,
  Status,
  Unit,
  UnitCardDef,
} from "./types";

const freshStatus = (): Status => ({
  poison: 0,
  stunned: false,
  armor: 0,
  taunt: false,
  revive: false,
  transforms: [],
});

export interface BattleSetup {
  deck: CardInstance[];
  enemies: string[];
  commander: { hp: number; maxHp: number };
  seed: number;
  scale?: EnemyScale;
}

export function makeEnemy(c: GameContent, id: string, uid: string, scale?: EnemyScale): Enemy {
  const t = c.enemies[id];
  if (!t) throw new Error(`알 수 없는 적: ${id}`);
  const hp = scale ? Math.round(t.hp * scale.hpMult) : t.hp;
  const dmg = t.dmg + (scale?.dmgAdd ?? 0);
  const status = freshStatus();
  status.armor = t.armor ?? 0;
  return {
    side: "enemy",
    uid,
    enemyId: id,
    name: t.name,
    def: t.def,
    baseDef: t.def,
    dice: [...t.dice],
    hp,
    maxHp: hp,
    dmg,
    effects: [...t.effects],
    status,
    boss: !!t.boss,
    ...(t.charge ? { charge: t.charge } : {}),
  };
}

export function makeUnit(c: GameContent, card: CardInstance): Unit {
  const d = c.cards[card.id] as UnitCardDef;
  return {
    side: "player",
    uid: "u" + card.uid,
    cardUid: card.uid,
    cardId: card.id,
    name: d.name,
    def: d.def,
    baseDef: d.def,
    dice: [card.die ?? d.die],
    hp: d.hp,
    maxHp: d.hp,
    dmg: d.dmg,
    effects: [...d.effects],
    status: freshStatus(),
    attacked: false,
    extra: 0,
    bonus: 0,
    dazed: false,
  };
}

export function createBattle(c: GameContent, setup: BattleSetup): { state: BattleState; events: BattleEvent[] } {
  const rng = createRng(setup.seed);
  const s: BattleState = {
    rng,
    turn: 0,
    board: [],
    boardBonus: 0,
    drawPile: shuffle(rng, setup.deck.map((k) => ({ uid: k.uid, id: k.id, die: k.die }))),
    hand: [],
    discard: [],
    exhaust: [],
    field: [],
    enemies: [],
    commander: { ...setup.commander },
    phase: "player",
    enemyTurns: 0,
    nextEnemyUid: 1,
    scale: setup.scale,
  };
  for (const id of setup.enemies) s.enemies.push(makeEnemy(c, id, "e" + s.nextEnemyUid++, s.scale));
  const events: BattleEvent[] = [];
  startPlayerTurn(c, s, events);
  ensureUnitInHand(c, s);
  return { state: s, events };
}

/** 첫 손패에 유닛이 없으면 덱의 유닛 하나와 손패의 주문 하나를 맞바꾼다 (덱에 유닛이 있을 때) */
function ensureUnitInHand(c: GameContent, s: BattleState) {
  const isUnit = (k: BattleCard) => c.cards[k.id]?.type === "unit";
  if (!s.hand.length || s.hand.some(isUnit)) return;
  const pool = s.drawPile.map((k, i) => (isUnit(k) ? i : -1)).filter((i) => i >= 0);
  if (!pool.length) return;
  const di = pool[nextInt(s.rng, pool.length)];
  const hi = nextInt(s.rng, s.hand.length);
  [s.hand[hi], s.drawPile[di]] = [s.drawPile[di], s.hand[hi]];
}

/* ---------------- 조회 ---------------- */

export function findUnit(s: BattleState, uid: string): Unit | undefined {
  return s.field.find((u) => u.uid === uid);
}
export function findEnemy(s: BattleState, uid: string): Enemy | undefined {
  return s.enemies.find((e) => e.uid === uid);
}

export function canAttack(c: GameContent, s: BattleState, u: Unit): boolean {
  void c;
  return s.phase === "player" && !u.dazed && (!u.attacked || u.bonus > 0);
}

export type Intent =
  | { kind: "unit"; target: string; prob: number }
  | { kind: "commander"; damage: number; charge?: boolean }
  | { kind: "stunned" };

/** 돌격까지 남은 적 턴 (0 = 이번 적 턴에 돌격). 돌격이 없으면 null */
export function chargeIn(s: BattleState, e: Enemy): number | null {
  if (!e.charge) return null;
  const k = e.charge - ((s.enemyTurns + 1) % e.charge);
  return k === e.charge ? 0 : k;
}

/** 돌격 저지: 이번 플레이어 턴에 그 적의 생명을 깎았다 */
export function chargeBroken(e: Enemy): boolean {
  return e.chargeHp !== undefined && e.hp < e.chargeHp;
}

/**
 * 적의 의도: 가장 맞히기 쉬운 유닛 (동률이면 HP 낮은 쪽, 그다음 왼쪽).
 * 도발 유닛이 있으면 그 중에서만. 맞힐 유닛이 없거나 진영이 비면 지휘관 직격.
 */
export function enemyIntent(s: BattleState, e: Enemy): Intent {
  if (e.status.stunned) return { kind: "stunned" };
  if (chargeIn(s, e) === 0 && !chargeBroken(e)) return { kind: "commander", damage: e.dmg, charge: true };
  const alive = s.field.filter((u) => u.hp > 0);
  const taunters = alive.filter((u) => u.status.taunt);
  const pool = taunters.length ? taunters : alive;
  let best: Unit | null = null;
  let bp = -1;
  for (const u of pool) {
    const p = hitProb(e.dice, u.def, e.status.transforms);
    if (p > bp + 1e-9 || (best && Math.abs(p - bp) < 1e-9 && u.hp < best.hp)) {
      best = u;
      bp = p;
    }
  }
  if (!best || (bp <= 0 && !taunters.length)) return { kind: "commander", damage: e.dmg };
  return { kind: "unit", target: best.uid, prob: bp };
}

/** 적 기술: 지금 쓸 수 있으면 낼 수의 위치 (재사용 대기·마비면 null). 화면 의도와 적 턴이 같이 씀 */
export function enemySkillPay(c: GameContent, s: BattleState, e: Enemy): number[] | null {
  const sk = c.enemies[e.enemyId]?.skill;
  if (!sk || e.status.stunned || (e.skillCd ?? 0) > 1) return null;
  return payCandidates(s, sk.pay, e)[0] ?? null;
}

/** 분노 돌입 조건 (아직 돌입 전이고 생명이 기준 이하) */
export function rageDue(c: GameContent, e: Enemy): boolean {
  const r = c.enemies[e.enemyId]?.rage;
  return !!r && !e.raged && e.hp <= e.maxHp * r.at;
}

function enterRage(c: GameContent, e: Enemy, events: BattleEvent[]) {
  const r = c.enemies[e.enemyId].rage!;
  e.raged = true;
  if (r.dmg) e.dmg += r.dmg;
  if (r.armor) e.status.armor += r.armor;
  if (r.def) e.def = e.baseDef = r.def;
  events.push({ type: "rage", enemy: e.uid, text: r.text });
}

function useEnemySkill(c: GameContent, s: BattleState, e: Enemy, events: BattleEvent[]) {
  const sk = c.enemies[e.enemyId]?.skill;
  if (!sk) return;
  const idx = enemySkillPay(c, s, e);
  if (e.skillCd) e.skillCd--;
  if (!idx) return;
  const paid = idx.map((i) => s.board[i].n);
  events.push({ type: "board", who: e.uid, what: "pay", before: paid, after: [] });
  removeAt(s, idx);
  e.skillCd = sk.cd ?? 2;
  events.push({ type: "enemySkill", enemy: e.uid, paid, text: sk.text });
  for (const a of sk.acts) {
    switch (a.act) {
      case "armor":
        e.status.armor += a.n;
        break;
      case "heal":
        e.hp = Math.min(e.maxHp, e.hp + a.n);
        break;
      case "allArmor":
        for (const o of s.enemies) o.status.armor += a.n;
        break;
      case "dmgUp":
        e.dmg += a.n;
        e.dmgUp = (e.dmgUp ?? 0) + a.n;
        break;
      case "hitCommander":
        s.commander.hp -= a.n;
        events.push({ type: "commanderHit", attacker: e.uid, damage: a.n, sum: 0, skill: true });
        break;
      case "hitUnits":
        for (const u of [...s.field]) {
          if (u.hp <= 0) continue;
          const { killed, absorbed } = applyDamage(u, a.n);
          events.push({ type: "spellHit", target: u.uid, damage: a.n - absorbed, killed });
          if (killed) destroyUnit(s, u, events);
        }
        break;
    }
  }
}

/* ---------------- 내부 처리 ---------------- */

function drawCards(c: GameContent, s: BattleState, n: number): number {
  let k = 0;
  for (let i = 0; i < n; i++) {
    if (s.hand.length >= c.rules.handMax) break;
    if (!s.drawPile.length) {
      if (!s.discard.length) break;
      s.drawPile = shuffle(s.rng, s.discard);
      s.discard = [];
    }
    s.hand.push(s.drawPile.pop()!);
    k++;
  }
  return k;
}

function destroyUnit(s: BattleState, u: Unit, events: BattleEvent[]) {
  s.field = s.field.filter((x) => x !== u);
  s.exhaust.push({ uid: u.cardUid, id: u.cardId, die: u.dice[0] });
  events.push({ type: "destroyed", target: u.uid });
}

function destroyEnemy(c: GameContent, s: BattleState, e: Enemy, events: BattleEvent[]) {
  s.enemies = s.enemies.filter((x) => x !== e);
  events.push({ type: "destroyed", target: e.uid });
  const sealed = s.board.filter((b) => b.seal === e.uid);
  if (sealed.length) {
    for (const b of sealed) delete b.seal;
    events.push({ type: "board", who: e.uid, what: "unseal", before: [], after: sealed.map((b) => b.n) });
  }
  if (c.enemies[e.enemyId]?.gimmick === "twinRage")
    for (const o of s.enemies)
      if (c.enemies[o.enemyId]?.gimmick === "twinRage") o.dice[0] = stepFace(o.dice[0], -1, c.rules.minFace, c.rules.maxFace);
}

function checkEnd(s: BattleState, events: BattleEvent[]): boolean {
  if (s.phase !== "player") return true;
  if (s.commander.hp <= 0) {
    s.phase = "lost";
    events.push({ type: "lost" });
    return true;
  }
  if (!s.enemies.length) {
    s.phase = "won";
    events.push({ type: "won" });
    return true;
  }
  return false;
}

/** 피해를 주고(보호막 먼저) 치명상 버티기를 처리 */
function applyDamage(t: Combatant, dmg: number): { killed: boolean; revived: boolean; absorbed: number } {
  const absorbed = Math.min(t.status.armor, dmg);
  t.status.armor -= absorbed;
  t.hp -= dmg - absorbed;
  if (t.hp > 0) return { killed: false, revived: false, absorbed };
  if (t.status.revive) {
    t.status.revive = false;
    t.hp = 1;
    return { killed: false, revived: true, absorbed };
  }
  t.hp = 0;
  return { killed: true, revived: false, absorbed };
}

/** 받는 피해 감소 (공명·기믹) */
export function damageReduction(c: GameContent, s: BattleState, t: Unit | Enemy): number {
  let r = 0;
  if (t.side === "enemy") {
    if (c.enemies[t.enemyId]?.gimmick === "primeArmor") r += Math.floor(countClass(s, "prime") / 2);
  } else {
    for (const id of t.effects) {
      const a = c.effects[id]?.action;
      if (a?.kind === "resSquareGuard" && countClass(s, "square") >= a.need) r += 1;
    }
  }
  return r;
}

const firstIdx = (s: BattleState, f: (n: number, i: number) => boolean) => s.board.findIndex((b, i) => !b.seal && f(b.n, i));

/** 조건에 맞는 가장 큰 수의 인덱스 */
function largestIdx(s: BattleState, f: (n: number) => boolean): number {
  let best = -1;
  s.board.forEach((b, i) => {
    if (!b.seal && f(b.n) && (best < 0 || b.n > s.board[best].n)) best = i;
  });
  return best;
}

/** 같은 수 쌍 (가장 큰 값). [오래된, 새] 인덱스 */
function findPair(s: BattleState, maxVal = Infinity): [number, number] | null {
  let best: [number, number] | null = null;
  for (let i = 0; i < s.board.length; i++)
    for (let j = i + 1; j < s.board.length; j++) {
      const a = s.board[i], b = s.board[j];
      if (a.seal || b.seal || a.n !== b.n || a.n > maxVal) continue;
      if (!best || a.n > s.board[best[0]].n) best = [i, j];
    }
  return best;
}

/** 공격 한 번을 굴리고 판정·효과·산판을 적용한다. 파괴 처리는 호출 측에서. */
export function resolveAttack(
  c: GameContent,
  s: BattleState,
  a: Unit | Enemy,
  t: Unit | Enemy,
  events: BattleEvent[] = [],
): Extract<BattleEvent, { type: "attack" }> {
  const from = a.side === "player" ? "ally" : "enemy";
  const R = c.rules;
  let faces: number[];
  let sum: number;
  let max: number;
  let keyed = false;
  if (a.status.key) {
    sum = a.status.key;
    faces = [sum];
    max = sum;
    keyed = true;
    delete a.status.key;
  } else {
    const r = roll(a.dice, s.rng);
    faces = r.faces;
    sum = r.sum;
    max = r.max;
    if (a.status.rollPlus) {
      sum = Math.max(1, sum + a.status.rollPlus);
      max += a.status.rollPlus;
      delete a.status.rollPlus;
    }
  }
  const hit = judge(sum, t.def, a.status.transforms);
  const triggered: string[] = [];
  const acts: EffectAction[] = [];
  for (const id of a.effects) {
    const e = c.effects[id];
    if (!e || (e.at && e.at !== "attack") || !effectTriggers(e, sum, max, hit)) continue;
    triggered.push(id);
    acts.push(e.action);
  }
  const has = (k: string) => acts.some((x) => x.kind === k);
  const lastBefore = [...s.board].reverse().find((b) => !b.seal)?.n;
  const present = s.board.some((b) => !b.seal && b.n === sum);

  const rage = a.side === "enemy" && c.enemies[a.enemyId]?.gimmick === "fullRage" && boardFull(c, s) ? 1 : 0;
  // 산판에 놓기
  const sub: BattleEvent[] = [];
  if (!keyed) {
    const gm = a.side === "enemy" ? c.enemies[a.enemyId]?.gimmick : undefined;
    if (gm === "splitDice") for (const f of faces) place(c, s, f, from, sub);
    else if (has("factorRoll") && sum >= 4 && !isPrime(sum)) {
      const fs = primeFactors(sum);
      for (const f of fs) place(c, s, f, from, sub);
      sub.push({ type: "board", who: a.uid, what: "factor", before: [sum], after: fs });
    } else place(c, s, sum, from, sub);
  }

  let damage = a.dmg + rage + (a.side === "player" ? (a.dmgUp ?? 0) : 0);
  let extraAttack = false;
  let stun = false;
  let poison = 0;
  for (const act of acts) {
    switch (act.kind) {
      case "extraAttack":
        extraAttack = true;
        break;
      case "heal":
        a.hp = Math.min(a.maxHp, a.hp + act.n);
        break;
      case "bonusDamage":
        damage += act.n;
        break;
      case "stun":
        stun = true;
        break;
      case "poison":
        poison += act.n;
        break;
      case "place":
        place(c, s, act.n, from, sub);
        break;
      case "dupIfPresent":
        if (present && !keyed) place(c, s, sum, from, sub);
        break;
      case "nextTriangular":
        place(c, s, nextTriangular(sum), from, sub);
        break;
      case "fibNext": {
        const i = fibIndex(sum), j = lastBefore === undefined ? -2 : fibIndex(lastBefore);
        if (i >= 0 && j >= 0 && Math.abs(i - j) === 1) place(c, s, FIB_LIST[Math.max(i, j) + 1], from, sub);
        break;
      }
      case "twinPrime":
        if (isPrime(sum + 2)) place(c, s, sum + 2, from, sub);
        else if (isPrime(sum - 2)) place(c, s, sum - 2, from, sub);
        break;
      case "mergePair": {
        const p = findPair(s, R.maxNum / 2);
        if (p) {
          const v = s.board[p[0]].n;
          removeAt(s, p);
          place(c, s, v * 2, from, sub);
          sub.push({ type: "board", who: a.uid, what: "merge", before: [v, v], after: [v * 2] });
        }
        break;
      }
      case "splitLargest": {
        const i = largestIdx(s, (n) => n >= 2);
        if (i >= 0) {
          const v = s.board[i].n;
          removeAt(s, [i]);
          const parts = [Math.floor(v / 2), Math.ceil(v / 2)];
          for (const x of parts) place(c, s, x, from, sub);
          sub.push({ type: "board", who: a.uid, what: "split", before: [v], after: parts });
        }
        break;
      }
      case "eatDivisor": {
        const i = firstIdx(s, (n) => a.baseDef % n === 0);
        if (i >= 0) {
          sub.push({ type: "board", who: a.uid, what: "eat", before: [s.board[i].n], after: [] });
          removeAt(s, [i]);
          a.hp = Math.min(a.maxHp, a.hp + act.heal);
        }
        break;
      }
      case "eatEnemyPoison": {
        const i = s.board.findIndex((b) => !b.seal && b.from === "enemy");
        if (i >= 0) {
          sub.push({ type: "board", who: a.uid, what: "eat", before: [s.board[i].n], after: [] });
          removeAt(s, [i]);
          poison += act.n;
        }
        break;
      }
      case "resOddDamage":
        damage += Math.min(act.cap, countClass(s, "odd"));
        break;
      case "resPrimeStun":
        if (countClass(s, "prime") >= act.need) stun = true;
        break;
      case "resRunDamage":
        damage += Math.max(0, longestRun(s) - 1);
        break;
      case "resClassDamage":
        if (countClass(s, act.cls) >= act.need) damage += act.n;
        break;
      case "placeQuotient":
        if (!keyed && lastBefore !== undefined && sum >= 2 && lastBefore % sum === 0 && lastBefore / sum >= 1) place(c, s, lastBefore / sum, from, sub);
        break;
      case "placeTwinMid":
        if (isPrime(sum - 1) && isPrime(sum + 1)) for (const v of [sum - 1, sum + 1]) place(c, s, v, from, sub);
        break;
      case "placeCubeRoll":
        if (sum === 2 || sum === 3) place(c, s, sum ** 3, from, sub);
        break;
      case "placeOneIfOne":
        if (sum === 1) place(c, s, 1, from, sub);
        break;
      default:
        break;
    }
  }
  if (keyed)
    for (const id of a.effects) {
      const ka = c.effects[id]?.action;
      if (ka?.kind === "keyDamage") damage += ka.n;
    }
  damage = Math.max(0, damage - damageReduction(c, s, t));
  let killed = false;
  let revived = false;
  let absorbed = 0;
  if (hit) {
    if (stun) t.status.stunned = true;
    if (poison) t.status.poison = Math.min(R.poisonCap, t.status.poison + poison);
    ({ killed, revived, absorbed } = applyDamage(t, damage));
  }
  const ev: Extract<BattleEvent, { type: "attack" }> = {
    type: "attack",
    attacker: a.uid,
    target: t.uid,
    faces,
    sum,
    hit,
    absorbed,
    damage: hit ? damage - absorbed : 0,
    triggered,
    extraAttack,
    killed,
    revived,
  };
  events.push(ev, ...sub);
  return ev;
}

/* ---------------- 턴 진행 ---------------- */

function turnStartEffects(c: GameContent, s: BattleState, u: Unit, events: BattleEvent[]) {
  for (const id of u.effects) {
    const e = c.effects[id];
    if (!e || e.at !== "turnStart") continue;
    if (e.action.kind === "startFactor") {
      const i = firstIdx(s, (n) => n >= 4 && !isPrime(n));
      if (i < 0) continue;
      const v = s.board[i].n;
      const fs = primeFactors(v);
      removeAt(s, [i]);
      for (const f of fs) place(c, s, f, "ally", events);
      events.push({ type: "board", who: u.uid, what: "factor", before: [v], after: fs });
    } else if (e.action.kind === "startMersenne") {
      const i = largestIdx(s, (n) => n >= 2 && isPow2(n));
      if (i < 0) continue;
      const v = s.board[i].n;
      s.board[i].n = v - 1;
      events.push({ type: "board", who: u.uid, what: "dec", before: [v], after: [v - 1] });
    } else if (e.action.kind === "startDrawIfFew") {
      if (s.board.length <= e.action.max) {
        s.bonusDraw = (s.bonusDraw ?? 0) + 1;
        events.push({ type: "turnEndFx", unit: u.uid, effect: id });
      }
    } else if (e.action.kind === "startCollatz") {
      const i = largestIdx(s, (n) => n >= 2 && collatzStep(n) <= c.rules.maxNum);
      if (i < 0) continue;
      const v = s.board[i].n;
      s.board[i].n = collatzStep(v);
      events.push({ type: "board", who: u.uid, what: "dec", before: [v], after: [s.board[i].n] });
    }
  }
}

export function startPlayerTurn(c: GameContent, s: BattleState, events: BattleEvent[]) {
  s.turn++;
  if (c.rules.ap) s.ap = s.turn === 1 ? (c.rules.ap.start ?? 0) : Math.min(c.rules.ap.max, (s.ap ?? 0) + c.rules.ap.gain);
  for (const u of [...s.field]) {
    if (u.status.poison > 0) {
      u.status.poison--;
      const { killed } = applyDamage(u, 1);
      events.push({ type: "poisonTick", target: u.uid, killed });
      if (killed) destroyUnit(s, u, events);
    }
  }
  s.pushed = [];
  s.skillsUsed = 0;
  s.redrawn = false;
  for (const e of s.enemies) if (e.charge) e.chargeHp = e.hp;
  for (const u of s.field) {
    u.extra = 0;
    u.bonus = 0;
    u.skillUsed = false;
    u.dmgUp = 0;
    u.pushFx = 0;
    u.status.transforms = [];
    u.dazed = u.status.stunned;
    u.status.stunned = false;
    u.attacked = false;
  }
  events.push({ type: "turnStart", turn: s.turn });
  for (const u of s.field) turnStartEffects(c, s, u, events);
  const extra = s.bonusDraw ?? 0;
  s.bonusDraw = 0;
  events.push({ type: "draw", count: drawCards(c, s, c.rules.drawPerTurn + extra) });
}

/** 주문의 지불 선택. prefer에 든 산판 인덱스를 반드시 포함하는 후보 중 효과가 있는 첫 번째 */
export interface PayChoice {
  idx: number[];
  values: number[];
}

/** 산판의 수로 비용을 내고 작업을 거는 것 (주문·기술 공통) */
export interface Castable {
  pay: SpellCardDef["pay"];
  keep?: boolean;
  target: SpellTarget;
  ops: SpellCardDef["ops"];
}

/** 기술을 주문 꼴로 (self는 그 유닛을 대상으로 하는 아군 작업) */
export const skillCastable = (sk: SkillDef): Castable => ({ pay: sk.pay, keep: sk.keep, target: sk.target === "self" ? "ally" : sk.target, ops: sk.ops });

/** 이 주문이 이 대상에 쓸 수 있는 지불 후보들 (효과 있는 것만) */
export function payOptions(c: GameContent, s: BattleState, d: Castable, target: Combatant | null, limit = 40): PayChoice[] {
  const out: PayChoice[] = [];
  let cands = payCandidates(s, d.pay, target);
  // ⓝ 비용(한 개)은 큰 수부터 시도
  if (d.pay.kind === "class" && d.pay.count === 1) cands = [...cands].sort((a, b) => s.board[b[0]].n - s.board[a[0]].n);
  for (const idx of cands) {
    const values = idx.map((i) => s.board[i].n);
    if (spellEffectReason(c, s, d, target, idx, values) === null) out.push({ idx, values });
    if (out.length >= limit) break;
  }
  return out;
}

function spellEffectReason(c: GameContent, s: BattleState, d: Castable, target: Combatant | null, idx: number[], values: number[]): string | null {
  // 지불 후의 상태로 시험 (복사본)
  const copy = JSON.parse(JSON.stringify(s)) as BattleState;
  if (!d.keep) removeAt(copy, idx);
  const t = target ? ([...copy.field, ...copy.enemies].find((x) => x.uid === target.uid) ?? null) : null;
  const ctx: SpellCtx = { paid: values, paidIdx: idx, events: [], hurt: () => {} };
  let any = false;
  let reason = "효과가 없습니다";
  for (const op of d.ops) {
    if (op.op === "draw") {
      if (copy.drawPile.length + copy.discard.length > 0 && copy.hand.length - 1 < c.rules.handMax) any = true;
      else reason = "뽑을 카드가 없습니다";
      continue;
    }
    if (OP_SIDE[op.op] !== d.target && OP_SIDE[op.op] !== "none") continue;
    const why = applyOp(c, copy, op, t, ctx, false);
    if (why === null) any = true;
    else reason = why;
  }
  return any ? null : reason;
}

export interface PlayOpts {
  /** 낼 산판 인덱스를 정확히 지정 */
  pay?: number[];
  /** 이 인덱스들을 포함하는 지불을 우선 */
  prefer?: number[];
}

/** 지불 선택 미리보기 (UI·봇). 낼 수 없으면 이유 */
export function choosePayment(
  c: GameContent,
  s: BattleState,
  d: Castable,
  target: Combatant | null,
  o: PlayOpts = {},
): PayChoice | string {
  if (!o.pay && d.pay.kind === "upTo" && o.prefer?.length) o = { ...o, pay: o.prefer.slice(0, d.pay.count) };
  if (o.pay) {
    const ok = payCandidates(s, d.pay, target).some((x) => x.length === o.pay!.length && x.every((i) => o.pay!.includes(i)));
    if (!ok) return "그 수로는 낼 수 없습니다";
    const values = o.pay.map((i) => s.board[i].n);
    const why = spellEffectReason(c, s, d, target, o.pay, values);
    return why ?? { idx: o.pay, values };
  }
  if (!canPay(s, d.pay, target)) return "산판에 낼 수가 없습니다";
  const opts = payOptions(c, s, d, target);
  if (!opts.length) {
    const first = payCandidates(s, d.pay, target)[0];
    return spellEffectReason(c, s, d, target, first, first.map((i) => s.board[i].n)) ?? "효과가 없습니다";
  }
  const pre = o.prefer ?? [];
  return opts.find((p) => pre.every((i) => p.idx.includes(i))) ?? (pre.length ? "그 수로는 낼 수 없습니다" : opts[0]);
}

/** 손패의 카드를 낸다. 유닛은 출격, 주문은 산판의 수로 비용을 내고 대상(targetUid)에 적용. */
export function playCard(c: GameContent, s: BattleState, cardUid: number, targetUid?: string, o: PlayOpts = {}): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const card = s.hand.find((k) => k.uid === cardUid);
  if (!card) return { ok: false, reason: "손패에 없는 카드" };
  const d = c.cards[card.id];
  const events: BattleEvent[] = [];

  if (d.type === "unit") {
    if (s.field.length >= c.rules.fieldSize) return { ok: false, reason: `진영이 가득 찼습니다 (최대 ${c.rules.fieldSize})` };
    const u = card.unit ?? makeUnit(c, card);
    card.unit = undefined;
    s.hand = s.hand.filter((k) => k !== card);
    s.field.push(u);
    events.push({ type: "deploy", unit: u.uid, cardId: card.id });
    return { ok: true, events };
  }

  let target: Combatant | null = null;
  if (d.target === "ally") {
    target = targetUid ? findUnit(s, targetUid) ?? null : null;
    if (!target) return { ok: false, reason: "아군 유닛을 고르세요" };
  } else if (d.target === "enemy") {
    target = targetUid ? findEnemy(s, targetUid) ?? null : null;
    if (!target) return { ok: false, reason: "적 유닛을 고르세요" };
  }

  const pay = choosePayment(c, s, d, target, o);
  if (typeof pay === "string") return { ok: false, reason: pay };

  s.hand = s.hand.filter((k) => k !== card);
  (d.exhaust ? s.exhaust : s.discard).push(card);
  events.push({ type: "spell", cardId: card.id, target: target?.uid });
  castPaid(c, s, d, target, pay, card.id, events);
  checkEnd(s, events);
  return { ok: true, events };
}

/** 비용을 내고 작업을 적용 (지불은 미리 검사됨) */
function castPaid(c: GameContent, s: BattleState, d: Castable, target: Combatant | null, pay: PayChoice, who: string, events: BattleEvent[]) {
  if (pay.values.length && !d.keep) {
    events.push({ type: "board", who, what: "pay", before: pay.values, after: [] });
    removeAt(s, pay.idx);
  }
  const ctx: SpellCtx = {
    paid: pay.values,
    paidIdx: pay.idx,
    events,
    hurt: (e, n) => {
      if (!s.enemies.includes(e)) return;
      const { killed } = applyDamage(e, n);
      events.push({ type: "spellHit", target: e.uid, damage: n, killed });
      if (killed) destroyEnemy(c, s, e, events);
    },
  };
  for (const op of d.ops) {
    if (op.op === "draw") events.push({ type: "draw", count: drawCards(c, s, op.n) });
    else if (OP_SIDE[op.op] === d.target || OP_SIDE[op.op] === "none") applyOp(c, s, op, target, ctx, false);
  }
}

/* ---------------- 기술 ---------------- */

export function unitSkill(c: GameContent, u: Unit): SkillDef | undefined {
  return (c.cards[u.cardId] as UnitCardDef | undefined)?.skill;
}

/** 기술을 쓸 수 있는 상태인가 (비용 제외) */
export function skillReady(c: GameContent, s: BattleState, u: Unit): string | null {
  if (s.phase !== "player") return "전투가 끝났습니다";
  if (!unitSkill(c, u)) return "기술이 없습니다";
  if (u.skillUsed) return "이번 턴 이미 기술을 썼습니다";
  if (u.dazed) return "마비 상태";
  if (c.rules.skillMode === "replace" && u.attacked) return "이번 턴 이미 공격했습니다";
  if (c.rules.ap) {
    const cost = skillApCost(c, s);
    if (cost === null) return "이번 턴 기술을 더 쓸 수 없습니다";
    if ((s.ap ?? 0) < cost) return `AP 부족 (${cost} 필요)`;
    return null;
  }
  if (c.rules.skillMode === "one" && (s.skillsUsed ?? 0) >= 1) return "기술은 턴당 한 번";
  return null;
}

/** 지금 기술을 쓰면 드는 AP (AP 규칙이 없거나 더 못 쓰면 null) */
export function skillApCost(c: GameContent, s: BattleState): number | null {
  return c.rules.ap?.skill[s.skillsUsed ?? 0] ?? null;
}

/** 기술 대상 해석: self는 유닛 자신 */
export function skillTarget(c: GameContent, s: BattleState, u: Unit, targetUid?: string): Combatant | null | string {
  const sk = unitSkill(c, u)!;
  if (sk.target === "self") return u;
  if (sk.target === "enemy") return (targetUid ? findEnemy(s, targetUid) : undefined) ?? "적 유닛을 고르세요";
  return null;
}

/** 유닛 기술: 산판의 수를 연소해서 쓴다. 턴당 1회 */
export function useSkill(c: GameContent, s: BattleState, unitUid: string, targetUid?: string, o: PlayOpts = {}): ActionResult {
  const u = findUnit(s, unitUid);
  if (!u) return { ok: false, reason: "유닛이 없습니다" };
  const why = skillReady(c, s, u);
  if (why) return { ok: false, reason: why };
  const t = skillTarget(c, s, u, targetUid);
  if (typeof t === "string") return { ok: false, reason: t };
  const d = skillCastable(unitSkill(c, u)!);
  const pay = choosePayment(c, s, d, t, o);
  if (typeof pay === "string") return { ok: false, reason: pay };
  const events: BattleEvent[] = [{ type: "skill", unit: u.uid, cardId: u.cardId, target: t?.uid }];
  if (c.rules.ap) s.ap = (s.ap ?? 0) - skillApCost(c, s)!;
  u.skillUsed = true;
  s.skillsUsed = (s.skillsUsed ?? 0) + 1;
  if (c.rules.skillMode === "replace") u.attacked = true;
  castPaid(c, s, d, t, pay, u.uid, events);
  checkEnd(s, events);
  return { ok: true, events };
}

/** 패 돌리기를 할 수 있는가 (null이면 가능) */
export function redrawReady(c: GameContent, s: BattleState): string | null {
  if (s.phase !== "player") return "전투가 끝났습니다";
  if (!c.rules.redraw) return "패 돌리기 없음";
  if (s.redrawn) return "이번 턴 이미 패를 돌렸습니다";
  if (c.rules.ap) return (s.ap ?? 0) < c.rules.ap.redraw ? `AP 부족 (${c.rules.ap.redraw} 필요)` : null;
  if (c.rules.skillMode === "one" && (s.skillsUsed ?? 0) >= 1) return "이번 턴 기술을 썼습니다";
  return null;
}

/** 패 돌리기: 손패를 모두 뽑을 더미에 섞어 넣고 rules.redraw장 뽑는다. 그 턴의 기술 기회를 쓴다. */
export function redraw(c: GameContent, s: BattleState): ActionResult {
  const why = redrawReady(c, s);
  if (why) return { ok: false, reason: why };
  const returned = s.hand.length;
  for (const k of s.hand) k.unit = undefined;
  s.drawPile = shuffle(s.rng, [...s.drawPile, ...s.hand]);
  s.hand = [];
  s.redrawn = true;
  if (c.rules.ap) s.ap = (s.ap ?? 0) - c.rules.ap.redraw;
  else s.skillsUsed = (s.skillsUsed ?? 0) + 1;
  const count = drawCards(c, s, c.rules.redraw!);
  return { ok: true, events: [{ type: "redraw", returned, count }] };
}

/** 주문을 쓸 수 있는지 미리 확인 (UI 표시·봇용) */
export function canPlay(c: GameContent, s: BattleState, cardUid: number, targetUid?: string, o: PlayOpts = {}): string | null {
  const copy = JSON.parse(JSON.stringify(s)) as BattleState;
  const r = playCard(c, copy, cardUid, targetUid, o);
  return r.ok ? null : r.reason;
}

export function attack(c: GameContent, s: BattleState, unitUid: string, enemyUid: string): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const u = findUnit(s, unitUid);
  const e = findEnemy(s, enemyUid);
  if (!u || !e) return { ok: false, reason: "대상이 없습니다" };
  if (u.dazed) return { ok: false, reason: "마비 상태 — 이번 턴 공격 불가" };
  if (u.attacked && u.bonus <= 0) return { ok: false, reason: "이번 턴 이미 공격했습니다" };
  const events: BattleEvent[] = [];
  const usedBonus = u.attacked;
  const ev = resolveAttack(c, s, u, e, events);
  if (usedBonus) u.bonus--;
  else if (ev.extraAttack && u.extra < c.rules.maxExtraAttacks) u.extra++;
  else u.attacked = true;
  if (ev.killed) destroyEnemy(c, s, e, events);
  checkEnd(s, events);
  return { ok: true, events };
}

/** 퇴각: 이번 턴 공격 대신 유닛을 손패로 돌린다 (HP·강화 유지). */
export function retreat(c: GameContent, s: BattleState, unitUid: string): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const u = findUnit(s, unitUid);
  if (!u) return { ok: false, reason: "유닛이 없습니다" };
  if (u.attacked) return { ok: false, reason: "이미 공격한 유닛은 퇴각할 수 없습니다" };
  if (s.hand.length >= c.rules.handMax) return { ok: false, reason: "손패가 가득 찼습니다" };
  u.attacked = true;
  s.field = s.field.filter((x) => x !== u);
  s.hand.push({ uid: u.cardUid, id: u.cardId, die: u.dice[0], unit: u });
  return { ok: true, events: [{ type: "retreat", unit: u.uid }] };
}

/** 적의 산판 기믹 (자기 행동 뒤) */
function enemyGimmick(c: GameContent, s: BattleState, e: Enemy, events: BattleEvent[]) {
  const g = c.enemies[e.enemyId]?.gimmick;
  const R = c.rules;
  const ev = (what: Extract<BattleEvent, { type: "board" }>["what"], before: number[], after: number[]) =>
    events.push({ type: "board", who: e.uid, what, before, after });
  switch (g) {
    case "eatDivisor": {
      const i = firstIdx(s, (n) => e.baseDef % n === 0);
      if (i < 0) return;
      ev("eat", [s.board[i].n], []);
      removeAt(s, [i]);
      e.hp++;
      e.maxHp = Math.max(e.maxHp, e.hp);
      return;
    }
    case "seal": {
      if (s.board.filter((b) => b.seal === e.uid).length >= 2) return;
      const i = largestIdx(s, () => true);
      if (i < 0) return;
      s.board[i].seal = e.uid;
      ev("seal", [s.board[i].n], []);
      return;
    }
    case "eatOdd": {
      const i = firstIdx(s, (n) => n % 2 === 1);
      if (i < 0) return;
      ev("eat", [s.board[i].n], []);
      removeAt(s, [i]);
      const t = [...s.field].sort((a, b) => b.hp - a.hp)[0];
      if (t) t.status.poison = Math.min(R.poisonCap, t.status.poison + 1);
      return;
    }
    case "unpair": {
      const p = findPair(s);
      if (!p) return;
      ev("unpair", [s.board[p[0]].n], []);
      removeAt(s, [p[0]]);
      return;
    }
    case "shuffle":
      if (s.board.length < 2) return;
      s.board = shuffle(s.rng, s.board);
      ev("shuffle", [], []);
      return;
    case "succ": {
      const before = s.board.map((b) => b.n);
      for (const b of s.board) if (b.n < R.maxNum) b.n++;
      if (before.length) ev("succ", before, s.board.map((b) => b.n));
      return;
    }
    case "mersenne": {
      const i = largestIdx(s, (n) => n >= 2 && isPow2(n));
      if (i < 0) return;
      const v = s.board[i].n;
      s.board[i].n = v - 1;
      ev("dec", [v], [v - 1]);
      return;
    }
    case "carmichael": {
      const i = largestIdx(s, (n) => isPrime(n) && n * 3 <= R.maxNum);
      if (i < 0) return;
      const v = s.board[i].n;
      s.board[i].n = v * 3;
      ev("carmichael", [v], [v * 3]);
      return;
    }
    case "perfect": {
      for (let k = 0; k < 2; k++) {
        const i = firstIdx(s, (n) => e.baseDef % n === 0);
        if (i < 0) return;
        ev("eat", [s.board[i].n], []);
        removeAt(s, [i]);
        e.status.armor++;
      }
      return;
    }
    case "goldbach": {
      const i = largestIdx(s, (n) => n >= 4 && n % 2 === 0);
      if (i < 0) return;
      const v = s.board[i].n;
      const pq = goldbachSplit(v);
      if (!pq) return;
      removeAt(s, [i]);
      for (const x of pq) place(c, s, x, "enemy", events);
      ev("goldbach", [v], pq);
      return;
    }
    case "unpin": {
      let i = -1;
      s.board.forEach((b, k) => {
        if (b.pin) i = k;
      });
      if (i < 0) return;
      delete s.board[i].pin;
      ev("unpin", [s.board[i].n], []);
      return;
    }
    case "forget": {
      if (s.board.length < 6) return;
      const gone: number[] = [];
      for (let k = 0; k < 2; k++) {
        const i = s.board.findIndex((b) => !b.pin);
        if (i < 0) break;
        gone.push(s.board[i].n);
        s.board.splice(i, 1);
      }
      if (gone.length) ev("forget", gone, []);
      return;
    }
    default:
      return;
  }
}

/** 아군 <턴 종료 시> 효과 (진영 왼쪽부터) + 적금 정산 */
function playerTurnEnd(c: GameContent, s: BattleState, events: BattleEvent[]) {
  const hurt = (e: Enemy, n: number) => {
    if (!s.enemies.includes(e)) return;
    const { killed } = applyDamage(e, n);
    events.push({ type: "spellHit", target: e.uid, damage: n, killed });
    if (killed) destroyEnemy(c, s, e, events);
  };
  for (const u of [...s.field]) {
    for (const id of u.effects) {
      const ef = c.effects[id];
      if (ef?.at !== "turnEnd") continue;
      const a = ef.action;
      let fired = false;
      if (a.kind === "resPinDraw" && s.board.filter((b) => b.pin).length >= a.need) {
        s.bonusDraw = (s.bonusDraw ?? 0) + 1;
        fired = true;
      } else if (a.kind === "resSquareShot" && countClass(s, "square") >= a.need && s.enemies.length) {
        hurt(s.enemies[nextInt(s.rng, s.enemies.length)], a.n);
        fired = true;
      } else if (a.kind === "resEmptyNova" && s.board.length <= a.max && s.enemies.length) {
        if (a.single) hurt(s.enemies[nextInt(s.rng, s.enemies.length)], a.n);
        else for (const e of [...s.enemies]) hurt(e, a.n);
        fired = true;
      } else if (a.kind === "resPrimeArmor" && countClass(s, "prime") >= a.need) {
        const t = lowestAlly(s);
        if (t) {
          t.status.armor++;
          fired = true;
        }
      }
      if (fired) events.push({ type: "turnEndFx", unit: u.uid, effect: id });
    }
  }
  for (const p of s.pledges ?? []) {
    const kept = s.board.filter((b) => b.pledge === p.id).length >= p.need;
    if (kept) s.bonusDraw = (s.bonusDraw ?? 0) + 2;
    events.push({ type: "pledge", kept });
  }
  for (const b of s.board) delete b.pledge;
  s.pledges = [];
}

/** 턴 종료: 적 턴을 진행하고 다음 플레이어 턴을 시작한다. */
export function endTurn(c: GameContent, s: BattleState): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const events: BattleEvent[] = [];
  playerTurnEnd(c, s, events);
  if (checkEnd(s, events)) return { ok: true, events };
  // 손패 정리 (퇴각했던 유닛은 상태를 잃는다)
  for (const k of s.hand) k.unit = undefined;
  s.discard.push(...s.hand);
  s.hand = [];

  for (const e of [...s.enemies]) {
    if (e.status.poison > 0) {
      e.status.poison--;
      const { killed } = applyDamage(e, 1);
      events.push({ type: "poisonTick", target: e.uid, killed });
      if (killed) destroyEnemy(c, s, e, events);
    }
  }
  if (checkEnd(s, events)) return { ok: true, events };

  for (const e of [...s.enemies]) {
    if (!s.enemies.includes(e)) continue;
    if (rageDue(c, e)) enterRage(c, e, events);
    if (e.status.stunned) {
      e.status.stunned = false;
      if (e.skillCd) e.skillCd--;
      events.push({ type: "stunSkip", target: e.uid });
      continue;
    }
    useEnemySkill(c, s, e, events);
    if (checkEnd(s, events)) return { ok: true, events };
    const times = 1 + (e.raged ? c.enemies[e.enemyId].rage?.attacks ?? 0 : 0);
    for (let k = 0; k < times && s.enemies.includes(e); k++)
    for (let n = 0; n <= c.rules.maxExtraAttacks; n++) {
      const intent = enemyIntent(s, e);
      if (intent.kind !== "unit") {
        const r = roll(e.dice, s.rng);
        const dmg = e.dmg + (c.enemies[e.enemyId]?.gimmick === "fullRage" && boardFull(c, s) ? 1 : 0);
        s.commander.hp -= dmg;
        events.push({ type: "commanderHit", attacker: e.uid, damage: dmg, sum: r.sum, ...(intent.kind === "commander" && intent.charge ? { charge: true } : {}) });
        if (c.enemies[e.enemyId]?.gimmick === "splitDice") for (const f of r.faces) place(c, s, f, "enemy", events);
        else place(c, s, r.sum, "enemy", events);
        break;
      }
      const t = findUnit(s, intent.target)!;
      const ev = resolveAttack(c, s, e, t, events);
      if (ev.killed) destroyUnit(s, t, events);
      if (!ev.extraAttack || !s.enemies.includes(e)) break;
    }
    if (e.dmgUp) {
      e.dmg -= e.dmgUp;
      e.dmgUp = 0;
    }
    if (checkEnd(s, events)) return { ok: true, events };
    enemyGimmick(c, s, e, events);
    if (checkEnd(s, events)) return { ok: true, events };
  }

  // 소환 (보스 등)
  s.enemyTurns++;
  for (const e of [...s.enemies]) {
    const sm = c.enemies[e.enemyId].summon;
    if (sm && s.enemyTurns % sm.every === 0 && s.enemies.length < sm.max) {
      const ne = makeEnemy(c, sm.enemy, "e" + s.nextEnemyUid++, s.scale);
      s.enemies.push(ne);
      events.push({ type: "summon", enemy: ne.uid });
    }
  }
  fitBoard(c, s, events);
  for (const u of s.field) u.status.taunt = false;
  startPlayerTurn(c, s, events);
  return { ok: true, events };
}

/** 전투가 끝났을 때 지휘관 HP */
export function battleResult(s: BattleState) {
  return { phase: s.phase, commanderHp: s.commander.hp, turns: s.turn };
}
