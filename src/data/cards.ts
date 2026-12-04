import type { CardDef } from "../core/types";

/**
 * 임시 로스터 (M1 동작 확인용). 최종 로스터는 M5에서 새로 설계한다.
 * 원칙: 비쌀수록 주사위는 작게, 방어 수는 약수가 적게.
 */
const list: CardDef[] = [
  // 유닛 · 저코스트: 큰 주사위, 약수 많은 방어 수
  { type: "unit", id: "natural", name: "자연수", cost: 1, rarity: 0, def: 48, die: "1d12", hp: 3, dmg: 1, effects: [] },
  { type: "unit", id: "multiple", name: "배수", cost: 1, rarity: 0, def: 40, die: "1d10", hp: 3, dmg: 1, effects: [] },
  { type: "unit", id: "composite", name: "합성수", cost: 2, rarity: 0, def: 30, die: "1d8", hp: 4, dmg: 1, effects: [] },
  { type: "unit", id: "parity", name: "홀짝", cost: 2, rarity: 0, def: 18, die: "1d8", hp: 4, dmg: 1, effects: ["even_ep"] },
  // 중코스트: d6, 효과 1~2
  { type: "unit", id: "pnt", name: "소수정리", cost: 3, rarity: 1, def: 25, die: "1d6", hp: 5, dmg: 1, effects: ["prime_extra"] },
  { type: "unit", id: "euler", name: "오일러", cost: 3, rarity: 1, def: 21, die: "1d6", hp: 5, dmg: 1, effects: ["square_heal", "high_dmg"] },
  // 고코스트: d4, 소수 방어
  { type: "unit", id: "dirichlet", name: "디리클레", cost: 4, rarity: 2, def: 23, die: "1d4", hp: 6, dmg: 2, effects: ["prime_stun"] },
  { type: "unit", id: "ramanujan", name: "라마누잔", cost: 5, rarity: 2, def: 29, die: "1d4", hp: 8, dmg: 2, effects: ["prime_extra", "hit_poison"] },

  // 주문 · 아군 강화
  { type: "spell", id: "contract", name: "축약", cost: 1, rarity: 1, target: "ally", ops: [{ op: "shrinkDie" }], text: "아군 주사위 한 단계 축소 (최소 d4)" },
  { type: "spell", id: "gcd_gate", name: "공약수의 문", cost: 1, rarity: 1, target: "ally", ops: [{ op: "transform", t: "notCoprime" }], text: "이번 턴: 합과 방어 수가 서로소가 아니어도 명중" },
  { type: "spell", id: "mpf_gate", name: "최소 소인수의 문", cost: 1, rarity: 1, target: "ally", ops: [{ op: "transform", t: "minPrimeMultiple" }], text: "이번 턴: 합이 방어 수의 최소 소인수의 배수여도 명중" },
  // 아군 보호
  { type: "spell", id: "reduce", name: "약분", cost: 1, rarity: 0, target: "ally", ops: [{ op: "reduceDef" }], text: "아군 방어 수 ÷ 최소 소인수 (합성수만)" },
  { type: "spell", id: "sq_shield", name: "제곱 방패", cost: 1, rarity: 0, target: "ally", ops: [{ op: "shield" }], text: "받는 합이 제곱수면 1회 무효" },
  { type: "spell", id: "taunt", name: "도발", cost: 1, rarity: 0, target: "ally", ops: [{ op: "taunt" }], text: "다음 적 턴, 적이 이 유닛만 노림" },
  // 적 약화
  { type: "spell", id: "expand", name: "확장", cost: 1, rarity: 0, target: "enemy", ops: [{ op: "growDie" }], text: "적 첫 주사위 한 단계 확장" },
  { type: "spell", id: "add_die", name: "덧셈", cost: 1, rarity: 0, target: "enemy", ops: [{ op: "addDie", die: "1d4" }], text: "적에게 1d4 추가 — 1의 열쇠를 잃음" },
  { type: "spell", id: "double", name: "배가", cost: 0, rarity: 0, target: "enemy", ops: [{ op: "multiplyDef", factor: 2 }], text: "적 방어 수 ×2 — 약수가 늘어남" },
  // 즉시
  { type: "spell", id: "insight", name: "직관", cost: 0, rarity: 0, target: "none", ops: [{ op: "draw", n: 1 }], exhaust: true, text: "1장 뽑기 · 소멸" },
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map((c) => [c.id, c]));

export const STARTER_DECK: string[] = ["natural", "natural", "multiple", "multiple", "composite", "double", "taunt", "insight"];
