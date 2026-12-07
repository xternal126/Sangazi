import type { RunConfig } from "../core/types";
import { STARTER_DECK } from "./cards";

/** 원정 수치. 층 수·난이도는 M5에서 정한다 (지금은 1층). */
export const RUN: RunConfig = {
  commanderHp: 30,
  difficulties: [
    { id: "easy", name: "쉬움", hp: 30 },
    { id: "normal", name: "보통", hp: 10 },
    { id: "hard", name: "어려움", hp: 5 },
    { id: "hell", name: "지옥", hp: 1 },
  ],
  startGold: 50,
  starterDeck: STARTER_DECK,
  mapRows: 7,
  mapCols: 3,
  earlyRows: 2,
  eliteFromRow: 2,
  nodeOdds: { battle: 0.5, elite: 0.16, shop: 0.16, rest: 0.18 },
  battleGold: [15, 25],
  eliteGold: [35, 45],
  rewardRarity: { normal: [0.6, 0.3, 0.1], elite: [0.1, 0.55, 0.35], boss: [0, 0.4, 0.6], shop: [0.5, 0.35, 0.15] },
  rewardChoices: 3,
  shopItems: 5,
  shopPrice: [40, 70, 110],
  removePrice: 50,
  modPrice: 60,
  upgradePrice: 50,
  restHealFrac: 0.3,
  minUnits: 3,
  modLimit: 3,
  commandStart: 10,
  commandGain: { elite: 1, boss: 3 },
  floorHealFrac: 0.5,
  endless: { hpPerFloor: 0.25, dmgEvery: 2 },
};
