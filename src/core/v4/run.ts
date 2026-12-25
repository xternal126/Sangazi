/** v4 간이 원정: 3층, 층마다 [일반, 일반, 일반, 정예, 일반, 층 끝]. 상점·휴식 없음. */
import { nextFloat, nextInt, type Rng } from "../rng";
import type { V4Content, Zone } from "./types";

/** 막 구조 (구역이 있을 때): 구역 × 3 → 막 보스. 3막. 구역 후보에 정예 구역이 가끔 섞인다 */
export const ACT_PLAN = ["zone", "zone", "zone", "boss"] as const;
export type ActSlot = (typeof ACT_PLAN)[number];
export const ACTS = 3;
/** 런당 구역을 직접 고르는 횟수 (정예 승리마다 +1) */
export const PICKS_START = 3;
/** 구역 후보 3개 중 하나가 정예 구역일 확률 */
export const ELITE_CHANCE = 0.5;

/** 다음 구역 후보 (같은 런에서 간 구역은 빼고). 정예는 많아야 1개 */
export function zoneOptions(c: V4Content, rng: Rng, act: number, used: string[], n = 3): Zone[] {
  const avail = (kind: "zone" | "elite") => {
    const all = (c.zones ?? []).filter((z) => z.act === act && z.kind === kind);
    const fresh = all.filter((z) => !used.includes(z.id));
    return fresh.length ? fresh : all;
  };
  const normal = avail("zone"), elite = avail("elite");
  const out: Zone[] = [];
  if (elite.length && nextFloat(rng) < ELITE_CHANCE) out.push(elite[nextInt(rng, elite.length)]);
  const want = Math.min(n, normal.length + out.length);
  while (out.length < want) {
    const z = normal[nextInt(rng, normal.length)];
    if (!out.includes(z)) out.push(z);
  }
  // 아직 안 간 구역이 모자라면 간 구역으로 채운다
  const rest = (c.zones ?? []).filter((z) => z.act === act && z.kind === "zone" && !out.includes(z));
  while (out.length < n && rest.length) out.push(rest.splice(nextInt(rng, rest.length), 1)[0]);
  // 정예 자리를 섞는다
  for (let i = out.length - 1; i > 0; i--) { const j = nextInt(rng, i + 1); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

/** 예전 3층 구조 (구역이 없는 로스터용) */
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

/** 보상으로 나올 수 있는 카드 (강화된 단계·대조군 제외) */
export function poolIds(c: V4Content): string[] {
  return [...Object.keys(c.units).filter((id) => !c.units[id].base), ...Object.keys(c.spells)].filter((id) => !id.endsWith("_ctrl"));
}

/** 덱에서 강화할 수 있는 카드의 자리들 (같은 카드는 첫 자리 하나만) */
export function upgradable(c: V4Content, deck: string[]): number[] {
  const seen = new Set<string>();
  const out: number[] = [];
  deck.forEach((id, i) => { if (c.units[id]?.next && !seen.has(id)) { seen.add(id); out.push(i); } });
  return out;
}

/** 덱 i번째 카드를 다음 단계로 */
export function upgradeAt(c: V4Content, deck: string[], i: number): boolean {
  const nx = c.units[deck[i]]?.next;
  if (!nx) return false;
  deck[i] = nx;
  return true;
}

/** 보상 후보 3장 (유닛·주문 전체에서) */
export function rewardOptions(c: V4Content, rng: Rng, n = 3): string[] {
  const pool = poolIds(c);
  const opts: string[] = [];
  while (opts.length < n) {
    const id = pool[nextInt(rng, pool.length)];
    if (!opts.includes(id)) opts.push(id);
  }
  return opts;
}
