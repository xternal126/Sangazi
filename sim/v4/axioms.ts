/// <reference types="node" />
/**
 * 공리 하나씩 포기했을 때 (실험판 설정, 최종 우두머리 lord, 보통 난이도 ♥5).
 * npx tsx sim/v4/axioms.ts [원정=100] → reports/v4-axioms.md
 * 런 규칙 공리(역원·귀납·페아노·평균값)는 시뮬 원정에 없어서 빠진다.
 */
import { writeFileSync } from "node:fs";
import { AXIOMS, DIFFICULTIES } from "../../src/data/v4/axioms";
import { runPar, type Job } from "./par";
// bosses.ts와 같은 실험판 설정 (그 파일은 import하면 바로 돌아서 복사)
const LAB = "c.starter = c.starter.map((x, i) => (i === 3 ? 'abacus+1' : x));c.rules.fallen = 'gone';"
  + "for (const u of Object.values(c.units)) for (let i = 0; i < 2; i++) { let p = 2; while (u.def % p) p++; if (u.def / p >= 4) u.def /= p; }";

const RUNS = +(process.argv[2] ?? 100);
const BOSS = process.env.BOSS ?? "lord";
const boss = `for (const e of c.encounters) if (e.floor === 3 && e.kind === "boss") e.enemies = ["${BOSS}"];`;

async function row(name: string, w: number | string, diff: string, axioms: string[], extra = "", hpX?: number) {
  const hp = hpX ?? DIFFICULTIES.find((d) => d.id === diff)!.hp;
  const logs = await runPar({ set: "upg", from: 0, to: RUNS, hp, picker: "heuristic", upgrade: "zone", patch: LAB + boss + extra, diff, axioms } as Job);
  const bs = logs.flatMap((r) => r.battles);
  const fb = bs.filter((b) => b.floor === 3 && b.kind === "boss");
  const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(0) + "%" : "-");
  const line = `| ${name} | ${w} | ${pct(logs.filter((r) => r.won).length, RUNS)} | ${(logs.reduce((a, r) => a + r.battlesWon, 0) / RUNS).toFixed(1)} | ${pct(fb.filter((b) => b.won).length, fb.length)} |`;
  console.error(line);
  return line;
}

async function main() {
  const L = [`# 공리 포기 효과 (원정 ${RUNS}, 실험판 설정, 최종 ${BOSS})`, "",
    "완주율 / 평균 이긴 전투 / 최종 우두머리 승률(도달한 원정 중). 런 규칙 공리(역원·귀납·페아노·평균값)는 시뮬에 없음.", "",
    "| 포기 | 무게 | 완주 | 이긴 전투 | 최종 승률 |", "| --- | --- | --- | --- | --- |"];
  L.push(await row("(없음, 보통)", 0, "normal", []));
  for (const a of AXIOMS) if (a.battle) L.push(await row(a.name, a.weight, "normal", [a.id]));
  L.push("", "## 난이도", "", "| 난이도 | 포기 | 완주 | 이긴 전투 | 최종 승률 |", "| --- | --- | --- | --- | --- |");
  for (const d of DIFFICULTIES) L.push((await row(d.name, "-", d.id, [])).replace("| - |", "| 없음 |"));
  L.push("", "## 적 방어 배율 (♥3, 공리 없음)", "", "| 배율 | - | 완주 | 이긴 전투 | 최종 승률 |", "| --- | --- | --- | --- | --- |");
  for (const m of (process.env.MULS ?? "1,2,3,6,7,11").split(",")) L.push(await row("×" + m, "-", "easy", [], `for (const e of Object.values(c.enemies)) e.def *= ${m};`, 3));
  writeFileSync(process.env.OUT ?? "reports/v4-axioms.md", L.join("\n") + "\n");
}
main();
