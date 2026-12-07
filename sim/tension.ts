/// <reference types="node" />
/**
 * 산판의 긴장 실험: npx tsx sim/tension.ts <변형 이름> [원정 수=60]
 * 변형별로 원정 승률과 지표(지불 가능률·점유율·밀려난 수·기술 사용률)를 JSON 한 줄로 낸다.
 */
import { validateContent } from "../src/core/validate";
import { newMetrics } from "./bot";
import { simRun } from "./expedition";
import { BASE_OPTS, buildContent, FULL_OPTS, P_OPTS, TensionOpts } from "./tension-content";

export const VARIANTS: Record<string, TensionOpts> = {
  A_now: BASE_OPTS,
  B_skill: { ...BASE_OPTS, skills: "all" },
  C_skillRep: { ...BASE_OPTS, skills: "all", skillMode: "replace" },
  D_full: FULL_OPTS,
  E_fullRep: { ...FULL_OPTS, skillMode: "replace" },
  F_fullRare: { ...FULL_OPTS, skills: "rare" },
  G_full6: { ...FULL_OPTS, boardSize: 6 },
  H_full7: { ...FULL_OPTS, boardSize: 7 },
  I_full10: { ...FULL_OPTS, boardSize: 10 },
  J_fullHard: { ...FULL_OPTS, hardSkills: true },
  K_noSkill: { ...FULL_OPTS, skills: "off" },
  L_fullRep7: { ...FULL_OPTS, skillMode: "replace", boardSize: 7 },
  M_fullRep6: { ...FULL_OPTS, skillMode: "replace", boardSize: 6 },
  N_narrow: { ...FULL_OPTS, narrowMore: true },
  O_one: { ...FULL_OPTS, skillMode: "one" },
  P_oneNarrow: { ...FULL_OPTS, skillMode: "one", narrowMore: true },
  Q_hardNarrow: { ...FULL_OPTS, hardSkills: true, narrowMore: true },
  R_one7: { ...FULL_OPTS, skillMode: "one", boardSize: 7 },
  S_oneNarrow7: { ...FULL_OPTS, skillMode: "one", narrowMore: true, boardSize: 7 },
  P2_noMore: { ...P_OPTS, moreCards: false, enemyBuff: undefined },
  P3_more: { ...P_OPTS, enemyBuff: undefined },
  P4_charge: { ...P_OPTS, upgrades: false },
  P5_upgrades: { ...P_OPTS, rework: false },
  P6_rework: P_OPTS,
  P7_rework4: { ...P_OPTS, enemyBuff: { charge: "strong", every: 4 } },
  P8_reworkAll5: { ...P_OPTS, enemyBuff: { charge: "all", every: 5 } },
  P9_reworkHp: { ...P_OPTS, enemyBuff: { charge: "strong", every: 5, hp: 1.25 } },
  T1_hp: { ...P_OPTS, enemyBuff: { hp: 1.3 } },
  T2_dmg: { ...P_OPTS, enemyBuff: { dmg3: 1 } },
  T3_hpDmg: { ...P_OPTS, enemyBuff: { hp: 1.3, dmg3: 1 } },
  T4_chBoss: { ...P_OPTS, enemyBuff: { charge: "boss" } },
  T5_chStrong: { ...P_OPTS, enemyBuff: { charge: "strong" } },
  T6_chAll: { ...P_OPTS, enemyBuff: { charge: "all" } },
  T7_chAll4: { ...P_OPTS, enemyBuff: { charge: "all", every: 4 } },
  T8_hpChStrong: { ...P_OPTS, enemyBuff: { hp: 1.3, charge: "strong" } },
  U1_brkBoss: { ...P_OPTS, enemyBuff: { charge: "boss" } },
  U2_brkStrong: { ...P_OPTS, enemyBuff: { charge: "strong" } },
  U3_brkAll: { ...P_OPTS, enemyBuff: { charge: "all" } },
  U4_brkAll4: { ...P_OPTS, enemyBuff: { charge: "all", every: 4 } },
  V1_bossHpDmg: { ...P_OPTS, enemyBuff: { charge: "boss", hp: 1.3, dmg3: 1 } },
  V2_strong4: { ...P_OPTS, enemyBuff: { charge: "strong", every: 4 } },
  V3_strong5: { ...P_OPTS, enemyBuff: { charge: "strong", every: 5 } },
  V4_bossHp: { ...P_OPTS, enemyBuff: { charge: "boss", hp: 1.3 } },
  U5_brkStrongHp: { ...P_OPTS, enemyBuff: { charge: "strong", hp: 1.2 } },
  F1_family: { ...P_OPTS, family: true },
  F2_familyHp14: { ...P_OPTS, family: true, enemyBuff: { charge: "strong", every: 5, hp: 1.4 } },
  F3_familyHp15: { ...P_OPTS, family: true, enemyBuff: { charge: "strong", every: 5, hp: 1.5 } },
  F4_familyChAll: { ...P_OPTS, family: true, enemyBuff: { charge: "all", every: 5, hp: 1.35 } },
  G1_patterns: { ...P_OPTS, patterns: true },
  E0_noEraser: { ...P_OPTS, eraser: { mode: "off" } },
  E1_pool3: { ...P_OPTS, eraser: { mode: "pool", n: 3 } },
  E2_start3: { ...P_OPTS, eraser: { mode: "start", n: 3 } },
  E3_start2: { ...P_OPTS, eraser: { mode: "start", n: 2 } },
  G2_patternsNoHp: { ...P_OPTS, patterns: true, enemyBuff: { charge: "strong", every: 5 } },
};

const name = process.argv[2] ?? "A_now";
const RUNS = +(process.argv[3] ?? 60);
const o = VARIANTS[name];
if (!o) throw new Error("변형 없음: " + name);
const c = buildContent(o);
const bad = validateContent(c);
if (bad.length) throw new Error(bad.join("\n"));

const t0 = Date.now();
const m = newMetrics();
let smart = 0, random = 0, hell = 0, normal = 0, hard = 0;
for (let i = 0; i < RUNS; i++) smart += +simRun(c, 7777 + i, "smart", 0, undefined, m).win;
for (let i = 0; i < RUNS; i++) random += +simRun(c, 7777 + i, "random").win;
let bt = 0, bn = 0, bossT = 0, bossN = 0;
for (let i = 0; i < RUNS; i++) {
  const r = simRun(c, 6666 + i, "smart", 0, "normal");
  normal += +r.win;
  for (const [k, t] of r.battles) {
    bt += t;
    bn++;
    if (k === "boss") (bossT += t), bossN++;
  }
}
for (let i = 0; i < RUNS; i++) hard += +simRun(c, 4444 + i, "smart", 0, "hard").win;
for (let i = 0; i < RUNS; i++) hell += +simRun(c, 5555 + i, "smart", 0, "hell").win;

console.log(
  JSON.stringify({
    name,
    opts: o,
    runs: RUNS,
    smart: smart / RUNS,
    random: random / RUNS,
    hell: hell / RUNS,
    normal: normal / RUNS,
    hard: hard / RUNS,
    turnsPerBattle: bt / Math.max(1, bn),
    turnsPerBoss: bossT / Math.max(1, bossN),
    occ: m.occ / m.turns,
    pushPerTurn: m.pushOut / m.turns,
    spells: m.spells,
    skills: m.skills,
    sec: (Date.now() - t0) / 1000,
  }),
);
