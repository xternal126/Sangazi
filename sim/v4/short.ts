/// <reference types="node" />
/**
 * 빠른 원정 조정: 1·2·3막 구역 하나씩 + 최종 우두머리 (실험판 설정, 보통 ♥5).
 * npx tsx sim/v4/short.ts [원정=100] → reports/v4-short.md
 */
import { writeFileSync } from "node:fs";
import { runPar, type Job } from "./par";

const RUNS = +(process.argv[2] ?? 100);
const LAB = "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));c.rules.fallen = 'gone';"
  + "for (const u of Object.values(c.units)) for (let i = 0; i < 2; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }";
const boss = (id: string) => `for (const e of c.encounters) if (e.floor === 3 && e.kind === "boss") e.enemies = ["${id}"];`;
const VARS: number[][] = (process.env.VARS ?? "1,0,1,1;2,0,1,1;2,1,2,1;3,1,2,1;1,0,1,2;1,0,2,2").split(";").map((x) => x.split(",").map(Number));
const BOSSES = (process.env.BOSSES ?? "fibdragon,lord").split(",");

async function main() {
  const L = [`# 빠른 원정 (원정 ${RUNS}, 실험판 설정, 보통 ♥5, 공리 없음)`, "",
    "구역 3개(1·2·3막 하나씩) + 최종 우두머리. 칸: 완주 / 최종 승률(도달한 원정 중) / 평균 전투 수", "",
    `| 구역 끝 강화 · 시작 추가 강화 · 구역 끝 지휘력 · 보상 장수 | ${BOSSES.join(" | ")} |`, `| --- | ${BOSSES.map(() => "---").join(" | ")} |`];
  for (const [ups, startUps, command, picks] of VARS) {
    const cells: string[] = [];
    for (const id of BOSSES) {
      const logs = await runPar({ set: "upg", from: 0, to: RUNS, hp: 5, picker: "heuristic", upgrade: "zone", patch: LAB + boss(id), diff: "normal", axioms: [], short: { ups, startUps, command, picks } } as Job);
      const fb = logs.flatMap((r) => r.battles).filter((b) => b.floor === 3 && b.kind === "boss");
      const n = logs.reduce((a, r) => a + r.battles.length, 0) / RUNS;
      cells.push(`${logs.filter((r) => r.won).length * 100 / RUNS | 0}% / ${fb.length ? (fb.filter((b) => b.won).length * 100 / fb.length) | 0 : "-"}% / ${n.toFixed(1)}전`);
      console.error(ups, startUps, command, picks, id, cells[cells.length - 1]);
    }
    L.push(`| ${ups} · ${startUps} · +${command} · ${picks} | ${cells.join(" | ")} |`);
  }
  writeFileSync(process.env.OUT ?? "reports/v4-short.md", L.join("\n") + "\n");
}
main();
