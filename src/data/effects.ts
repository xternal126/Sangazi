import type { EffectDef } from "../core/types";

/**
 * 눈의 성질 효과. 공급(산판에 수를 더 놓음) · 변환(산판의 수를 바꿈) · 공명(산판을 읽음) · 직접 효과.
 * label: 진영 유닛 칩용 짧은 이름. text: 카드 설명 (어떤 수를 · 언제 · 그 수가 어떻게 되는지).
 * 공격할 때 굴린 합은 늘 산판 맨 오른쪽에 놓인다. 효과는 그 다음에 적용된다.
 */
const list: EffectDef[] = [
  // 공급
  { id: "dup", label: "같은 수→하나 더", text: "공격할 때: 굴린 합과 같은 수가 이미 산판에 있었으면 굴린 합을 하나 더 놓는다", when: "any", action: { kind: "dupIfPresent" } },
  { id: "even_two", label: "짝수→2 추가", text: "공격할 때: 굴린 합이 짝수면 2를 하나 더 놓는다", when: "even", action: { kind: "place", n: 2 } },
  { id: "tri_next", label: "삼각수→다음 항", text: "공격할 때: 굴린 합이 삼각수(1·3·6·10…)면 다음 삼각수도 놓는다 (3 → 3과 6)", when: "triangular", action: { kind: "nextTriangular" } },
  { id: "factor_roll", label: "합성수→소인수로", text: "공격할 때: 굴린 합이 합성수면 그 수 대신 소인수들을 놓는다 (6 → 2와 3)", when: "composite", action: { kind: "factorRoll" } },
  { id: "fib_next", label: "피보나치→다음 항", text: "공격할 때: 굴린 합과 굴리기 전 산판 맨 오른쪽 수가 이웃한 피보나치 수면 다음 항도 놓는다 (맨 오른쪽 3, 굴림 5 → 5와 8)", when: "fibonacci", action: { kind: "fibNext" } },
  { id: "twin_place", label: "소수→쌍둥이 짝", text: "공격할 때: 굴린 합 p가 소수면 쌍둥이 짝(p+2, 소수가 아니면 p−2)도 놓는다 (5 → 5와 7)", when: "prime", action: { kind: "twinPrime" } },
  // 변환
  { id: "pow_merge", label: "2ⁿ→같은 수 합침", text: "공격할 때: 굴린 합이 1·2·4·8이면, 산판에서 같은 수 한 쌍(가장 큰 쌍)을 지우고 그 두 배를 하나 놓는다 (4·4 → 8)", when: "pow2", action: { kind: "mergePair" } },
  { id: "rama_split", label: "가장 큰 수 반으로", text: "공격할 때마다: 굴린 합을 놓은 뒤, 산판에서 가장 큰 수를 지우고 반씩 두 수로 놓는다 (13 → 6과 7)", when: "any", action: { kind: "splitLargest" } },
  { id: "perfect_eat", label: "28의 약수 먹기", text: "공격할 때마다: 산판에서 28의 약수(1·2·4·7·14) 중 가장 왼쪽 하나를 지우고 생명 +1", when: "any", action: { kind: "eatDivisor", heal: 1 } },
  { id: "euler_eat", label: "적의 수 먹고 독", text: "명중하면: 산판의 적의 수(빨강) 중 가장 왼쪽 하나를 지우고 대상에 독 1", when: "any", action: { kind: "eatEnemyPoison", n: 1 } },
  { id: "sieve_start", label: "턴 시작: 분해", text: "내 턴 시작마다: 산판의 합성수 중 가장 왼쪽 하나를 지우고 그 소인수들을 오른쪽 끝에 놓는다 (12 → 2·2·3)", when: "any", at: "turnStart", action: { kind: "startFactor" } },
  { id: "mersenne_start", label: "턴 시작: 2ⁿ−1", text: "내 턴 시작마다: 산판의 가장 큰 2의 거듭제곱(2 이상) 하나를 그 자리에서 1 줄인다 (8 → 7, 32 → 31)", when: "any", at: "turnStart", action: { kind: "startMersenne" } },
  // 공명
  { id: "odd_res", label: "홀수 명중→피해+", text: "홀수로 명중하면: 산판의 홀수 개수만큼 피해 + (방금 놓은 수 포함, 최대 +3). 산판의 수는 그대로", when: "odd", action: { kind: "resOddDamage", cap: 3 } },
  { id: "sq_guard", label: "제곱수 2+→피해−1", text: "산판에 제곱수(1·4·9·16…)가 2개 이상 있는 동안 받는 피해 −1", when: "any", at: "passive", action: { kind: "resSquareGuard", need: 2 } },
  { id: "sieve_stun", label: "소수 3+→마비", text: "소수로 명중했을 때 산판에 소수가 3개 이상이면(방금 놓은 수 포함) 대상의 다음 행동을 막는다", when: "prime", action: { kind: "resPrimeStun", need: 3 } },
  { id: "gauss_run", label: "연속 수→피해+", text: "명중하면: 산판에서 가장 길게 이어지는 연속한 수의 길이 −1만큼 피해 + (1·2·3·4 → +3). 산판의 수는 그대로", when: "any", action: { kind: "resRunDamage" } },
  // 직접 (주문 부여·적)
  { id: "prime_extra", label: "소수→추가 공격", text: "굴린 합이 소수면 한 번 더 공격 (턴당 최대 2번)", when: "prime", action: { kind: "extraAttack" } },
  { id: "prime_stun", label: "소수→마비", text: "소수로 명중하면 대상의 다음 행동을 막는다", when: "prime", action: { kind: "stun" } },
  { id: "hit_poison", label: "명중→독 2", text: "명중하면 대상에 독 2 (턴마다 1 피해)", when: "any", action: { kind: "poison", n: 2 } },
  { id: "high_dmg", label: "큰 눈→피해+1", text: "굴린 합이 상위 ¼이고 명중하면 피해 +1", when: "high", action: { kind: "bonusDamage", n: 1 } },
];

export const EFFECTS: Record<string, EffectDef> = Object.fromEntries(list.map((e) => [e.id, e]));
