/// <reference types="node" />
/**
 * v4 리포트: 기준안·조정안 원정 비교 → reports/v4.md
 * npx tsx sim/v4/report.ts [원정=300] [지휘관 생명=1] [picker=heuristic|value]
 */
import { writeFileSync } from "node:fs";
import { contentOf, runPar, type Slim } from "./par";
import { diceStrength, survival } from "./precalc";
import { faces } from "../../src/core/v4/battle";

const RUNS = +(process.argv[2] ?? 300);
const HP = +(process.argv[3] ?? 1);
const PICK = process.argv[4] ?? "heuristic";
const FAMS = ["2ⁿ", "소수", "제곱", "삼각", "피보"];

export function deckFam(c: ReturnType<typeof contentOf>, deck: string[]): string {
  const cnt: Record<string, number> = {};
  for (const id of deck.slice(c.starter.length)) {
    const u = c.units[id];
    if (!u) continue;
    for (const f of FAMS) if (u.fam.includes(f)) cnt[f] = (cnt[f] ?? 0) + 1;
  }
  const best = Object.entries(cnt).sort((a, b) => b[1] - a[1]);
  if (!best.length) return "중립";
  if (best.length > 1 && best[1][1] === best[0][1]) return "혼합";
  return best[0][0];
}

const pct = (a: number, b: number) => (b ? ((a / b) * 100).toFixed(0) + "%" : "-");
const f1 = (x: number) => (Number.isFinite(x) ? x.toFixed(1) : "∞");

function summarize(set: string, logs: Slim[]) {
  const c = contentOf(set);
  const L: string[] = [];
  const n = logs.length;
  const won = logs.filter((r) => r.won).length;
  const bAll = logs.flatMap((r) => r.battles);
  const normal = bAll.filter((b) => b.kind === "normal" && b.won);
  L.push(`- 완주율 **${pct(won, n)}**, 평균 승리 전투 ${(logs.reduce((a, r) => a + r.battlesWon, 0) / n).toFixed(1)} / 18`);
  L.push(`- 일반 전투 평균 ${(normal.reduce((a, b) => a + b.turns, 0) / normal.length).toFixed(1)}턴`);
  // 패배 지점
  const lost = logs.filter((r) => !r.won).map((r) => r.battles[r.battles.length - 1]);
  const where: Record<string, { n: number; to: number }> = {};
  for (const b of lost) {
    const k = `${b.floor}층 ${b.enemies.map((id) => c.enemies[id].name).join("+")}`;
    where[k] ??= { n: 0, to: 0 };
    where[k].n++;
    if (b.lostBy === "timeout") where[k].to++;
  }
  L.push("", "| 패배 지점 | 횟수 | 그중 시간 초과(30턴) |", "| --- | --- | --- |");
  for (const [k, v] of Object.entries(where).sort((a, b) => b[1].n - a[1].n).slice(0, 10)) L.push(`| ${k} | ${v.n} | ${v.to} |`);
  // 주사위 강도·생존
  const dice: Record<string, [number, number]> = {};
  const surv: Record<string, { aimed: number; died: number; n: number }> = {};
  for (const b of bAll) {
    for (const [id, [r, d]] of Object.entries(b.dice)) { dice[id] ??= [0, 0]; dice[id][0] += r; dice[id][1] += d; }
    for (const u of b.units) { surv[u.id] ??= { aimed: 0, died: 0, n: 0 }; surv[u.id].aimed += u.aimed; surv[u.id].n++; if (u.died) surv[u.id].died++; }
  }
  L.push("", "| 유닛 | 사전 E | 실전 E (굴림당 log₂) | 굴림 수 | 출격 | 쓰러진 비율 | 쓰러질 때까지 받은 적 굴림 (사전) |", "| --- | --- | --- | --- | --- | --- | --- |");
  const rows = Object.values(c.units).map((u) => {
    const [r, d] = dice[u.id] ?? [0, 0];
    const sv = surv[u.id] ?? { aimed: 0, died: 0, n: 0 };
    return { u, pre: diceStrength(c, faces(u.dice)).E, real: r ? d / r : NaN, r, sv };
  }).sort((a, b) => (b.real || 0) - (a.real || 0));
  for (const x of rows) {
    const perDeath = x.sv.died ? x.sv.aimed / x.sv.died : Infinity;
    L.push(`| ${x.u.name} | ${x.pre.toFixed(2)} | ${Number.isNaN(x.real) ? "-" : x.real.toFixed(2)} | ${x.r} | ${x.sv.n} | ${pct(x.sv.died, x.sv.n)} | ${f1(perDeath)} (${f1(survival(c, x.u.def, x.u.passive === "squareShield"))}) |`);
  }
  // 계열별 보스
  const byFam: Record<string, { n: number; reach: number; win: number; core: number[]; elite: number; eliteWin: number }> = {};
  for (const r of logs) {
    const f = deckFam(c, r.deck);
    byFam[f] ??= { n: 0, reach: 0, win: 0, core: [], elite: 0, eliteWin: 0 };
    const o = byFam[f];
    o.n++;
    for (const b of r.battles) {
      if (b.kind === "elite" && b.floor >= 2) { o.elite++; if (b.won) o.eliteWin++; }
      if (b.enemies.includes("lord")) {
        o.reach++;
        if (b.won) o.win++;
        if (b.won && b.coreTurn !== undefined && b.killTurn !== undefined) o.core.push(b.killTurn - b.coreTurn);
      }
    }
  }
  L.push("", "| 덱 계열 (원정 끝) | 원정 | 완주 | 정예 승률 | 보스 도달 | 보스 승률 | 핵 노출→처치 (턴) |", "| --- | --- | --- | --- | --- | --- | --- |");
  for (const [f, o] of Object.entries(byFam).sort((a, b) => b[1].n - a[1].n))
    L.push(`| ${f} | ${o.n} | ${pct(o.win, o.n)} | ${pct(o.eliteWin, o.elite)} | ${o.reach} | ${pct(o.win, o.reach)} | ${o.core.length ? (o.core.reduce((a, b) => a + b, 0) / o.core.length).toFixed(1) : "-"} |`);
  // 짓기 공격
  const built = bAll.reduce((a, b) => a + b.built, 0), bh = bAll.reduce((a, b) => a + b.builtHits, 0);
  L.push("", `- 지어서 공격: 전투당 ${(built / bAll.length).toFixed(2)}회, 명중 ${pct(bh, built)}. 굴림 명중 ${pct(bAll.reduce((a, b) => a + b.rollHits, 0), bAll.reduce((a, b) => a + b.rolls, 0))}`);
  return L.join("\n");
}

if (process.argv[1]?.endsWith("report.ts")) {
  const t0 = Date.now();
  const out = [`# v4 시뮬 (원정 ${RUNS}회, 지휘관 생명 ${HP}, 보상 ${PICK})`, "", "봇·원정 구조·적 조합은 임시값. `sim/v4/` 참고.", ""];
  for (const set of ["base", "adj"]) {
    const logs = await runPar({ set, from: 0, to: RUNS, hp: HP, picker: PICK });
    out.push(`## ${set === "base" ? "기준안" : "조정안"}`, "", summarize(set, logs), "");
  }
  out.push(`(${((Date.now() - t0) / 1000).toFixed(0)}초)`);
  writeFileSync(new URL("../../reports/v4.md", import.meta.url), out.join("\n") + "\n");
  console.log(out.join("\n"));
}
