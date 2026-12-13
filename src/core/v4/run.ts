/** v4 간이 원정: 3층, 층마다 [일반, 일반, 일반, 정예, 일반, 층 끝]. 상점·휴식 없음. */
import { nextFloat, nextInt, type Rng } from "../rng";
import type { V4Content, Zone } from "./types";

/** 막 구조 (구역이 있을 때): 구역 → 정예 구역 → 구역 → 막 보스. 3막 */
export const ACT_PLAN = ["zone", "elite", "zone", "boss"] as const;
export type ActSlot = (typeof ACT_PLAN)[number];
export const ACTS = 3;
/** 런당 구역을 직접 고르는 횟수 (정예 승리마다 +1) */
export const PICKS_START = 3;

/** 다음 구역 후보 (같은 런에서 간 구역은 빼고) */
export function zoneOptions(c: V4Content, rng: Rng, act: number, kind: "zone" | "elite", used: string[], n = 3): Zone[] {
  let pool = (c.zones ?? []).filter((z) => z.act === act && z.kind === kind && !used.includes(z.id));
  if (!pool.length) pool = (c.zones ?? []).filter((z) => z.act === act && z.kind === kind);
  const out: Zone[] = [];
  while (out.length < Math.min(n, pool.length)) {
    const z = pool[nextInt(rng, pool.length)];
    if (!out.includes(z)) out.push(z);
  }
  return out;
}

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
