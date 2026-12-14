/// <reference types="node" />
/**
 * 적 공격 위협 실험 (실험판 설정: 고유 강화 + 유닛 방어 수 인수 −2 + 쓰러진 유닛 사라짐).
 * npx tsx sim/v4/enemyatk.ts [원정=150] → reports/v4-enemyatk.md
 */
import { writeFileSync } from "node:fs";
import { runPar, type Job } from "./par";

const RUNS = +(process.argv[2] ?? 150);
const LAB = "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));c.rules.fallen = 'gone';"
  + "for (const u of Object.values(c.units)) for (let i = 0; i < 2; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }";
const R = {
  twice: "c.rules.enemyRolls = { normal: 2, elite: 2, boss: 2 };",
  sub: "c.rules.enemyMiss = 'subtract';",
  pierce: "c.rules.pierce = true;",
  noTarget: "c.rules.commanderHit = 'noTarget';",
};
const ROWS: [string, string, number][] = [
  ["지금 (실험판)", "", 3],
  ["적 2회 굴림", R.twice, 3],
  ["못 나누면 빼기", R.sub, 3],
  ["쓰러뜨리면 지휘관 −1 (관통)", R.pierce, 3],
  ["맞힐 유닛 없으면 지휘관", R.noTarget, 3],
  ["빼기 + 관통", R.sub + R.pierce, 3],
  ["빼기 + 관통 ♥5", R.sub + R.pierce, 5],
  ["맞힐 유닛 없으면 지휘관 ♥5", R.noTarget, 5],
];

async function main() {
  const L = [`# 적 공격 위협 실험 (원정 ${RUNS}, 실험판 설정)`, "",
    "| 규칙 | 완주 | 1막 통과 | 일반 턴 | 정예 턴 | 전투당 유닛 잃음 | 전투당 지휘관 피해 | 패배: 지휘관 / 시간 | 주로 지는 곳 |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"];
  for (const [name, patch, hp] of ROWS) {
    const logs = await runPar({ set: "upg", from: 0, to: RUNS, hp, picker: "heuristic", upgrade: "zone", patch: LAB + patch } as Job);
    const bs = logs.flatMap((r) => r.battles);
    const t = (k: string) => { const x = bs.filter((b) => b.kind === k && b.won); return x.length ? (x.reduce((a, b) => a + b.turns, 0) / x.length).toFixed(1) : "-"; };
    const lost = logs.filter((r) => !r.won).map((r) => r.battles[r.battles.length - 1]);
    const where: Record<string, number> = {};
    for (const b of lost) { const k = `${b.floor}막 ${b.kind === "boss" ? "보스" : b.kind === "elite" ? "정예" : "일반"}`; where[k] = (where[k] ?? 0) + 1; }
    const top = Object.entries(where).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} ${n}`).join(", ");
    L.push(`| ${name} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${((logs.filter((r) => r.floor > 1 || r.won).length / RUNS) * 100).toFixed(0)}% | ${t("normal")} | ${t("elite")} | ${(bs.reduce((a, b) => a + (b.lost ?? 0), 0) / bs.length).toFixed(2)} | ${(bs.reduce((a, b) => a + b.cmdHits, 0) / bs.length).toFixed(2)} | ${lost.filter((b) => b.lostBy === "commander").length} / ${lost.filter((b) => b.lostBy === "timeout").length} | ${top} |`);
    console.error(L[L.length - 1]);
  }
  writeFileSync("reports/v4-enemyatk.md", L.join("\n") + "\n");
}
main();
