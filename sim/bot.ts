/**
 * 휴리스틱 봇. core API만 사용한다.
 * 한 턴: 출격 → (주문 | 공격) 반복. 공격이 산판에 수를 쌓고, 그 수로 주문을 낸다.
 * 주문은 카드별 규칙 없이 "상태 평가값이 가장 많이 오르는 대상·지불"을 찾는 일반 규칙으로 쓴다.
 */
import { canPay, countClass, longestRun } from "../src/core/board";
import { attack, canAttack, damageReduction, enemyIntent, payOptions, playCard } from "../src/core/battle";
import { triggerProb } from "../src/core/effects";
import { hitProb, judge } from "../src/core/judge";
import type { BattleEvent, BattleState, Combatant, GameContent, SpellCardDef, Unit, UnitCardDef } from "../src/core/types";

export type EventSink = (ev: BattleEvent[], s: BattleState) => void;

const clone = (s: BattleState): BattleState => JSON.parse(JSON.stringify(s));

/** 전투가 끝날 때까지 남는 작업 */
const PERSISTENT = new Set(["shrinkDie", "growDie", "addDie", "multiplyDef", "divideDef", "grantEffect", "armorSqrt", "boardPlus"]);
const FUTURE_WEIGHT = 2;
const DRAW_VALUE = 0.25;
/** 손패 주문 하나를 낼 수 있게 되는 가치 */
const PAYABLE_VALUE = 0.3;

function unitDamage(c: GameContent, s: BattleState, u: Unit, e: Combatant, now: boolean): number {
  const ts = now ? u.status.transforms : [];
  if (now && u.status.key) return judge(u.status.key, e.def, ts) ? u.dmg : 0;
  let dmg = hitProb(u.dice, e.def, ts) * u.dmg;
  let extra = 0;
  for (const id of u.effects) {
    const ef = c.effects[id];
    if (!ef || ef.at) continue;
    const p = triggerProb(ef, u.dice, e.def, ts);
    const a = ef.action;
    if (a.kind === "bonusDamage") dmg += p * a.n;
    else if (a.kind === "extraAttack") extra = Math.max(extra, p);
    else if (a.kind === "stun") dmg += p * 0.8;
    else if (a.kind === "poison") dmg += p * Math.min(a.n, 2) * 0.7;
    else if (a.kind === "resOddDamage") dmg += p * Math.min(a.cap, countClass(s, "odd") + 1);
    else if (a.kind === "resRunDamage") dmg += p * Math.max(0, longestRun(s) - 1);
    else if (a.kind === "resPrimeStun" && countClass(s, "prime") >= a.need - 1) dmg += p * 0.8;
  }
  const red = damageReduction(c, s, e as Unit);
  return Math.max(0, dmg - red * hitProb(u.dice, e.def, ts)) * (1 + extra);
}

/** 손패 주문 중 지금 비용을 낼 수 있는 수 */
function payableSpells(c: GameContent, s: BattleState, except?: number): number {
  let n = 0;
  for (const k of s.hand) {
    const d = c.cards[k.id];
    if (d.type === "spell" && k.uid !== except && d.pay.kind !== "free" && canPay(s, d.pay)) n++;
  }
  return n;
}

/**
 * 상태 평가값 = 아군 공격 기대 피해 − 적 위협 + 산판 가치.
 * now=true: 이번 턴에 아직 할 수 있는 공격만. now=false: 다음 턴들의 잠재력.
 */
export function evaluate(c: GameContent, s: BattleState, now = true): number {
  let offense = 0;
  for (const u of s.field) {
    if (now && !canAttack(c, s, u)) continue;
    let best = 0;
    for (const e of s.enemies) best = Math.max(best, Math.min(unitDamage(c, s, u, e, now), e.hp + e.status.armor));
    offense += best * (now ? 1 + u.bonus : 1);
  }
  let threat = 0;
  for (const e of s.enemies) {
    if (e.hp <= 0) continue;
    const it = enemyIntent(s, e);
    if (it.kind === "commander") threat += e.dmg * 1.5;
    if (it.kind !== "unit") continue;
    const t = s.field.find((u) => u.uid === it.target)!;
    const dmg = Math.max(0, e.dmg - damageReduction(c, s, t) - t.status.armor);
    let loss = it.prob * dmg;
    if (t.hp <= dmg) loss += it.prob * (t.status.revive ? 0.3 : 2);
    threat += loss;
  }
  // 적 체력이 줄면 이득 (주문 피해 반영)
  const enemyHp = s.enemies.reduce((t, e) => t + e.hp + e.status.armor, 0);
  return offense - threat - enemyHp * 0.5 + (s.phase === "won" ? 50 : 0);
}

function deploy(c: GameContent, s: BattleState, sink: EventSink) {
  while (s.phase === "player" && s.field.length < c.rules.fieldSize) {
    const units = s.hand
      .filter((k) => c.cards[k.id].type === "unit")
      .sort((a, b) => (c.cards[b.id] as UnitCardDef).cost - (c.cards[a.id] as UnitCardDef).cost);
    if (!units.length) return;
    const r = playCard(c, s, units[0].uid);
    if (!r.ok) return;
    sink(r.events, s);
  }
}

/** 가장 좋은 주문 한 장 (없으면 null) */
function bestSpell(c: GameContent, s: BattleState) {
  const base = evaluate(c, s);
  const baseFuture = evaluate(c, s, false);
  const basePay = payableSpells(c, s);
  let best: { uid: number; target?: string; pay: number[]; score: number } | null = null;
  for (const k of s.hand) {
    const d = c.cards[k.id] as SpellCardDef;
    if (d.type !== "spell") continue;
    if (d.pay.kind !== "free" && !canPay(s, d.pay)) continue;
    const targets: (string | undefined)[] =
      d.target === "ally" ? s.field.map((u) => u.uid) : d.target === "enemy" ? s.enemies.map((e) => e.uid) : [undefined];
    for (const t of targets) {
      const tc = t ? [...s.field, ...s.enemies].find((x) => x.uid === t)! : null;
      for (const p of payOptions(c, s, d, tc, 6)) {
        const sc = clone(s);
        const r = playCard(c, sc, k.uid, t, { pay: p.idx });
        if (!r.ok) continue;
        const drew = r.events.filter((e) => e.type === "draw").reduce((n, e) => n + (e.type === "draw" ? e.count : 0), 0);
        const persistent = d.ops.some((o) => PERSISTENT.has(o.op));
        // 산판 비용: 쓴 수만큼 다른 주문의 기회를 잃음
        const payDelta = payableSpells(c, sc) - (basePay - (d.pay.kind !== "free" ? 1 : 0));
        const score =
          evaluate(c, sc) - base +
          (persistent ? FUTURE_WEIGHT * (evaluate(c, sc, false) - baseFuture) : 0) +
          drew * DRAW_VALUE +
          payDelta * PAYABLE_VALUE;
        if (score > 0.05 && (!best || score > best.score)) best = { uid: k.uid, target: t, pay: p.idx, score };
      }
    }
  }
  return best;
}

function bestAttack(c: GameContent, s: BattleState): [Unit, string] | null {
  let best: [Unit, string] | null = null;
  let bs = 0.05;
  for (const u of s.field) {
    if (!canAttack(c, s, u)) continue;
    for (const e of s.enemies) {
      const d = unitDamage(c, s, u, e, true);
      const sc = d * (1 + (e.hp + e.status.armor <= u.dmg ? 1.5 : 0)) + 0.02; // 빗나가도 산판에 수가 쌓인다
      if (sc > bs) {
        bs = sc;
        best = [u, e.uid];
      }
    }
  }
  return best;
}

/** 플레이어 한 턴 (턴 종료 전까지) */
export function botTurn(c: GameContent, s: BattleState, sink: EventSink = () => {}) {
  deploy(c, s, sink);
  for (let guard = 0; guard < 40 && s.phase === "player" && s.enemies.length; guard++) {
    const sp = bestSpell(c, s);
    if (sp) {
      const r = playCard(c, s, sp.uid, sp.target, { pay: sp.pay });
      if (r.ok) {
        sink(r.events, s);
        deploy(c, s, sink);
        continue;
      }
    }
    const at = bestAttack(c, s);
    if (!at) break;
    const r = attack(c, s, at[0].uid, at[1]);
    if (!r.ok) break;
    sink(r.events, s);
  }
}
