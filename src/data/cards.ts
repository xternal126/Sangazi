import type { CardDef } from "../core/types";

/**
 * 카드 로스터 (산판 개편안).
 * 유닛: 비쌀수록 주사위는 작게(d12→d4), 방어 수는 약수가 적게. 효과는 산판에 수를 공급·변환·공명.
 * 주문: 산판의 수로 비용을 낸다. 무료는 도발·직관뿐.
 */
const list: CardDef[] = [
  // ── 유닛 · 일반 (d8~d12): 수의 양과 크기
  { type: "unit", id: "sangaji", name: "산가지", cost: 1, rarity: 0, def: 60, die: "1d12", hp: 3, dmg: 1, effects: [] },
  { type: "unit", id: "jupan", name: "주판알", cost: 1, rarity: 0, def: 36, die: "1d10", hp: 4, dmg: 1, effects: ["dup"] },
  { type: "unit", id: "even", name: "짝수 기사", cost: 2, rarity: 0, def: 40, die: "1d8", hp: 5, dmg: 1, effects: ["even_two"] },
  { type: "unit", id: "odd", name: "홀수 궁수", cost: 2, rarity: 0, def: 45, die: "1d8", hp: 4, dmg: 1, effects: ["odd_res"] },
  { type: "unit", id: "square", name: "제곱 방패병", cost: 2, rarity: 0, def: 49, die: "1d8", hp: 5, dmg: 1, effects: ["sq_guard"] },
  { type: "unit", id: "surveyor", name: "측량사", cost: 2, rarity: 0, def: 45, die: "1d8", hp: 4, dmg: 1, effects: ["tri_next"] },
  // ── 유닛 · 고급 (d6): 계열 엔진
  { type: "unit", id: "factor", name: "소인수분해", cost: 3, rarity: 1, def: 30, die: "1d6", hp: 5, dmg: 1, effects: ["factor_roll"] },
  { type: "unit", id: "sieve", name: "에라토스테네스", cost: 3, rarity: 1, def: 26, die: "1d6", hp: 5, dmg: 1, effects: ["sieve_start", "sieve_stun"] },
  { type: "unit", id: "fibo", name: "피보나치", cost: 3, rarity: 1, def: 34, die: "1d6", hp: 5, dmg: 1, effects: ["fib_next"] },
  { type: "unit", id: "power", name: "거듭제곱", cost: 3, rarity: 1, def: 32, die: "1d6", hp: 5, dmg: 1, effects: ["pow_merge"] },
  { type: "unit", id: "twin", name: "쌍둥이", cost: 3, rarity: 1, def: 35, die: "1d6", hp: 5, dmg: 1, effects: ["twin_place"] },
  // ── 유닛 · 희귀 (d4): 보상·다리
  { type: "unit", id: "perfect", name: "완전수", cost: 4, rarity: 2, def: 28, die: "1d4", hp: 7, dmg: 1, effects: ["perfect_eat"] },
  { type: "unit", id: "gauss", name: "가우스", cost: 4, rarity: 2, def: 29, die: "1d4", hp: 6, dmg: 2, effects: ["gauss_run"] },
  { type: "unit", id: "euler", name: "오일러", cost: 4, rarity: 2, def: 23, die: "1d4", hp: 6, dmg: 1, effects: ["euler_eat"] },
  { type: "unit", id: "mersenne", name: "메르센", cost: 5, rarity: 2, def: 127, die: "1d4", hp: 8, dmg: 3, effects: ["mersenne_start"] },
  { type: "unit", id: "ramanujan", name: "라마누잔", cost: 5, rarity: 2, def: 1729, die: "1d4", hp: 9, dmg: 2, effects: ["rama_split"] },

  // ── 주문 · 산판 조작
  { type: "spell", id: "factorize", name: "분해", rarity: 0, target: "none", pay: { kind: "class", cls: "composite", count: 1 }, ops: [{ op: "placeFactors" }], text: "합성수 하나를 연소하고 그 소인수들을 추가 (12→2·2·3)" },
  { type: "spell", id: "twice", name: "두 배", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 1 }, ops: [{ op: "placeDouble" }], text: "수 하나를 연소하고 그 두 배를 추가 (결과 999 이하)" },
  { type: "spell", id: "sum", name: "덧셈", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 2 }, ops: [{ op: "placeSum" }], text: "수 두 개를 연소하고 그 합을 추가 (결과 999 이하)" },
  { type: "spell", id: "squaring", name: "제곱", rarity: 1, target: "none", pay: { kind: "class", cls: "any", count: 1, min: 2, max: 31 }, ops: [{ op: "placeSquare" }], text: "2~31인 수 n 하나를 연소하고 n²을 추가" },
  { type: "spell", id: "mirror", name: "거울", rarity: 1, target: "none", pay: { kind: "class", cls: "big", count: 1 }, ops: [{ op: "placeReverse" }], text: "10 이상인 수 하나를 연소하고 자릿수를 뒤집어 추가 (13→31, 20→2). 뒤집어도 같은 수면 사용 불가" },
  { type: "spell", id: "stroke", name: "한 획", rarity: 0, target: "none", pay: { kind: "class", cls: "odd", count: 1, min: 3 }, ops: [{ op: "placeN", n: 1, count: 2 }], exhaust: true, text: "3 이상인 홀수 하나를 연소하고 1을 두 개 추가" },
  { type: "spell", id: "bundle", name: "산가지 묶음", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 2 }, keep: true, ops: [{ op: "pin" }], text: "산판의 수 두 개를 골라 고정. 연소하지 않고, 산판이 가득 차도 밀려나지 않음" },
  { type: "spell", id: "widen", name: "판 넓히기", rarity: 1, target: "none", pay: { kind: "class", cls: "square", count: 2 }, ops: [{ op: "boardPlus" }], exhaust: true, text: "제곱수 두 개를 연소하고 이번 전투 동안 산판 +1칸" },
  { type: "spell", id: "cleanup", name: "정리", rarity: 0, target: "none", pay: { kind: "all", min: 4 }, ops: [{ op: "draw", n: 2 }], exhaust: true, text: "산판의 수를 모두 연소하고(4개 이상일 때만) 2장 뽑기" },
  // ── 주문 · 즉시
  { type: "spell", id: "insight", name: "직관", rarity: 0, target: "none", pay: { kind: "free" }, ops: [{ op: "draw", n: 1 }], exhaust: true, text: "1장 뽑기" },
  { type: "spell", id: "induction", name: "귀납법", rarity: 1, target: "none", pay: { kind: "run", len: 3 }, ops: [{ op: "draw", n: 3 }], text: "연속한 수 세 개(예 4·5·6)를 연소하고 3장 뽑기" },
  // ── 주문 · 아군 강화
  { type: "spell", id: "contract", name: "축약", rarity: 1, target: "ally", pay: { kind: "class", cls: "even", count: 1 }, ops: [{ op: "shrinkDie" }], text: "짝수 하나를 연소하고 아군 하나의 주사위를 한 단계 축소 (d8→d6, 최소 d4)" },
  { type: "spell", id: "gcd_gate", name: "공약수의 문", rarity: 2, target: "ally", pay: { kind: "class", cls: "prime", count: 1 }, ops: [{ op: "transform", t: "notCoprime" }], text: "소수 하나를 연소. 이번 턴 동안 아군 하나는 주사윗값과 대상 방어 수에 1이 아닌 공약수가 있어도 적중" },
  { type: "spell", id: "bless", name: "소수의 축복", rarity: 1, target: "ally", pay: { kind: "class", cls: "prime", count: 2 }, ops: [{ op: "grantEffect", effect: "prime_extra" }], text: "소수 두 개를 연소(같은 수도 됨). 아군 하나가 '<공격 시> 주사윗값이 소수면 한 번 더 공격'을 얻음" },
  { type: "spell", id: "twin_star", name: "쌍둥이 별", rarity: 1, target: "ally", pay: { kind: "twin" }, ops: [{ op: "bonusAttack" }], text: "차이가 2인 소수 쌍(예 5·7)을 연소하고, 이번 턴 아군 하나의 공격 +1회" },
  { type: "spell", id: "key", name: "열쇠 꺼내기", rarity: 2, target: "ally", pay: { kind: "class", cls: "any", count: 1, min: 2 }, ops: [{ op: "setKey" }], text: "2 이상인 수 n 하나를 연소. 아군 하나의 다음 공격은 굴리지 않고 주사윗값을 n으로 정하며, 이 값은 산판에 추가하지 않음" },
  // ── 주문 · 아군 보호
  { type: "spell", id: "taunt", name: "도발", rarity: 0, target: "ally", pay: { kind: "free" }, ops: [{ op: "taunt" }], text: "다음 적 턴에 적이 이 아군만 노림" },
  { type: "spell", id: "reduce", name: "약분", rarity: 0, target: "ally", pay: { kind: "class", cls: "any", count: 1, min: 2 }, ops: [{ op: "divideDef" }], text: "2 이상인 수 n 하나를 연소하고 아군 하나의 방어 수를 n으로 나눔 (나눠떨어질 때만)" },
  { type: "spell", id: "sq_shield", name: "제곱 방패", rarity: 0, target: "ally", pay: { kind: "class", cls: "square", count: 1, min: 4 }, ops: [{ op: "armorSqrt" }], text: "4 이상인 제곱수 n 하나를 연소하고 아군 하나에 보호막 +√n (9→3). 보호막은 받는 피해를 먼저 막음" },
  { type: "spell", id: "oath", name: "불멸의 서약", rarity: 2, target: "ally", pay: { kind: "pair" }, ops: [{ op: "revive" }], text: "같은 수 두 개를 연소. 아군 하나가 다음 치명상을 생명 1로 버팀" },
  // ── 주문 · 적 약화
  { type: "spell", id: "double", name: "배가", rarity: 0, target: "enemy", pay: { kind: "class", cls: "pow2", count: 1, min: 2 }, ops: [{ op: "multiplyDef" }], text: "2 이상인 2의 거듭제곱 n 하나를 연소하고 적 하나의 방어 수 ×n (최대 1000)" },
  { type: "spell", id: "expand", name: "확장", rarity: 0, target: "enemy", pay: { kind: "class", cls: "odd", count: 2 }, ops: [{ op: "growDie" }], text: "홀수 두 개를 연소하고 적 하나의 첫 주사위를 한 단계 확대 (d6→d8)" },
  { type: "spell", id: "add_die", name: "덧붙이기", rarity: 1, target: "enemy", pay: { kind: "sum", min: 12 }, ops: [{ op: "addDie", die: "1d4" }], text: "합이 12 이상이 되도록 수들을 연소하고 적 하나에 주사위 1d4 추가 (최대 3개)" },
  { type: "spell", id: "counter", name: "되받아치기", rarity: 0, target: "enemy", pay: { kind: "class", cls: "enemy", count: 1 }, ops: [{ op: "stunIfDivides" }], text: "적의 수(빨강) n 하나를 연소. n이 적 하나의 방어 수의 약수면 그 적 마비" },
  // ── 주문 · 결정타
  { type: "spell", id: "sieve_all", name: "체 거르기", rarity: 2, target: "none", pay: { kind: "class", cls: "prime", count: 3, distinct: true }, ops: [{ op: "damageAll", n: 2, stunPrime: true }], text: "서로 다른 소수 세 개를 연소하고 모든 적에게 피해 2. 방어 수가 소수인 적은 마비" },
  { type: "spell", id: "spiral", name: "피보나치 나선", rarity: 1, target: "enemy", pay: { kind: "fibRun", len: 3 }, ops: [{ op: "damage", n: 1, addMinPaid: true }], text: "연속한 피보나치 수 세 개(예 2·3·5)를 연소하고 적 하나에게 피해 (연소한 수 중 가장 작은 수 + 1)" },
  { type: "spell", id: "law", name: "대수의 법칙", rarity: 1, target: "enemy", pay: { kind: "sum", min: 30 }, ops: [{ op: "damage", n: 3 }], text: "합이 30 이상이 되도록 수들을 연소하고 적 하나에게 피해 3" },
];

export const CARDS: Record<string, CardDef> = Object.fromEntries(list.map((c) => [c.id, c]));

export const STARTER_DECK: string[] = ["sangaji", "sangaji", "jupan", "jupan", "even", "double", "twice", "taunt"];

/** 연습 전투용 시험 덱 (가독성 점검: 산판이 저절로 바뀌고 관계형 비용이 많은 덱) */
export const TEST_DECK: string[] = [
  "sieve", "factor", "fibo", "ramanujan", "jupan",
  "key", "spiral", "induction", "counter", "bundle", "reduce", "sieve_all",
];
