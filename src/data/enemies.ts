import type { Encounters, EnemyDef } from "../core/types";

/**
 * 적 로스터. 각 적의 방어 수는 "어떤 열쇠가 통하는가"라는 문제이고, 주사위는 "누구를 노리는가"를 정한다.
 * 층이 깊어질수록 방어 수는 커지고 작은 약수가 드물어진다.
 */
const list: EnemyDef[] = [
  // ── 1층
  { id: "f1_even", name: "짝수병", def: 12, dice: ["1d6"], hp: 3, dmg: 1, effects: [] },
  { id: "f1_odd", name: "홀수병", def: 15, dice: ["1d6"], hp: 3, dmg: 1, effects: [] },
  { id: "f1_sentry", name: "소수 파수꾼", def: 7, dice: ["1d4"], hp: 4, dmg: 1, effects: [] },
  { id: "f1_sting", name: "독침병", def: 18, dice: ["1d8"], hp: 3, dmg: 1, effects: ["hit_poison"] },
  { id: "f1_shield", name: "제곱 방패병", def: 36, dice: ["1d4"], hp: 5, dmg: 1, effects: [], shield: true },
  { id: "f1_twin11", name: "쌍둥이 형 11", def: 11, dice: ["1d8"], hp: 5, dmg: 1, effects: ["prime_stun"] },
  { id: "f1_twin13", name: "쌍둥이 아우 13", def: 13, dice: ["1d8"], hp: 5, dmg: 1, effects: ["prime_extra"] },
  { id: "f1_boss", name: "메르센 31", def: 31, dice: ["1d6", "1d4"], hp: 6, dmg: 3, effects: ["prime_extra"], boss: true, summon: { every: 3, enemy: "f1_even", max: 3 } },
  // ── 2층
  { id: "f2_golem", name: "합성 골렘", def: 60, dice: ["2d6"], hp: 8, dmg: 2, effects: [] },
  { id: "f2_knight", name: "13의 기사", def: 13, dice: ["1d12"], hp: 6, dmg: 2, effects: [] },
  { id: "f2_fog", name: "독안개", def: 21, dice: ["1d8"], hp: 5, dmg: 1, effects: ["hit_poison"] },
  { id: "f2_numb", name: "마비술사", def: 25, dice: ["1d6"], hp: 5, dmg: 1, effects: ["prime_stun"] },
  { id: "f2_shield", name: "큰 제곱 방패병", def: 49, dice: ["1d6"], hp: 7, dmg: 1, effects: [], shield: true },
  { id: "f2_twin17", name: "쌍둥이 소수 17", def: 17, dice: ["1d10"], hp: 7, dmg: 1, effects: ["prime_stun"] },
  { id: "f2_twin19", name: "쌍둥이 소수 19", def: 19, dice: ["1d10"], hp: 7, dmg: 1, effects: ["prime_extra"] },
  { id: "f2_guard", name: "완전수 수호자", def: 28, dice: ["1d8", "1d8"], hp: 10, dmg: 2, effects: ["square_heal"] },
  { id: "f2_boss", name: "카마이클 561", def: 561, dice: ["1d12"], hp: 9, dmg: 3, effects: ["prime_extra"], boss: true, summon: { every: 3, enemy: "f2_fog", max: 3 } },
  // ── 3층
  { id: "f3_knight", name: "소수 기사 23", def: 23, dice: ["1d10"], hp: 8, dmg: 2, effects: [] },
  { id: "f3_hcn", name: "고합성수 120", def: 120, dice: ["3d4"], hp: 12, dmg: 2, effects: [] },
  { id: "f3_wall", name: "서로소 성벽", def: 77, dice: ["1d8"], hp: 8, dmg: 1, effects: [], shield: true },
  { id: "f3_witch", name: "독술사", def: 55, dice: ["1d8"], hp: 7, dmg: 1, effects: ["hit_poison"] },
  { id: "f3_ghost", name: "유령 수 221", def: 221, dice: ["1d12"], hp: 8, dmg: 2, effects: ["prime_extra"] },
  { id: "f3_p29", name: "소수 형제 29", def: 29, dice: ["1d8"], hp: 8, dmg: 2, effects: ["prime_stun"] },
  { id: "f3_p37", name: "소수 형제 37", def: 37, dice: ["1d8"], hp: 8, dmg: 2, effects: ["prime_extra"] },
  { id: "f3_boss", name: "메르센 127", def: 127, dice: ["1d8", "1d6"], hp: 10, dmg: 4, effects: ["prime_extra"], boss: true, summon: { every: 3, enemy: "f3_witch", max: 3 } },
];

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(list.map((e) => [e.id, e]));

export const FLOORS: Encounters[] = [
  {
    early: [["f1_even", "f1_odd"], ["f1_sentry", "f1_even"], ["f1_sting", "f1_odd"]],
    late: [["f1_shield", "f1_sentry"], ["f1_sting", "f1_sting", "f1_even"], ["f1_odd", "f1_odd", "f1_sentry"]],
    elite: [["f1_twin11", "f1_twin13"], ["f1_shield", "f1_sentry", "f1_sting"]],
    boss: [["f1_boss", "f1_even"]],
  },
  {
    early: [["f2_golem", "f2_numb"], ["f2_knight", "f2_fog"], ["f2_shield", "f2_numb"]],
    late: [["f2_golem", "f2_fog"], ["f2_knight", "f2_numb"], ["f2_shield", "f2_knight"]],
    elite: [["f2_twin17", "f2_twin19"], ["f2_guard", "f2_numb"]],
    boss: [["f2_boss", "f2_numb"]],
  },
  {
    early: [["f3_knight", "f3_witch"], ["f3_hcn", "f3_wall"], ["f3_ghost", "f3_witch"]],
    late: [["f3_hcn", "f3_knight"], ["f3_ghost", "f3_wall", "f3_witch"], ["f3_knight", "f3_knight"]],
    elite: [["f3_p29", "f3_p37"], ["f3_hcn", "f3_ghost"]],
    boss: [["f3_boss", "f3_witch"]],
  },
];
