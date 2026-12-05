/**
 * 휴리스틱 봇. core API만 사용한다.
 * 한 턴: 출격 → 주문 → 출격 → 공격. 주문은 카드별 규칙 없이
 * "상태 평가값이 가장 많이 오르는 대상"을 찾는 일반 규칙으로 쓴다 (새 카드도 자동으로 다룸).
 */
import { attack, canAttack, enemyIntent, playCard } from "../src/core/battle";
import { conditionProb, triggerProb } from "../src/core/effects";
import { hitProb } from "../src/core/judge";
import type { BattleEvent, BattleState, GameContent, Unit } from "../src/core/types";

export type EventSink = (ev: BattleEvent[], s: BattleState) => void;

const clone = (s: BattleState): BattleState => JSON.parse(JSON.stringify(s));

/** 전투가 끝날 때까지 남는 작업 (이번 턴만이 아니라 이후 턴에도 가치가 있음) */
const PERSISTENT = new Set(["shrinkDie", "growDie", "addDie", "multiplyDef", "reduceDef", "grantEffect"]);
const FUTURE_WEIGHT = 2; // 지속 효과가 남은 전투에서 더 쓰일 턴 수 추정
const DRAW_VALUE = 0.25;

/**
 * 상태 평가값 = 아군 공격 기대 피해 − 적 위협.
 * now=true: 남은 EP로 이번 턴에 실제로 할 수 있는 공격만 센다 (EP 비용이 자연히 반영됨).
 * now=false: EP·공격 여부를 무시한 "다음 턴들"의 잠재력.
 */
export function evaluate(c: GameContent, s: BattleState, now = true): number {
  const per: number[] = [];
  for (const u of s.field) {
    if (now && (u.attacked || u.dazed)) continue;
    let best = 0;
    for (const e of s.enemies) {
      const ts = now ? u.status.transforms : [];
      // 효과까지 반영한 기대 피해: 피해 증가는 발동률만큼, 추가 공격은 그만큼 한 번 더
      let dmg = hitProb(u.dice, e.def, ts) * u.dmg;
      let extra = 0;
      for (const id of u.effects) {
        const ef = c.effects[id];
        if (!ef) continue;
        const p = triggerProb(ef, u.dice, e.def, ts);
        if (ef.action.kind === "bonusDamage") dmg += p * ef.action.n;
        else if (ef.action.kind === "extraAttack") extra = Math.max(extra, p);
        else if (ef.action.kind === "stun") dmg += p * e.dmg * 0.8;
        else if (ef.action.kind === "poison") dmg += p * Math.min(ef.action.n, 2) * 0.7;
        else if (ef.action.kind === "gainEp") dmg += p * 0.3;
      }
      best = Math.max(best, Math.min(dmg * (1 + extra), e.hp));
    }
    per.push(best);
  }
  per.sort((a, b) => b - a);
  const n = now ? Math.min(per.length, Math.floor(s.ep / c.rules.attackCost)) : per.length;
  let offense = 0;
  for (let i = 0; i < n; i++) offense += per[i];
  let threat = 0;
  for (const e of s.enemies) {
    const it = enemyIntent(s, e);
    if (it.kind === "commander") threat += e.dmg * 1.5; // 지휘관 피해는 런 전체에 남는다
    if (it.kind !== "unit") continue;
    const t = s.field.find((u) => u.uid === it.target)!;
    let p = it.prob;
    if (now && t.status.shield) p *= 1 - conditionProb("square", e.dice);
    let loss = p * e.dmg;
    if (t.hp <= e.dmg) loss += p * (now && t.status.revive ? 0.3 : 2); // 파괴 위험
    threat += loss;
  }
  return offense - threat;
}

function deploy(c: GameContent, s: BattleState, sink: EventSink) {
  while (s.phase === "player" && s.field.length < c.rules.fieldSize) {
    const units = s.hand
      .filter((k) => c.cards[k.id].type === "unit" && c.cards[k.id].cost <= s.ep)
      .sort((a, b) => c.cards[b.id].cost - c.cards[a.id].cost);
    if (!units.length) return;
    // 공격할 EP 1은 남긴다. 진영이 비었으면 무조건 낸다.
    const k = units.find((x) => s.ep - c.cards[x.id].cost >= c.rules.attackCost) ?? (s.field.length === 0 ? units[0] : undefined);
    if (!k) return;
    const r = playCard(c, s, k.uid);
    if (!r.ok) return;
    sink(r.events, s);
  }
}

function castSpells(c: GameContent, s: BattleState, sink: EventSink) {
  for (let guard = 0; guard < 10 && s.phase === "player"; guard++) {
    const base = evaluate(c, s);
    const baseFuture = evaluate(c, s, false);
    let best: { uid: number; target?: string; score: number } | null = null;
    for (const k of s.hand) {
      const d = c.cards[k.id];
      if (d.type !== "spell" || d.cost > s.ep) continue;
      const targets: (string | undefined)[] =
        d.target === "ally" ? s.field.map((u) => u.uid) : d.target === "enemy" ? s.enemies.map((e) => e.uid) : [undefined];
      for (const t of targets) {
        const sc = clone(s);
        const r = playCard(c, sc, k.uid, t);
        if (!r.ok) continue;
        const drew = r.events.some((e) => e.type === "draw" && e.count > 0);
        const persistent = d.ops.some((o) => PERSISTENT.has(o.op));
        const score =
          evaluate(c, sc) - base + (persistent ? FUTURE_WEIGHT * (evaluate(c, sc, false) - baseFuture) : 0) + (drew ? DRAW_VALUE : 0);
        if (score > 0.05 && (!best || score > best.score)) best = { uid: k.uid, target: t, score };
      }
    }
    if (!best) return;
    const r = playCard(c, s, best.uid, best.target);
    if (!r.ok) return;
    sink(r.events, s);
  }
}

function attackPhase(c: GameContent, s: BattleState, sink: EventSink) {
  for (let guard = 0; guard < 30 && s.phase === "player" && s.enemies.length; guard++) {
    let best: [Unit, string] | null = null;
    let bs = 0.07;
    for (const u of s.field) {
      if (!canAttack(c, s, u)) continue;
      for (const e of s.enemies) {
        const p = hitProb(u.dice, e.def, u.status.transforms);
        const sc = p * (1 + (e.hp <= u.dmg ? 1.5 : 0));
        if (sc > bs) {
          bs = sc;
          best = [u, e.uid];
        }
      }
    }
    if (!best) return;
    const r = attack(c, s, best[0].uid, best[1]);
    if (!r.ok) return;
    sink(r.events, s);
  }
}

/** 플레이어 한 턴 (턴 종료 전까지) */
export function botTurn(c: GameContent, s: BattleState, sink: EventSink = () => {}) {
  deploy(c, s, sink);
  castSpells(c, s, sink);
  deploy(c, s, sink);
  attackPhase(c, s, sink);
}
