import type { Rules } from "../core/types";

/** 규칙 수치. 산판 칸 수는 시뮬로 맞춘다. */
export const RULES: Rules = {
  drawPerTurn: 5,
  handMax: 10,
  fieldSize: 3,
  boardSize: 8,
  maxNum: 999,
  maxExtraAttacks: 2,
  poisonCap: 4,
  minFace: 4,
  maxFace: 20,
  maxEnemyDice: 3,
  maxDef: 1000,
};
