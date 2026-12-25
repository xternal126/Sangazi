/// <reference types="node" />
/** 긴박감 실험: 예고 공격(omen)·적 굴림 횟수. npx tsx sim/v4/pressure.ts [원정=300] → reports/v4-pressure.md */
import { writeFileSync } from "node:fs";
import { runPar } from "./par";

const RUNS = +(process.argv[2] ?? 300);
const omen = (every: number) => `c.rules.omen = { every: ${every}, dmg: 1 };`;
const rolls = (n: number, e: number, b: number) => `c.rules.enemyRolls = { normal: ${n}, elite: ${e}, boss: ${b} };`;
/** 보스는 예고 주기를 따로 (긴 싸움이라) */
const bossOmen = (n: number) => `for (const e of Object.values(c.enemies)) if (e.tier === "boss") e.omen = ${n};`;
const VARIANTS: Record<string, [string, number]> = {
  "지금 (기준) ♥3": ["", 3],
  "예고 3 ♥3": [omen(3), 3],
  "적 2회(전부) ♥3": [rolls(2, 2, 2), 3],
  "예고 3 + 적 2회 ♥3": [omen(3) + rolls(2, 2, 2), 3],
  "예고 3 ♥8": [omen(3), 8],
  "예고 3·보스 5 ♥8": [omen(3) + bossOmen(5), 8],
  "예고 2·보스 4 ♥8": [omen(2) + bossOmen(4), 8],
  "예고 3·보스 5 + 적 2회 ♥8": [omen(3) + bossOmen(5) + rolls(2, 2, 2), 8],
  "예고 3·보스 5 + 적 2회 ♥10": [omen(3) + bossOmen(5) + rolls(2, 2, 2), 10],
};

async function main() {
  const L = [`# 긴박감 실험: 예고 공격·적 굴림 횟수 (원정 ${RUNS}, 지휘관 ♥3, 막마다 절반 회복)`, "",
    "예고 공격: 적마다 N 적 차례마다 진영을 무시하고 지휘관 −1, 그 내 턴에 그 적을 깎으면 저지. 두 번째 적부터 한 턴씩 늦게 시작.", "",
    "| 규칙 | 완주 | 일반 턴 | 전투당 지휘관 피해 | 전투당 유닛 잃음 | 예고 저지율 | 패배: 지휘관 / 시간 초과 | 주로 지는 곳 |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |"];
  const tail: string[] = ["", "전투 종류별 (예고 있는 규칙): 전투당 지휘관 피해 · 예고 저지율", ""];
  for (const [name, [patch, hp]] of Object.entries(VARIANTS)) {
    const logs = await runPar({ set: "base", from: 0, to: RUNS, hp, picker: "heuristic", patch });
    const bs = logs.flatMap((r) => r.battles);
    const nb = bs.filter((b) => b.kind === "normal" && b.won);
    const lost = logs.filter((r) => !r.won).map((r) => r.battles[r.battles.length - 1]);
    const om = bs.reduce((a, b) => a + (b.omens ?? 0), 0), ob = bs.reduce((a, b) => a + (b.omensBlocked ?? 0), 0);
    const where: Record<string, number> = {};
    for (const b of lost) { const k = `${b.floor}막 ${b.kind === "boss" ? "보스" : b.kind === "elite" ? "정예" : "일반"}`; where[k] = (where[k] ?? 0) + 1; }
    const top = Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join(", ");
    L.push(`| ${name} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${(nb.reduce((a, b) => a + b.turns, 0) / nb.length).toFixed(1)} | ${(bs.reduce((a, b) => a + b.cmdHits, 0) / bs.length).toFixed(2)} | ${(bs.reduce((a, b) => a + (b.lost ?? 0), 0) / bs.length).toFixed(2)} | ${om ? ((ob / om) * 100).toFixed(0) + "%" : "-"} | ${lost.filter((b) => b.lostBy === "commander").length} / ${lost.filter((b) => b.lostBy === "timeout").length} | ${top} |`);
    console.error(L[L.length - 1]);
    if (om) {
      const k = (kind: string) => { const x = bs.filter((b) => b.kind === kind); const o = x.reduce((a, b) => a + (b.omens ?? 0), 0); return `${kind} ${(x.reduce((a, b) => a + b.cmdHits, 0) / x.length).toFixed(2)} · ${o ? ((x.reduce((a, b) => a + (b.omensBlocked ?? 0), 0) / o) * 100).toFixed(0) : "-"}%`; };
      tail.push(`- ${name}: ${["normal", "elite", "boss"].map(k).join(" / ")}`);
    }
  }
  writeFileSync("reports/v4-pressure.md", [...L, ...tail].join("\n") + "\n");
}
main();
