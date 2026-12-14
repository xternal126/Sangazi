/// <reference types="node" />
/**
 * v4 사전 계산: 주사위 강도 E, 유닛 생존력(적 주사위 몇 회), 마무리 유닛 명중률.
 * npx tsx sim/v4/precalc.ts [base|adj]
 */
import { facesOf } from "../../src/core/v4/nums";
import { BASE, adjusted } from "../../src/data/v4";
import type { V4Content } from "../../src/core/v4/types";

const NORMAL9 = ["drifter", "evensoldier", "oddscout", "imp12", "golem", "merchant", "tower", "giant", "mulknight"];

export function diceStrength(c: V4Content, faces: number[], foes = NORMAL9.map((id) => c.enemies[id]?.def ?? 0).filter(Boolean)) {
  let tot = 0, hit = 0;
  for (const d of foes)
    for (const f of faces) {
      if (d % f === 0 && f > 1) { tot += Math.log2(f); hit++; }
    }
  return { E: tot / faces.length / foes.length, hitRate: hit / faces.length / foes.length };
}

/** 적 주사위 혼합 분포(무작위 적, 무작위 면)로 방어 수가 1이 되기까지 기대 횟수 */
export function survival(c: V4Content, def: number, square = false, foes = NORMAL9, hitsOnly = false) {
  const dist = new Map<number, number>();
  for (const id of foes) {
    const fs = facesOf(c.enemies[id].dice);
    for (const f of fs) dist.set(f, (dist.get(f) ?? 0) + 1 / fs.length / foes.length);
  }
  const memo = new Map<number, number>();
  const T = (d: number): number => {
    if (d === 1) return 0;
    if (memo.has(d)) return memo.get(d)!;
    memo.set(d, Infinity);
    let pStay = 0, acc = 0;
    for (const [f, p] of dist) {
      let div = f;
      if (square && Number.isInteger(Math.sqrt(f))) div = Math.sqrt(f);
      if (div > 1 && d % f === 0) acc += p * T(d / div);
      else pStay += p;
    }
    const v = pStay >= 1 - 1e-12 ? Infinity : ((hitsOnly ? 1 - pStay : 1) + acc) / (1 - pStay);
    memo.set(d, v);
    return v;
  };
  return T(def);
}

if (process.argv[1]?.endsWith("precalc.ts")) {
  const c = process.argv[2] === "adj" ? adjusted() : BASE;
  const rows = Object.values(c.units).map((u) => {
    const fs = facesOf(u.dice);
    const s = diceStrength(c, fs);
    return { u, fs, ...s, surv: survival(c, u.def, u.passive === "squareShield"), hits: survival(c, u.def, u.passive === "squareShield", NORMAL9, true) };
  });
  rows.sort((a, b) => b.E - a.E);
  console.log("| 유닛 | 면 | E | 명중률 | 방어 수 | 굴림 수 | 명중 수 |");
  for (const r of rows) console.log(`| ${r.u.name} | ${r.fs.join(",")} | ${r.E.toFixed(2)} | ${(r.hitRate * 100).toFixed(0)}% | ${r.u.def} | ${r.surv.toFixed(1)} | ${r.hits.toFixed(1)} |`);
}
