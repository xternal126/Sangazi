import type { Encounters, EnemyDef } from "../core/types";

/**
 * 적 로스터 (산판 개편안). 방어 수는 "어떤 열쇠가 통하는가", 주사위는 "누구를 노리는가 + 어떤 수를 산판에 주는가".
 * 기믹은 산판을 흔든다.
 */
const list: EnemyDef[] = [
  // ── 1층
  { id: "f1_even", name: "짝수 졸개", def: 12, dice: ["1d6"], hp: 3, dmg: 1, effects: [] },
  { id: "f1_odd", name: "홀수 졸개", def: 15, dice: ["1d6"], hp: 3, dmg: 1, effects: [] },
  { id: "f1_sentry", name: "파수꾼", def: 7, dice: ["1d4"], hp: 4, dmg: 1, effects: [] },
  { id: "f1_noise", name: "잡음", def: 24, dice: ["3d4"], hp: 4, dmg: 1, effects: [], gimmick: "splitDice", note: "굴린 주사위를 합치지 않고 하나하나 따로 산판에 놓는다" },
  { id: "f1_thief", name: "약수 도둑", def: 18, dice: ["1d6"], hp: 4, dmg: 1, effects: [], gimmick: "eatDivisor", note: "자기 턴 끝에 산판에서 18의 약수(1·2·3·6·9) 중 가장 왼쪽 하나를 지우고 생명 +1" },
  { id: "f1_shield", name: "방패꾼", def: 36, dice: ["1d4"], hp: 4, dmg: 1, effects: [], armor: 2, note: "보호막 2로 시작 (받는 피해를 먼저 막음)" },
  { id: "f1_minion", name: "이진 졸개", def: 16, dice: ["1d4"], hp: 2, dmg: 1, effects: [] },
  {
    id: "f1_boss", name: "메르센 31", def: 31, dice: ["1d6", "1d4"], hp: 8, dmg: 3, effects: [], boss: true, gimmick: "mersenne",
    note: "자기 턴 끝에 산판의 가장 큰 2의 거듭제곱을 그 자리에서 1 줄인다 (8 → 7) · 3턴마다 졸개 소환", summon: { every: 3, enemy: "f1_minion", max: 3 },
  },
  // ── 2층
  { id: "f2_knight", name: "13의 기사", def: 13, dice: ["1d12"], hp: 6, dmg: 2, effects: [] },
  { id: "f2_sealer", name: "봉인술사", def: 25, dice: ["1d6"], hp: 5, dmg: 1, effects: [], gimmick: "seal", note: "자기 턴 끝에 산판의 가장 큰 수를 봉인 (최대 2개). 봉인된 수는 칸만 차지하고 낼 수 없다. 쓰러뜨리면 풀림" },
  { id: "f2_witch", name: "독술사", def: 21, dice: ["1d8"], hp: 5, dmg: 1, effects: [], gimmick: "eatOdd", note: "자기 턴 끝에 산판의 홀수 중 가장 왼쪽 하나를 지우고, 생명이 가장 많은 아군에 독 1" },
  { id: "f2_breaker", name: "짝꿍 파괴자", def: 16, dice: ["1d8"], hp: 5, dmg: 1, effects: [], gimmick: "unpair", note: "자기 턴 끝에 산판의 같은 수 한 쌍(가장 큰 쌍)에서 왼쪽 것을 지운다" },
  { id: "f2_shuffler", name: "뒤섞개", def: 30, dice: ["2d6"], hp: 6, dmg: 1, effects: [], gimmick: "shuffle", note: "자기 턴 끝에 산판의 순서를 섞는다 (밀려나는 순서가 바뀜)" },
  { id: "f2_press", name: "판 압착기", def: 49, dice: ["1d6"], hp: 7, dmg: 2, effects: [], boardDelta: -1, note: "살아 있는 동안 산판 −1칸 (넘치는 수는 왼쪽부터 밀려남)" },
  {
    id: "f2_boss_c", name: "카마이클 561", def: 561, dice: ["1d12"], hp: 10, dmg: 3, effects: [], boss: true, gimmick: "carmichael",
    note: "가짜 소수: 자기 턴 끝에 산판의 가장 큰 소수 p를 그 자리에서 3p로 바꾼다 (7 → 21) · 3턴마다 소환", summon: { every: 3, enemy: "f2_witch", max: 3 },
  },
  {
    id: "f2_boss_p", name: "완전수 496", def: 496, dice: ["1d8"], hp: 12, dmg: 2, effects: [], boss: true, gimmick: "perfect",
    note: "자기 턴 끝에 산판에서 496의 약수를 왼쪽부터 2개까지 지우고, 하나당 보호막 +1 · 4턴마다 소환", summon: { every: 4, enemy: "f2_breaker", max: 3 },
  },
  // ── 3층
  { id: "f3_knight", name: "소수 기사 23", def: 23, dice: ["1d10"], hp: 8, dmg: 2, effects: [] },
  { id: "f3_peano", name: "페아노의 그림자", def: 37, dice: ["1d8"], hp: 7, dmg: 2, effects: [], gimmick: "succ", note: "자기 턴 끝에 산판의 모든 수 +1" },
  { id: "f3_ghost", name: "유령 수 221", def: 221, dice: ["1d12"], hp: 8, dmg: 2, effects: [], gimmick: "primeArmor", note: "산판에 소수가 2개 있을 때마다 받는 피해 −1" },
  { id: "f3_hcn", name: "고합성수 120", def: 120, dice: ["3d4"], hp: 12, dmg: 2, effects: [], gimmick: "splitDice", note: "굴린 주사위를 합치지 않고 하나하나 따로 산판에 놓는다" },
  { id: "f3_twin29", name: "쌍둥이 소수 29", def: 29, dice: ["1d8"], hp: 8, dmg: 2, effects: [], gimmick: "twinRage", note: "짝(31)이 쓰러지면 주사위가 한 단계 작아진다 (더 잘 맞힘)" },
  { id: "f3_twin31", name: "쌍둥이 소수 31", def: 31, dice: ["1d8"], hp: 8, dmg: 2, effects: [], gimmick: "twinRage", note: "짝(29)이 쓰러지면 주사위가 한 단계 작아진다 (더 잘 맞힘)" },
  {
    id: "f3_boss_g", name: "골드바흐", def: 58, dice: ["2d6"], hp: 12, dmg: 3, effects: [], boss: true, gimmick: "goldbach",
    note: "자기 턴 끝에 산판의 가장 큰 짝수를 지우고 두 소수로 나눠 놓는다 (10 → 3과 7) · 3턴마다 소환", summon: { every: 3, enemy: "f3_knight", max: 3 },
  },
  {
    id: "f3_boss_m", name: "메르센 127", def: 127, dice: ["1d8", "1d6"], hp: 12, dmg: 4, effects: [], boss: true, gimmick: "mersenne", boardDelta: -1,
    note: "산판 −1칸 · 자기 턴 끝에 가장 큰 2의 거듭제곱을 1 줄인다 · 3턴마다 소환", summon: { every: 3, enemy: "f3_peano", max: 3 },
  },
];

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(list.map((e) => [e.id, e]));

export const FLOORS: Encounters[] = [
  {
    early: [["f1_even", "f1_odd"], ["f1_sentry", "f1_even"], ["f1_thief", "f1_odd"]],
    late: [["f1_shield", "f1_sentry"], ["f1_noise", "f1_even", "f1_odd"], ["f1_thief", "f1_thief"], ["f1_noise", "f1_sentry"]],
    elite: [["f1_shield", "f1_thief", "f1_sentry"], ["f1_noise", "f1_noise", "f1_sentry"]],
    boss: [["f1_boss", "f1_minion"]],
  },
  {
    early: [["f2_knight", "f2_witch"], ["f2_sealer", "f2_breaker"], ["f2_shuffler", "f2_knight"]],
    late: [["f2_sealer", "f2_knight"], ["f2_witch", "f2_shuffler"], ["f2_breaker", "f2_knight", "f2_witch"]],
    elite: [["f2_press", "f2_knight"], ["f2_press", "f2_sealer"]],
    boss: [["f2_boss_c", "f2_witch"], ["f2_boss_p", "f2_breaker"]],
  },
  {
    early: [["f3_knight", "f3_peano"], ["f3_ghost", "f3_knight"], ["f3_hcn", "f3_peano"]],
    late: [["f3_hcn", "f3_knight"], ["f3_ghost", "f3_peano"], ["f3_knight", "f3_knight"]],
    elite: [["f3_twin29", "f3_twin31"], ["f3_hcn", "f3_ghost"]],
    boss: [["f3_boss_g", "f3_knight"], ["f3_boss_m", "f3_peano"]],
  },
];
