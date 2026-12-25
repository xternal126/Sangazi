/// <reference types="node" />
/**
 * 유닛 방어 수 줄이기 실험 (고유 강화 로스터, 시작 강화 주판알 + 구역마다 강화 = 실험판 설정).
 * 인수 −k: 방어 수를 가장 작은 소인수로 k번 나눔 (적이 쓰러뜨리는 데 필요한 명중이 k번 줄어듦).
 * npx tsx sim/v4/unitdef.ts [원정=200] [생명=3] → reports/v4-unitdef.md
 */
import { writeFileSync } from "node:fs";
import { runPar, type Job } from "./par";

const RUNS = +(process.argv[2] ?? 200);
const HP = +(process.argv[3] ?? 3);
const START = "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));";
const GONE = "c.rules.fallen = 'gone';";
const cut = (k: number) => `for (const u of Object.values(c.units)) for (let i = 0; i < ${k}; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }`;
const ROWS: [string, Partial<Job>][] = [
  ["지금 (실험판 설정)", { patch: START }],
  ["인수 −1", { patch: START + cut(1) }],
  ["인수 −2", { patch: START + cut(2) }],
  ["인수 −3", { patch: START + cut(3) }],
  ["쓰러지면 사라짐", { patch: START + GONE }],
  ["쓰러지면 사라짐 + 인수 −1", { patch: START + GONE + cut(1) }],
  ["쓰러지면 사라짐 + 인수 −2", { patch: START + GONE + cut(2) }],
];

async function main() {
  const L = [`# 유닛 방어 수 줄이기 (원정 ${RUNS}, 생명 ${HP}, 고유 강화: 시작 1번 + 구역마다)`, "",
    "| 규칙 | 완주 | 1막 통과 | 일반 턴 | 정예 턴 | 보스 턴 | 전투당 유닛 잃음 | 전투당 지휘관 피해 | 패배: 지휘관 / 시간 |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- |"];
  for (const [name, j] of ROWS) {
    const logs = await runPar({ set: "upg", from: 0, to: RUNS, hp: HP, picker: "heuristic", upgrade: "zone", ...j } as Job);
    const bs = logs.flatMap((r) => r.battles);
    const t = (k: string) => { const x = bs.filter((b) => b.kind === k && b.won); return x.length ? (x.reduce((a, b) => a + b.turns, 0) / x.length).toFixed(1) : "-"; };
    const lost = logs.filter((r) => !r.won).map((r) => r.battles[r.battles.length - 1]);
    L.push(`| ${name} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${((logs.filter((r) => r.floor > 1 || r.won).length / RUNS) * 100).toFixed(0)}% | ${t("normal")} | ${t("elite")} | ${t("boss")} | ${(bs.reduce((a, b) => a + (b.lost ?? 0), 0) / bs.length).toFixed(2)} | ${(bs.reduce((a, b) => a + b.cmdHits, 0) / bs.length).toFixed(2)} | ${lost.filter((b) => b.lostBy === "commander").length} / ${lost.filter((b) => b.lostBy === "timeout").length} |`);
    console.error(L[L.length - 1]);
  }
  writeFileSync("reports/v4-unitdef.md", L.join("\n") + "\n");
}
main();
