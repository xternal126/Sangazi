/**
 * v4 로스터 (docs/v4.md 기준안). 수치는 자리표시값.
 * 조정안은 ADJ로 따로 만들어 코드 수정 없이 바꿔 돌린다.
 */
import type { EnemyDef, SpellDef, UnitDef, V4Content, Zone } from "../../core/v4/types";

/** 일격 (12.13): 유닛마다 산판의 수를 다르게 바꿔 공격. drop = 예전 기술이 공격이라 일격으로 옮기고 기술은 없앰 */
type StrikeDef = { strike: UnitDef["strike"]; strikeText: string; strikeAp: number; drop?: boolean };
const STRIKES: Record<string, StrikeDef> = {
  sangaji: { strike: { cost: { fam: "any", count: 1 }, ops: [{ op: "atk", f: "pm" }] }, strikeText: "산판의 수 1개 → 그대로 또는 ±1로 공격", strikeAp: 1 },
  splitter: { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atkSplit" }] }, strikeText: "산판의 합성수 1개 → 가장 작은 소인수와 몫으로 나누어 각각 공격 (12 → 2, 6)", strikeAp: 2 },
  abacus: { strike: { cost: { fam: "any", count: 2 }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 2개 → 합으로 공격", strikeAp: 1 },
  wall: { strike: { cost: { fam: "any", count: 1 }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 수 1개 → 그대로 공격", strikeAp: 1 },
  evenknight: { strike: { cost: { fam: "any", count: 1 }, ops: [{ op: "atk", f: "double" }] }, strikeText: "산판의 수 1개 → ×2로 공격", strikeAp: 1, drop: true },
  doubler: { strike: { cost: { fam: "pow2", count: 2 }, ops: [{ op: "atk", f: "product" }] }, strikeText: "산판의 2ⁿ 두 개 → 곱으로 공격", strikeAp: 2 },
  mersenne: { strike: { cost: { fam: "pow2", count: 1 }, ops: [{ op: "atk", f: "minus1" }] }, strikeText: "산판의 2ⁿ 1개 → 2ⁿ−1로 공격", strikeAp: 2, drop: true },
  sieve: { strike: { cost: { fam: "composite", count: 1 }, ops: [{ op: "atk", f: "maxPF" }] }, strikeText: "산판의 합성수 1개 → 가장 큰 소인수로 공격 (12 → 3)", strikeAp: 1 },
  twin: { strike: { cost: { fam: "prime", count: 1 }, ops: [{ op: "atk", f: "plus2" }] }, strikeText: "산판의 소수 p 1개 → p+2로 공격 (11 → 13)", strikeAp: 1, drop: true },
  euclid: { strike: { cost: { fam: "prime", count: [1, 4] }, ops: [{ op: "atk", f: "productPlus1" }] }, strikeText: "산판의 소수 최대 4개 → 곱 + 1로 공격 (2·3·3·7 → 127)", strikeAp: 3, drop: true },
  sqshield: { strike: { cost: { fam: "square", count: 1, min: 4 }, ops: [{ op: "atk", f: "sqrt" }] }, strikeText: "산판의 제곱수 1개 → 제곱근으로 공격 (36 → 6)", strikeAp: 1 },
  pythagoras: { strike: { cost: { fam: "any", count: 2, max: 12 }, ops: [{ op: "atk", f: "sqSum" }] }, strikeText: "산판의 수 2개(≤12) a, b → a²+b²로 공격", strikeAp: 2 },
  lagrange: { strike: { cost: { fam: "square", count: [1, 4] }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 제곱수 최대 4개 → 합으로 공격", strikeAp: 2, drop: true },
  surveyor: { strike: { cost: { fam: "any", count: 1, max: 15 }, ops: [{ op: "atk", f: "tri" }] }, strikeText: "산판의 수 n(≤15) 1개 → n번째 삼각수로 공격 (4 → 10)", strikeAp: 1 },
  pascal: { strike: { cost: { fam: "tri", count: 2 }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 삼각수 2개 → 합으로 공격", strikeAp: 1 },
  gauss: { strike: { cost: { fam: "tri", count: [1, 3] }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 삼각수 최대 3개 → 합으로 공격", strikeAp: 2, drop: true },
  rabbit: { strike: { cost: { fam: "fib", count: 1, min: 2 }, ops: [{ op: "atk", f: "nextFib" }] }, strikeText: "산판의 피보나치 수 1개 → 다음 피보나치 수로 공격 (5 → 8)", strikeAp: 1 },
  lucas: { strike: { cost: { fam: "any", count: 2 }, ops: [{ op: "atk", f: "sumPlus1" }] }, strikeText: "산판의 수 2개 → 합 + 1로 공격", strikeAp: 1 },
  zeckendorf: { strike: { cost: { fam: "fib", count: [1, 5], rule: "zeck" }, ops: [{ op: "atk", f: "sum" }] }, strikeText: "산판의 서로 이웃하지 않은 피보나치 수 여러 개 → 합으로 공격 (8·3·1 → 12)", strikeAp: 2, drop: true },
  cube: { strike: { cost: { fam: "any", count: 1, min: 2, max: 5 }, ops: [{ op: "atk", f: "cube" }] }, strikeText: "산판의 수 n(2~5) 1개 → n³로 공격", strikeAp: 2 },
};
const U = (u: Omit<UnitDef, "strike" | "strikeText" | "strikeAp">): UnitDef => {
  const st = STRIKES[u.id];
  const out: UnitDef = { ...u, strike: st.strike, strikeText: st.strikeText, strikeAp: st.strikeAp };
  if (st.drop) { delete out.skill; delete out.skillText; }
  return out;
};
export const UNITS: UnitDef[] = [
  U({ id: "sangaji", name: "산가지", fam: "중립", cost: 1, dice: "k@6", diceLabel: "1d6", def: 36,
    skill: { cost: { fam: "any", count: 1 }, ops: [{ op: "rollStep" }] }, skillText: "산판의 수 1개 → 굴린 수 1개를 ±1" }),
  U({ id: "splitter", name: "분해공", fam: "중립", cost: 1, dice: "k+2@4", diceLabel: "1d4+2", def: 40,
    skill: { cost: { fam: "any", count: 1 }, ops: [{ op: "rollSplit" }] }, skillText: "산판의 수 1개 → 굴린 합성수 1개를 두 인수로 나누어 각각 공격 (12 → 3, 4)" }),
  U({ id: "abacus", name: "주판알", fam: "중립", cost: 1, dice: "k@4", diceLabel: "1d4", def: 30, passive: "abacus", passiveText: "1을 굴리면 산판에 1 하나를 더 놓음",
    skill: { cost: { fam: "one", count: 2 }, ops: [{ op: "draw", n: 1 }, { op: "ap", n: 1 }] }, skillText: "1 두 개 → 카드 1장 뽑기, AP +1" }),
  U({ id: "wall", name: "성벽", fam: "중립", cost: 2, dice: "k+1@4", diceLabel: "1d4+1", def: 120, passive: "taunt", passiveText: "도발: 적은 이 유닛을 우선 공격함",
    skill: { cost: { fam: "any", count: 2 }, ops: [{ op: "selfMul", by: "two" }] }, skillText: "산판의 수 2개 → 방어 수 ×2 (최대 방어 수까지 회복)" }),
  U({ id: "evenknight", name: "짝수 기사", fam: "2ⁿ", cost: 1, dice: "2*k@4", diceLabel: "2×1d4", def: 45, passive: "evenKnight", passiveText: "2ⁿ(2·4·8…)을 굴리면 산판에 2 하나를 더 놓음",
    skill: { cost: { fam: "pow2", count: 2 }, ops: [{ op: "atk", f: "product" }] }, skillText: "2ⁿ 2개 → 곱으로 1회 공격" }),
  U({ id: "doubler", name: "배가 술사", fam: "2ⁿ", cost: 2, dice: "2^k@4", diceLabel: "2^(1d4)", def: 81, passive: "doubler", passiveText: "턴 종료 시, 산판에 같은 2ⁿ이 둘 있으면 하나로 합쳐 두 배로 만듦 (4·4 → 8)",
    skill: { cost: { fam: "pow2", count: 1 }, ops: [{ op: "doubleX", fam: "pow2" }] }, skillText: "산판의 2ⁿ 1개 → 다른 2ⁿ 하나를 두 배로 만듦" }),
  U({ id: "mersenne", name: "메르센", fam: "2ⁿ", cost: 4, dice: "2^k-1@4", diceLabel: "2^(1d4)−1", def: 105,
    skill: { cost: { fam: "pow2", count: 1 }, ops: [{ op: "atk", f: "minus1" }] }, skillText: "산판의 2ⁿ 1개 → 2ⁿ−1로 공격" }),
  U({ id: "sieve", name: "체 거름꾼", fam: "소수", cost: 1, dice: "prime(k)@6", diceLabel: "소수[1d6]", def: 42, passive: "sieve", passiveText: "소수로 적을 쓰러뜨리면 그 소수를 산판에 놓음",
    skill: { cost: { fam: "composite", count: 1 }, ops: [{ op: "addFactors" }] }, skillText: "산판의 합성수 1개 → 소인수로 분해해 산판에 놓음 (12 → 2·2·3)" }),
  U({ id: "twin", name: "쌍둥이 소수", fam: "소수", cost: 2, dice: "6*k-1@4", diceLabel: "6×1d4−1", def: 66, passive: "twin", passiveText: "소수 p를 굴렸을 때 p+2도 소수라면 산판에 놓음 (5 → 7)",
    skill: { cost: { fam: "prime", count: 2, rule: "twin" }, ops: [{ op: "atk", f: "product" }] }, skillText: "차이가 2인 소수 쌍 → 곱으로 공격 (5·7 → 35)" }),
  U({ id: "euclid", name: "유클리드", fam: "소수", cost: 3, dice: "prime(k)@4", diceLabel: "소수[1d4]", def: 70,
    skill: { cost: { fam: "prime", count: [1, 4] }, ops: [{ op: "atk", f: "productPlus1" }] }, skillText: "산판의 소수 최대 4개 → 곱 + 1로 공격 (2·3·3·7 → 127)" }),
  U({ id: "sqshield", name: "제곱 방패병", fam: "제곱", cost: 1, dice: "k^2@4", diceLabel: "(1d4)²", def: 48, passive: "squareShield", passiveText: "제곱수로 공격받으면 그 제곱근으로만 나뉨 (36에 맞으면 ÷6)",
    skill: { cost: { fam: "square", count: 1 }, ops: [{ op: "selfMul", by: "sqrt" }] }, skillText: "산판의 제곱수 1개 → 자기 방어 수 × 그 제곱근" }),
  U({ id: "pythagoras", name: "피타고라스", fam: "제곱", cost: 2, dice: "(k+1)^2@4", diceLabel: "(1d4+1)²", def: 60,
    skill: { cost: { fam: "any", count: 1, min: 2, max: 9 }, ops: [{ op: "addPow", e: 2 }] }, skillText: "수 n(2~9) 1개 → n²을 산판에 놓음 (7 → 49)" }),
  U({ id: "lagrange", name: "라그랑주", fam: "제곱", cost: 4, dice: "(k+2)^2@4", diceLabel: "(1d4+2)²", def: 84,
    skill: { cost: { fam: "square", count: [1, 4] }, ops: [{ op: "atk", f: "sum" }] }, skillText: "산판의 제곱수 최대 4개 → 합으로 공격" }),
  U({ id: "surveyor", name: "측량사", fam: "삼각", cost: 1, dice: "tri(k)@6", diceLabel: "삼각[1d6]", def: 50, passive: "surveyor", passiveText: "삼각수 공격이 적중하면 다음 삼각수를 산판에 놓음 (6 → 10)",
    skill: { cost: { fam: "any", count: 1, max: 15 }, ops: [{ op: "addTri" }] }, skillText: "산판의 수 n(≤15) 1개 → n번째 삼각수를 산판에 놓음 (4 → 10)" }),
  U({ id: "pascal", name: "파스칼", fam: "삼각→제곱", cost: 2, dice: "tri(k+1)@4", diceLabel: "삼각[1d4+1]", def: 72, passive: "pascal", passiveText: "턴 종료 시, 산판에 이웃한 삼각수 둘이 있으면 그 합을 산판에 놓음 (6·10 → 16)",
    skill: { cost: { fam: "tri", count: 1 }, ops: [{ op: "draw", n: 1 }, { op: "ap", n: 1 }] }, skillText: "산판의 삼각수 1개 → 카드 1장 뽑기, AP +1" }),
  U({ id: "gauss", name: "가우스", fam: "삼각", cost: 3, dice: "tri(k+3)@4", diceLabel: "삼각[1d4+3]", def: 75,
    skill: { cost: { fam: "tri", count: [1, 3] }, ops: [{ op: "atk", f: "sum" }] }, skillText: "산판의 삼각수 최대 3개 → 합으로 공격" }),
  U({ id: "rabbit", name: "토끼 사육사", fam: "피보", cost: 1, dice: "fib(k)@6", diceLabel: "피보[1d6]", def: 56, passive: "rabbit", passiveText: "턴 종료 시, 산판에 이웃한 피보나치 수 둘이 있으면 다음 항을 산판에 놓음 (3·5 → 8)",
    skill: { cost: { fam: "fib", count: 1 }, ops: [{ op: "duplicate" }] }, skillText: "산판의 피보나치 수 1개 → 같은 수 하나를 산판에 더 놓음" }),
  U({ id: "lucas", name: "루카스", fam: "피보·소수", cost: 2, dice: "lucas(k)@6", diceLabel: "루카스[1d6]", def: 98,
    skill: { cost: { fam: "lucas", count: 1, min: 3 }, ops: [{ op: "lucasSplit" }] }, skillText: "산판의 루카스 수(3·4·7·11·18·29…) 1개 → 피보나치 수 둘로 나눔 (7 → 2, 5)" }),
  U({ id: "zeckendorf", name: "제켄도르프", fam: "피보", cost: 3, dice: "fib(k+3)@4", diceLabel: "피보[1d4+3]", def: 63,
    skill: { cost: { fam: "fib", count: [1, 5], rule: "zeck" }, ops: [{ op: "atk", f: "sum" }] }, skillText: "산판의 서로 이웃하지 않은 피보나치 수 여러 개 → 합으로 공격 (8·3·1 → 12)" }),
  U({ id: "cube", name: "입방체", fam: "2ⁿ·제곱", cost: 2, dice: "k^3@4", diceLabel: "(1d4)³", def: 54, passive: "cube", passiveText: "세제곱수 공격이 적중하면 세제곱근도 산판에 놓음 (27 → 3)",
    skill: { cost: { fam: "any", count: 1, min: 2, max: 5 }, ops: [{ op: "addPow", e: 3 }] }, skillText: "수 n(2~5) 1개 → n³을 산판에 놓음" }),
];

const S = (s: SpellDef) => s;
export const SPELLS: SpellDef[] = [
  // 12.10 속도 개선: 기본 공격 카드 (시작 덱에 여러 장)
  S({ id: "merge", name: "합치기", role: "짓기", cost: { fam: "any", count: 2 }, ops: [{ op: "addSum" }], text: "산판의 수 2개 → 합을 산판에 놓음" }),
  S({ id: "step", name: "한 걸음", role: "짓기", cost: { fam: "any", count: 1 }, ops: [{ op: "step" }], text: "산판의 수 1개 → ±1" }),
  S({ id: "nextterm", name: "다음 항", role: "짓기", cost: { fam: "any", count: 1 }, ops: [{ op: "nextTerm" }], text: "산판의 수 1개 → 고른 계열의 다음 항으로 바꿈 (삼각수 6 → 10)" }),
  S({ id: "oddladder", name: "홀수 사다리", role: "짓기", cost: { fam: "odd", count: [2, 4] }, ops: [{ op: "addCountSquare" }, { op: "draw", n: 1 }], text: "홀수 k개를 재료로 사용해 k²을 산판에 놓음, 카드 1장 뽑기 (홀수 3개 → 9)" }),
  S({ id: "eightfold", name: "여덟 배 하나", role: "짓기", cost: { fam: "tri", count: 1 }, ops: [{ op: "add8T1" }], text: "삼각수 T 1개 → 8T+1을 산판에 놓음 (제곱수, 3 → 25)" }),
  S({ id: "ones", name: "하나로", role: "짓기", cost: { fam: "odd", count: 1 }, ops: [{ op: "addOnes", n: 2 }], text: "1 두 개를 산판에 놓음" }),
  S({ id: "mirror", name: "거울", role: "짓기", cost: null, oncePerTurn: true, ops: [{ op: "mirror" }], text: "산판의 두 자리 수 1개를 뒤집음 (12 → 21) · 턴당 1회" }),
  S({ id: "pin", name: "수 고정", role: "짓기", cost: { fam: "any", count: 1 }, ops: [{ op: "pin" }], text: "산판의 수 1개를 고정함. 산판이 가득 차도 밀려나지 않고 적이 없애지 못함 (재료로 쓰면 사라짐)" }),
  S({ id: "nextprime", name: "다음 소수", role: "짓기", cost: { fam: "composite", count: 1 }, ops: [{ op: "nextPrimeOf" }], text: "산판의 합성수 1개 → 그보다 큰 가장 가까운 소수로 바꿈 (8 → 11)" }),
  S({ id: "double", name: "두 배", role: "굴린 값", cost: { fam: "pow2", count: 1 }, ops: [{ op: "rollDouble" }], text: "굴린 수 1개를 ×2" }),
  S({ id: "reduce", name: "약분", role: "굴린 값", cost: { fam: "any", count: 1 }, ops: [{ op: "rollDivisor" }], text: "굴린 수 1개 → 그 수의 약수 가운데 하나로 바꿈 (12 → 2·3·4·6)" }),
  S({ id: "squareatk", name: "제곱 공격", role: "굴린 값", cost: { fam: "square", count: 1 }, ops: [{ op: "rollSquare" }], text: "굴린 수 1개를 제곱해 산판에 놓음 (5 → 25)" }),
  S({ id: "lcmstrike", name: "공배수 일격", role: "공격", cost: { fam: "any", count: 2 }, ops: [{ op: "atk", f: "lcm" }], text: "두 수의 최소공배수로 공격 (4·6 → 12)" }),
  S({ id: "sumstrike", name: "합산 일격", role: "공격", cost: { fam: "any", count: [2, 5] }, ops: [{ op: "atk", f: "sum" }], exhaust: true, text: "산판의 수 최대 5개를 합해 공격. 사용하면 이번 전투에서 사라짐" }),
  S({ id: "gcdshield", name: "공약수의 방패", role: "방어", cost: { fam: "any", count: 2 }, ops: [{ op: "gcdShield" }], text: "두 수의 최대공약수 g를 구함. 이번 적 차례에는 g의 약수로 들어오는 공격을 막음 (12·18 → 6 → 2·3·6 막음)" }),
  S({ id: "taunt", name: "도발", role: "방어", cost: { fam: "even", count: 1 }, ops: [{ op: "taunt" }], text: "이번 적 차례에 적의 공격을 아군 하나에게 집중시킴" }),
  S({ id: "eraser", name: "지우개", role: "방어", cost: { fam: "enemy", count: 2 }, ops: [{ op: "eraser" }], text: "적이 산판의 수를 없애는 효과를 한 번 막음" }),
  S({ id: "heal", name: "곱셈 치유", role: "방어", cost: { fam: "any", count: 1, max: 6 }, ops: [{ op: "healMul" }], text: "고른 아군의 방어 수 × 낸 수 (최대 방어 수까지 회복)" }),
  S({ id: "sievespell", name: "체 거르기", role: "운영", cost: { fam: "nonprime", count: 1, rule: "allNonPrime" }, ops: [{ op: "drawPerBurn", max: 3 }], text: "산판에서 소수가 아닌 수를 모두 없애고, 없앤 수만큼 카드 뽑기 (최대 3장)" }),
  S({ id: "gather", name: "모아 보기", role: "운영", cost: null, ops: [{ op: "gather" }], text: "산판에 같은 계열의 수가 3개 이상이면 카드 2장, 아니면 1장 뽑기" }),
  S({ id: "induction", name: "귀납법", role: "운영", cost: { fam: "any", count: 3, rule: "run3" }, ops: [{ op: "draw", n: 3 }], text: "연속한 수 3개를 재료로 사용 (4·5·6처럼) → 카드 3장 뽑기" }),
];

const E = (e: EnemyDef) => e;
export const ENEMIES: EnemyDef[] = [
  E({ id: "drifter", name: "떠돌이 셈꾼", floor: 1, def: 24, dice: "k@6", diceLabel: "1d6" , rage: { when: { kind: "miss" } } }),
  E({ id: "evensoldier", name: "짝수 병정", floor: 1, def: 32, dice: "2*k@3", diceLabel: "2×1d3" , rage: { when: { kind: "alone" } } }),
  E({ id: "oddscout", name: "홀수 정찰병", floor: 1, def: 135, dice: "2*k-1@3", diceLabel: "2×1d3−1" , rage: { when: { kind: "full" } } }),
  E({ id: "ghost13", name: "열세 귀신", floor: 1, def: 13, dice: "k@4", diceLabel: "1d4" , rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "imp12", name: "작은 셈꾼", floor: 1, def: 12, dice: "k@3", diceLabel: "1d3" , rage: { when: { kind: "alone" } } }),
  E({ id: "golem", name: "제곱 골렘", floor: 2, def: 144, dice: "k^2@3", diceLabel: "(1d3)²", gimmick: { kind: "growEvery", every: 3, mul: 4 }, text: "3턴마다 방어 수 ×4 (최대 방어 수까지 회복)" , rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "merchant", name: "소수 상인", floor: 2, def: 210, dice: "k+1@6", diceLabel: "1d6+1", gimmick: { kind: "burnPrimesHeal" }, text: "적 차례에 산판의 소수 2개를 먹고 방어 수 × 두 소수의 곱 (원래 값까지 회복)" , rage: { when: { kind: "divs", n: 3 } } }),
  E({ id: "tower", name: "거듭제곱 탑", floor: 2, def: 256, dice: "2^k@3", diceLabel: "2^(1d3)" , rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "giant", name: "합성 거인", floor: 2, def: 720, dice: "k+2@6", diceLabel: "1d6+2" , rage: { when: { kind: "hit" } } }),
  E({ id: "knight17", name: "열일곱 기사", floor: 2, def: 1428, dice: "k@8", diceLabel: "1d8", tier: "elite", gimmick: { kind: "burn", what: "one" }, text: "산판의 1을 없앰" , rage: { when: { kind: "hit" } } }),
  E({ id: "mulknight", name: "곱셈 기사", floor: 3, def: 840, dice: "2*k@4", diceLabel: "2×1d4", gimmick: { kind: "burn", what: "max" }, text: "산판에서 가장 큰 수를 없앰" , rage: { when: { kind: "full" } } }),
  E({ id: "monk31", name: "서른하나 수도사", floor: 3, def: 930, dice: "2*k+1@4", diceLabel: "2×1d4+1", tier: "elite", gimmick: { kind: "burn", what: "square" }, text: "산판의 제곱수를 없앰" , rage: { when: { kind: "miss" } } }),
  E({ id: "lord", name: "메르센 군주", hint: "핵심 수는 127 = 2⁷−1 (메르센 수). 128에서 1을 빼거나 소수의 곱에 1을 더해 만드세요 (2·3·3·7+1)", floor: 3, def: 3048, dice: "k@6", diceLabel: "1d6", tier: "boss", subtract: true,
    gimmick: { kind: "boss", shell: 24, every: 5, order: ["square", "tri", "fib", "pow2", "prime"] }, text: "계열을 지목함 · 5턴마다 방어 수 ×24 · 아군을 나누지 못하면 굴린 수만큼 그 아군의 방어 수를 깎음" , rage: { when: { kind: "every", n: 3 } } }),
  // ── 12.14 최종 우두머리 (하나를 깨면 다음이 열림, FINAL_BOSSES) ──
  E({ id: "fermat", name: "페르마 제왕", hint: "핵심 수는 257 = 2⁸+1 (페르마 수). 256에 1을 더해 만드세요.", floor: 3, def: 15420, dice: "2^k@8", diceLabel: "2^(1d8)", tier: "boss",
    gimmick: { kind: "boss", shell: 257, every: 4, order: ["pow2", "prime", "square"], maxExp: 5 }, text: "15420 = 2²·3·5·257 · 257 = 2⁸+1 · 계열을 지목함 · 4턴마다 방어 수 ×257 (257은 최대 5제곱까지)", rage: { when: { kind: "full" } } }),
  E({ id: "fibdragon", name: "피보나치 용", hint: "핵심 수 89는 피보나치 수입니다. 피보나치 계열의 수를 지어 공격하세요.", floor: 3, def: 12816, dice: "fib(k+2)@5", diceLabel: "피보[1d5+2]", tier: "boss",
    gimmick: { kind: "growEvery", every: 3, mul: 8 }, text: "12816 = 2⁴·3²·89 · 89는 피보나치 수 · 3턴마다 방어 수 ×8 (최대 방어 수까지 회복)", rage: { when: { kind: "hit" } } }),
  E({ id: "perfect", name: "완전수 여왕", hint: "핵심 수는 127 = 2⁷−1입니다. 128에서 1을 빼거나 소수의 곱에 1을 더해 만드세요 (2·3·3·7+1)", floor: 3, def: 8128, dice: "k@8", diceLabel: "1d8", tier: "boss", subtract: true,
    gimmick: { kind: "boss", shell: 8, every: 3, order: ["tri", "square", "fib", "pow2", "prime"] }, text: "8128 = 2⁶·127 (완전수) · 계열을 지목함 · 3턴마다 방어 수 ×8 · 아군을 나누지 못하면 굴린 수만큼 그 아군의 방어 수를 깎음", rage: { when: { kind: "every", n: 2 } } }),
  // ── 12.13 구역 확장으로 추가 ──
  // 1막
  E({ id: "evenarcher", name: "짝수 궁수", floor: 1, def: 48, dice: "2*k@4", diceLabel: "2×1d4", rage: { when: { kind: "miss" } } }),
  E({ id: "oddwolf", name: "홀수 늑대", floor: 1, def: 45, dice: "2*k+1@3", diceLabel: "2×1d3+1", rage: { when: { kind: "hit" } } }),
  E({ id: "ghost7", name: "일곱 귀신", floor: 1, def: 28, dice: "k@4", diceLabel: "1d4", rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "ghost11", name: "열하나 귀신", floor: 1, def: 22, dice: "k@4", diceLabel: "1d4", rage: { when: { kind: "alone" } } }),
  E({ id: "general11", name: "열하나 장군", floor: 1, def: 1452, dice: "k@6", diceLabel: "1d6", tier: "elite", gimmick: { kind: "burn", what: "one" }, text: "산판의 1을 없앰", rage: { when: { kind: "hit" } } }),
  E({ id: "ghostking", name: "귀신 왕", floor: 1, def: 169, dice: "k@4", diceLabel: "1d4", tier: "elite", rage: { when: { kind: "every", n: 2 } } }),
  E({ id: "centurion", name: "백부장", floor: 1, def: 4900, dice: "k@6", diceLabel: "1d6", tier: "elite", gimmick: { kind: "burn", what: "max" }, text: "산판에서 가장 큰 수를 없앰", rage: { when: { kind: "alone" } } }),
  // 2막
  E({ id: "mole", name: "제곱 두더지", floor: 2, def: 112, dice: "k^2@3", diceLabel: "(1d3)²", rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "guardian", name: "2ⁿ 수호자", floor: 2, def: 512, dice: "2^k@4", diceLabel: "2^(1d4)", rage: { when: { kind: "full" } } }),
  E({ id: "changer", name: "소수 환전상", floor: 2, def: 330, dice: "prime(k)@5", diceLabel: "소수[1d5]", gimmick: { kind: "burnPrimesHeal" }, text: "적 차례에 산판의 소수 2개를 먹고 방어 수 × 두 소수의 곱 (원래 값까지 회복)", rage: { when: { kind: "divs", n: 3 } } }),
  E({ id: "divshield", name: "약수 방패병", floor: 2, def: 360, dice: "k+1@5", diceLabel: "1d5+1", rage: { when: { kind: "hit" } } }),
  E({ id: "wraith19", name: "열아홉 망령", floor: 2, def: 76, dice: "k@6", diceLabel: "1d6", rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "sqgiant", name: "제곱 거인", floor: 2, def: 6084, dice: "k^2@4", diceLabel: "(1d4)²", tier: "elite", gimmick: { kind: "growEvery", every: 3, mul: 4 }, text: "3턴마다 방어 수 ×4 (최대 방어 수까지 회복)", rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "bigmerchant", name: "소수 대상인", floor: 2, def: 30030, dice: "prime(k)@5", diceLabel: "소수[1d5]", tier: "elite", gimmick: { kind: "burnPrimesHeal" }, text: "적 차례에 산판의 소수 2개를 먹고 방어 수 × 두 소수의 곱 (원래 값까지 회복)", rage: { when: { kind: "divs", n: 3 } } }),
  // 3막
  E({ id: "rabbits", name: "토끼 무리", floor: 3, def: 104, dice: "fib(k+1)@5", diceLabel: "피보[1d5+1]", rage: { when: { kind: "alone" } } }),
  E({ id: "spiral", name: "황금 나선", floor: 3, def: 273, dice: "fib(k+2)@4", diceLabel: "피보[1d4+2]", rage: { when: { kind: "hit" } } }),
  E({ id: "triPriest", name: "삼각 사제", floor: 3, def: 210, dice: "tri(k)@4", diceLabel: "삼각[1d4]", rage: { when: { kind: "miss" } } }),
  E({ id: "pyramid", name: "피라미드", floor: 3, def: 1540, dice: "tri(k+1)@4", diceLabel: "삼각[1d4+1]", gimmick: { kind: "burn", what: "square" }, text: "산판의 제곱수를 없앰", rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "sword23", name: "스물셋 검객", floor: 3, def: 1932, dice: "k@8", diceLabel: "1d8", tier: "elite", subtract: true, gimmick: { kind: "burn", what: "one" }, text: "산판의 1을 없앰 · 아군을 나누지 못하면 굴린 수만큼 그 아군의 방어 수를 깎음", rage: { when: { kind: "hit" } } }),
  // 사건 「확률의 노름판」에서 지면 나오는 정예 (막마다 하나). 주사위 두 개의 합 2~12, 방어 수는 6의 거듭제곱 × 큰 소수
  E({ id: "gambler1", name: "노름꾼", floor: 1, def: 4356, dice: "k+1@11", diceLabel: "2~12", tier: "elite", gimmick: { kind: "coin", mul: 2 }, text: "4356 = 6²·11² · 동전 던지기: 앞면이면 방어 수 ×2, 뒷면이면 다음 턴 내 AP +1 · 3턴마다 분노", rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "gambler2", name: "노름꾼 두목", floor: 2, def: 30888, dice: "k+1@11", diceLabel: "2~12", tier: "elite", gimmick: { kind: "coin", mul: 6 }, text: "30888 = 6³·11·13 · 동전 던지기: 앞면이면 방어 수 ×6, 뒷면이면 다음 턴 내 AP +1 · 3턴마다 분노", rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "gambler3", name: "노름판 주인", floor: 3, def: 87516, dice: "k+1@11", diceLabel: "2~12", tier: "elite", gimmick: { kind: "coin", mul: 11 }, text: "87516 = 6²·11·13·17 · 동전 던지기: 앞면이면 방어 수 ×11, 뒷면이면 다음 턴 내 AP +1 · 2턴마다 분노", rage: { when: { kind: "every", n: 2 } } }),
  // ── 12.15 로스터 확장 (docs/roster2.md) ──
  // 1막
  E({ id: "mirrorfairy", name: "거울 요정", hint: "11·22처럼 뒤집어도 같은 수는 그대로입니다. 한 자리 수는 뒤집지 않습니다.", floor: 1, def: 121, dice: "k+9@4", diceLabel: "1d4+9", gimmick: { kind: "mirror", n: 1 }, text: "121 = 11² · 산판의 두 자리 수 1개를 뒤집음", rage: { when: { kind: "alone" } } }),
  E({ id: "mirrortoad", name: "거울 두꺼비", floor: 1, def: 242, dice: "k@6", diceLabel: "1d6", rage: { when: { kind: "hit" } } }),
  E({ id: "bean8", name: "콩알 둘", floor: 1, def: 8, dice: "k@2", diceLabel: "1d2", rage: { when: { kind: "alone" } } }),
  E({ id: "bean9", name: "콩알 셋", floor: 1, def: 9, dice: "k@2", diceLabel: "1d2", rage: { when: { kind: "alone" } } }),
  E({ id: "bean10", name: "콩알 다섯", floor: 1, def: 10, dice: "k@2", diceLabel: "1d2", rage: { when: { kind: "alone" } } }),
  // 2막
  E({ id: "cubebat", name: "세제곱 박쥐", floor: 2, def: 216, dice: "k^3@3", diceLabel: "(1d3)³", rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "cubespider", name: "세제곱 거미", floor: 2, def: 1000, dice: "k^3@3", diceLabel: "(1d3)³", gimmick: { kind: "growEvery", every: 3, mul: 10 }, text: "1000 = 10³ · 3턴마다 방어 수 ×10 (최대 방어 수까지 회복)", rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "drummer", name: "북 고수", floor: 2, def: 180, dice: "k@6", diceLabel: "1d6", gimmick: { kind: "summon", every: 3, id: "evensoldier" }, text: "180 = 2²·3²·5 · 3턴마다 짝수 병정을 불러냄", rage: { when: { kind: "alone" } } }),
  E({ id: "trumpeter", name: "나팔수", floor: 2, def: 98, dice: "k@4", diceLabel: "1d4", gimmick: { kind: "summon", every: 2, id: "ghost13" }, text: "98 = 2·7² · 2턴마다 열세 귀신을 불러냄", rage: { when: { kind: "hit" } } }),
  E({ id: "mirrorqueen", name: "거울 여왕", hint: "11·22·55처럼 뒤집어도 같은 수는 그대로입니다.", floor: 2, def: 12100, dice: "k+9@4", diceLabel: "1d4+9", tier: "elite", gimmick: { kind: "mirror", n: 2 }, text: "12100 = 2²·5²·11² · 산판의 두 자리 수 2개를 뒤집음", rage: { when: { kind: "every", n: 3 } } }),
  // 3막
  E({ id: "gatekeeper", name: "서로소 수문장", hint: "6 이상의 수를 산판에서 지어 공격하세요 (9·15·21·35…)", floor: 3, def: 3465, dice: "2*k+1@5", diceLabel: "2×1d5+1", minDiv: 6, text: "3465 = 3²·5·7·11 · 굴린 수가 6 미만이면 튕겨냄 (산판에서 지은 수는 통함)", rage: { when: { kind: "miss" } } }),
  E({ id: "oddpriest", name: "홀수 사제", hint: "6 이상의 수를 산판에서 지어 공격하세요 (9·15·21·35…)", floor: 3, def: 315, dice: "2*k+1@5", diceLabel: "2×1d5+1", minDiv: 6, text: "315 = 3²·5·7 · 굴린 수가 6 미만이면 튕겨냄 (산판에서 지은 수는 통함)", rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "lucasmage", name: "루카스 마법사", floor: 3, def: 319, dice: "lucas(k+4)@4", diceLabel: "루카스[1d4+4]", text: "319 = 11·29", hint: "29는 루카스 수입니다. 이 적이 굴린 붉은 29를 재료로 빌려 공격하세요.", rage: { when: { kind: "hit" } } }),
  E({ id: "slime", name: "분열 슬라임", floor: 3, def: 36864, dice: "2^k@4", diceLabel: "2^(1d4)", tier: "elite", gimmick: { kind: "summon", every: 1, id: "slimelet" }, text: "36864 = 2¹²·3² · 매 턴 꼬마 슬라임을 불러냄", rage: { when: { kind: "alone" } } }),
  E({ id: "slimelet", name: "꼬마 슬라임", floor: 3, def: 96, dice: "2^k@2", diceLabel: "2^(1d2)" }),
  E({ id: "knight29", name: "스물아홉 기사", floor: 3, def: 696, dice: "k@6", diceLabel: "1d6", tier: "elite", gimmick: { kind: "burn", what: "max" }, text: "산판에서 가장 큰 수를 없앰", rage: { when: { kind: "full" } } }),
];

/** 구역 (12.13): 막마다 [구역, 정예 구역, 구역, 보스]. 구역 후보 3개 중 고르기 (선택권 제한) */
export const ZONES: Zone[] = [
  // 1막
  { id: "village", name: "셈꾼 마을", act: 1, kind: "zone", battles: 3, text: "작은 수들이 모여 사는 마을. 쉬운 길이지만 전투는 세 번 치러야 한다.", encounters: [["drifter"], ["imp12", "imp12", "imp12"], ["drifter", "imp12"]] },
  { id: "barracks", name: "짝수 병영", act: 1, kind: "zone", battles: 2, text: "짝수 주사위를 든 병사들. 적의 방어는 2의 거듭제곱으로 이루어져 있다.", encounters: [["evensoldier", "evensoldier"], ["evenarcher", "evensoldier"]] },
  { id: "forest", name: "홀수 숲", act: 1, kind: "zone", battles: 2, text: "홀수들이 숲을 메웠다. 적의 방어에는 3과 5가 숨어 있다.", encounters: [["oddscout"], ["oddwolf", "oddwolf"]] },
  { id: "tomb", name: "귀신 무덤", act: 1, kind: "zone", battles: 2, text: "7·11·13. 주사위로는 얻을 수 없는 소수들이 잠들어 있다.", encounters: [["ghost13", "drifter"], ["ghost7", "ghost11"]] },
  { id: "lake", name: "거울 호수", act: 1, kind: "zone", battles: 2, text: "호수에 비친 두 자리 수는 앞뒤가 뒤바뀐다. 11만은 그대로다.", encounters: [["mirrorfairy", "drifter"], ["mirrortoad", "mirrorfairy"]] },
  { id: "beans", name: "콩밭", act: 1, kind: "zone", battles: 2, text: "작은 콩 셋이 모여 있다. 하나만 남으면 사납게 달려든다.", encounters: [["bean8", "bean9", "bean10"], ["bean9", "bean10", "imp12"]] },
  { id: "e_general", name: "열하나 장군", act: 1, kind: "elite", battles: 1, text: "1452 = 2²·3·11² · 산판의 1을 없앰", encounters: [["general11"]] },
  { id: "e_ghostking", name: "귀신 왕", act: 1, kind: "elite", battles: 1, text: "169 = 13² · 2턴마다 분노", encounters: [["ghostking"]] },
  { id: "e_centurion", name: "백부장", act: 1, kind: "elite", battles: 1, text: "4900 = 2²·5²·7² · 짝수 병정의 호위를 받음 · 산판에서 가장 큰 수를 없앰", encounters: [["centurion", "evensoldier"]] },
  // 2막
  { id: "mine", name: "제곱 광산", act: 2, kind: "zone", battles: 2, text: "제곱수 주사위를 굴리는 광산. 골렘은 깎인 방어를 다시 채운다.", encounters: [["golem"], ["mole", "mole"]] },
  { id: "spire", name: "거듭제곱 탑", act: 2, kind: "zone", battles: 2, text: "2ⁿ 주사위를 든 적들이 탑을 지킨다. 산판에는 2가 쌓인다.", encounters: [["tower", "drifter"], ["guardian"]] },
  { id: "market", name: "소수 시장", act: 2, kind: "zone", battles: 2, text: "산판의 소수를 먹고 방어를 회복하는 장사꾼들.", encounters: [["merchant"], ["changer"]] },
  { id: "fortress", name: "합성 요새", act: 2, kind: "zone", battles: 3, text: "약수가 많은 큰 수들이 성벽을 지킨다. 전투는 세 번 이어진다.", encounters: [["giant"], ["golem", "evensoldier"], ["divshield"]] },
  { id: "graveyard", name: "망령 묘지", act: 2, kind: "zone", battles: 2, text: "13·19. 주사위로 얻을 수 없는 소수들이 묘지를 떠돈다.", encounters: [["wraith19", "ghost13"], ["wraith19", "ghost7"]] },
  { id: "cave", name: "세제곱 동굴", act: 2, kind: "zone", battles: 2, text: "세제곱수 주사위(1·8·27)를 쓰는 동굴. 거미는 깎인 방어를 다시 채운다.", encounters: [["cubebat", "cubebat"], ["cubespider"]] },
  { id: "camp", name: "소환 진지", act: 2, kind: "zone", battles: 2, text: "북소리와 나팔 소리를 듣고 졸개들이 몰려온다.", encounters: [["drummer", "evensoldier"], ["trumpeter", "drummer"]] },
  { id: "e_mirrorqueen", name: "거울 여왕", act: 2, kind: "elite", battles: 1, text: "12100 = 2²·5²·11² · 산판의 두 자리 수 2개를 뒤집음", encounters: [["mirrorqueen"]] },
  { id: "e_knight17", name: "열일곱 기사", act: 2, kind: "elite", battles: 1, text: "1428 = 2²·3·7·17 · 산판의 1을 없앰", encounters: [["knight17"]] },
  { id: "e_sqgiant", name: "제곱 거인", act: 2, kind: "elite", battles: 1, text: "6084 = 2²·3²·13² · 3턴마다 방어 수 ×4", encounters: [["sqgiant"]] },
  { id: "e_bigmerchant", name: "소수 대상인", act: 2, kind: "elite", battles: 1, text: "30030 = 2·3·5·7·11·13 · 산판의 소수를 먹고 방어를 회복함", encounters: [["bigmerchant"]] },
  // 3막
  { id: "castle", name: "곱셈 성", act: 3, kind: "zone", battles: 2, text: "산판의 큰 수를 없애는 기사들이 성을 지킨다.", encounters: [["mulknight"], ["mulknight", "drifter"]] },
  { id: "plaza", name: "혼돈 광장", act: 3, kind: "zone", battles: 2, text: "앞선 막에서 만난 강적 둘이 한꺼번에 나타난다.", encounters: [["giant", "merchant"], ["golem", "tower"]] },
  { id: "garden", name: "피보나치 정원", act: 3, kind: "zone", battles: 2, text: "피보나치 수를 굴리는 정원. 13도 어딘가에 숨어 있다.", encounters: [["rabbits", "rabbits"], ["spiral"]] },
  { id: "temple", name: "삼각 신전", act: 3, kind: "zone", battles: 2, text: "삼각수 주사위를 쓰는 신전. 적은 산판의 제곱수를 없앤다.", encounters: [["triPriest"], ["pyramid"]] },
  { id: "gatefort", name: "홀수 요새", act: 3, kind: "zone", battles: 2, text: "굴린 수가 6 미만이면 공격을 튕겨낸다. 29는 적의 주사위에서 나온다.", encounters: [["gatekeeper"], ["oddpriest", "lucasmage"]] },
  { id: "e_slime", name: "분열 슬라임", act: 3, kind: "elite", battles: 1, text: "36864 = 2¹²·3² · 매 턴 꼬마 슬라임(96)을 불러냄", encounters: [["slime"]] },
  { id: "e_monk31", name: "서른하나 수도사", act: 3, kind: "elite", battles: 1, text: "930 = 2·3·5·31 · 산판의 제곱수를 없앰", encounters: [["monk31"]] },
  { id: "e_sword23", name: "스물셋 검객", act: 3, kind: "elite", battles: 1, text: "1932 = 2²·3·7·23 · 산판의 1을 없앰 · 아군을 나누지 못하면 굴린 수만큼 그 아군의 방어 수를 깎음", encounters: [["sword23"]] },
  { id: "e_knight29", name: "스물아홉 기사", act: 3, kind: "elite", battles: 1, text: "696 = 2³·3·29 · 산판에서 가장 큰 수를 없앰", encounters: [["knight29"]] },
];

/** 최종 우두머리 해금 순서: 하나를 깨면 다음이 열린다 */
export const FINAL_BOSSES = ["fibdragon", "lord", "fermat", "perfect"];

const byId = <T extends { id: string }>(a: T[]) => Object.fromEntries(a.map((x) => [x.id, x]));

export const BASE: V4Content = {
  units: byId(UNITS),
  spells: byId(SPELLS),
  enemies: byId(ENEMIES),
  rules: {
    drawPerTurn: 5, handMax: 10, fieldSize: 3, boardSize: 8,
    ap: { max: 5, gain: 2, start: 2, skill: [], redraw: 2 }, redrawCards: 6, commandStart: 10, commanderHit: "empty",
  },
  // 분노 주사위 풀: 적이 분노에 들어설 때 지금 진영의 유닛을 맞힐 수 있는 것 중 하나를 받는다
  zones: ZONES,
  ragePool: [
    "[4,6,8,9,10,12]",
    "[4,6,8,12]",
    "[9,15,21,27]",
    "[10,12,14,15]",
    "[4,6,9,12]",
    "[4,6,9,16,36]",
    "[6,10,14,15,21,35]",
    "[4,8,12,16,24]",
    "[8,9,10,12,14,15,18]",
    "[12,14,18,20,21]",
    "[8,12,16,24,30]",
    "[9,15,21,35,45]",
    "[12,14,21,24,42]",
  ],
  starter: ["sangaji", "sangaji", "splitter", "abacus", "merge", "merge", "step", "gcdshield"],
  // 층별 적 조합: 임시값 (열린 질문 6)
  encounters: [
    { floor: 1, kind: "normal", enemies: ["drifter"] },
    { floor: 1, kind: "normal", enemies: ["evensoldier", "evensoldier"] },
    { floor: 1, kind: "normal", enemies: ["oddscout"] },
    { floor: 1, kind: "normal", enemies: ["imp12", "imp12", "imp12"] },
    { floor: 1, kind: "normal", enemies: ["drifter", "oddscout"] },
    { floor: 1, kind: "normal", enemies: ["ghost13", "drifter"], weight: 0.5 },
    { floor: 1, kind: "boss", enemies: ["oddscout", "evensoldier", "drifter"] },
    { floor: 2, kind: "normal", enemies: ["golem"] },
    { floor: 2, kind: "normal", enemies: ["merchant"] },
    { floor: 2, kind: "normal", enemies: ["tower"] },
    { floor: 2, kind: "normal", enemies: ["giant"] },
    { floor: 2, kind: "normal", enemies: ["tower", "drifter"] },
    { floor: 2, kind: "normal", enemies: ["golem", "evensoldier"] },
    { floor: 2, kind: "elite", enemies: ["knight17"] },
    { floor: 2, kind: "boss", enemies: ["giant", "merchant"] },
    { floor: 3, kind: "normal", enemies: ["mulknight"] },
    { floor: 3, kind: "normal", enemies: ["mulknight", "drifter"] },
    { floor: 3, kind: "normal", enemies: ["giant", "merchant"] },
    { floor: 3, kind: "normal", enemies: ["golem", "tower"] },
    { floor: 3, kind: "elite", enemies: ["monk31"] },
    { floor: 3, kind: "boss", enemies: ["lord"] },
  ],
};

/** 조정안 1~6 (docs/v4.md "조정안"). 유닛 방어 수 4번은 사전 계산 뒤 채운다. */
export function adjusted(base: V4Content = BASE, defs: Record<string, number> = ADJ_DEFS): V4Content {
  const c: V4Content = JSON.parse(JSON.stringify(base));
  // 1. 적: 작은 셈꾼 무리 15·21·35, 곱셈 기사 → 천일야화 1001 (태우기 기믹 없음)
  c.enemies.imp15 = { ...c.enemies.imp12, id: "imp15", def: 15 };
  c.enemies.imp21 = { ...c.enemies.imp12, id: "imp21", def: 21 };
  c.enemies.imp35 = { ...c.enemies.imp12, id: "imp35", def: 35 };
  c.enemies.nights = { id: "nights", name: "천일야화", floor: 3, def: 1001, dice: "2*k@4", diceLabel: "2×1d4" };
  for (const e of c.encounters) {
    if (e.enemies.join() === "imp12,imp12,imp12") e.enemies = ["imp15", "imp21", "imp35"];
    e.enemies = e.enemies.map((x) => (x === "mulknight" ? "nights" : x));
  }
  // 2·3. 비용
  c.units.twin.cost = 1;
  c.units.lagrange.cost = 3;
  // 4. 유닛 방어 수
  for (const [id, d] of Object.entries(defs)) c.units[id].def = d;
  // 5. 다음 소수: 100 미만 합성수만
  c.spells.nextprime.cost = { fam: "composite", count: 1, max: 99 };
  // 6. 제켄도르프 패시브
  c.units.zeckendorf.passive = "zeckStart";
  c.units.zeckendorf.passiveText = "턴 시작에 산판의 가장 큰 피보나치 수의 다음 항 추가";
  return c;
}
/** 조정안 4: 사전 계산(sim/v4/precalc.ts)으로 고른 유닛 방어 수 */
export const ADJ_DEFS: Record<string, number> = {};
