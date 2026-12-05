import type { Encounters, EnemyDef } from "../core/types";

/** 임시 적 로스터 (M1 동작 확인용) */
const list: EnemyDef[] = [
  { id: "even_soldier", name: "짝수병", def: 12, dice: ["1d6"], hp: 3, dmg: 1, effects: [] },
  { id: "odd_soldier", name: "홀수병", def: 21, dice: ["1d6"], hp: 3, dmg: 1, effects: [] },
  { id: "prime7", name: "소수 파수꾼 7", def: 7, dice: ["1d4"], hp: 4, dmg: 1, effects: [] },
  { id: "square_guard", name: "제곱 방패병", def: 49, dice: ["1d6"], hp: 5, dmg: 1, effects: [], shield: true },
  { id: "stinger", name: "독침병", def: 27, dice: ["1d8"], hp: 3, dmg: 1, effects: ["hit_poison"] },
  // 정예: 서로 다른 소수 방어 둘
  { id: "twin11", name: "쌍둥이 소수 11", def: 11, dice: ["1d8"], hp: 5, dmg: 1, effects: ["prime_stun"] },
  { id: "twin13", name: "쌍둥이 소수 13", def: 13, dice: ["1d8"], hp: 5, dmg: 1, effects: ["prime_extra"] },
  {
    id: "mersenne31",
    name: "메르센 31",
    def: 31,
    dice: ["1d6", "1d4"],
    hp: 9,
    dmg: 2,
    effects: ["prime_extra"],
    boss: true,
    summon: { every: 3, enemy: "even_soldier", max: 3 },
  },
];

export const ENEMIES: Record<string, EnemyDef> = Object.fromEntries(list.map((e) => [e.id, e]));

const ENCOUNTERS: Encounters = {
  early: [["even_soldier", "odd_soldier"], ["prime7", "even_soldier"], ["stinger", "odd_soldier"]],
  late: [["square_guard", "prime7"], ["stinger", "stinger", "even_soldier"]],
  elite: [["twin11", "twin13"]],
  boss: [["mersenne31", "even_soldier"]],
};

/** 층별 구성 (임시: 세 층 모두 같음) */
export const FLOORS: Encounters[] = [ENCOUNTERS, ENCOUNTERS, ENCOUNTERS];
