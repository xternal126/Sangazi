/// <reference types="node" />
/** 구역별 난이도. npx tsx sim/v4/zones.ts [원정=300] → reports/v4-zones.md */
import { writeFileSync } from "node:fs";
import { runPar } from "./par";
import { BASE } from "../../src/data/v4";

const RUNS = +(process.argv[2] ?? 300);
async function main() {
  const logs = await runPar({ set: "base", from: 0, to: RUNS, hp: 3, picker: "heuristic", patch: process.env.PATCH });
  const bs = logs.flatMap((r) => r.battles);
  const L = [`# 구역별 난이도 (원정 ${RUNS}, 체력 3, 봇은 구역 무작위)`, "",
    `- 완주 **${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}%**, 평균 전투 ${(bs.length / RUNS).toFixed(1)}, 평균 승리 ${(logs.reduce((a, r) => a + r.battlesWon, 0) / RUNS).toFixed(1)}`, "",
    "| 막 | 구역 | 전투 | 승률 | 평균 턴 | 최대 턴 | 유닛 잃음 | 분노 |", "| --- | --- | --- | --- | --- | --- | --- | --- |"];
  const per: Record<string, { act: number; n: number; w: number; t: number; mx: number; l: number; r: number }> = {};
  for (const b of bs) {
    const z = BASE.zones!.find((x) => x.id === b.zone);
    const k = (z ? (z.kind === "elite" ? "⚔ " : "") + z.name : "보스 " + b.enemies.join("+")) + " · " + b.enemies.join("+");
    const p = (per[k] ??= { act: b.floor, n: 0, w: 0, t: 0, mx: 0, l: 0, r: 0 });
    p.n++; p.w += b.won ? 1 : 0; p.t += b.turns; p.mx = Math.max(p.mx, b.turns); p.l += b.lost ?? 0; p.r += b.rages ?? 0;
  }
  for (const [k, p] of Object.entries(per).sort((a, b) => a[1].act - b[1].act || a[0].localeCompare(b[0])))
    L.push(`| ${p.act} | ${k} | ${p.n} | ${((p.w / p.n) * 100).toFixed(0)}% | ${(p.t / p.n).toFixed(1)} | ${p.mx} | ${(p.l / p.n).toFixed(2)} | ${(p.r / p.n).toFixed(2)} |`);
  writeFileSync("reports/v4-zones.md", L.join("\n") + "\n");
  console.log(L.join("\n"));
}
main();
