/// <reference types="node" />
/** 보스전 시간 초과 실험. npx tsx sim/v4/boss.ts [원정=200] → reports/v4-boss.md */
import { writeFileSync } from "node:fs";
import { runPar } from "./par";

const RUNS = +(process.argv[2] ?? 200);
const G = `const g = c.enemies.lord.gimmick;`;
export const VARIANTS: Record<string, string> = {
  "지금 (3048=24·127, 5턴마다 ×24)": "",
  "껍질 재생 없음": `${G} g.every = 999;`,
  "껍질 재생 8턴마다": `${G} g.every = 8;`,
  "핵 31 (744=24·31)": `c.enemies.lord.def = 744;`,
  "핵 63=2⁶−1 아님→ 핵 61 (1464)": `c.enemies.lord.def = 1464;`,
  "시작 덱 +합치기 1장": `c.starter.push("merge");`,
  "시작 덱 +공배수 일격": `c.starter.push("lcmstrike");`,
  "시작 덱 +산판 일격 3": `c.spells.boardstrike3 = { ...c.spells.boardstrike2, id: "boardstrike3", name: "산판 일격 3", cost: { fam: "any", count: 3 } }; c.starter.push("boardstrike3");`,
  "산판 일격 2 → 3 한 장 교체": `c.spells.boardstrike3 = { ...c.spells.boardstrike2, id: "boardstrike3", name: "산판 일격 3", cost: { fam: "any", count: 3 } }; c.starter.splice(c.starter.indexOf("boardstrike2"), 1, "boardstrike3");`,
  "보스 주사위 2ⁿ (2~64)": `c.enemies.lord.dice = "2^k@6";`,
  "계열 지목 없음": `${G} g.order = ["none"];`,
  "핵 7·31 (5208=24·7·31)": `c.enemies.lord.def = 5208;`,
  "핵 7·31, 재생 없음": `c.enemies.lord.def = 5208; ${G} g.every = 999;`,
  "핵 31·31 (23064)": `c.enemies.lord.def = 23064;`,
  "핵 7·31, 3턴마다 ×24": `c.enemies.lord.def = 5208; ${G} g.every = 3;`,
  "핵 7·31·31 (161448)": `c.enemies.lord.def = 161448;`,
  "핵 7·31·31, 4턴마다 ×24": `c.enemies.lord.def = 161448; ${G} g.every = 4;`,
  "핵 7·7·31·31 (1130136)": `c.enemies.lord.def = 1130136;`,
};

async function main() {
  const L = [`# 보스전 실험 (원정 ${RUNS}, 체력 3)`, "", "| 안 | 완주 | 보스 승률 | 보스전 평균 턴(이긴 판) | 핵 노출→처치 |", "| --- | --- | --- | --- | --- |"];
  const only = process.env.ONLY?.split(",");
  for (const [name, patch] of Object.entries(VARIANTS)) {
    if (only && !only.some((o) => name.includes(o))) continue;
    const logs = await runPar({ set: "base", from: 0, to: RUNS, hp: 3, picker: "heuristic", patch });
    const bb = logs.flatMap((r) => r.battles).filter((b) => b.kind === "boss" && b.floor === 3);
    const won = bb.filter((b) => b.won);
    const core = won.filter((b) => b.coreTurn !== undefined && b.killTurn !== undefined).map((b) => b.killTurn! - b.coreTurn!);
    L.push(`| ${name} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${((won.length / Math.max(1, bb.length)) * 100).toFixed(0)}% | ${(won.reduce((a, b) => a + b.turns, 0) / Math.max(1, won.length)).toFixed(1)} | ${core.length ? (core.reduce((a, b) => a + b, 0) / core.length).toFixed(1) : "-"} |`);
    console.error(L[L.length - 1]);
  }
  writeFileSync("reports/v4-boss.md", L.join("\n") + "\n");
}
main();
