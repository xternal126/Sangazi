/**
 * 고유 강화 (실험): 초반 유닛의 일격을 단계로 나눈다. 0단계는 자원을 많이 먹는 특화형,
 * 2단계가 예전(기준안) 일격 수준. 강화된 카드는 `<id>+1`, `<id>+2` 로 따로 있고 보상 후보에서 빠진다.
 */
import type { UnitDef, V4Content } from "../../core/v4/types";

export interface StrikeLv { strike: UnitDef["strike"]; strikeText: string; strikeAp: number }
const any = (count: number | [number, number], o: { min?: number; max?: number } = {}) => ({ fam: "any" as const, count, ...o });

/** 단계별 일격 [0, 1, 2] */
export const LEVELS: Record<string, StrikeLv[]> = {
  sangaji: [
    { strike: { cost: any(2), ops: [{ op: "atk", f: "min" }] }, strikeText: "산판의 수 2개 → 작은 수로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 1개 → 그대로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "pm" }] }, strikeText: "산판의 수 1개 → 그대로 또는 ±1로 공격", strikeAp: 1 },
  ],
  abacus: [
    { strike: { cost: { fam: "any", count: 2, rule: "sameTwo" }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "같은 수 2개 → 합으로 공격", strikeAp: 1 },
    { strike: { cost: any(2), ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 2개 → 합으로 공격", strikeAp: 2 },
    { strike: { cost: any(2), ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 2개 → 합으로 공격", strikeAp: 1 },
  ],
  splitter: [
    { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "산판의 합성수 1개 → 가장 작은 소인수와 몫으로 나누어 각각 공격", strikeAp: 3 },
    { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "산판의 합성수 1개 → 가장 작은 소인수와 몫으로 나누어 각각 공격", strikeAp: 2 },
    { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "산판의 합성수 1개 → 가장 작은 소인수와 몫으로 나누어 각각 공격", strikeAp: 1 },
  ],
  wall: [
    { strike: { cost: any(2), ops: [{ op: "atk", f: "min" }] }, strikeText: "산판의 수 2개 → 작은 수로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 1개 → 그대로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 1개 → 그대로 공격", strikeAp: 1 },
  ],
};

/**
 * 나머지 유닛: 0단계 = 지금 일격 그대로, 강화할 때마다 아래 변화를 차례로 더한다.
 * 원칙: 명중 가능한 합을 넓히거나(재료 조건 완화·주사위 면 늘리기) AP를 줄이거나 1장 뽑기를 붙인다.
 */
type Up = (u: UnitDef) => void;
const apDown: Up = (u) => { u.strikeAp = Math.max(1, u.strikeAp - 1); };
const draw1: Up = (u) => { u.strike.ops = [...u.strike.ops, { op: "draw", n: 1 }]; u.strikeText += ", 카드 1장 뽑기"; };
const dice = (expr: string, label: string): Up => (u) => { u.dice = expr; u.diceLabel = label; };
const cost = (patch: Record<string, unknown>, text: string): Up => (u) => { u.strike.cost = { ...u.strike.cost!, ...patch } as UnitDef["strike"]["cost"]; u.strikeText = text; };
export const UPS: Record<string, [Up, Up]> = {
  evenknight: [dice("2*k@5", "2×1d5"), draw1],
  doubler: [apDown, cost({ count: [1, 3] }, "산판의 2ⁿ 최대 3개 → 곱으로 공격")],
  mersenne: [apDown, dice("2^k-1@5", "2^(1d5)−1")],
  sieve: [cost({ fam: "any", min: 2 }, "산판의 수 1개(2 이상) → 가장 큰 소인수로 공격"), draw1],
  twin: [dice("6*k-1@5", "6×1d5−1"), cost({ fam: "any" }, "산판의 수 1개 → +2로 공격")],
  euclid: [apDown, apDown],
  sqshield: [draw1, dice("k^2@5", "(1d5)²")],
  pythagoras: [apDown, cost({ max: 20 }, "산판의 수 2개(≤20) a, b → a²+b²로 공격")],
  lagrange: [apDown, draw1],
  surveyor: [cost({ max: 30 }, "산판의 수 n(≤30) 1개 → 삼각수 T(n)으로 공격"), draw1],
  pascal: [cost({ count: [1, 2] }, "산판의 삼각수 1~2개 → 합으로 공격"), cost({ count: [1, 3] }, "산판의 삼각수 1~3개 → 합으로 공격")],
  gauss: [apDown, cost({ count: [1, 4] }, "산판의 삼각수 최대 4개 → 합으로 공격")],
  rabbit: [cost({ min: 1 }, "산판의 피보나치 수 → 다음 피보나치 수로 공격 (1 → 2 포함)"), draw1],
  lucas: [cost({ count: [1, 2] }, "산판의 수 1~2개 → 합 + 1로 공격"), cost({ count: [1, 3] }, "산판의 수 1~3개 → 합 + 1로 공격")],
  zeckendorf: [apDown, draw1],
  cube: [apDown, cost({ max: 6 }, "산판의 수 n(2~6) 1개 → n³로 공격")],
};

const MARK = ["", "+", "++"];

/** base 로스터에 단계 카드를 더한 로스터. table로 단계 정의를 바꿔 볼 수 있다 */
export function withLevels(base: V4Content, table: Record<string, StrikeLv[]> = LEVELS): V4Content {
  const c: V4Content = JSON.parse(JSON.stringify(base));
  for (const [id, lvs] of Object.entries(table)) {
    const u0 = c.units[id];
    if (!u0) continue;
    lvs.forEach((L, lv) => {
      const uid = lv ? `${id}+${lv}` : id;
      const u: UnitDef = { ...JSON.parse(JSON.stringify(u0)), ...JSON.parse(JSON.stringify(L)), id: uid, name: u0.name + MARK[lv] };
      if (lv) { u.base = id; u.lv = lv; } else { delete u.base; u.lv = 0; }
      if (lv + 1 < lvs.length) u.next = `${id}+${lv + 1}`; else delete u.next;
      c.units[uid] = u;
    });
  }
  for (const [id, ups] of Object.entries(UPS)) {
    const u0 = c.units[id];
    if (!u0 || table[id]) continue;
    let prev: UnitDef = { ...u0, lv: 0, next: `${id}+1` };
    delete prev.base;
    c.units[id] = prev;
    ups.forEach((up, k) => {
      const lv = k + 1, uid = `${id}+${lv}`;
      const u: UnitDef = JSON.parse(JSON.stringify(prev));
      up(u);
      u.id = uid; u.name = u0.name + MARK[lv]; u.base = id; u.lv = lv;
      if (lv < ups.length) u.next = `${id}+${lv + 1}`; else delete u.next;
      c.units[uid] = u;
      prev = u;
    });
  }
  return c;
}

/** 유닛 방어 수 줄이기 (실험): 가장 작은 소인수로 k번 나눈다 (4 미만이 되면 멈춤) */
export function shrinkDefs(c: V4Content, k: number): V4Content {
  for (const u of Object.values(c.units)) for (let i = 0; i < k; i++) {
    let p = 2;
    while (u.def % p) p++;
    if (u.def / p >= 4) u.def /= p;
  }
  return c;
}
