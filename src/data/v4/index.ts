/**
 * v4 로스터 (docs/v4.md 기준안). 수치는 자리표시값.
 * 조정안은 ADJ로 따로 만들어 코드 수정 없이 바꿔 돌린다.
 */
import type { EnemyDef, SpellDef, UnitDef, V4Content } from "../../core/v4/types";

const U = (u: UnitDef) => u;
export const UNITS: UnitDef[] = [
  U({ id: "sangaji", name: "산가지", fam: "중립", cost: 1, dice: "k@6", diceLabel: "1d6", def: 36,
    skill: { cost: { fam: "any", count: 1 }, ops: [{ op: "rollStep" }] }, skillText: "아무 수 1 → 굴린 값 하나 ±1" }),
  U({ id: "splitter", name: "분해공", fam: "중립", cost: 1, dice: "k+2@4", diceLabel: "1d4+2", def: 40,
    skill: { cost: { fam: "any", count: 1 }, ops: [{ op: "rollSplit" }] }, skillText: "아무 수 1 → 굴린 합성수 하나를 두 인수로 쪼개 두 번 공격" }),
  U({ id: "abacus", name: "주판알", fam: "중립", cost: 1, dice: "k@4", diceLabel: "1d4", def: 30, passive: "abacus", passiveText: "1을 굴리면 산판에 1 하나 더",
    skill: { cost: { fam: "one", count: 2 }, ops: [{ op: "draw", n: 1 }, { op: "ap", n: 1 }] }, skillText: "1 두 개 → 1장 뽑기, AP +1" }),
  U({ id: "wall", name: "성벽", fam: "중립", cost: 2, dice: "k+1@4", diceLabel: "1d4+1", def: 120, passive: "taunt", passiveText: "도발",
    skill: { cost: { fam: "any", count: 2 }, ops: [{ op: "selfMul", by: "two" }] }, skillText: "아무 수 2 → 자기 방어 수 ×2 (원래 값까지)" }),
  U({ id: "evenknight", name: "짝수 기사", fam: "2ⁿ", cost: 1, dice: "2*k@4", diceLabel: "2×1d4", def: 45, passive: "evenKnight", passiveText: "2ⁿ을 굴리면 산판에 2 추가",
    skill: { cost: { fam: "pow2", count: 2 }, ops: [{ op: "atk", f: "product" }] }, skillText: "2ⁿ 2개 → 곱으로 1회 공격" }),
  U({ id: "doubler", name: "배가 술사", fam: "2ⁿ", cost: 2, dice: "2^k@4", diceLabel: "2^(1d4)", def: 81, passive: "doubler", passiveText: "턴 끝에 같은 2ⁿ 두 개를 합쳐 2ⁿ⁺¹",
    skill: { cost: { fam: "pow2", count: 1 }, ops: [{ op: "doubleX", fam: "pow2" }] }, skillText: "2ⁿ 1개 → 산판의 2ⁿ 하나를 두 배" }),
  U({ id: "mersenne", name: "메르센", fam: "2ⁿ", cost: 4, dice: "2^k-1@4", diceLabel: "2^(1d4)−1", def: 105,
    skill: { cost: { fam: "pow2", count: 1 }, ops: [{ op: "atk", f: "minus1" }] }, skillText: "2ⁿ 1개 → 2ⁿ−1로 공격" }),
  U({ id: "sieve", name: "체 거름꾼", fam: "소수", cost: 1, dice: "prime(k)@6", diceLabel: "소수[1d6]", def: 42, passive: "sieve", passiveText: "소수로 적을 쓰러뜨리면 그 소수를 산판에",
    skill: { cost: { fam: "composite", count: 1 }, ops: [{ op: "addFactors" }] }, skillText: "합성수 1 → 소인수들을 산판에" }),
  U({ id: "twin", name: "쌍둥이 소수", fam: "소수", cost: 2, dice: "6*k-1@4", diceLabel: "6×1d4−1", def: 66, passive: "twin", passiveText: "p와 p+2가 소수면 p+2를 산판에",
    skill: { cost: { fam: "prime", count: 2, rule: "twin" }, ops: [{ op: "atk", f: "product" }] }, skillText: "쌍둥이 소수 쌍 → 곱으로 공격" }),
  U({ id: "euclid", name: "유클리드", fam: "소수", cost: 3, dice: "prime(k)@4", diceLabel: "소수[1d4]", def: 70,
    skill: { cost: { fam: "prime", count: [1, 4] }, ops: [{ op: "atk", f: "productPlus1" }] }, skillText: "소수 최대 4개 → 곱 + 1로 공격" }),
  U({ id: "sqshield", name: "제곱 방패병", fam: "제곱", cost: 1, dice: "k^2@4", diceLabel: "(1d4)²", def: 48, passive: "squareShield", passiveText: "제곱수에 맞으면 그 제곱근으로만 나눠짐",
    skill: { cost: { fam: "square", count: 1 }, ops: [{ op: "selfMul", by: "sqrt" }] }, skillText: "제곱수 1 → 자기 방어 수 × 제곱근" }),
  U({ id: "pythagoras", name: "피타고라스", fam: "제곱", cost: 2, dice: "(k+1)^2@4", diceLabel: "(1d4+1)²", def: 60,
    skill: { cost: { fam: "any", count: 1, min: 2, max: 9 }, ops: [{ op: "addPow", e: 2 }] }, skillText: "아무 수 n(2~9) → n²" }),
  U({ id: "lagrange", name: "라그랑주", fam: "제곱", cost: 4, dice: "(k+2)^2@4", diceLabel: "(1d4+2)²", def: 84,
    skill: { cost: { fam: "square", count: [1, 4] }, ops: [{ op: "atk", f: "sum" }] }, skillText: "제곱수 최대 4개 → 합으로 공격" }),
  U({ id: "surveyor", name: "측량사", fam: "삼각", cost: 1, dice: "tri(k)@6", diceLabel: "삼각[1d6]", def: 50, passive: "surveyor", passiveText: "삼각수가 명중하면 다음 삼각수를 산판에",
    skill: { cost: { fam: "any", count: 1, max: 15 }, ops: [{ op: "addTri" }] }, skillText: "아무 수 n(≤15) → T(n)" }),
  U({ id: "pascal", name: "파스칼", fam: "삼각→제곱", cost: 2, dice: "tri(k+1)@4", diceLabel: "삼각[1d4+1]", def: 72, passive: "pascal", passiveText: "턴 끝에 이웃 삼각수 둘이 있으면 그 합(제곱수)",
    skill: { cost: { fam: "tri", count: 1 }, ops: [{ op: "draw", n: 1 }, { op: "ap", n: 1 }] }, skillText: "삼각수 1 → 1장 뽑기, AP +1" }),
  U({ id: "gauss", name: "가우스", fam: "삼각", cost: 3, dice: "tri(k+3)@4", diceLabel: "삼각[1d4+3]", def: 75,
    skill: { cost: { fam: "tri", count: [1, 3] }, ops: [{ op: "atk", f: "sum" }] }, skillText: "삼각수 최대 3개 → 합으로 공격" }),
  U({ id: "rabbit", name: "토끼 사육사", fam: "피보", cost: 1, dice: "fib(k)@6", diceLabel: "피보[1d6]", def: 56, passive: "rabbit", passiveText: "턴 끝에 이웃 피보나치 두 개가 있으면 다음 항",
    skill: { cost: { fam: "fib", count: 1 }, ops: [{ op: "duplicate" }] }, skillText: "피보나치 1 → 같은 수를 하나 더" }),
  U({ id: "lucas", name: "루카스", fam: "피보·소수", cost: 2, dice: "lucas(k)@6", diceLabel: "루카스[1d6]", def: 98,
    skill: { cost: { fam: "lucas", count: 1, min: 3 }, ops: [{ op: "lucasSplit" }] }, skillText: "루카스 수 → 피보나치 두 개 (7 → 2, 5)" }),
  U({ id: "zeckendorf", name: "제켄도르프", fam: "피보", cost: 3, dice: "fib(k+3)@4", diceLabel: "피보[1d4+3]", def: 63,
    skill: { cost: { fam: "fib", count: [1, 5], rule: "zeck" }, ops: [{ op: "atk", f: "sum" }] }, skillText: "이웃하지 않은 피보나치 여러 개 → 합으로 공격" }),
  U({ id: "cube", name: "입방체", fam: "2ⁿ·제곱", cost: 2, dice: "k^3@4", diceLabel: "(1d4)³", def: 54, passive: "cube", passiveText: "세제곱수가 명중하면 세제곱근도 산판에",
    skill: { cost: { fam: "any", count: 1, min: 2, max: 5 }, ops: [{ op: "addPow", e: 3 }] }, skillText: "아무 수 n(2~5) → n³" }),
];

const S = (s: SpellDef) => s;
export const SPELLS: SpellDef[] = [
  // 12.10 속도 개선: 기본 공격 카드 (시작 덱에 여러 장)
  S({ id: "boardstrike1", name: "산판 일격 1", role: "공격", cost: { fam: "any", count: 1 }, ops: [{ op: "atk", f: "sum" }], text: "산판의 수 1개로 공격" }),
  S({ id: "boardstrike2", name: "산판 일격 2", role: "공격", cost: { fam: "any", count: 2 }, ops: [{ op: "atk", f: "sum" }], text: "산판의 수 2개를 더한 값으로 공격" }),
  S({ id: "merge", name: "합치기", role: "짓기", cost: { fam: "any", count: 2 }, ops: [{ op: "addSum" }], text: "두 수의 합을 산판에" }),
  S({ id: "step", name: "한 걸음", role: "짓기", cost: { fam: "any", count: 1 }, ops: [{ op: "step" }], text: "산판의 수 하나 ±1" }),
  S({ id: "nextterm", name: "다음 항", role: "짓기", cost: { fam: "any", count: 1 }, ops: [{ op: "nextTerm" }], text: "산판의 수 하나를 고른 계열의 다음 항으로" }),
  S({ id: "oddladder", name: "홀수 사다리", role: "짓기", cost: { fam: "odd", count: [2, 4] }, ops: [{ op: "addCountSquare" }, { op: "draw", n: 1 }], text: "홀수 k개 → k², 1장 뽑기" }),
  S({ id: "eightfold", name: "여덟 배 하나", role: "짓기", cost: { fam: "tri", count: 1 }, ops: [{ op: "add8T1" }], text: "삼각수 T → 8T+1" }),
  S({ id: "ones", name: "하나로", role: "짓기", cost: { fam: "odd", count: 1 }, ops: [{ op: "addOnes", n: 2 }], text: "1 두 개를 산판에" }),
  S({ id: "mirror", name: "거울", role: "짓기", cost: null, oncePerTurn: true, ops: [{ op: "mirror" }], text: "두 자리 수 하나 뒤집기 (턴당 1회)" }),
  S({ id: "pin", name: "수 고정", role: "짓기", cost: { fam: "any", count: 1 }, ops: [{ op: "pin" }], text: "산판의 수 하나를 고정: 산판이 가득 차도 밀려나지 않고 적이 없애지 못함 (재료로 쓰면 사라짐)" }),
  S({ id: "nextprime", name: "다음 소수", role: "짓기", cost: { fam: "composite", count: 1 }, ops: [{ op: "nextPrimeOf" }], text: "합성수 → 그보다 큰 가장 작은 소수" }),
  S({ id: "double", name: "두 배", role: "굴린 값", cost: { fam: "pow2", count: 1 }, ops: [{ op: "rollDouble" }], text: "굴린 값 하나 ×2" }),
  S({ id: "reduce", name: "약분", role: "굴린 값", cost: { fam: "any", count: 1 }, ops: [{ op: "rollDivisor" }], text: "굴린 값 하나를 그 약수로" }),
  S({ id: "squareatk", name: "제곱 공격", role: "굴린 값", cost: { fam: "square", count: 1 }, ops: [{ op: "rollSquare" }], text: "굴린 값 하나를 제곱" }),
  S({ id: "lcmstrike", name: "공배수 일격", role: "공격", cost: { fam: "any", count: 2 }, ops: [{ op: "atk", f: "lcm" }], text: "두 수의 최소공배수로 공격" }),
  S({ id: "sumstrike", name: "합산 일격", role: "공격", cost: { fam: "any", count: [2, 5] }, ops: [{ op: "atk", f: "sum", once: true }], text: "최대 5개의 합으로 공격 (전투당 1번)" }),
  S({ id: "gcdshield", name: "공약수의 방패", role: "방어", cost: { fam: "any", count: 2 }, ops: [{ op: "gcdShield" }], text: "최대공약수의 약수인 적 공격을 막음 (이번 턴)" }),
  S({ id: "taunt", name: "도발", role: "방어", cost: { fam: "even", count: 1 }, ops: [{ op: "taunt" }], text: "적 공격을 아군 하나에게" }),
  S({ id: "eraser", name: "지우개", role: "방어", cost: { fam: "enemy", count: 2 }, ops: [{ op: "eraser" }], text: "산판을 태우는 적 기술 하나를 막음" }),
  S({ id: "heal", name: "곱셈 치유", role: "방어", cost: { fam: "any", count: 1, max: 6 }, ops: [{ op: "healMul" }], text: "아군 방어 수 × 그 수 (원래 값까지)" }),
  S({ id: "sievespell", name: "체 거르기", role: "운영", cost: { fam: "nonprime", count: 1, rule: "allNonPrime" }, ops: [{ op: "drawPerBurn", max: 3 }], text: "소수 아닌 수 전부 태워 그만큼 뽑기 (최대 3)" }),
  S({ id: "gather", name: "모아 보기", role: "운영", cost: null, ops: [{ op: "gather" }], text: "같은 계열 3개 이상이면 2장, 아니면 1장" }),
  S({ id: "induction", name: "귀납법", role: "운영", cost: { fam: "any", count: 3, rule: "run3" }, ops: [{ op: "draw", n: 3 }], text: "연속한 수 3개 → 3장 뽑기" }),
];

const E = (e: EnemyDef) => e;
export const ENEMIES: EnemyDef[] = [
  E({ id: "drifter", name: "떠돌이 셈꾼", floor: 1, def: 24, dice: "k@6", diceLabel: "1d6" , rage: { when: { kind: "miss" } } }),
  E({ id: "evensoldier", name: "짝수 병정", floor: 1, def: 32, dice: "2*k@3", diceLabel: "2×1d3" , rage: { when: { kind: "alone" } } }),
  E({ id: "oddscout", name: "홀수 정찰병", floor: 1, def: 135, dice: "2*k-1@3", diceLabel: "2×1d3−1" , rage: { when: { kind: "full" } } }),
  E({ id: "ghost13", name: "열세 귀신", floor: 1, def: 13, dice: "k@4", diceLabel: "1d4" , rage: { when: { kind: "every", n: 3 } } }),
  E({ id: "imp12", name: "작은 셈꾼", floor: 1, def: 12, dice: "k@3", diceLabel: "1d3" , rage: { when: { kind: "alone" } } }),
  E({ id: "golem", name: "제곱 골렘", floor: 2, def: 144, dice: "k^2@3", diceLabel: "(1d3)²", gimmick: { kind: "growEvery", every: 3, mul: 4 }, text: "3턴마다 방어 수 ×4 (원래 값까지)" , rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "merchant", name: "소수 상인", floor: 2, def: 210, dice: "k+1@6", diceLabel: "1d6+1", gimmick: { kind: "burnPrimesHeal" }, text: "산판의 소수 2개를 태워 방어 수 × 곱 (원래 값까지)" , rage: { when: { kind: "divs", n: 3 } } }),
  E({ id: "tower", name: "거듭제곱 탑", floor: 2, def: 256, dice: "2^k@3", diceLabel: "2^(1d3)" , rage: { when: { kind: "low", frac: 0.25 } } }),
  E({ id: "giant", name: "합성 거인", floor: 2, def: 720, dice: "k+2@6", diceLabel: "1d6+2" , rage: { when: { kind: "hit" } } }),
  E({ id: "knight17", name: "열일곱 기사", floor: 2, def: 204, dice: "k@8", diceLabel: "1d8", tier: "elite", gimmick: { kind: "burn", what: "one" }, text: "산판의 1을 태움" , rage: { when: { kind: "hit" } } }),
  E({ id: "mulknight", name: "곱셈 기사", floor: 3, def: 840, dice: "2*k@4", diceLabel: "2×1d4", gimmick: { kind: "burn", what: "max" }, text: "산판의 가장 큰 수를 태움" , rage: { when: { kind: "full" } } }),
  E({ id: "monk31", name: "서른하나 수도사", floor: 3, def: 930, dice: "2*k+1@4", diceLabel: "2×1d4+1", tier: "elite", gimmick: { kind: "burn", what: "square" }, text: "제곱수를 태움" , rage: { when: { kind: "miss" } } }),
  E({ id: "lord", name: "메르센 군주", floor: 3, def: 3048, dice: "k@6", diceLabel: "1d6", tier: "boss",
    gimmick: { kind: "boss", shell: 24, every: 5, order: ["square", "tri", "fib", "pow2", "prime"] }, text: "계열 지목·5턴마다 ×24" , rage: { when: { kind: "every", n: 3 } } }),
];

const byId = <T extends { id: string }>(a: T[]) => Object.fromEntries(a.map((x) => [x.id, x]));

export const BASE: V4Content = {
  units: byId(UNITS),
  spells: byId(SPELLS),
  enemies: byId(ENEMIES),
  rules: {
    drawPerTurn: 5, handMax: 10, fieldSize: 3, boardSize: 8,
    ap: { max: 3, gain: 1, skill: [1, 2], redraw: 2 }, redrawCards: 6, commandStart: 10, commanderHit: "empty",
  },
  // 분노 주사위 풀: 적이 분노에 들어설 때 지금 진영의 유닛을 맞힐 수 있는 것 중 하나를 받는다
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
  starter: ["sangaji", "sangaji", "splitter", "boardstrike1", "boardstrike2", "boardstrike2", "merge", "step", "gcdshield"],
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
