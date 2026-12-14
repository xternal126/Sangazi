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
    { strike: { cost: any(2), ops: [{ op: "atk", f: "min" }] }, strikeText: "수 2개 → 작은 쪽으로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "sum" }] }, strikeText: "수 1개 → 그대로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "pm" }] }, strikeText: "수 1개 → 그대로 또는 ±1로 공격", strikeAp: 1 },
  ],
  abacus: [
    { strike: { cost: { fam: "any", count: 2, rule: "sameTwo" }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "같은 수 2개 → 합으로 공격", strikeAp: 1 },
    { strike: { cost: any(2), ops: [{ op: "atk", f: "sum" }] }, strikeText: "수 2개 → 합으로 공격", strikeAp: 2 },
    { strike: { cost: any(2), ops: [{ op: "atk", f: "sum" }] }, strikeText: "수 2개 → 합으로 공격", strikeAp: 1 },
  ],
  splitter: [
    { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "합성수 1개 → 가장 작은 소인수와 나머지 몫으로 두 번 공격", strikeAp: 3 },
    { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "합성수 1개 → 가장 작은 소인수와 나머지 몫으로 두 번 공격", strikeAp: 2 },
    { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "합성수 1개 → 가장 작은 소인수와 나머지 몫으로 두 번 공격", strikeAp: 1 },
  ],
  wall: [
    { strike: { cost: any(2), ops: [{ op: "atk", f: "min" }] }, strikeText: "수 2개 → 작은 쪽으로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "sum" }] }, strikeText: "수 1개 → 그대로 공격", strikeAp: 2 },
    { strike: { cost: any(1), ops: [{ op: "atk", f: "sum" }] }, strikeText: "수 1개 → 그대로 공격", strikeAp: 1 },
  ],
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
