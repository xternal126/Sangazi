/** v4 간이 원정: 3층, 층마다 [일반, 일반, 일반, 정예, 일반, 층 끝]. 상점·휴식 없음. */
import { nextFloat, nextInt, type Rng } from "../rng";
import type { V4Content } from "./types";

export const FLOOR_PLAN: ("normal" | "elite" | "boss")[] = ["normal", "normal", "normal", "elite", "normal", "boss"];

export function pickEncounter(c: V4Content, rng: Rng, floor: number, kind: "normal" | "elite" | "boss") {
  let pool = c.encounters.filter((e) => e.floor === floor && e.kind === kind);
  if (!pool.length) pool = c.encounters.filter((e) => e.floor === floor && e.kind === "normal");
  const tot = pool.reduce((a, e) => a + (e.weight ?? 1), 0);
  let r = nextFloat(rng) * tot;
  for (const e of pool) if ((r -= e.weight ?? 1) <= 0) return e;
  return pool[pool.length - 1];
}

export function unitCostSum(c: V4Content, deck: string[]) {
  return deck.reduce((a, id) => a + (c.units[id]?.cost ?? 0), 0);
}

/** 보상 후보 3장 (유닛·주문 전체에서) */
export function rewardOptions(c: V4Content, rng: Rng, n = 3): string[] {
  const pool = [...Object.keys(c.units), ...Object.keys(c.spells)].filter((id) => !id.endsWith("_ctrl"));
  const opts: string[] = [];
  while (opts.length < n) {
    const id = pool[nextInt(rng, pool.length)];
    if (!opts.includes(id)) opts.push(id);
  }
  return opts;
}
