import type { Rules } from "../core/types";

/** 규칙 수치. 미결 과제(EP 상한·패 크기·축소 하한)는 M5에서 시뮬로 맞춘다. */
export const RULES: Rules = {
  epStart: 3,
  epCap: 6,
  drawPerTurn: 5,
  handMax: 10,
  fieldSize: 3,
  attackCost: 1,
  retreatCost: 1,
  maxExtraAttacks: 2,
  poisonCap: 4,
  minFace: 4,
  maxFace: 20,
  maxEnemyDice: 3,
  maxDef: 1000,
};
