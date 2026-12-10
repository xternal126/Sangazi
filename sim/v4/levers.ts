/// <reference types="node" />
/** 속도 실험: 공격 수단을 늘리는 규칙 비교. npx tsx sim/v4/levers.ts [원정=300] */
import { runPar } from "./par";

const RUNS = +(process.argv[2] ?? 300);
const FREE = `c.starter = c.starter.filter((x) => !x.startsWith("boardstrike")); c.rules.freeCast = { name: "산판 일격", text: "산판의 수 하나를 태워 그 수로 공격 (턴당 1회)", cost: { fam: "any", count: 1 }, ops: [{ op: "atk", f: "sum" }] };`;
const NOB = `c.starter = c.starter.filter((x) => !x.startsWith("boardstrike")); delete c.spells.boardstrike1; delete c.spells.boardstrike2;`;
const ROLL2 = "c.rules.rollsPerUnit = 2;";
export const LEVERS: Record<string, string> = {
  "산판 일격 없음 (12.10 이전)": `c.starter = c.starter.filter((x) => !x.startsWith("boardstrike")); delete c.spells.boardstrike1; delete c.spells.boardstrike2;`,
  "산판 일격 (턴당 1회, 수 1개로 공격)": FREE,
  "산판 일격 카드 3장 (지금 기본)": "",
  "진영 4칸": NOB + "c.rules.fieldSize = 4;",
  "시작 덱 +공배수 일격": NOB + `c.starter.push("lcmstrike");`,
  "산판 일격 + 진영 4칸": FREE + "c.rules.fieldSize = 4;",
  "유닛이 두 번 굴림": NOB + ROLL2,
};

async function main() {
  const L = [`| 규칙 | 완주 | 일반 전투 턴 | 이긴 일반 전투의 못 깎은 턴 | 전체 못 깎은 턴 | 패배 중 시간 초과 |`, "| --- | --- | --- | --- | --- | --- |"];
  for (const [name, patch] of Object.entries(LEVERS)) {
    const logs = await runPar({ set: "base", from: 0, to: RUNS, hp: 3, picker: "heuristic", patch });
    const bs = logs.flatMap((r) => r.battles);
    const nb = bs.filter((b) => b.kind === "normal" && b.won);
    const lost = logs.filter((r) => !r.won).map((r) => r.battles[r.battles.length - 1]);
    const pt = bs.reduce((a, b) => a + b.pTurns, 0), dry = bs.reduce((a, b) => a + b.dry, 0);
    const npt = nb.reduce((a, b) => a + b.pTurns, 0), ndry = nb.reduce((a, b) => a + b.dry, 0);
    L.push(`| ${name} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${(nb.reduce((a, b) => a + b.turns, 0) / nb.length).toFixed(1)} | ${((ndry / npt) * 100).toFixed(0)}% | ${((dry / pt) * 100).toFixed(0)}% | ${lost.filter((b) => b.lostBy === "timeout").length}/${lost.length} |`);
    console.error(L[L.length - 1]);
    const where: Record<string, number> = {};
    for (const b of lost) { const k = b.floor + "층 " + b.enemies.join("+"); where[k] = (where[k] ?? 0) + 1; }
    L.push(`|  ↳ 패배: ${Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, n]) => k + " " + n).join(", ")} | | | | | |`);
  }
  console.log(L.join("\n"));
}
main();
