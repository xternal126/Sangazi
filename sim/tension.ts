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
  P2_noMore: { ...P_OPTS, moreCards: false },
  P3_more: P_OPTS,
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
let smart = 0, random = 0, hell = 0;
for (let i = 0; i < RUNS; i++) smart += +simRun(c, 7777 + i, "smart", 0, undefined, m).win;
for (let i = 0; i < RUNS; i++) random += +simRun(c, 7777 + i, "random").win;
for (let i = 0; i < RUNS; i++) hell += +simRun(c, 5555 + i, "smart", 0, "hell").win;

console.log(
  JSON.stringify({
    name,
    opts: o,
    runs: RUNS,
    smart: smart / RUNS,
    random: random / RUNS,
    hell: hell / RUNS,
    occ: m.occ / m.turns,
    pushPerTurn: m.pushOut / m.turns,
    spells: m.spells,
    skills: m.skills,
    sec: (Date.now() - t0) / 1000,
  }),
);
