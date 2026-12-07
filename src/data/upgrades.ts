import type { Cost, NumClass, SkillDef, SpellOp } from "../core/types";

/**
 * 카드 고유 강화 (체험판). 카드마다 단계별 덮어쓰기 목록.
 * - 약한 카드(시뮬 사용률 낮음): 2단계 · 강한 카드: 1단계 · 5코스트 유닛: 없음
 * - 강화는 비용을 넓히거나(명중·지불 가능한 수의 집합을 넓힘) 결과를 키우는 쪽으로만.
 * - "강함/약함"은 sim/tension.ts P4_charge 지표 기준: 주문 사용/손패 40%+, 유닛 기술 사용 30%+ 를 강함으로 (+직접 플레이 인상).
 */
export interface UpPatch {
  text?: string;
  pay?: Cost;
  ops?: SpellOp[];
  keep?: boolean;
  exhaust?: boolean;
  hp?: number;
  dmg?: number;
  skill?: Partial<SkillDef>;
}

const any = (count: number, min?: number, max?: number): Cost => ({ kind: "class", cls: "any", count, ...(min ? { min } : {}), ...(max ? { max } : {}) });

export const UPGRADES: Record<string, UpPatch[]> = {
  /* ───────── 주문 · 강함 (1단계) ───────── */
  insight: [{ ops: [{ op: "draw", n: 3 }], text: "3장 뽑기" }],
  pledge: [{ pay: any(2), text: "고른 수를 고정. 턴이 끝날 때 모두 남아 있으면 다음 턴 2장 더 뽑기" }],
  taunt: [{ ops: [{ op: "taunt" }, { op: "armor", n: 1 }], text: "다음 적 턴에 적이 이 아군만 노림. 보호막 +1" }],
  empty: [{ ops: [{ op: "draw", n: 2 }], text: "2장 뽑기" }],
  eraser: [{ ops: [{ op: "erase" }, { op: "draw", n: 1 }], text: "산판의 수를 최대 3개 골라 지우고 1장 뽑기 (수를 먼저 탭해 고르기)" }],
  bless: [{ pay: { kind: "class", cls: "prime", count: 1 } }],
  master_key: [{ ops: [{ op: "keyOne" }, { op: "dmgUp", n: 1 }], text: "아군 하나의 다음 공격 주사윗값을 1로 (반드시 명중). 이번 턴 피해 +1" }],
  induction: [{ keep: true, text: "3장 뽑기 (수는 남음)" }],
  double: [{ pay: { kind: "class", cls: "pow2", count: 1, min: 2 } }],
  sq_shield: [{ pay: { kind: "class", cls: "square", count: 1 }, ops: [{ op: "armorSqrt" }, { op: "armor", n: 1 }], text: "아군 하나에 보호막 +(√연소한 수 + 1) (9→4)" }],
  law: [{ pay: { kind: "sum", min: 20 } }],
  retort: [{ ops: [{ op: "damage", n: 3 }], text: "적 하나에게 피해 3" }],
  spiral: [{ pay: { kind: "fibRun", len: 2 } }],
  reduce: [{ keep: true, text: "아군 하나의 방어 수를 고른 수로 나눔 (나눠떨어질 때만, 수는 남음)" }],

  /* ───────── 주문 · 약함 (2단계) ───────── */
  collatz_step: [
    { keep: true, text: "고른 수가 짝수면 ÷2, 홀수면 ×3+1을 추가 (원래 수는 남음)" },
    { keep: true, ops: [{ op: "placeCollatz" }, { op: "draw", n: 1 }], text: "고른 수가 짝수면 ÷2, 홀수면 ×3+1을 추가 (원래 수는 남음). 1장 뽑기" },
  ],
  contract: [
    { pay: { kind: "class", cls: "even", count: 1 } },
    { pay: { kind: "class", cls: "even", count: 1 }, ops: [{ op: "shrinkDie" }, { op: "shrinkDie" }], text: "아군 하나의 주사위를 두 단계 축소 (d8→d4)" },
  ],
  key: [
    { pay: any(1, 2) },
    { pay: any(1, 2), ops: [{ op: "setKey" }, { op: "dmgUp", n: 1 }], text: "아군 하나의 다음 공격은 굴리지 않고 주사윗값을 연소한 수로 정함 (산판에 추가하지 않음). 이번 턴 피해 +1" },
  ],
  sieve_all: [
    { pay: { kind: "class", cls: "prime", count: 2, distinct: true } },
    { pay: { kind: "class", cls: "prime", count: 2, distinct: true }, keep: true, text: "모든 적에게 피해 2. 방어 수가 소수인 적은 마비 (수는 남음)" },
  ],
  add_die: [
    { pay: { kind: "sum", min: 14 } },
    { pay: { kind: "sum", min: 14 }, ops: [{ op: "addDie", die: "1d4" }, { op: "draw", n: 1 }], text: "적 하나에 주사위 1d4 추가 (최대 3개). 1장 뽑기" },
  ],
  cleanup: [
    { ops: [{ op: "draw", n: 3 }], text: "3장 뽑기" },
    { ops: [{ op: "draw", n: 3 }], exhaust: false, text: "3장 뽑기" },
  ],
  twin_star: [
    { pay: { kind: "class", cls: "prime", count: 2, distinct: true } },
    { pay: { kind: "class", cls: "prime", count: 2, distinct: true }, ops: [{ op: "bonusAttack" }, { op: "dmgUp", n: 1 }], text: "이번 턴 아군 하나의 공격 +1회, 피해 +1" },
  ],
  gcd_gate: [
    { pay: { kind: "class", cls: "prime", count: 1 } },
    { pay: { kind: "class", cls: "prime", count: 1 }, ops: [{ op: "transform", t: "notCoprime" }, { op: "draw", n: 1 }], text: "이번 턴 동안 아군 하나는 주사윗값과 대상 방어 수에 1이 아닌 공약수가 있어도 적중. 1장 뽑기" },
  ],
  squaring: [
    { pay: any(1, 2, 31) },
    { pay: any(1, 2, 31), keep: true, text: "고른 수의 제곱을 추가 (3→9, 원래 수는 남음)" },
  ],
  counter: [
    { pay: any(1, 2), text: "연소한 수가 적 하나의 방어 수의 약수면 그 적 마비" },
    { pay: any(1, 2), ops: [{ op: "stunIfDivides" }, { op: "damage", n: 1 }], text: "적 하나에게 피해 1. 연소한 수가 그 적 방어 수의 약수면 마비" },
  ],
  stroke: [
    { exhaust: false },
    { exhaust: false, pay: { kind: "class", cls: "odd", count: 1 }, ops: [{ op: "placeN", n: 1, count: 3 }], text: "1을 세 개 추가" },
  ],
  expand: [
    { pay: { kind: "class", cls: "odd", count: 2 } },
    { pay: { kind: "class", cls: "odd", count: 1 } },
  ],
  cubing: [
    { keep: true, text: "고른 수의 세제곱을 추가 (2→8, 3→27, 원래 수는 남음)" },
    { keep: true, ops: [{ op: "placeCube" }, { op: "draw", n: 1 }], text: "고른 수의 세제곱을 추가 (원래 수는 남음). 1장 뽑기" },
  ],
  division: [
    { ops: [{ op: "placeQuot" }, { op: "draw", n: 1 }], text: "연소한 두 수 중 큰 수 ÷ 작은 수를 추가 (나누어떨어질 때만, 12·3→4). 1장 뽑기" },
    { keep: true, ops: [{ op: "placeQuot" }, { op: "draw", n: 1 }], text: "고른 두 수 중 큰 수 ÷ 작은 수를 추가 (나누어떨어질 때만, 수는 남음). 1장 뽑기" },
  ],
  oath: [
    { pay: any(1, 2) },
    { pay: any(1, 2), ops: [{ op: "revive" }, { op: "armor", n: 1 }], text: "아군 하나가 다음 치명상을 생명 1로 버팀. 보호막 +1" },
  ],
  factorize: [
    { pay: { kind: "class", cls: "composite", count: 1 } },
    { pay: { kind: "class", cls: "composite", count: 1 }, ops: [{ op: "placeFactors" }, { op: "draw", n: 1 }], text: "연소한 수의 소인수들을 추가 (12→2·2·3). 1장 뽑기" },
  ],
  sum: [
    { pay: any(2) },
    { pay: any(2), ops: [{ op: "placeSum" }, { op: "draw", n: 1 }], text: "연소한 두 수의 합을 추가 (결과 999 이하). 1장 뽑기" },
  ],
  twice: [
    { pay: any(1) },
    { pay: any(1), keep: true, text: "고른 수의 두 배를 추가 (결과 999 이하, 원래 수는 남음)" },
  ],
  bundle: [
    { pay: any(3), text: "고른 세 수를 고정. 수는 그대로 남고, 산판이 넘쳐도 밀려나지 않음" },
    { pay: any(3), ops: [{ op: "pin" }, { op: "draw", n: 1 }], text: "고른 세 수를 고정 (밀려나지 않음). 1장 뽑기" },
  ],
  mirror: [
    { keep: true, text: "고른 수의 자릿수를 뒤집어 추가 (13→31, 원래 수는 남음). 뒤집어도 같은 수면 사용 불가" },
    { keep: true, ops: [{ op: "placeReverse" }, { op: "draw", n: 1 }], text: "고른 수의 자릿수를 뒤집어 추가 (원래 수는 남음). 1장 뽑기" },
  ],
  recall: [
    { pay: { kind: "free" } },
    { pay: { kind: "free" }, ops: [{ op: "recall" }, { op: "draw", n: 1 }], text: "이번 턴에 밀려난 수 중 가장 큰 수를 다시 추가. 1장 뽑기" },
  ],
  widen: [
    { pay: { kind: "class", cls: "square", count: 1 } },
    { pay: { kind: "class", cls: "square", count: 1 }, exhaust: false },
  ],

  /* ───────── 유닛 · 강함 (1단계) ───────── */
  riposte: [{ skill: { ops: [{ op: "armor", n: 1 }, { op: "dmgUp", n: 1 }], text: "이 유닛 보호막 +1, 이번 턴 피해 +1" } }],
  zen: [{ skill: { pay: any(3) } }],
  odd: [{ hp: 6 }],
  factor: [{ skill: { ops: [{ op: "damage", n: 2 }], text: "그 적에게 피해 2" } }],
  gauss: [{ skill: { keep: true, text: "고른 수의 n−1 또는 n+1 추가 (원래 수는 남음)" } }],
  square: [{ skill: { ops: [{ op: "taunt" }, { op: "armor", n: 2 }], text: "이 유닛 도발 + 보호막 2" } }],
  brahma: [{ skill: { pay: any(2) } }],
  jupan: [{ hp: 5, skill: { ops: [{ op: "draw", n: 2 }], text: "2장 뽑기" } }],
  monad: [{ hp: 8 }],
  locksmith: [{ hp: 7, skill: { pay: any(1) } }],
  cube: [{ skill: { pay: { kind: "class", cls: "cube", count: 1 } } }],

  /* ───────── 유닛 · 약함 (2단계) ───────── */
  sangaji: [{ hp: 4 }, { hp: 4, skill: { pay: any(1, 6) } }],
  even: [{ skill: { pay: { kind: "class", cls: "even", count: 1 } } }, { hp: 6, skill: { pay: { kind: "class", cls: "even", count: 1 }, ops: [{ op: "armor", n: 2 }], text: "이 유닛 보호막 +2" } }],
  surveyor: [{ skill: { pay: any(1) } }, { hp: 5, dmg: 2, skill: { pay: any(1) } }],
  pyth: [{ skill: { keep: true } }, { hp: 6, dmg: 2, skill: { keep: true } }],
  fermat: [{ skill: { keep: true } }, { hp: 8, skill: { keep: true } }],
  twinseek: [{ skill: { keep: true } }, { hp: 5, dmg: 2, skill: { keep: true } }],
  twin: [{ skill: { keep: true } }, { hp: 6, dmg: 2, skill: { keep: true } }],
  divider: [{ skill: { keep: true } }, { hp: 5, dmg: 2, skill: { keep: true } }],
  euclid: [{ skill: { keep: true } }, { hp: 6, dmg: 2, skill: { keep: true } }],
  fibo: [{ skill: { keep: true } }, { hp: 6, dmg: 2, skill: { keep: true } }],
  power: [{ skill: { keep: true } }, { hp: 6, dmg: 2, skill: { keep: true } }],
  sieve: [{ skill: { keep: true } }, { hp: 6, dmg: 2, skill: { keep: true } }],
  perfect: [{ skill: { pay: { kind: "divisorOf", n: 28, count: 1 } } }, { hp: 8, skill: { pay: { kind: "divisorOf", n: 28, count: 1 }, ops: [{ op: "healLowest", n: 2 }], text: "생명이 가장 적은 아군 생명 +2" } }],
  sanhak: [{ skill: { ops: [{ op: "pin" }, { op: "draw", n: 1 }], text: "고른 수를 고정. 1장 뽑기" } }, { hp: 5, dmg: 2, skill: { ops: [{ op: "pin" }, { op: "draw", n: 1 }], text: "고른 수를 고정. 1장 뽑기" } }],
  euler: [{ skill: { pay: { kind: "class", cls: "enemy", count: 1 } } }, { skill: { pay: { kind: "class", cls: "enemy", count: 1 }, ops: [{ op: "poison", n: 2 }], text: "대상 적에게 독 +2" } }],
};

/** 유닛 재설계(rework)에 맞춘 강화. UPGRADES의 같은 키를 덮어쓴다 */
export const REWORK_UPGRADES: Record<string, UpPatch[]> = {
  jupan: [{ hp: 5, skill: { ops: [{ op: "draw", n: 2 }], text: "2장 뽑기" } }],
  sangaji: [{ hp: 5 }, { hp: 5, skill: { pay: { kind: "class", cls: "any", count: 1, min: 4 } } }],
  sanhak: [{ hp: 5 }, { hp: 5, dmg: 2 }],
  factor: [{ hp: 7 }],
  monad: [{ skill: { ops: [{ op: "keyOne" }, { op: "dmgUp", n: 1 }], text: "이 유닛 다음 공격의 주사윗값을 1로 (반드시 명중), 이번 턴 피해 +1" } }],
  locksmith: [{ skill: { ops: [{ op: "setKey" }, { op: "dmgUp", n: 1 }], text: "이 유닛 다음 공격의 주사윗값을 연소한 수로 정함 (산판에 추가 안 함), 이번 턴 피해 +1" } }],
  gauss: [{ skill: { target: "self", ops: [{ op: "placeRunExt" }, { op: "dmgUp", n: 1 }], text: "n−1 또는 n+1 추가, 이번 턴 이 유닛 피해 +1" } }],
  fermat: [{ skill: { keep: true } }, { skill: { keep: true, target: "self", ops: [{ op: "placeNextPrime" }, { op: "armor", n: 1 }], text: "고른 수보다 큰 가장 작은 소수 추가, 이 유닛 보호막 +1" } }],
  even: [
    { skill: { pay: { kind: "class", cls: "even", count: 2 } } },
    { skill: { pay: { kind: "class", cls: "even", count: 2 }, ops: [{ op: "taunt" }, { op: "armor", n: 1 }], text: "이 유닛 도발 + 보호막 +1" } },
  ],
  surveyor: [{ skill: { pay: { kind: "class", cls: "triangular", count: 1 } } }, { hp: 5, dmg: 2, skill: { pay: { kind: "class", cls: "triangular", count: 1 } } }],
  divider: [{ hp: 5 }, { hp: 5, dmg: 2 }],
  twinseek: [{ hp: 6 }, { hp: 6, dmg: 2 }],
  twin: [{ dmg: 2 }, { dmg: 2, hp: 7 }],
  fibo: [{ hp: 6 }, { hp: 6, dmg: 2 }],
  power: [{ hp: 6 }, { hp: 6, dmg: 2 }],
  euclid: [{ hp: 6 }, { hp: 6, dmg: 2 }],
  sieve: [{ skill: { pay: { kind: "class", cls: "prime", count: 2, distinct: true } } }, { hp: 6, skill: { pay: { kind: "class", cls: "prime", count: 2, distinct: true } } }],
  cube: [{ skill: { ops: [{ op: "dmgUp", n: 3 }], text: "이번 턴 이 유닛 피해 +3" } }],
  zen: [{ skill: { pay: { kind: "class", cls: "any", count: 2 } } }],
};

/** 수 계열 개편(applyFamily)에 맞춘 강화. REWORK_UPGRADES 위에 덮어씀 */
const per = (cls: NumClass, cap: number) => ({ cls, cap });
export const FAMILY_UPGRADES: Record<string, UpPatch[]> = {
  even: [
    { skill: { pay: { kind: "class", cls: "even", count: 2 } } },
    { skill: { pay: { kind: "class", cls: "even", count: 2 }, ops: [{ op: "taunt" }, { op: "armor", n: 1 }, { op: "dmgUp", n: 0, per: per("even", 2) }], text: "이 유닛 도발 + 보호막 +1, 이번 턴 피해 + 산판의 짝수 개수 (최대 +2)" } },
  ],
  cube: [{ skill: { ops: [{ op: "dmgUp", n: 3, per: per("cube", 1) }], text: "이번 턴 이 유닛 피해 +3, 산판에 세제곱수가 남아 있으면 +1" } }],
  sieve: [
    { skill: { ops: [{ op: "damage", n: 2, per: per("prime", 1) }], text: "대상 적에게 피해 2, 산판에 소수가 남아 있으면 +1" } },
    { hp: 6, skill: { ops: [{ op: "damage", n: 2, per: per("prime", 1) }], text: "대상 적에게 피해 2, 산판에 소수가 남아 있으면 +1" } },
  ],
  sum: [
    { ops: [{ op: "placeSum" }, { op: "damage", n: 1, per: per("odd", 2) }, { op: "draw", n: 1 }], text: "연소한 두 홀수의 합을 추가, 적 하나에게 피해 1 + 산판의 홀수 개수 (최대 +2). 1장 뽑기" },
    { keep: true, ops: [{ op: "placeSum" }, { op: "damage", n: 1, per: per("odd", 2) }, { op: "draw", n: 1 }], text: "고른 두 홀수의 합을 추가 (수는 남음), 적 하나에게 피해 1 + 산판의 홀수 개수 (최대 +2). 1장 뽑기" },
  ],
  twice: [
    { keep: true, text: "고른 수의 두 배를 추가 (수는 남음), 적 하나에게 피해 1 + 산판의 삼각수 개수 (최대 +2)" },
    { keep: true, ops: [{ op: "placeDouble" }, { op: "damage", n: 1, per: per("triangular", 2) }, { op: "draw", n: 1 }], text: "고른 수의 두 배를 추가 (수는 남음), 적 하나에게 피해 1 + 산판의 삼각수 개수 (최대 +2). 1장 뽑기" },
  ],
  division: [
    { keep: true, text: "고른 두 짝수 중 큰 수 ÷ 작은 수를 추가 (나누어떨어질 때만, 수는 남음), 적 하나에게 피해 = 산판의 짝수 개수 (최대 2)" },
    { keep: true, ops: [{ op: "placeQuot" }, { op: "damage", n: 0, per: per("even", 2) }, { op: "draw", n: 1 }], text: "고른 두 짝수 중 큰 수 ÷ 작은 수를 추가 (수는 남음), 적 하나에게 피해 = 산판의 짝수 개수 (최대 2). 1장 뽑기" },
  ],
  squaring: [
    { pay: any(1, 2, 31), text: "연소한 수의 제곱을 추가 (3→9), 적 하나에게 피해 = 산판의 제곱수 개수 (최대 2)" },
    { pay: any(1, 2, 31), keep: true, text: "고른 수의 제곱을 추가 (3→9, 원래 수는 남음), 적 하나에게 피해 = 산판의 제곱수 개수 (최대 2)" },
  ],
  cubing: [
    { keep: true, text: "고른 수의 세제곱을 추가 (원래 수는 남음), 적 하나에게 피해 = 산판의 세제곱수 개수 (최대 2)" },
    { keep: true, ops: [{ op: "placeCube" }, { op: "damage", n: 0, per: per("cube", 2) }, { op: "draw", n: 1 }], text: "고른 수의 세제곱을 추가 (원래 수는 남음), 적 하나에게 피해 = 산판의 세제곱수 개수 (최대 2). 1장 뽑기" },
  ],
  widen: [{ exhaust: false, text: "이번 전투 동안 산판 +1칸. 1장 뽑기 (소멸하지 않음)" }],
  spiral: [{ ops: [{ op: "damage", n: 2, addMinPaid: true }], text: "적 하나에게 피해 (연소한 수 중 가장 작은 수 + 2)" }],
  factorize: [
    { pay: { kind: "class", cls: "composite", count: 1 } },
    { pay: { kind: "class", cls: "composite", count: 1 }, keep: true, text: "고른 합성수의 소인수들을 추가 (수는 남음). 1장 뽑기" },
  ],
};
