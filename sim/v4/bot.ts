/**
 * v4 봇. 상태 평가값 V를 가장 크게 올리는 행동(주문·기술)을 하나씩 고르고,
 * 더 없으면 굴린 값의 대상·순서를 전수 탐색해 공격한다.
 * V = −(적 방어 수 log₂ + 생존 벌점) + 지어서 공격할 잠재력 − 적 위협 + 아군 + 패·AP + 산판 재료
 */
import {
  subtracts, attack, retreat, useFree, enemyTarget, enemyRollCount, omenDue, rageReady, rageDice, endTurn, strikeReady, useStrike, faces, hitChance, lightClone, needs, payOptions, playSpell, skillReady, summon, useSkill, builtValue, redraw,
} from "../../src/core/v4/battle";
import { inFam, BUILD_FAMS } from "../../src/core/v4/nums";
import { divisors, primeFactors } from "../../src/core/numtheory";
import type { Castable, Choice, Op, V4Content, V4Event, V4State, V4Unit } from "../../src/core/v4/types";

export const W = {
  kill: +(process.env.W_KILL ?? 3),
  now: +(process.env.W_NOW ?? 0.6),
  later: +(process.env.W_LATER ?? 0.3),
  threat: 0.6,
  ally: 0.3,
  allyAlive: 2,
  hand: 0.25,
  ap: +(process.env.W_AP ?? 0.15),
  mat: 0.03,
  matFin: +(process.env.W_MAT ?? 0.12),
  commander: 6,
  gain: 0.05,
  pin: +(process.env.W_PIN ?? 0.4),
};

const lg = Math.log2;

/** 굴린 값 배정: 탐욕 (평가용). 남은 적 방어 수 배열을 돌려준다 */
/** 지금 평가 중인 적들의 작은 수 면역 (evaluate가 채움) */
let MINS: number[] = [];
function greedyAssign(vals: number[], defs: number[]): number[] {
  const d = defs.slice();
  const v = vals.filter((x) => x > 1);
  for (;;) {
    let bi = -1, bj = -1, bs = 0;
    for (let i = 0; i < v.length; i++)
      for (let j = 0; j < d.length; j++)
        if (d[j] > 1 && d[j] % v[i] === 0 && v[i] >= (MINS[j] ?? 0)) {
          const sc = lg(v[i]) + (d[j] === v[i] ? W.kill : 0);
          if (sc > bs) { bs = sc; bi = i; bj = j; }
        }
    if (bi < 0) return d;
    d[bj] /= v[bi];
    v.splice(bi, 1);
  }
}

const enemyScore = (defs: number[]) => defs.reduce((a, d) => a + (d > 1 ? lg(d) + W.kill : 0), 0);
import { planAttacks } from "../../src/core/v4/plan";

function atkOp(k: Castable | undefined) {
  if (!k) return undefined;
  return k.ops.find((o): o is Extract<Op, { op: "atk" }> => o.op === "atk");
}

/** 지어서 공격 한 번으로 얻을 수 있는 최대 이득 */
function bestBuilt(s: V4State, k: Castable, defs: number[]): number {
  const op = atkOp(k);
  const split = !op && k.ops.some((o) => o.op === "atkSplit");
  if (!op && !split) return 0;
  if (op?.once && s.battleOnce.includes("sumstrike")) return 0;
  let best = 0;
  for (const pay of payOptions(s, k.cost, 300)) {
    const nums = pay.map((i) => s.board[i].n);
    if (split) {
      const n = nums[0], p = Math.min(...primeFactors(n));
      for (const d of defs) if (d > 1 && d % p === 0) best = Math.max(best, lg(p) + ((d / p) % (n / p) === 0 && n / p > 1 ? lg(n / p) : 0) + (d === n ? W.kill : 0));
      continue;
    }
    for (const sg of op!.f === "pm" ? [0, 1, -1] : [0]) {
      const v = builtValue(op!.f, nums, sg);
      if (v < 2) continue;
      for (const d of defs) if (d > 1 && d % v === 0) best = Math.max(best, lg(v) + (d === v ? W.kill : 0));
    }
  }
  return best;
}

export interface BotCtx { finFams: Set<string> }

export function ctxOf(c: V4Content, deck: string[]): BotCtx {
  const fin = new Set<string>();
  for (const id of deck) {
    for (const k of [c.units[id]?.strike, c.units[id]?.skill, c.spells[id]])
      if (k?.cost && k.cost.fam !== "any" && k.cost.fam !== "enemy") fin.add(k.cost.fam);
  }
  return { finFams: fin };
}

export function evaluate(c: V4Content, s: V4State, ctx: BotCtx): number {
  if (s.phase === "won") return 1000 + s.commander.hp;
  if (s.phase === "lost") return -1000;
  const vals = s.field.flatMap((u) => u.pending.map((p) => p.v));
  MINS = s.enemies.map((e) => c.enemies[e.id].minDiv ?? 0);
  const defs = greedyAssign(vals, s.enemies.map((e) => e.def));
  let v = -enemyScore(defs);
  // 지어서 공격 잠재력
  let pot = 0;
  const seen = new Set<string>();
  for (const h of s.hand) {
    const k = c.spells[h.id];
    if (!k || !atkOp(k) || seen.has(h.id)) continue;
    seen.add(h.id);
    pot = Math.max(pot, W.now * bestBuilt(s, k, defs));
  }
  const fk = c.rules.freeCast;
  if (fk && atkOp(fk) && !s.once.includes("free")) pot = Math.max(pot, W.now * bestBuilt(s, fk, defs));
  for (const u of s.field) {
    const d = c.units[u.id];
    const w = strikeReady(c, s, u) ? W.later : W.now;
    pot = Math.max(pot, w * bestBuilt(s, d.strike, defs));
    if (d.skill && atkOp(d.skill)) pot = Math.max(pot, (skillReady(c, s, u) ? W.later : W.now) * bestBuilt(s, d.skill, defs));
  }
  v += pot;
  // 위협: 살아남는 적의 다음 공격
  let threat = 0;
  s.enemies.forEach((e, i) => {
    if (defs[i] <= 1) return;
    // 예고 공격: 이번 내 턴에 깎지 못하면 지휘관이 맞는다
    if (omenDue(e) && !(e.turnDef !== undefined && defs[i] < e.turnDef)) threat += (W.commander * c.rules.omen!.dmg) / Math.max(1, s.commander.hp - c.rules.omen!.dmg + 1);
    const t = enemyTarget(c, s, e);
    if (!t) { if (!s.field.length || c.rules.commanderHit === "noTarget") threat += W.commander / Math.max(1, s.commander.hp); return; }
    const strike = (dice: string) => {
      const tt = enemyTarget(c, s, e, dice);
      if (!tt) return;
      const fs = faces(dice);
      let el = 0;
      const kill = W.allyAlive + (c.rules.pierce ? W.commander / Math.max(1, s.commander.hp) : 0);
      for (const f of fs) {
        if (f <= 1) continue;
        if (tt.def % f === 0) { if (!s.shield.some((g) => g % f === 0)) el += lg(f) + (tt.def === f ? kill : 0); }
        else if (subtracts(c, e)) el += lg(tt.def) - lg(Math.max(1, tt.def - f)) + (tt.def - f <= 1 ? kill : 0);
      }
      threat += el / fs.length;
    };
    for (let k = 0; k < enemyRollCount(c, e.id); k++) strike(c.enemies[e.id].dice);
    const ee = { ...e, def: defs[i] };
    const rd = rageReady(c, s, ee) ? rageDice(c, s, ee) : null;
    if (rd) strike(rd);
  });
  v -= W.threat * threat;
  for (const u of s.field) v += W.ally * lg(u.def) + W.allyAlive;
  v += W.hand * s.hand.length + W.ap * s.ap + (s.eraser ? 0.5 : 0);
  for (const b of s.board) {
    const m = W.mat + ([...ctx.finFams].some((f) => inFam(f as never, b.n, b.from)) ? W.matFin : 0);
    // 고정된 수는 밀려나거나 적에게 없어지지 않으니 조금 더 값짐 (큰 수일수록)
    v += m + (b.pin ? W.pin * Math.min(1, Math.log2(b.n + 1) / 7) : 0);
  }
  return v;
}

/** 순수 비용(태운 수가 효과에 안 쓰이는) 효과인가 */
const FEEDS = new Set(["addSum", "addPlus", "addCountSquare", "add8T1", "addPow", "addTri", "addFactors", "lucasSplit", "duplicate", "nextPrimeOf", "atk", "gcdShield", "healMul", "selfMul", "drawPerBurn"]);

/** 선택지 전개 */
export function choices(c: V4Content, s: V4State, k: Castable, ctx: BotCtx): Choice[] {
  const n = needs(k);
  let pays = payOptions(s, k.cost, 300);
  const feeds = k.ops.some((o) => FEEDS.has(o.op) && !(o.op === "selfMul" && o.by === "two"));
  if (!feeds && pays.length > 3) {
    const cheap = (i: number) => s.board[i].n * 0.001 + ([...ctx.finFams].some((f) => inFam(f as never, s.board[i].n)) ? 1 : 0) - (s.board[i].from === "enemy" ? 0.5 : 0);
    pays = pays.map((p) => ({ p, w: p.reduce((a, i) => a + cheap(i), 0) })).sort((a, b) => a.w - b.w).slice(0, 3).map((x) => x.p);
  }
  let out: Choice[] = pays.map((pay) => ({ pay }));
  const expand = (f: (ch: Choice) => Choice[]) => { out = out.flatMap(f); };
  if (n.x) expand((ch) => s.board.filter((_, i) => !ch.pay!.includes(i)).map((b) => ({ ...ch, x: b.id })));
  if (n.fam) expand((ch) => { const b = s.board.find((x) => x.id === ch.x)!; return BUILD_FAMS.filter((f) => inFam(f, b.n)).map((fam) => ({ ...ch, fam })); });
  if (n.roll) expand((ch) => s.field.flatMap((u) => u.pending.map((_, i) => ({ ...ch, roll: [u.uid, i] as [string, number] }))));
  const pm = k.ops.some((o) => o.op === "atk" && o.f === "pm");
  if (n.sign) expand((ch) => [...(pm ? [{ ...ch, sign: 0 as const }] : []), { ...ch, sign: 1 as const }, { ...ch, sign: -1 as const }]);
  if (n.pick) expand((ch) => {
    const u = s.field.find((x) => x.uid === ch.roll![0])!;
    const v = u.pending[ch.roll![1]].v;
    return divisors(v).filter((d) => d > 1 && d < v).map((pick) => ({ ...ch, pick }));
  });
  if (n.enemy) expand((ch) => s.enemies.map((e) => ({ ...ch, target: e.uid })));
  if (n.ally) expand((ch) => s.field.map((u) => ({ ...ch, target: u.uid })));
  return out.slice(0, 600);
}

export function doAct(c: V4Content, s: V4State, a: Act, check = true) {
  return a.kind === "spell" ? playSpell(c, s, a.uid, a.ch, check) : a.kind === "skill" ? useSkill(c, s, a.uid, a.ch, check) : a.kind === "strike" ? useStrike(c, s, a.uid, a.ch, check) : useFree(c, s, a.ch, check, (a as { which?: string }).which);
}
export type Act = { kind: "spell"; uid: number; ch: Choice } | { kind: "skill" | "strike"; uid: string; ch: Choice } | { kind: "free"; ch: Choice; which?: string };

/** 지금 할 수 있는 행동(주문·무료 행동·일격·기술)과 그 선택지 전부 */
function* allActs(c: V4Content, s: V4State, ctx: BotCtx): Generator<Act> {
  const seen = new Set<string>();
  for (const h of s.hand) {
    const k = c.spells[h.id];
    if (!k || seen.has(h.id)) continue;
    seen.add(h.id);
    if (k.oncePerTurn && s.once.includes(k.id)) continue;
    for (const ch of choices(c, s, k, ctx)) yield { kind: "spell", uid: h.uid, ch };
  }
  const fk = c.rules.freeCast;
  if (fk && !s.once.includes("free")) for (const ch of choices(c, s, fk, ctx)) yield { kind: "free", ch };
  for (const k of c.rules.freeCasts ?? []) if (!s.once.includes("free:" + k.id)) for (const ch of choices(c, s, k, ctx)) yield { kind: "free", ch, which: k.id };
  for (const u of s.field) {
    const d = c.units[u.id];
    if (!strikeReady(c, s, u)) for (const ch of choices(c, s, d.strike, ctx)) yield { kind: "strike", uid: u.uid, ch };
    if (d.skill && !skillReady(c, s, u)) for (const ch of choices(c, s, d.skill, ctx)) yield { kind: "skill", uid: u.uid, ch };
  }
}

/** 준비 행동(공격하지 않고 산판·패·AP를 바꾸는 것): 이득이 다음 행동에서 나므로 한 수 더 내다본다 */
const SETUP = new Set(["addSum", "addPow", "addTri", "addFactors", "duplicate", "doubleX", "lucasSplit", "draw", "ap", "step", "nextTerm", "addCountSquare", "add8T1", "addOnes", "nextPrimeOf", "pin"]);
function actOps(c: V4Content, s: V4State, a: Act): Op[] {
  if (a.kind === "spell") { const h = s.hand.find((x) => x.uid === a.uid); return h ? c.spells[h.id]?.ops ?? [] : []; }
  if (a.kind === "free") return (a.which ? c.rules.freeCasts?.find((k) => k.id === a.which) : c.rules.freeCast)?.ops ?? [];
  const u = s.field.find((x) => x.uid === a.uid);
  const d = u && c.units[u.id];
  return (a.kind === "strike" ? d?.strike.ops : d?.skill?.ops) ?? [];
}
const LOOK = +(process.env.BOT_LOOK ?? 4);

export function bestAction(c: V4Content, s: V4State, ctx: BotCtx): { a: Act; gain: number } | null {
  const base = evaluate(c, s, ctx);
  let best: { a: Act; gain: number } | null = null;
  const setups: { a: Act; t: V4State; g: number }[] = [];
  for (const a of allActs(c, s, ctx)) {
    const t = lightClone(s);
    const r = doAct(c, t, a, false);
    if (typeof r === "string") continue;
    const g = evaluate(c, t, ctx) - base;
    if (!best || g > best.gain) best = { a, gain: g };
    if (LOOK && t.phase === "player" && actOps(c, s, a).every((o) => SETUP.has(o.op))) setups.push({ a, t, g });
  }
  // 준비 행동 상위 몇 개: (준비 + 가장 좋은 다음 행동)의 이득이 지금 최선보다 크면 준비를 고른다
  // 준비의 값 = 그 자체 이득 + 지금은 못 하던 더 좋은 다음 행동이 생긴 만큼 (지금 최선 G0보다 나은 부분)
  const G0 = Math.max(0, best?.gain ?? 0);
  setups.sort((x, y) => y.g - x.g);
  for (const { a, t } of setups.slice(0, LOOK)) {
    const b1 = evaluate(c, t, ctx);
    let g2 = -Infinity;
    for (const b of allActs(c, t, ctx)) {
      const t2 = lightClone(t);
      if (typeof doAct(c, t2, b, false) === "string") continue;
      g2 = Math.max(g2, evaluate(c, t2, ctx) - b1);
    }
    if (g2 === -Infinity) continue;
    const g = b1 - base + Math.max(0, g2 - G0) - W.gain;
    if (best && g > best.gain) best = { a, gain: g };
  }
  return best;
}

export { planAttacks };

const SMOOTH_MAX = 13;
export function hasCore(n: number) { for (let p = 2; p <= SMOOTH_MAX; p++) while (n % p === 0) n /= p; return n > 1; }

/** 출격 우선순위: 지금 적에 대한 주사위 강도, 큰 소인수가 있으면 짓기 공격 기술 */
export function unitScore(c: V4Content, s: V4State, id: string): number {
  const d = c.units[id];
  const fs = faces(d.dice);
  let e = 0;
  for (const en of s.enemies) for (const f of fs) if (f > 1 && en.def % f === 0) e += lg(f);
  const core = s.enemies.some((en) => hasCore(en.def) || fs.every((f) => f === 1 || en.def % f));
  return e / fs.length / Math.max(1, s.enemies.length) + (core ? 1.5 : 0.3) * (1 / d.strikeAp) + 0.002 * d.def;
}

export interface BotMetrics { actions: Record<string, number>; redraws: number }

export function botTurn(c: V4Content, s: V4State, ctx: BotCtx, m?: BotMetrics, track?: (ev: V4Event[]) => void): V4Event[] {
  const T = (r: V4Event[] | string | null) => { if (track && Array.isArray(r)) track(r); };
  // 퇴각: 패의 유닛이 진영의 가장 약한 유닛보다 확실히 나으면 바꾼다
  for (let k = 0; k < 2; k++) {
    const us = s.hand.filter((h) => c.units[h.id]);
    if (!us.length || s.field.length < c.rules.fieldSize) break;
    const bestH = Math.max(...us.map((h) => unitScore(c, s, h.id)));
    const worst = s.field.filter((u) => !u.attacked).sort((a, b) => unitScore(c, s, a.id) - unitScore(c, s, b.id))[0];
    if (!worst || bestH < unitScore(c, s, worst.id) + 0.5) break;
    if (retreat(c, s, worst.uid)) break;
    if (m) m.actions.retreat = (m.actions.retreat ?? 0) + 1;
    const h = us.sort((a, b) => unitScore(c, s, b.id) - unitScore(c, s, a.id))[0];
    T(summon(c, s, h.uid));
  }
  // 출격
  for (;;) {
    if (s.field.length >= c.rules.fieldSize) break;
    const us = s.hand.filter((h) => c.units[h.id]);
    if (!us.length) break;
    us.sort((a, b) => unitScore(c, s, b.id) - unitScore(c, s, a.id));
    T(summon(c, s, us[0].uid));
  }
  for (let phase = 0; phase < 2 && s.phase === "player"; phase++) {
    for (let k = 0; k < 15 && s.phase === "player"; k++) {
      const b = bestAction(c, s, ctx);
      if (!b || b.gain < W.gain) break;
      const spellId = b.a.kind === "spell" ? s.hand.find((h) => h.uid === (b.a as { uid: number }).uid)?.id : undefined;
      const r = doAct(c, s, b.a);
      T(r);
      if (typeof r === "string") throw new Error("봇 행동 실패: " + r + " " + JSON.stringify(b.a));
      if (m) {
        const id = b.a.kind === "spell" ? String(spellId) : b.a.kind === "free" ? "free" : b.a.kind + ":" + s.field.find((u) => u.uid === (b.a as { uid: string }).uid)?.id;
        m.actions[id] = (m.actions[id] ?? 0) + 1;
      }
    }
    if (phase === 0) {
      for (const [uid, v, eid] of planAttacks(s, c)) {
        const u = s.field.find((x) => x.uid === uid);
        if (!u || !s.enemies.some((e) => e.uid === eid)) continue;
        const pi = u.pending.findIndex((p) => p.v === v);
        if (pi >= 0) T(attack(c, s, uid, pi, eid));
      }
    }
  }
  // 할 일이 없고 AP가 가득이면 패 돌리기 후 한 번 더
  if (s.phase === "player" && s.ap >= c.rules.ap.max && s.hand.length) {
    const r = redraw(c, s);
    if (typeof r !== "string") {
      if (m) m.redraws++;
      for (let k = 0; k < 10 && s.phase === "player"; k++) {
        const b = bestAction(c, s, ctx);
        if (!b || b.gain < W.gain) break;
        T(doAct(c, s, b.a));
      }
    }
  }
  return s.phase === "player" ? endTurn(c, s) : [];
}

export { hitChance };
export type { V4Unit };
