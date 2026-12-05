import type { CardDef } from "../core/types";

/**
 * 카드 로스터.
 * 유닛: 비쌀수록 주사위는 작게(d12→d4), 방어 수는 약수가 적게(60→소수).
 * 주문: 아군 강화 / 아군 보호 / 적 약화 / 즉시.
 */
const list: CardDef[] = [
  // ── 유닛 · 일반: 큰 주사위, 약수 많은 방어 수 (덱 채우기)
  { type: "unit", id: "sangaji", name: "산가지", cost: 1, rarity: 0, def: 60, die: "1d12", hp: 3, dmg: 1, effects: [] },
  { type: "unit", id: "jupan", name: "주판", cost: 1, rarity: 0, def: 36, die: "1d10", hp: 4, dmg: 1, effects: [] },
  { type: "unit", id: "even", name: "짝수", cost: 2, rarity: 0, def: 40, die: "1d8", hp: 5, dmg: 1, effects: ["even_ep"] },
  { type: "unit", id: "odd", name: "홀수", cost: 2, rarity: 0, def: 45, die: "1d8", hp: 4, dmg: 1, effects: ["odd_dmg"] },
  { type: "unit", id: "square", name: "제곱수", cost: 2, rarity: 0, def: 49, die: "1d8", hp: 4, dmg: 1, effects: ["square_heal"] },
  // ── 유닛 · 고급: d6, 효과로 개성
  { type: "unit", id: "euclid", name: "유클리드", cost: 3, rarity: 1, def: 35, die: "1d6", hp: 5, dmg: 1, effects: ["prime_extra"] },
  { type: "unit", id: "sieve", name: "에라토스테네스의 체", cost: 3, rarity: 1, def: 26, die: "1d6", hp: 5, dmg: 1, effects: ["prime_stun"] },
  { type: "unit", id: "perfect", name: "완전수", cost: 3, rarity: 1, def: 28, die: "1d6", hp: 7, dmg: 1, effects: ["hit_heal"] },
  { type: "unit", id: "fibo", name: "피보나치", cost: 3, rarity: 1, def: 34, die: "1d6", hp: 5, dmg: 1, effects: ["fib_dmg"] },
  { type: "unit", id: "factor", name: "소인수분해", cost: 3, rarity: 1, def: 22, die: "1d6", hp: 5, dmg: 1, effects: ["even_ep", "high_dmg"] },
  // ── 유닛 · 희귀: d4, 소수 또는 약수 적은 방어 수 (결정타·보스 대응)
  { type: "unit", id: "gauss", name: "가우스", cost: 4, rarity: 2, def: 29, die: "1d4", hp: 6, dmg: 2, effects: ["prime_extra"] },
  { type: "unit", id: "euler", name: "오일러", cost: 4, rarity: 2, def: 23, die: "1d4", hp: 6, dmg: 1, effects: ["hit_poison", "prime_stun"] },
  { type: "unit", id: "fermat", name: "페르마", cost: 4, rarity: 2, def: 17, die: "1d4", hp: 7, dmg: 2, effects: ["square_heal"] },
  { type: "unit", id: "mersenne", name: "메르센 소수", cost: 5, rarity: 2, def: 127, die: "1d4", hp: 8, dmg: 3, effects: ["high_dmg"] },
  { type: "unit", id: "ramanujan", name: "라마누잔", cost: 5, rarity: 2, def: 1729, die: "1d4", hp: 9, dmg: 2, effects: ["prime_extra", "hit_poison"] },

  // ── 주문 · 아군 강화
  { type: "spell", id: "contract", name: "축약", cost: 1, rarity: 1, target: "ally", ops: [{ op: "shrinkDie" }], text: "아군 주사위 한 단계 축소 (최소 d4) · 이번 전투" },
  { type: "spell", id: "gcd_gate", name: "공약수의 문", cost: 1, rarity: 1, target: "ally", ops: [{ op: "transform", t: "notCoprime" }], text: "이번 턴: 합과 방어 수가 서로소가 아니어도 명중" },
  { type: "spell", id: "mpf_gate", name: "최소 소인수의 문", cost: 0, rarity: 1, target: "ally", ops: [{ op: "transform", t: "minPrimeMultiple" }], text: "이번 턴: 합이 방어 수의 최소 소인수의 배수여도 명중" },
  { type: "spell", id: "bless", name: "소수의 축복", cost: 2, rarity: 2, target: "ally", ops: [{ op: "grantEffect", effect: "prime_extra" }], text: "이번 전투: 소수가 나오면 추가 공격" },
  { type: "spell", id: "descent", name: "무한강하법", cost: 2, rarity: 2, target: "ally", ops: [{ op: "shrinkDie" }, { op: "transform", t: "notCoprime" }], text: "주사위 한 단계 축소 + 이번 턴 서로소가 아니어도 명중" },
  // ── 주문 · 아군 보호
  { type: "spell", id: "reduce", name: "약분", cost: 1, rarity: 0, target: "ally", ops: [{ op: "reduceDef" }], text: "아군 방어 수 ÷ 최소 소인수 (합성수만) — 약수가 줄어 맞기 어려워짐" },
  { type: "spell", id: "sq_shield", name: "제곱 방패", cost: 1, rarity: 0, target: "ally", ops: [{ op: "shield" }], text: "받는 합이 제곱수면 1회 무효" },
  { type: "spell", id: "taunt", name: "도발", cost: 1, rarity: 0, target: "ally", ops: [{ op: "taunt" }], text: "다음 적 턴, 적이 이 유닛만 노림" },
  { type: "spell", id: "oath", name: "불멸의 서약", cost: 1, rarity: 1, target: "ally", ops: [{ op: "revive" }], text: "다음 치명상을 HP 1로 버팀" },
  // ── 주문 · 적 약화
  { type: "spell", id: "double", name: "배가", cost: 1, rarity: 0, target: "enemy", ops: [{ op: "multiplyDef", factor: 2 }], text: "적 방어 수 ×2 — 약수가 늘어남" },
  { type: "spell", id: "triple", name: "세제곱근의 역", cost: 1, rarity: 1, target: "enemy", ops: [{ op: "multiplyDef", factor: 3 }], text: "적 방어 수 ×3 — 3의 배수 열쇠가 생김" },
  { type: "spell", id: "add_die", name: "덧셈", cost: 1, rarity: 0, target: "enemy", ops: [{ op: "addDie", die: "1d4" }], text: "적에게 1d4 추가 — 1의 열쇠를 잃음" },
  { type: "spell", id: "expand", name: "확장", cost: 1, rarity: 0, target: "enemy", ops: [{ op: "growDie" }], text: "적 첫 주사위 한 단계 확장" },
  // ── 주문 · 즉시
  { type: "spell", id: "insight", name: "직관", cost: 0, rarity: 0, target: "none", ops: [{ op: "draw", n: 1 }], exhaust: true, text: "1장 뽑기 · 소멸" },
  { type: "spell", id: "induction", name: "귀납법", cost: 0, rarity: 1, target: "none", ops: [{ op: "draw", n: 2 }], exhaust: true, text: "2장 뽑기 · 소멸" },
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map((c) => [c.id, c]));

export const STARTER_DECK: string[] = ["sangaji", "sangaji", "jupan", "jupan", "even", "double", "taunt", "insight"];
