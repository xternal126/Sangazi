import { DieSpec, distribution, sumRange } from "./dice";
import { divisors, gcd, minPrimeFactor } from "./numtheory";

/**
 * 판정 변환. 모두 기본 판정(약수)에 OR로 더해지므로 명중 집합을 넓히기만 한다.
 * - minPrimeMultiple: 합이 방어 수의 최소 소인수의 배수여도 명중
 * - notCoprime: 합과 방어 수가 서로소가 아니면 명중
 */
export type Transform = "minPrimeMultiple" | "notCoprime";

export const TRANSFORMS: Record<Transform, (sum: number, def: number) => boolean> = {
  minPrimeMultiple: (sum, def) => def >= 2 && sum % minPrimeFactor(def) === 0,
  notCoprime: (sum, def) => gcd(sum, def) > 1,
};

/** 기본 판정: 합이 방어 수의 약수 */
export function isDivisorHit(sum: number, def: number): boolean {
  return sum > 0 && def % sum === 0;
}

export function judge(sum: number, def: number, transforms: readonly Transform[] = []): boolean {
  if (sum <= 0) return false;
  if (isDivisorHit(sum, def)) return true;
  return transforms.some((t) => TRANSFORMS[t](sum, def));
}

/** 명중 확률 (정확한 분포로 계산) */
export function hitProb(dice: readonly DieSpec[], def: number, transforms: readonly Transform[] = []): number {
  const { weights, total } = distribution(dice);
  let h = 0;
  for (const [v, w] of weights) if (judge(v, def, transforms)) h += w;
  return h / total;
}

/** 명중하는 합의 집합 (사정거리 안) */
export function hittingSums(dice: readonly DieSpec[], def: number, transforms: readonly Transform[] = []): number[] {
  const { min, max } = sumRange(dice);
  const out: number[] = [];
  for (let s = Math.max(1, min); s <= max; s++) if (judge(s, def, transforms)) out.push(s);
  return out;
}

/** 방어 수의 약수 중 주사위 합 범위 안에 있는 것 (UI의 초록 칩) */
export function divisorsInRange(dice: readonly DieSpec[], def: number): number[] {
  const { min, max } = sumRange(dice);
  return divisors(def).filter((d) => d >= min && d <= max);
}
