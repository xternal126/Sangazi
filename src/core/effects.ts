import { DieSpec, distribution, sumRange } from "./dice";
import { judge, Transform } from "./judge";
import { isFibonacci, isPrime, isSquare } from "./numtheory";
import type { Condition, EffectDef } from "./types";

/** 굴림 합이 조건을 만족하는가. max는 합의 최댓값 (큰 눈 판정용) */
export function conditionHolds(cond: Condition, sum: number, max: number): boolean {
  switch (cond) {
    case "any":
      return true;
    case "prime":
      return isPrime(sum);
    case "even":
      return sum % 2 === 0;
    case "odd":
      return sum % 2 !== 0;
    case "square":
      return isSquare(sum);
    case "high":
      return sum > max * 0.75; // 상위 ¼
    case "fibonacci":
      return isFibonacci(sum);
  }
}

/** 이 효과가 명중을 필요로 하는가 (대상에 거는 행동은 항상 명중 필요) */
export function requiresHit(e: EffectDef): boolean {
  const k = e.action.kind;
  return !!e.onHit || k === "bonusDamage" || k === "stun" || k === "poison";
}

export function effectTriggers(e: EffectDef, sum: number, max: number, hit: boolean): boolean {
  if (requiresHit(e) && !hit) return false;
  return conditionHolds(e.when, sum, max);
}

/**
 * 효과의 실제 발동률. def를 주면 명중이 필요한 효과는 명중 확률까지 반영한다.
 * 설계 원칙: 대략 20% 미만이면 재검토.
 */
export function triggerProb(
  e: EffectDef,
  dice: readonly DieSpec[],
  def?: number,
  transforms: readonly Transform[] = [],
): number {
  const { weights, total } = distribution(dice);
  const { max } = sumRange(dice);
  let p = 0;
  for (const [v, w] of weights) {
    const hit = def === undefined ? true : judge(v, def, transforms);
    if (effectTriggers(e, v, max, hit)) p += w;
  }
  return p / total;
}

/** 조건만의 확률 (명중 무관) */
export function conditionProb(cond: Condition, dice: readonly DieSpec[]): number {
  const { weights, total } = distribution(dice);
  const { max } = sumRange(dice);
  let p = 0;
  for (const [v, w] of weights) if (conditionHolds(cond, v, max)) p += w;
  return p / total;
}
