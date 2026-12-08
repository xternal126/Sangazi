import { Rng, nextInt } from "./rng";

/** 주사위 표기 "1d6", "2d4+1" 등. 유닛은 1개, 적은 여러 개 가능. */
export type DieSpec = string;

export interface ParsedDie {
  count: number;
  faces: number;
  mod: number;
}

/** 면 단계: 줄일수록(▼) 강화. 하한은 rules.minFace로 조절 */
export const FACE_STEPS = [2, 3, 4, 6, 8, 10, 12, 20] as const;

export function parseDie(s: DieSpec): ParsedDie {
  const m = /^(\d+)d(\d+)([+-]\d+)?$/.exec(s.trim());
  if (!m) throw new Error(`주사위 표기 오류: ${s}`);
  return { count: +m[1], faces: +m[2], mod: m[3] ? +m[3] : 0 };
}

export function formatDie(d: ParsedDie): DieSpec {
  const mod = d.mod ? (d.mod > 0 ? `+${d.mod}` : `${d.mod}`) : "";
  return `${d.count}d${d.faces}${mod}`;
}

/** 면을 한 단계 바꾼다. 범위를 벗어나면 원래 값 그대로 반환 (호출 측에서 "변화 없음" 판단). */
export function stepFace(s: DieSpec, dir: 1 | -1, minFace = 4, maxFace = 20): DieSpec {
  const d = parseDie(s);
  const steps = FACE_STEPS.filter((f) => f >= minFace && f <= maxFace);
  let i = steps.indexOf(d.faces as (typeof FACE_STEPS)[number]);
  if (i < 0) return s;
  i += dir;
  if (i < 0 || i >= steps.length) return s;
  return formatDie({ ...d, faces: steps[i] });
}

export function adjustMod(s: DieSpec, delta: number, limit = 3): DieSpec {
  const d = parseDie(s);
  const mod = Math.max(-limit, Math.min(limit, d.mod + delta));
  return formatDie({ ...d, mod });
}

export function sumRange(dice: readonly DieSpec[]): { min: number; max: number } {
  let min = 0;
  let max = 0;
  for (const s of dice) {
    const d = parseDie(s);
    min += d.count + d.mod;
    max += d.count * d.faces + d.mod;
  }
  return { min, max };
}

/** 합의 분포: 값 → 경우의 수, 전체 경우의 수 */
export interface Distribution {
  weights: Map<number, number>;
  total: number;
}

const distCache = new Map<string, Distribution>();

export function distribution(dice: readonly DieSpec[]): Distribution {
  const key = dice.join("+");
  const hit = distCache.get(key);
  if (hit) return hit;
  let comb = new Map<number, number>([[0, 1]]);
  for (const s of dice) {
    const d = parseDie(s);
    for (let i = 0; i < d.count; i++) {
      const nx = new Map<number, number>();
      for (const [v, w] of comb) for (let f = 1; f <= d.faces; f++) nx.set(v + f, (nx.get(v + f) ?? 0) + w);
      comb = nx;
    }
    if (d.mod) {
      const nx = new Map<number, number>();
      for (const [v, w] of comb) nx.set(v + d.mod, w);
      comb = nx;
    }
  }
  let total = 0;
  for (const w of comb.values()) total += w;
  const r = { weights: comb, total };
  distCache.set(key, r);
  return r;
}

export interface RollResult {
  faces: number[];
  sum: number;
  max: number;
}

export function roll(dice: readonly DieSpec[], rng: Rng): RollResult {
  const faces: number[] = [];
  let sum = 0;
  for (const s of dice) {
    const d = parseDie(s);
    for (let i = 0; i < d.count; i++) {
      const v = rng.dice?.length ? Math.min(d.faces, Math.max(1, rng.dice.shift()!)) : 1 + nextInt(rng, d.faces);
      faces.push(v);
      sum += v;
    }
    sum += d.mod;
  }
  return { faces, sum, max: sumRange(dice).max };
}
