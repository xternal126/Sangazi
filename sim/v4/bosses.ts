/// <reference types="node" />
/**
 * 최종 우두머리·난이도 (실험판 설정: 고유 강화 시작 1번 + 구역마다, 유닛 방어 수 인수 −2, 쓰러진 유닛 사라짐).
 * npx tsx sim/v4/bosses.ts [원정=150] → reports/v4-bosses.md
 */
import { writeFileSync } from "node:fs";
import { FINAL_BOSSES } from "../../src/data/v4";
import { runPar, type Job } from "./par";

const RUNS = +(process.argv[2] ?? 150);
const HPS = (process.env.HPS ?? "1,3,5,9").split(",").map(Number);
export const LAB = "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));c.rules.fallen = 'gone';"
  + "for (const u of Object.values(c.units)) for (let i = 0; i < 2; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }";
const boss = (id: string) => `for (const e of c.encounters) if (e.floor === 3 && e.kind === "boss") e.enemies = ["${id}"];`;

async function main() {
  const L = [`# 최종 우두머리 × 지휘관 생명 (원정 ${RUNS}, 실험판 설정)`, "",
    "칸: 완주 / 최종 우두머리 승률(도달한 원정 중) / 우두머리 평균 턴(이긴 것) · 패배 원인 지휘관:시간", "",
    `| 우두머리 | ${HPS.map((h) => `♥${h}`).join(" | ")} |`, `| --- | ${HPS.map(() => "---").join(" | ")} |`];
  for (const id of (process.env.BOSSES?.split(",") ?? FINAL_BOSSES)) {
    const cells: string[] = [];
    for (const hp of HPS) {
      const logs = await runPar({ set: "upg", from: 0, to: RUNS, hp, picker: "heuristic", upgrade: "zone", patch: LAB + boss(id) + (process.env.PATCHX ?? "") } as Job);
      const fb = logs.flatMap((r) => r.battles).filter((b) => b.floor === 3 && b.kind === "boss");
      const w = fb.filter((b) => b.won);
      const lost = fb.filter((b) => !b.won);
      cells.push(`${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% / ${fb.length ? ((w.length / fb.length) * 100).toFixed(0) : "-"}% / ${w.length ? (w.reduce((a, b) => a + b.turns, 0) / w.length).toFixed(1) : "-"}턴 · ${lost.filter((b) => b.lostBy === "commander").length}:${lost.filter((b) => b.lostBy === "timeout").length}`);
      console.error(id, hp, cells[cells.length - 1]);
    }
    L.push(`| ${id} | ${cells.join(" | ")} |`);
  }
  writeFileSync(process.env.OUT ?? "reports/v4-bosses.md", L.join("\n") + "\n");
}
main();
