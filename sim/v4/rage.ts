/// <reference types="node" />
/** 분노 주사위 실험. npx tsx sim/v4/rage.ts [원정=300] → reports/v4-rage.md */
import { writeFileSync } from "node:fs";
import { runPar } from "./par";

const RUNS = +(process.argv[2] ?? 300);
const NORAGE = "for (const e of Object.values(c.enemies)) delete e.rage;";
const VARIANTS: Record<string, string> = {
  "분노 없음": NORAGE,
  "분노 (적마다 조건)": "",
  "참고: 모든 적이 맞으면 분노": `for (const e of Object.values(c.enemies)) if (e.rage) e.rage.when = { kind: "hit" };`,
};

async function main() {
  const L = [`# 분노 주사위 실험 (원정 ${RUNS}, 체력 3)`, "", "| 규칙 | 완주 | 일반 전투 턴 | 전투당 분노 | 전투당 유닛 잃음 | 패배: 시간 초과 / 지휘관 |", "| --- | --- | --- | --- | --- | --- |"];
  const tail: string[] = [];
  for (const [name, patch] of Object.entries(VARIANTS)) {
    const logs = await runPar({ set: "base", from: 0, to: RUNS, hp: 3, picker: "heuristic", patch });
    const bs = logs.flatMap((r) => r.battles);
    const nb = bs.filter((b) => b.kind === "normal" && b.won);
    const lost = logs.filter((r) => !r.won).map((r) => r.battles[r.battles.length - 1]);
    const rg = bs.reduce((a, b) => a + (b.rages ?? 0), 0);
    const ch = bs.reduce((a, b) => a + (b.lost ?? 0), 0);
    L.push(`| ${name} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${(nb.reduce((a, b) => a + b.turns, 0) / nb.length).toFixed(1)} | ${(rg / bs.length).toFixed(2)} | ${(ch / bs.length).toFixed(2)} | ${lost.filter((b) => b.lostBy === "timeout").length} / ${lost.filter((b) => b.lostBy !== "timeout").length} |`);
    console.error(L[L.length - 1]);
    const where: Record<string, number> = {};
    for (const b of lost) { const k = b.floor + "층 " + b.enemies.join("+"); where[k] = (where[k] ?? 0) + 1; }
    tail.push(`- ${name} 패배 위치: ${Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([k, n]) => k + " " + n).join(", ")}`);
    // 적 조합별 분노·턴
    const per: Record<string, { n: number; r: number; t: number; w: number; ch: number }> = {};
    for (const b of bs) { const k = b.floor + "층 " + b.enemies.join("+"); const p = (per[k] ??= { n: 0, r: 0, t: 0, w: 0, ch: 0 }); p.n++; p.r += b.rages ?? 0; p.t += b.turns; p.w += b.won ? 1 : 0; p.ch += b.lost ?? 0; }
    if (name === "분노 (적마다 조건)") {
      tail.push("", "| 조합 | 전투 | 승률 | 턴 | 분노 | 유닛 잃음 |", "| --- | --- | --- | --- | --- | --- |");
      for (const [k, p] of Object.entries(per).sort()) tail.push(`| ${k} | ${p.n} | ${((p.w / p.n) * 100).toFixed(0)}% | ${(p.t / p.n).toFixed(1)} | ${(p.r / p.n).toFixed(2)} | ${(p.ch / p.n).toFixed(2)} |`);
    }
  }
  writeFileSync("reports/v4-rage.md", [...L, "", ...tail, ""].join("\n"));
}
main();
