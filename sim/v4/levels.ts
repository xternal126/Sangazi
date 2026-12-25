/// <reference types="node" />
/**
 * 고유 강화 실험: 초반 유닛 일격을 0단계(약함)로 시작하고 강화 기회에 따라 완주·전투 길이가 어떻게 바뀌나.
 * 일격 가치 = 그 일격이 있을 때 점수 − 막았을 때(AP 99) 점수.
 * npx tsx sim/v4/levels.ts [원정=200] [생명=3] → reports/v4-levels.md
 */
import { writeFileSync } from "node:fs";
import { runPar, type Job } from "./par";

const RUNS = +(process.argv[2] ?? 200);
const HP = +(process.argv[3] ?? 3);
const off = (...ids: string[]) => ids.map((id) => `for (const k of Object.keys(c.units)) if (k === "${id}" || c.units[k].base === "${id}") c.units[k].strikeAp = 99;`).join("");
const offLv0 = (...ids: string[]) => ids.map((id) => `c.units.${id}.strikeAp = 99;`).join("");
const ROWS: [string, Partial<Job>][] = [
  ["기준안 (강화 없음, 지금 일격)", { set: "base" }],
  ["기준안: 시작 유닛 일격 막음", { set: "base", patch: off("sangaji", "splitter", "abacus") }],
  ["0단계 시작, 강화 없음", { set: "upg", upgrade: "none" }],
  ["0단계: 시작 유닛 일격 막음", { set: "upg", upgrade: "none", patch: off("sangaji", "splitter", "abacus", "wall") }],
  ["0단계: 산가지 일격만 막음", { set: "upg", upgrade: "none", patch: offLv0("sangaji") }],
  ["0단계: 주판알 일격만 막음", { set: "upg", upgrade: "none", patch: offLv0("abacus") }],
  ["0단계: 분해공 일격만 막음", { set: "upg", upgrade: "none", patch: offLv0("splitter") }],
  ["강화: 정예·보스 뒤", { set: "upg", upgrade: "elite" }],
  ["강화: 정예·보스 뒤 + 시작 전 1번(주판알)", { set: "upg", upgrade: "elite", patch: "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));" }],
  ["강화: 구역마다", { set: "upg", upgrade: "zone" }],
  ["강화: 구역마다 + 시작 전 1번(주판알)", { set: "upg", upgrade: "zone", patch: "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));" }],
];

async function main() {
  const L = [`# 고유 강화 실험 (원정 ${RUNS}, 생명 ${HP})`, "",
    "0단계: 산가지 수 2개→작은 쪽 AP2 / 주판알 같은 수 2개→합 AP1 / 분해공 AP3 / 성벽 수 2개→작은 쪽 AP2. 2단계 = 지금 일격.",
    "점수 = 이긴 전투 + 완주 3. 일격 가치 = 같은 줄 묶음의 위쪽(일격 있음) − 그 줄.", "",
    "| 규칙 | 점수 | 완주 | 일반 턴 | 정예 턴 | 보스 턴 | 전투당 유닛 잃음 | 1막 통과 |", "| --- | --- | --- | --- | --- | --- | --- | --- |"];
  for (const [name, j] of ROWS) {
    const logs = await runPar({ set: "base", from: 0, to: RUNS, hp: HP, picker: "heuristic", ...j } as Job);
    const sc = logs.reduce((a, r) => a + r.battlesWon + (r.won ? 3 : 0), 0) / RUNS;
    const bs = logs.flatMap((r) => r.battles);
    const t = (k: string) => { const x = bs.filter((b) => b.kind === k && b.won); return x.length ? (x.reduce((a, b) => a + b.turns, 0) / x.length).toFixed(1) : "-"; };
    const act1 = logs.filter((r) => r.floor > 1 || r.won).length / RUNS;
    L.push(`| ${name} | ${sc.toFixed(2)} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${t("normal")} | ${t("elite")} | ${t("boss")} | ${(bs.reduce((a, b) => a + (b.lost ?? 0), 0) / bs.length).toFixed(2)} | ${(act1 * 100).toFixed(0)}% |`);
    console.error(L[L.length - 1]);
  }
  writeFileSync("reports/v4-levels.md", L.join("\n") + "\n");
}
main();
