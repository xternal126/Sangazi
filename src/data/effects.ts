import type { EffectDef } from "../core/types";

/**
 * 눈의 성질 효과. 공급(산판에 수를 더 놓음) · 변환(산판의 수를 바꿈) · 공명(산판을 읽음) · 직접 효과.
 * 대상에 거는 행동(피해·마비·독)은 명중해야 발동한다.
 */
const list: EffectDef[] = [
  // 공급
  { id: "dup", label: "이미 있는 수→하나 더", when: "any", action: { kind: "dupIfPresent" } },
  { id: "even_two", label: "짝수→2 놓기", when: "even", action: { kind: "place", n: 2 } },
  { id: "tri_next", label: "삼각수→다음 삼각수", when: "triangular", action: { kind: "nextTriangular" } },
  { id: "factor_roll", label: "합성수→소인수로 놓기", when: "composite", action: { kind: "factorRoll" } },
  { id: "fib_next", label: "피보나치 이웃→다음 항", when: "fibonacci", action: { kind: "fibNext" } },
  { id: "twin_place", label: "소수→쌍둥이 짝", when: "prime", action: { kind: "twinPrime" } },
  // 변환
  { id: "pow_merge", label: "거듭제곱→같은 수 합치기", when: "pow2", action: { kind: "mergePair" } },
  { id: "rama_split", label: "가장 큰 수 반으로", when: "any", action: { kind: "splitLargest" } },
  { id: "perfect_eat", label: "28의 약수 먹고 HP+1", when: "any", action: { kind: "eatDivisor", heal: 1 } },
  { id: "euler_eat", label: "명중→적의 수 먹고 독", when: "any", action: { kind: "eatEnemyPoison", n: 1 } },
  { id: "sieve_start", label: "턴 시작: 합성수 분해", when: "any", at: "turnStart", action: { kind: "startFactor" } },
  { id: "mersenne_start", label: "턴 시작: 2ⁿ→2ⁿ−1", when: "any", at: "turnStart", action: { kind: "startMersenne" } },
  // 공명
  { id: "odd_res", label: "홀수 명중→판의 홀수만큼 피해+", when: "odd", action: { kind: "resOddDamage", cap: 3 } },
  { id: "sq_guard", label: "판에 제곱수 2+→받는 피해−1", when: "any", at: "passive", action: { kind: "resSquareGuard", need: 2 } },
  { id: "sieve_stun", label: "소수 명중·판에 소수 3+→마비", when: "prime", action: { kind: "resPrimeStun", need: 3 } },
  { id: "gauss_run", label: "명중→연속 수 길이만큼 피해+", when: "any", action: { kind: "resRunDamage" } },
  // 직접 (주문 부여·적용)
  { id: "prime_extra", label: "소수→추가 공격", when: "prime", action: { kind: "extraAttack" } },
  { id: "prime_stun", label: "소수→마비", when: "prime", action: { kind: "stun" } },
  { id: "hit_poison", label: "명중→독 2", when: "any", action: { kind: "poison", n: 2 } },
  { id: "high_dmg", label: "큰 눈→피해+1", when: "high", action: { kind: "bonusDamage", n: 1 } },
];

export const EFFECTS: Record<string, EffectDef> = Object.fromEntries(list.map((e) => [e.id, e]));
