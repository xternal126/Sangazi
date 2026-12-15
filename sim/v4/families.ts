/// <reference types="node" />
/** 계열 덱 비교: 시작 덱 + 한 계열 유닛 3종(+계열 주문)으로 모든 구역 전투를 따로 치러 본다.
 * npx tsx sim/v4/families.ts [전투당 시드=30] → reports/v4-families.md (실험판 설정, 보통 ♥5) */
import { writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BASE, FINAL_BOSSES } from "../../src/data/v4";
import { withLevels } from "../../src/data/v4/levels";
import { withRules } from "../../src/data/v4/axioms";
import type { V4Content } from "../../src/core/v4/types";
import { simBattle } from "./run";

const SEEDS = process.argv[2] === "worker" ? +process.argv[4] : +(process.argv[2] ?? 30);
const LAB = (c: V4Content) => {
  c.starter = c.starter.map((x, i) => (i === 3 ? "abacus+1" : x));
  c.rules.fallen = "gone";
  for (const u of Object.values(c.units)) for (let i = 0; i < 2; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }
};
export const DECKS: Record<string, { units: string[]; spells: string[] }> = {
  "시작 덱만": { units: [], spells: [] },
  "중립": { units: ["sangaji", "splitter", "wall"], spells: ["step"] },
  "2ⁿ": { units: ["evenknight", "doubler", "mersenne"], spells: ["double"] },
  "소수": { units: ["sieve", "twin", "euclid"], spells: ["nextprime"] },
  "제곱": { units: ["sqshield", "pythagoras", "lagrange"], spells: ["squareatk"] },
  "삼각": { units: ["surveyor", "pascal", "gauss"], spells: ["eightfold"] },
  "피보": { units: ["rabbit", "lucas", "zeckendorf"], spells: ["nextterm"] },
  "섞음 A (1비용)": { units: ["evenknight", "surveyor", "rabbit"], spells: ["step"] },
  "섞음 B (2비용)": { units: ["pythagoras", "lucas", "cube"], spells: ["step"] },
  "섞음 C (마무리)": { units: ["euclid", "gauss", "zeckendorf"], spells: ["step"] },
};

export function content() {
  const c = withLevels(BASE);
  LAB(c);
  return withRules(c, "normal", []);
}
export function fights(c: V4Content) {
  const out: { act: number; kind: string; name: string; enemies: string[] }[] = [];
  for (const z of c.zones ?? []) for (const e of z.encounters) out.push({ act: z.act, kind: z.kind, name: z.name, enemies: e });
  for (const e of c.encounters) if (e.kind === "boss" && e.floor < 3) out.push({ act: e.floor, kind: "boss", name: "보스", enemies: e.enemies });
  for (const b of FINAL_BOSSES) out.push({ act: 3, kind: "final", name: b, enemies: [b] });
  return out;
}
type Res = { act: number; kind: string; name: string; won: number; n: number; turns: number; lost: number };
function runDeck(name: string): Res[] {
  const c = content();
  const d = DECKS[name];
  const deck = [...c.starter, ...d.units, ...d.spells];
  return fights(c).map((f, fi) => {
    const r: Res = { act: f.act, kind: f.kind, name: f.name, won: 0, n: 0, turns: 0, lost: 0 };
    for (let i = 0; i < SEEDS; i++) {
      const { log } = simBattle(c, deck, f.enemies, 1000 * fi + i + 1, 5);
      r.n++; r.won += log.won ? 1 : 0; r.turns += log.turns; r.lost += log.lost ?? 0;
    }
    return r;
  });
}

const SELF = fileURLToPath(import.meta.url);
async function main() {
  const names = Object.keys(DECKS);
  const all = await Promise.all(names.map((n) => new Promise<Res[]>((ok, bad) => {
    const ch = spawn(process.execPath, [...process.execArgv, SELF, "worker", n, String(SEEDS)], { stdio: ["ignore", "pipe", "inherit"] });
    let buf = ""; ch.stdout.on("data", (x) => (buf += x));
    ch.on("close", (code) => (code === 0 ? ok(JSON.parse(buf)) : bad(new Error(n))));
  })));
  const pct = (rs: Res[]) => { const n = rs.reduce((a, r) => a + r.n, 0); return n ? `${((rs.reduce((a, r) => a + r.won, 0) / n) * 100).toFixed(0)}%` : "-"; };
  const avg = (rs: Res[], k: "turns" | "lost") => (rs.reduce((a, r) => a + r[k], 0) / Math.max(1, rs.reduce((a, r) => a + r.n, 0))).toFixed(1);
  const L = [`# 계열 덱 비교 (전투마다 시드 ${SEEDS}, 실험판 설정·보통 ♥5, 강화 없음)`, "",
    "- 덱 = 시작 덱(산가지×2·분해공·주판알+1·합치기×2·한 걸음·공약수의 방패) + 유닛 3종 + 주문 1장",
    "- 유닛: " + Object.entries(DECKS).filter(([, d]) => d.units.length).map(([n, d]) => `${n} ${d.units.map((id) => BASE.units[id].name).join("·")}`).join(" / "),
    "- 모든 구역·정예·보스 조합을 따로 한 번씩 (연전 아님). 30턴 넘기면 패배",
    "", "| 덱 | 1막 | 2막 | 3막 | 정예 | 1·2막 보스 | ${FINAL_BOSSES.map((b) => BASE.enemies[b].name).join(" | ")} | 평균 턴 |", "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |"];
  names.forEach((n, i) => {
    const rs = all[i];
    const z = rs.filter((r) => r.kind !== "final");
    L.push(`| ${n} | ${pct(z.filter((r) => r.act === 1))} | ${pct(z.filter((r) => r.act === 2))} | ${pct(z.filter((r) => r.act === 3))} | ${pct(z.filter((r) => r.kind === "elite"))} | ${pct(z.filter((r) => r.kind === "boss"))} | ${FINAL_BOSSES.map((b) => pct(rs.filter((r) => r.name === b))).join(" | ")} | ${avg(z, "turns")} |`);
  });
  writeFileSync("reports/v4-families.md", L.join("\n") + "\n");
  console.log(L.join("\n"));
}
if (process.argv[1] === SELF && process.argv[2] === "worker") { process.stdout.write(JSON.stringify(runDeck(process.argv[3]))); }
else if (process.argv[1] === SELF) main();
