import type { EffectDef } from "../core/types";

/**
 * 눈의 성질 효과. 공급(산판에 수를 더 놓음) · 변환(산판의 수를 바꿈) · 공명(산판을 읽음) · 직접 효과.
 * label: 진영 유닛 칩용 짧은 이름. text: 카드 설명 (어떤 수를 · 언제 · 그 수가 어떻게 되는지).
 * 공격할 때 굴린 합은 늘 산판 맨 오른쪽에 놓인다. 효과는 그 다음에 적용된다.
 */
const list: EffectDef[] = [
  // 공급
  { id: "dup", label: "같은 수→하나 더", text: "굴리기 전 산판에 주사윗값과 같은 수가 있었으면 주사윗값을 하나 더 추가", when: "any", action: { kind: "dupIfPresent" } },
  { id: "even_two", label: "짝수→2 추가", text: "주사윗값이 짝수면 2 추가", when: "even", action: { kind: "place", n: 2 } },
  { id: "tri_next", label: "삼각수→다음 항", text: "주사윗값이 삼각수(1·3·6·10…)면 다음 삼각수 추가 (3→6)", when: "triangular", action: { kind: "nextTriangular" } },
  { id: "factor_roll", label: "합성수→소인수로", text: "주사윗값이 합성수면 주사윗값 대신 소인수들을 추가 (6→2·3)", when: "composite", action: { kind: "factorRoll" } },
  { id: "fib_next", label: "피보나치→다음 항", text: "굴리기 전 산판 맨 오른쪽 수와 주사윗값이 이웃한 피보나치 수면 다음 항 추가 (3, 5→8)", when: "fibonacci", action: { kind: "fibNext" } },
  { id: "twin_place", label: "소수→쌍둥이 짝", text: "주사윗값 p가 소수면 p+2를 추가 (p+2가 소수가 아니면 p−2) (5→7)", when: "prime", action: { kind: "twinPrime" } },
  // 변환
  { id: "pow_merge", label: "2ⁿ→같은 수 합침", text: "주사윗값이 1·2·4·8이면 산판에서 같은 수 쌍 중 가장 큰 쌍을 제거하고 그 두 배를 추가 (4·4→8). 쌍이 없으면 효과 없음", when: "pow2", action: { kind: "mergePair" } },
  { id: "rama_split", label: "가장 큰 수 반으로", text: "산판에서 2 이상인 가장 큰 수를 제거하고 반씩 둘로 나눠 추가 (13→6·7)", when: "any", action: { kind: "splitLargest" } },
  { id: "perfect_eat", label: "28의 약수 먹기", text: "산판 왼쪽부터 28의 약수(1·2·4·7·14) 하나를 제거하고 생명 +1 (최대 생명까지)", when: "any", action: { kind: "eatDivisor", heal: 1 } },
  { id: "euler_eat", label: "적의 수 먹고 독", text: "산판 왼쪽부터 적의 수(빨강) 하나를 제거하고 대상에 독 1", when: "any", action: { kind: "eatEnemyPoison", n: 1 } },
  { id: "sieve_start", label: "턴 시작: 분해", text: "산판 왼쪽부터 합성수 하나를 제거하고 그 소인수들을 맨 오른쪽에 추가 (12→2·2·3)", when: "any", at: "turnStart", action: { kind: "startFactor" } },
  { id: "mersenne_start", label: "턴 시작: 2ⁿ−1", text: "산판에서 2 이상인 가장 큰 2의 거듭제곱을 그 자리에서 1 줄임 (8→7)", when: "any", at: "turnStart", action: { kind: "startMersenne" } },
  // 공명
  { id: "odd_res", label: "홀수 명중→피해+", text: "주사윗값이 홀수면 피해 + 산판의 홀수 개수 (방금 추가한 수 포함, 최대 +3)", when: "odd", action: { kind: "resOddDamage", cap: 3 } },
  { id: "sq_guard", label: "제곱수 2+→피해−1", text: "산판에 제곱수(1·4·9…)가 2개 이상이면 받는 피해 −1", when: "any", at: "passive", action: { kind: "resSquareGuard", need: 2 } },
  { id: "sieve_stun", label: "소수 3+→마비", text: "주사윗값이 소수이고 산판에 소수가 3개 이상이면(방금 추가한 수 포함) 대상 마비", when: "prime", action: { kind: "resPrimeStun", need: 3 } },
  { id: "gauss_run", label: "연속 수→피해+", text: "피해 + (산판에서 가장 긴 연속한 수의 길이 − 1). 예: 1·2·3·4가 있으면 +3", when: "any", action: { kind: "resRunDamage" } },
  // 직접 (주문 부여·적)
  { id: "prime_extra", label: "소수→추가 공격", text: "주사윗값이 소수면 한 번 더 공격", when: "prime", action: { kind: "extraAttack" } },
  { id: "prime_stun", label: "소수→마비", text: "주사윗값이 소수면 대상 마비", when: "prime", action: { kind: "stun" } },
  { id: "hit_poison", label: "명중→독 2", text: "대상에 독 2 (턴마다 1 피해)", when: "any", action: { kind: "poison", n: 2 } },
  { id: "high_dmg", label: "큰 눈→피해+1", text: "주사윗값이 상위 ¼이면 피해 +1", when: "high", action: { kind: "bonusDamage", n: 1 } },
];

export const EFFECTS: Record<string, EffectDef> = Object.fromEntries(list.map((e) => [e.id, e]));
