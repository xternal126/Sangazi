/**
 * 전투 진행. DOM 의존 없음. 상태는 JSON 직렬화 가능하고 난수는 상태 안의 시드로 재현된다.
 * 모든 행동 함수는 상태를 직접 바꾸고 이벤트 목록을 돌려준다.
 */
import { roll } from "./dice";
import { effectTriggers } from "./effects";
import { hitProb, judge } from "./judge";
import { isSquare } from "./numtheory";
import { createRng, shuffle } from "./rng";
import { applyOp, OP_SIDE } from "./spells";
import type {
  ActionResult,
  BattleEvent,
  BattleState,
  CardInstance,
  Combatant,
  Enemy,
  EnemyScale,
  GameContent,
  Status,
  Unit,
  UnitCardDef,
} from "./types";

const freshStatus = (): Status => ({
  poison: 0,
  stunned: false,
  shield: false,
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
  status.shield = !!t.shield;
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
    dazed: false,
  };
}

export function createBattle(c: GameContent, setup: BattleSetup): { state: BattleState; events: BattleEvent[] } {
  const rng = createRng(setup.seed);
  const s: BattleState = {
    rng,
    turn: 0,
    ep: 0,
    epMax: 0,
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
  return { state: s, events };
}

/* ---------------- 조회 ---------------- */

export function findUnit(s: BattleState, uid: string): Unit | undefined {
  return s.field.find((u) => u.uid === uid);
}
export function findEnemy(s: BattleState, uid: string): Enemy | undefined {
  return s.enemies.find((e) => e.uid === uid);
}

export function canAttack(c: GameContent, s: BattleState, u: Unit): boolean {
  return s.phase === "player" && !u.attacked && !u.dazed && s.ep >= c.rules.attackCost;
}

export type Intent =
  | { kind: "unit"; target: string; prob: number }
  | { kind: "commander"; damage: number }
  | { kind: "stunned" };

/**
 * 적의 의도: 가장 맞히기 쉬운 유닛 (동률이면 HP 낮은 쪽, 그다음 왼쪽).
 * 도발 유닛이 있으면 그 중에서만. 맞힐 유닛이 없거나 진영이 비면 지휘관 직격.
 */
export function enemyIntent(s: BattleState, e: Enemy): Intent {
  if (e.status.stunned) return { kind: "stunned" };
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

function destroyEnemy(s: BattleState, e: Enemy, events: BattleEvent[]) {
  s.enemies = s.enemies.filter((x) => x !== e);
  events.push({ type: "destroyed", target: e.uid });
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

/** 피해를 주고 치명상 버티기를 처리. 쓰러졌으면 true */
function applyDamage(t: Combatant, dmg: number): { killed: boolean; revived: boolean } {
  t.hp -= dmg;
  if (t.hp > 0) return { killed: false, revived: false };
  if (t.status.revive) {
    t.status.revive = false;
    t.hp = 1;
    return { killed: false, revived: true };
  }
  t.hp = 0;
  return { killed: true, revived: false };
}

/** 공격 한 번을 굴리고 판정·효과를 적용한다. 파괴 처리는 호출 측에서. */
export function resolveAttack(
  c: GameContent,
  s: BattleState,
  a: Unit | Enemy,
  t: Unit | Enemy,
): Extract<BattleEvent, { type: "attack" }> {
  const r = roll(a.dice, s.rng);
  let hit = judge(r.sum, t.def, a.status.transforms);
  let shielded = false;
  if (hit && t.status.shield && isSquare(r.sum)) {
    hit = false;
    shielded = true;
    t.status.shield = false;
  }
  let damage = a.dmg;
  let extraAttack = false;
  let epGained = 0;
  let stun = false;
  let poison = 0;
  const triggered: string[] = [];
  for (const id of a.effects) {
    const e = c.effects[id];
    if (!e || !effectTriggers(e, r.sum, r.max, hit)) continue;
    triggered.push(id);
    const act = e.action;
    switch (act.kind) {
      case "extraAttack":
        extraAttack = true;
        break;
      case "gainEp":
        if (a.side === "player") epGained += act.n;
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
    }
  }
  s.ep += epGained;
  let killed = false;
  let revived = false;
  if (hit) {
    if (stun) t.status.stunned = true;
    if (poison) t.status.poison = Math.min(c.rules.poisonCap, t.status.poison + poison);
    ({ killed, revived } = applyDamage(t, damage));
  }
  return {
    type: "attack",
    attacker: a.uid,
    target: t.uid,
    faces: r.faces,
    sum: r.sum,
    hit,
    shielded,
    damage: hit ? damage : 0,
    triggered,
    extraAttack,
    epGained,
    killed,
    revived,
  };
}

/* ---------------- 턴 진행 ---------------- */

export function startPlayerTurn(c: GameContent, s: BattleState, events: BattleEvent[]) {
  s.turn++;
  s.epMax = Math.min(c.rules.epCap, c.rules.epStart + s.turn - 1);
  s.ep = s.epMax;
  for (const u of [...s.field]) {
    if (u.status.poison > 0) {
      u.status.poison--;
      const { killed } = applyDamage(u, 1);
      events.push({ type: "poisonTick", target: u.uid, killed });
      if (killed) destroyUnit(s, u, events);
    }
  }
  for (const u of s.field) {
    u.extra = 0;
    u.status.transforms = [];
    u.dazed = u.status.stunned;
    u.status.stunned = false;
    u.attacked = false;
  }
  events.push({ type: "turnStart", turn: s.turn, ep: s.ep });
  events.push({ type: "draw", count: drawCards(c, s, c.rules.drawPerTurn) });
}

/** 손패의 카드를 낸다. 유닛은 출격, 주문은 대상(targetUid)에 적용. */
export function playCard(c: GameContent, s: BattleState, cardUid: number, targetUid?: string): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const card = s.hand.find((k) => k.uid === cardUid);
  if (!card) return { ok: false, reason: "손패에 없는 카드" };
  const d = c.cards[card.id];
  if (s.ep < d.cost) return { ok: false, reason: `EP 부족 (필요 ${d.cost})` };
  const events: BattleEvent[] = [];

  if (d.type === "unit") {
    if (s.field.length >= c.rules.fieldSize) return { ok: false, reason: `진영이 가득 찼습니다 (최대 ${c.rules.fieldSize})` };
    const u = card.unit ?? makeUnit(c, card);
    card.unit = undefined;
    s.ep -= d.cost;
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

  // 효과가 하나도 없으면 소모하지 않는다 (손해 카드 금지)
  let anyEffect = false;
  let reason = "효과가 없습니다";
  for (const op of d.ops) {
    if (op.op === "draw") {
      if (s.drawPile.length + s.discard.length > 0 && s.hand.length - 1 < c.rules.handMax) anyEffect = true;
      else reason = "뽑을 카드가 없습니다";
      continue;
    }
    if (OP_SIDE[op.op] !== d.target) continue;
    const why = applyOp(c, op, target, true);
    if (why === null) anyEffect = true;
    else reason = why;
  }
  if (!anyEffect) return { ok: false, reason };

  s.ep -= d.cost;
  s.hand = s.hand.filter((k) => k !== card);
  (d.exhaust ? s.exhaust : s.discard).push(card);
  events.push({ type: "spell", cardId: card.id, target: target?.uid });
  for (const op of d.ops) {
    if (op.op === "draw") events.push({ type: "draw", count: drawCards(c, s, op.n) });
    else if (OP_SIDE[op.op] === d.target) applyOp(c, op, target, false);
  }
  return { ok: true, events };
}

/** 주문을 쓸 수 있는지 미리 확인 (UI 표시·봇용) */
export function canPlay(c: GameContent, s: BattleState, cardUid: number, targetUid?: string): string | null {
  const snapshot = JSON.stringify(s);
  const copy = JSON.parse(snapshot) as BattleState;
  const r = playCard(c, copy, cardUid, targetUid);
  return r.ok ? null : r.reason;
}

export function attack(c: GameContent, s: BattleState, unitUid: string, enemyUid: string): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const u = findUnit(s, unitUid);
  const e = findEnemy(s, enemyUid);
  if (!u || !e) return { ok: false, reason: "대상이 없습니다" };
  if (u.dazed) return { ok: false, reason: "마비 상태 — 이번 턴 공격 불가" };
  if (u.attacked) return { ok: false, reason: "이번 턴 이미 공격했습니다" };
  if (s.ep < c.rules.attackCost) return { ok: false, reason: "EP 부족" };
  s.ep -= c.rules.attackCost;
  const ev = resolveAttack(c, s, u, e);
  const events: BattleEvent[] = [ev];
  if (ev.extraAttack && u.extra < c.rules.maxExtraAttacks) u.extra++;
  else u.attacked = true;
  if (ev.killed) destroyEnemy(s, e, events);
  checkEnd(s, events);
  return { ok: true, events };
}

/** 퇴각: 유닛을 손패로 돌린다 (HP·강화 유지). */
export function retreat(c: GameContent, s: BattleState, unitUid: string): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const u = findUnit(s, unitUid);
  if (!u) return { ok: false, reason: "유닛이 없습니다" };
  if (s.ep < c.rules.retreatCost) return { ok: false, reason: "EP 부족" };
  if (s.hand.length >= c.rules.handMax) return { ok: false, reason: "손패가 가득 찼습니다" };
  s.ep -= c.rules.retreatCost;
  s.field = s.field.filter((x) => x !== u);
  s.hand.push({ uid: u.cardUid, id: u.cardId, die: u.dice[0], unit: u });
  return { ok: true, events: [{ type: "retreat", unit: u.uid }] };
}

/** 턴 종료: 적 턴을 진행하고 다음 플레이어 턴을 시작한다. */
export function endTurn(c: GameContent, s: BattleState): ActionResult {
  if (s.phase !== "player") return { ok: false, reason: "전투가 끝났습니다" };
  const events: BattleEvent[] = [];
  // 손패 정리 (퇴각했던 유닛은 상태를 잃는다)
  for (const k of s.hand) k.unit = undefined;
  s.discard.push(...s.hand);
  s.hand = [];

  for (const e of [...s.enemies]) {
    if (e.status.poison > 0) {
      e.status.poison--;
      const { killed } = applyDamage(e, 1);
      events.push({ type: "poisonTick", target: e.uid, killed });
      if (killed) destroyEnemy(s, e, events);
    }
  }
  if (checkEnd(s, events)) return { ok: true, events };

  for (const e of [...s.enemies]) {
    if (!s.enemies.includes(e)) continue;
    if (e.status.stunned) {
      e.status.stunned = false;
      events.push({ type: "stunSkip", target: e.uid });
      continue;
    }
    for (let n = 0; n <= c.rules.maxExtraAttacks; n++) {
      const intent = enemyIntent(s, e);
      if (intent.kind !== "unit") {
        s.commander.hp -= e.dmg;
        events.push({ type: "commanderHit", attacker: e.uid, damage: e.dmg });
        break;
      }
      const t = findUnit(s, intent.target)!;
      const ev = resolveAttack(c, s, e, t);
      events.push(ev);
      if (ev.killed) destroyUnit(s, t, events);
      if (!ev.extraAttack || !s.enemies.includes(e)) break;
    }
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
  for (const u of s.field) u.status.taunt = false;
  startPlayerTurn(c, s, events);
  return { ok: true, events };
}

/** 전투가 끝났을 때 지휘관 HP */
export function battleResult(s: BattleState) {
  return { phase: s.phase, commanderHp: s.commander.hp, turns: s.turn };
}
