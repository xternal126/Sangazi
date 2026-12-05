import type { EffectDef } from "../core/types";

/** 눈의 성질 효과. 대상에 거는 행동(피해·마비·독)은 명중해야 발동한다. */
const list: EffectDef[] = [
  { id: "prime_extra", label: "소수→추가 공격", when: "prime", action: { kind: "extraAttack" } },
  { id: "even_ep", label: "짝수→EP+1", when: "even", action: { kind: "gainEp", n: 1 } },
  { id: "square_heal", label: "제곱수→HP+1", when: "square", action: { kind: "heal", n: 1 } },
  { id: "high_dmg", label: "큰 눈(상위¼)→피해+1", when: "high", action: { kind: "bonusDamage", n: 1 } },
  { id: "odd_dmg", label: "홀수→피해+1", when: "odd", action: { kind: "bonusDamage", n: 1 } },
  { id: "fib_dmg", label: "피보나치 수→피해+1", when: "fibonacci", action: { kind: "bonusDamage", n: 1 } },
  { id: "prime_stun", label: "소수→마비", when: "prime", action: { kind: "stun" } },
  { id: "hit_poison", label: "명중→독 2", when: "any", action: { kind: "poison", n: 2 } },
  { id: "hit_heal", label: "명중→HP+1", when: "any", onHit: true, action: { kind: "heal", n: 1 } },
];

export const EFFECTS: Record<string, EffectDef> = Object.fromEntries(list.map((e) => [e.id, e]));
