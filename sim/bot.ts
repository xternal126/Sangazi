/**
 * 휴리스틱 봇. core API만 사용한다.
 * 한 턴: 출격 → (주문 | 공격) 반복. 공격이 산판에 수를 쌓고, 그 수로 주문을 낸다.
 * 주문은 카드별 규칙 없이 "상태 평가값이 가장 많이 오르는 대상·지불"을 찾는 일반 규칙으로 쓴다.
 */
import { boardSize, canPay, countClass, longestRun } from "../src/core/board";
import {
  attack, canAttack, endTurn, damageReduction, enemyIntent, enemySkillPay, payOptions, playCard, redraw, redrawReady, skillApCost, skillCastable, skillReady, skillTarget, unitSkill, useSkill,
} from "../src/core/battle";
import { distribution } from "../src/core/dice";
import { triggerProb } from "../src/core/effects";
import { hitProb, judge } from "../src/core/judge";
import type { BattleEvent, BattleState, BoardNum, Combatant, Enemy, GameContent, SpellCardDef, Unit, UnitCardDef } from "../src/core/types";

export type EventSink = (ev: BattleEvent[], s: BattleState) => void;

const clone = (s: BattleState): BattleState => JSON.parse(JSON.stringify(s));

/** 전투가 끝날 때까지 남는 작업 */
const PERSISTENT = new Set(["shrinkDie", "growDie", "addDie", "multiplyDef", "divideDef", "grantEffect", "armorSqrt", "boardPlus", "armor", "poison"]);
const FUTURE_WEIGHT = 2;
const DRAW_VALUE = 0.25;
/** 손패 주문 하나를 낼 수 있게 되는 가치 */
const PAYABLE_VALUE = 0.3;
/** 패 돌리기가 있을 때 기술을 쓰려면 넘어야 할 점수 (패 돌리기의 대략적 가치) */
const REDRAW_SKILL_MIN = +(process.env.REDRAW_SKILL_MIN ?? 0.5);
/** AP 1의 가치 (기술을 쓰려면 비용 × 이 값보다 점수가 높아야) */
const AP_VALUE = +(process.env.AP_VALUE ?? 0.5);

/** 주사윗값 +plus일 때 명중 확률 */
function hitProbPlus(dice: string[], def: number, ts: Unit["status"]["transforms"], plus: number): number {
  if (!plus) return hitProb(dice, def, ts);
  const { weights, total } = distribution(dice);
  let p = 0;
  for (const [v, w] of weights) if (judge(Math.max(1, v + plus), def, ts)) p += w;
  return p / total;
}

function unitDamage(c: GameContent, s: BattleState, u: Unit, e: Combatant, now: boolean): number {
  const ts = now ? u.status.transforms : [];
  const base = u.dmg + (now ? (u.dmgUp ?? 0) : 0);
  if (now && u.status.key) {
    const kb = u.effects.reduce((t, id) => { const ka = c.effects[id]?.action; return t + (ka?.kind === "keyDamage" ? ka.n : 0); }, 0);
    return judge(u.status.key, e.def, ts) ? base + kb : 0;
  }
  let dmg = hitProbPlus(u.dice, e.def, ts, now ? (u.status.rollPlus ?? 0) : 0) * base;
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
    else if (a.kind === "resClassDamage" && countClass(s, a.cls) >= a.need) dmg += p * a.n;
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

/** 적 기술이 다음 적 턴에 발동할 수 있으면 그 위협 (산판의 수를 먼저 써서 막을 가치) */
function enemySkillThreat(c: GameContent, s: BattleState, e: Enemy): number {
  const sk = c.enemies[e.enemyId]?.skill;
  if (!sk || !enemySkillPay(c, s, e)) return 0;
  let t = 0;
  for (const a of sk.acts) {
    if (a.act === "hitCommander") t += a.n * 1.5 + (s.commander.hp <= a.n ? 20 : 0);
    else if (a.act === "hitUnits") t += a.n * s.field.length * 0.6;
    else if (a.act === "dmgUp") t += a.n * 0.7;
    else if (a.act === "allArmor") t += a.n * s.enemies.length * 0.5;
    else t += a.n * 0.5;
  }
  return t;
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
    threat += enemySkillThreat(c, s, e);
    if (it.kind !== "unit") continue;
    const t = s.field.find((u) => u.uid === it.target)!;
    const dmg = Math.max(0, e.dmg - damageReduction(c, s, t) - t.status.armor);
    let loss = it.prob * dmg;
    if (t.hp <= dmg) loss += it.prob * (t.status.revive ? 0.3 : 2);
    threat += loss;
  }
  // 적 체력이 줄면 이득 (주문 피해 반영)
  const enemyHp = s.enemies.reduce((t, e) => t + e.hp + e.status.armor, 0);
  return offense - threat - enemyHp * 0.5 + turnEndValue(c, s) + (s.phase === "won" ? 50 : 0);
}

/** 지금 턴을 끝내면 받을 <턴 종료 시> 공명·적금 가치 */
function turnEndValue(c: GameContent, s: BattleState): number {
  let v = 0;
  for (const u of s.field)
    for (const id of u.effects) {
      const ef = c.effects[id];
      if (ef?.at !== "turnEnd") continue;
      const a = ef.action;
      if (a.kind === "resPinDraw" && s.board.filter((b) => b.pin).length >= a.need) v += DRAW_VALUE * 2;
      else if (a.kind === "resSquareShot" && countClass(s, "square") >= a.need) v += a.n * 0.6;
      else if (a.kind === "resEmptyNova" && s.board.length <= a.max) v += a.n * 0.6 * s.enemies.length;
      else if (a.kind === "resPrimeArmor" && countClass(s, "prime") >= a.need) v += 0.6;
    }
  for (const p of s.pledges ?? []) if (s.board.filter((b) => b.pledge === p.id).length >= p.need) v += DRAW_VALUE * 4;
  return v;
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

type Choice = { kind: "spell"; uid: number; target?: string; pay: number[]; score: number } | { kind: "skill"; unit: string; target?: string; pay: number[]; score: number };

/** 가장 좋은 주문 한 장 또는 기술 (없으면 null) */
function bestSpell(c: GameContent, s: BattleState, skillMin = 0): Choice | null {
  return spellChoices(c, s, skillMin)[0] ?? null;
}

/** 쓸 만한 주문·기술 후보 전부 (점수 높은 순) */
function spellChoices(c: GameContent, s: BattleState, skillMin = 0, minScore = 0.05): Choice[] {
  const base = evaluate(c, s);
  const baseFuture = evaluate(c, s, false);
  const basePay = payableSpells(c, s);
  const out: Choice[] = [];
  const scoreOf = (sc: BattleState, events: BattleEvent[], persistent: boolean, payDelta: number) => {
    const drew = events.reduce((n, e) => n + (e.type === "draw" ? e.count : 0), 0) + ((sc.bonusDraw ?? 0) - (s.bonusDraw ?? 0));
    return (
      evaluate(c, sc) - base +
      (persistent ? FUTURE_WEIGHT * (evaluate(c, sc, false) - baseFuture) : 0) +
      drew * DRAW_VALUE +
      events.reduce((n, e) => n + (e.type === "ap" ? e.n : 0), 0) * AP_VALUE +
      payDelta * PAYABLE_VALUE
    );
  };
  for (const u of s.field) {
    const sk = unitSkill(c, u);
    if (!sk || skillReady(c, s, u)) continue;
    const targets = sk.target === "enemy" ? s.enemies.map((e) => e.uid) : [undefined];
    const d = skillCastable(sk);
    const persistent = d.ops.some((o) => PERSISTENT.has(o.op));
    for (const t of targets) {
      const tc = skillTarget(c, s, u, t);
      if (typeof tc === "string") continue;
      for (const p of payOptions(c, s, d, tc, 6)) {
        const sc = clone(s);
        const r = useSkill(c, sc, u.uid, t, { pay: p.idx });
        if (!r.ok) continue;
        const score = scoreOf(sc, r.events, persistent, payableSpells(c, sc) - basePay);
        if (score > minScore + skillMin) out.push({ kind: "skill", unit: u.uid, target: t, pay: p.idx, score });
      }
    }
  }
  for (const k of s.hand) {
    const d = c.cards[k.id] as SpellCardDef;
    if (d.type !== "spell") continue;
    if (d.pay.kind !== "free" && !canPay(s, d.pay)) continue;
    const targets: (string | undefined)[] =
      d.target === "ally" ? s.field.map((u) => u.uid) : d.target === "enemy" ? s.enemies.map((e) => e.uid) : [undefined];
    for (const t of targets) {
      const tc = t ? [...s.field, ...s.enemies].find((x) => x.uid === t)! : null;
      for (const p of d.pay.kind === "upTo" ? erasePicks(c, s, d.pay.count) : payOptions(c, s, d, tc, 6)) {
        const sc = clone(s);
        const r = playCard(c, sc, k.uid, t, { pay: p.idx });
        if (!r.ok) continue;
        const persistent = d.ops.some((o) => PERSISTENT.has(o.op));
        // 산판 비용: 쓴 수만큼 다른 주문의 기회를 잃음
        const payDelta = payableSpells(c, sc) - (basePay - (d.pay.kind !== "free" ? 1 : 0));
        const score = scoreOf(sc, r.events, persistent, payDelta);
        if (score > minScore) out.push({ kind: "spell", uid: k.uid, target: t, pay: p.idx, score });
      }
    }
  }
  return out.sort((a, b) => b.score - a.score);
}

function bestAttack(c: GameContent, s: BattleState): [Unit, string] | null {
  let best: [Unit, string] | null = null;
  let bs = 0.05;
  for (const u of s.field) {
    if (!canAttack(c, s, u)) continue;
    for (const e of s.enemies) {
      const d = unitDamage(c, s, u, e, true);
      const it = enemyIntent(s, e);
      // 돌격 예고: 명중하면 지휘관 피해를 막는다 (명중 확률 ≈ 기대 피해 / 피해량)
      const stop = it.kind === "commander" && it.charge ? (d / Math.max(1, u.dmg)) * e.dmg * 1.5 : 0;
      const sc = d * (1 + (e.hp + e.status.armor <= u.dmg ? 1.5 : 0)) + stop + 0.02; // 빗나가도 산판에 수가 쌓인다
      if (sc > bs) {
        bs = sc;
        best = [u, e.uid];
      }
    }
  }
  return best;
}

/* ---------------- 지표 (산판의 긴장) ---------------- */

export interface Metrics {
  turns: number;
  /** 패 돌리기 횟수 */
  redraws?: number;
  /** 플레이어 턴 끝 산판 점유율 합 */
  occ: number;
  pushOut: number;
  /** 주문: 손패에 있던 턴 / 그중 비용을 낼 수 있던 턴 / 쓴 횟수 */
  spells: Record<string, { hand: number; pay: number; used: number }>;
  /** 기술: 진영에 있던 턴 / 그중 비용을 낼 수 있던 턴 / 쓴 턴 */
  skills: Record<string, { field: number; pay: number; used: number }>;
  /** 유닛(원본 id)별 실측: 진영 턴·공격·명중·준 피해·받은 피해·쓰러짐·기술·효과 발동 */
  units: Record<string, UnitStat>;
  uidCard: Record<string, string>;
  /** 유닛이 진영에 있던 턴의 산판 표본 (턴 시작·끝): 비용 가능률을 어떤 비용으로든 다시 재려고 */
  boards: Record<string, BoardSample[]>;
}
export interface BoardSample {
  start: BoardNum[];
  end: BoardNum[];
  defs: number[];
}
export interface UnitStat {
  turns: number;
  attacks: number;
  hits: number;
  dealt: number;
  taken: number;
  targeted: number;
  deaths: number;
  skills: number;
  trig: Record<string, number>;
}
export const newMetrics = (): Metrics => ({ turns: 0, occ: 0, pushOut: 0, spells: {}, skills: {}, units: {}, uidCard: {}, boards: {} });
const baseId = (id: string) => id.replace(/\++$/, "");
const ustat = (m: Metrics, id: string): UnitStat =>
  (m.units[id] ??= { turns: 0, attacks: 0, hits: 0, dealt: 0, taken: 0, targeted: 0, deaths: 0, skills: 0, trig: {} });

export function countEvents(m: Metrics | undefined, events: BattleEvent[], s?: BattleState) {
  if (!m) return;
  if (s) for (const u of s.field) m.uidCard[u.uid] = baseId(u.cardId);
  const card = (uid: string) => (uid.startsWith("u") ? m.uidCard[uid] : undefined);
  const fx = (uid: string, eff: string) => {
    const id = card(uid);
    if (id) ustat(m, id).trig[eff] = (ustat(m, id).trig[eff] ?? 0) + 1;
  };
  for (const e of events) {
    if (e.type === "pushOut") m.pushOut++;
    else if (e.type === "attack") {
      const a = card(e.attacker), t = card(e.target);
      if (a) {
        const st = ustat(m, a);
        st.attacks++;
        if (e.hit) st.hits++;
        st.dealt += e.damage;
        for (const x of e.triggered) fx(e.attacker, x);
      }
      if (t) {
        const st = ustat(m, t);
        st.targeted++;
        st.taken += e.damage;
      }
    } else if (e.type === "turnEndFx") fx(e.unit, e.effect);
    else if (e.type === "board" && e.who.startsWith("u")) fx(e.who, "board:" + e.what);
    else if (e.type === "skill") {
      const id = card(e.unit);
      if (id) ustat(m, id).skills++;
    } else if (e.type === "destroyed") {
      const id = card(e.target);
      if (id) ustat(m, id).deaths++;
    }
  }
}

/* ---------------- 내다보기 ----------------
 * 탐욕 봇은 행동 하나를 해 본 직후 점수로 고른다. 내다보기는 후보 행동마다 복사본에서
 * (그 행동 → 남은 턴은 탐욕 봇 → 적 턴 실제 진행 → 다음 턴 시작)까지 시드를 바꿔 여러 번 굴려
 * 평균 국면 가치가 가장 높은 것을 고른다. 손으로 짠 위협 추정 대신 실제 적 행동으로 판단. */
export interface Lookahead {
  /** 주문·기술 후보 수 (점수 상위) */
  cands: number;
  /** 후보마다 굴리는 횟수 */
  seeds: number;
}
/** LOOK=3x3 처럼 켠다 (기본 꺼짐) */
export const LOOKAHEAD: Lookahead | null = (() => {
  const m = /^(\d+)x(\d+)$/.exec(process.env.LOOK ?? "");
  return m ? { cands: +m[1], seeds: +m[2] } : null;
})();

/** 내다보기 후보에 넣을 탐욕 점수 하한 (LOOK_MIN, 기본 -1: 조금 손해로 보이는 것도 굴려 봄) */
const LOOK_MIN = +(process.env.LOOK_MIN ?? -1);

type Step = Choice | { kind: "attack"; unit: string; enemy: string } | { kind: "stop" };

function greedyStep(c: GameContent, s: BattleState, skillMin: number): Step | null {
  const sp = bestSpell(c, s, skillMin);
  if (sp) return sp;
  const at = bestAttack(c, s);
  return at ? { kind: "attack", unit: at[0].uid, enemy: at[1] } : null;
}

function doStep(c: GameContent, s: BattleState, st: Step) {
  if (st.kind === "spell") return playCard(c, s, st.uid, st.target, { pay: st.pay });
  if (st.kind === "skill") return useSkill(c, s, st.unit, st.target, { pay: st.pay });
  if (st.kind === "attack") return attack(c, s, st.unit, st.enemy);
  return null;
}

/** 적 턴이 지난 뒤의 국면 가치 */
function positionValue(c: GameContent, s: BattleState): number {
  if (s.phase === "won") return 100 + s.commander.hp * 2;
  if (s.phase === "lost" || s.commander.hp <= 0) return -100;
  let v = s.commander.hp * 2 + (s.ap ?? 0) * AP_VALUE;
  for (const u of s.field) v += 1 + u.hp * 0.3 + u.status.armor * 0.3;
  for (const e of s.enemies) v -= (e.hp + e.status.armor) * 0.5;
  return v + evaluate(c, s, false);
}

function rollout(c: GameContent, s: BattleState, st: Step, seed: number): number {
  const sc = clone(s);
  sc.rng.state = (sc.rng.state ^ Math.imul(seed + 1, 2654435761)) >>> 0;
  if (st.kind !== "stop") {
    const r = doStep(c, sc, st);
    if (!r || !r.ok) return -1e9;
    if (sc.phase === "player") botTurn(c, sc, undefined, undefined, null);
  }
  if (sc.phase === "player") endTurn(c, sc);
  return positionValue(c, sc);
}

function lookaheadStep(c: GameContent, s: BattleState, skillMin: number, look: Lookahead): Step | null {
  // 카드·유닛마다 가장 좋은 쓰임 하나씩: 탐욕 점수가 낮아 안 쓰던 카드(되새김·거울 등)도 굴려 본다
  const seen = new Set<string>();
  const cands: Step[] = spellChoices(c, s, skillMin, LOOK_MIN)
    .filter((ch) => {
      const key = ch.kind === "spell" ? "c" + ch.uid : "u" + ch.unit;
      return seen.has(key) ? false : (seen.add(key), true);
    })
    .slice(0, look.cands);
  const at = bestAttack(c, s);
  if (at) cands.push({ kind: "attack", unit: at[0].uid, enemy: at[1] });
  else if (cands.length) cands.push({ kind: "stop" }); // 주문을 아끼고 턴을 끝내는 선택
  if (cands.length <= 1) return cands[0] ?? null;
  let best: Step | null = null;
  let bv = -Infinity;
  for (const st of cands) {
    let v = 0;
    for (let k = 0; k < look.seeds; k++) v += rollout(c, s, st, k);
    if (v > bv) [bv, best] = [v, st];
  }
  return best && best.kind === "stop" ? null : best;
}

/** 플레이어 한 턴 (턴 종료 전까지) */
export function botTurn(c: GameContent, s: BattleState, sink: EventSink = () => {}, m?: Metrics, la: Lookahead | null = LOOKAHEAD) {
  const handPay = new Map<number, boolean>(); // 카드 uid → 낼 수 있었나
  const fieldPay = new Map<string, boolean>(); // 유닛 uid → 기술 비용을 낼 수 있었나
  const fieldId = new Map<string, string>();
  const used = new Set<string>();
  const look = () => {
    if (!m) return;
    for (const k of s.hand) {
      const d = c.cards[k.id];
      if (d.type !== "spell") continue;
      const ok = d.pay.kind === "free" || canPayAny(c, s, d.pay);
      handPay.set(k.uid, (handPay.get(k.uid) ?? false) || ok);
    }
    for (const u of s.field) {
      const sk = unitSkill(c, u);
      if (!sk) continue;
      fieldId.set(u.uid, u.cardId);
      fieldPay.set(u.uid, (fieldPay.get(u.uid) ?? false) || canPayAny(c, s, sk.pay, sk.target === "self" ? u : undefined));
    }
  };
  const act = (ev: BattleEvent[]) => {
    sink(ev, s);
    countEvents(m, ev, s);
    if (m) for (const e of ev) if (e.type === "spell") (m.spells[e.cardId] ??= { hand: 0, pay: 0, used: 0 }).used++;
    else if (e.type === "skill") used.add(e.unit);
    look();
  };
  const sinkDeploy: EventSink = (ev) => act(ev);
  look();
  deploy(c, s, sinkDeploy);
  if (m) {
    countEvents(m, [], s);
    for (const u of s.field) ustat(m, baseId(u.cardId)).turns++;
  }
  const startBoard = s.board.map((b) => ({ ...b }));
  const startIds = s.field.map((u) => baseId(u.cardId));

  // 패 돌리기가 있으면 기술은 그 가치(REDRAW_SKILL_MIN)보다 나을 때만 쓴다
  // AP 규칙이면 기술 점수가 쓰는 AP의 가치를 넘어야 쓴다 (다음 턴에 넘칠 AP는 공짜로 본다)
  const skillMin = () => {
    const ap = c.rules.ap;
    if (!ap) return c.rules.redraw ? REDRAW_SKILL_MIN : 0;
    const cost = skillApCost(c, s) ?? 0;
    const overflow = Math.max(0, (s.ap ?? 0) + ap.gain - ap.max);
    return AP_VALUE * Math.max(0, cost - overflow);
  };
  const loop = () => {
    for (let guard = 0; guard < 40 && s.phase === "player" && s.enemies.length; guard++) {
      const step = la ? lookaheadStep(c, s, skillMin(), la) : greedyStep(c, s, skillMin());
      if (!step) break;
      const r = doStep(c, s, step);
      if (!r || !r.ok) break;
      act(r.events);
      if (step.kind !== "attack") deploy(c, s, sinkDeploy);
    }
  };
  loop();
  // 할 일을 다 한 뒤 기술 기회가 남았으면 남은 손패를 돌려 새로 뽑고 이어서 진행
  if (s.phase === "player" && s.enemies.length && c.rules.redraw && !redrawReady(c, s)) {
    const r = redraw(c, s);
    if (r.ok) {
      if (m) m.redraws = (m.redraws ?? 0) + 1;
      act(r.events);
      deploy(c, s, sinkDeploy);
      loop();
    }
  }
  if (!m) return;
  const sample = { start: startBoard, end: s.board.map((b) => ({ ...b })), defs: s.enemies.map((e) => e.def) };
  for (const id of startIds) {
    const arr = (m.boards[id] ??= []);
    if (arr.length < 600) arr.push(sample);
  }
  m.turns++;
  m.occ += s.board.length / boardSize(c, s);
  for (const [uid, ok] of handPay) {
    const k = [...s.hand, ...s.discard, ...s.exhaust].find((x) => x.uid === uid);
    if (!k) continue;
    const r = (m.spells[k.id] ??= { hand: 0, pay: 0, used: 0 });
    r.hand++;
    if (ok) r.pay++;
  }
  for (const [uid, ok] of fieldPay) {
    const id = fieldId.get(uid)!;
    const r = (m.skills[id] ??= { field: 0, pay: 0, used: 0 });
    r.field++;
    if (ok) r.pay++;
    if (used.has(uid)) r.used++;
  }
}

/** 대상 중 하나라도 비용을 낼 수 있는가 (대상 약수 비용 대비) */
function canPayAny(c: GameContent, s: BattleState, pay: SpellCardDef["pay"], self?: Combatant): boolean {
  if (pay.kind === "targetDivisor") return s.enemies.some((e) => canPay(s, pay, e));
  return canPay(s, pay, self);
}

/** 지우개 후보: 적 기술이 연소할 수들 (각각, 그리고 합쳐서 count개 이하면 함께) */
function erasePicks(c: GameContent, s: BattleState, count: number): { idx: number[] }[] {
  const sets = s.enemies.map((e) => enemySkillPay(c, s, e)).filter((x): x is number[] => !!x && x.length <= count);
  const out = sets.map((idx) => ({ idx }));
  const all = [...new Set(sets.flat())];
  if (sets.length > 1 && all.length <= count) out.push({ idx: all });
  return out;
}
