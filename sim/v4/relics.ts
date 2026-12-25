/// <reference types="node" />
/** 유물 효과: 처음부터 유물 하나를 들고 원정. npx tsx sim/v4/relics.ts [원정=200] → reports/v4-relics.md (실험판 설정, 보통 ♥5) */
import { writeFileSync } from "node:fs";
import { runPar } from "./par";
import { RELICS } from "../../src/data/v4/relics";

const RUNS = +(process.argv[2] ?? 200);
const LAB = "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));c.rules.fallen = 'gone';"
  + "for (const u of Object.values(c.units)) for (let i = 0; i < 2; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }";

async function one(relics: string[], earn = false) {
  const logs = await runPar({ set: "upg", from: 0, to: RUNS, hp: 5, picker: "heuristic", upgrade: "zone", patch: LAB, diff: "normal", axioms: [], relics, earnRelics: earn });
  const bs = logs.flatMap((r) => r.battles);
  const boss = bs.filter((b) => b.kind === "boss" && b.floor === 3);
  const t = bs.reduce((a, b) => a + b.turns, 0) / Math.max(1, bs.length);
  return { win: logs.filter((r) => r.won).length / RUNS, boss: boss.filter((b) => b.won).length / Math.max(1, boss.length), avgWon: logs.reduce((a, r) => a + r.battlesWon, 0) / RUNS, t };
}
async function main() {
  const pc = (x: number) => `${(x * 100).toFixed(0)}%`;
  const base = await one([]);
  const L = [`# 유물 효과 (원정 ${RUNS}, 실험판 설정·보통 ♥5, 처음부터 유물 하나)`, "",
    "냥 관련(엽전 꾸러미·체·산가지 왕관의 대가)은 시뮬에 상점이 없어 반영 안 됨.", "",
    "| 유물 | 등급 | 완주 | 차이 | 3막 보스 승률 | 평균 승리 | 전투당 턴 |", "| --- | --- | --- | --- | --- | --- | --- |",
    `| 없음 | - | ${pc(base.win)} | - | ${pc(base.boss)} | ${base.avgWon.toFixed(1)} | ${base.t.toFixed(1)} |`];
  console.error(L[L.length - 1]);
  const only = process.env.ONLY?.split(",");
  for (const r of RELICS) {
    if (only && !only.includes(r.id)) continue;
    const x = await one([r.id]);
    const d = (x.win - base.win) * 100;
    L.push(`| ${r.name} | ${r.tier} | ${pc(x.win)} | ${d >= 0 ? "+" : ""}${d.toFixed(0)}%p | ${pc(x.boss)} | ${x.avgWon.toFixed(1)} | ${x.t.toFixed(1)} |`);
    console.error(L[L.length - 1]);
  }
  if (only) { console.log(L.join("\n")); return; }
  const e = await one([], true);
  L.push(`| (정예·우두머리에서 무작위로 얻기) | - | ${pc(e.win)} | ${((e.win - base.win) * 100).toFixed(0)}%p | ${pc(e.boss)} | ${e.avgWon.toFixed(1)} | ${e.t.toFixed(1)} |`);
  writeFileSync("reports/v4-relics.md", L.join("\n") + "\n");
  console.log(L.join("\n"));
}
main();
