/// <reference types="node" />
/**
 * 밸런스 리포트: npm run sim -- [전투당 반복 N=20] [원정 수=300]
 * 결과를 reports/latest.md에 저장하고 콘솔에도 출력한다.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { costLabel } from "../src/core/board";
import { hitProb } from "../src/core/judge";
import type { Encounters, GameContent, UnitCardDef } from "../src/core/types";
import { validateContent } from "../src/core/validate";
import { CONTENT } from "../src/data";
import { deckOf, simBattle, Stats } from "./battle";
import { simRun, Strategy } from "./expedition";

const N = +(process.argv[2] ?? 20);
const RUNS = +(process.argv[3] ?? 300);

const c: GameContent = CONTENT;
const HP = c.run.commanderHp;
const STARTER = c.run.starterDeck;
const problems = validateContent(c);
if (problems.length) {
  console.error("로스터 검사 실패:\n" + problems.join("\n"));
  process.exit(1);
}

/** 전투 종류별 가중치 (원정 경로의 비율과 비슷하게) */
const WEIGHTS: [keyof Encounters, number][] = [["early", 3], ["late", 3], ["elite", 2], ["boss", 4]];

interface DeckEval {
  win: number;
  turns: number;
  hpLost: number;
  timeout: number;
  per: Record<string, { win: number; turns: number }>;
  stats: Stats;
  battles: number;
}

/** floors: 평가할 층 번호들 (1부터) */
function evalDeck(ids: string[], n: number, floors: number[], seed = 1): DeckEval {
  const stats: Stats = {};
  let w = 0, turns = 0, hpLost = 0, tot = 0, to = 0;
  const per: DeckEval["per"] = {};
  for (const f of floors) {
    const enc = c.floors[f - 1];
    for (const [kind, wt] of WEIGHTS) {
      for (const enemies of enc[kind]) {
        let ww = 0, tt = 0;
        const m = n * wt;
        for (let i = 0; i < m; i++) {
          const r = simBattle(c, deckOf(ids), enemies, HP, HP, seed * 100003 + tot, stats);
          ww += +r.win;
          tt += r.turns;
          hpLost += HP - r.hp;
          to += +r.timeout;
          tot++;
        }
        w += ww;
        turns += tt;
        per[`${f}층 ${kind}:${enemies.map((id) => c.enemies[id].def).join("·")}`] = { win: ww / m, turns: tt / m };
      }
    }
  }
  return { win: w / tot, turns: turns / tot, hpLost: hpLost / tot, timeout: to / tot, per, stats, battles: tot };
}

const pct = (x: number) => `${Math.round(x * 100)}%`;
const f1 = (x: number) => x.toFixed(1);
const sgn = (x: number, d = 1) => (x >= 0 ? "+" : "") + x.toFixed(d);
const table = (head: string[], rows: (string | number)[][]) =>
  [`| ${head.join(" | ")} |`, `|${head.map(() => "---").join("|")}|`, ...rows.map((r) => `| ${r.join(" | ")} |`)].join("\n");

const t0 = Date.now();
const out: string[] = [];
out.push(`# 밸런스 리포트`, ``, `전투당 반복 ${N} (가중 초반3·후반3·정예2·보스4) · 원정 ${RUNS}회 · ${c.floors.length}층 · 지휘력 ${c.run.commandStart}`, ``);

// 1. 코스트 곡선 (1층 기준)
const f1Enemies = [...new Set(Object.values(c.floors[0]).flat(2) as string[])].map((id) => c.enemies[id]);
const units = Object.values(c.cards).filter((d): d is UnitCardDef => d.type === "unit");
const curve = units
  .map((u) => {
    const atk = f1Enemies.reduce((a, e) => a + hitProb([u.die], e.def), 0) / f1Enemies.length;
    const dfn = f1Enemies.reduce((a, e) => a + hitProb(e.dice, u.def), 0) / f1Enemies.length;
    const r = evalDeck(Array(6).fill(u.id), N, [1]);
    return { u, atk, dfn, r };
  })
  .sort((a, b) => a.u.cost - b.u.cost || a.r.turns - b.r.turns);
out.push(`## 1. 코스트 곡선 (같은 유닛 6장 덱, 1층 적)`, ``, `공격: 적 평균 명중률 · 피격: 적이 이 유닛을 맞힐 확률`, ``);
out.push(table(["유닛", "코", "주사위", "방어", "공격", "피격", "턴", "승률"], curve.map(({ u, atk, dfn, r }) => [u.name, u.cost, u.die, u.def, pct(atk), pct(dfn), f1(r.turns), pct(r.win)])));
const byCost = new Map<number, number[]>();
for (const { u, r } of curve) byCost.set(u.cost, [...(byCost.get(u.cost) ?? []), r.turns]);
out.push(``, `코스트별 평균 턴: ` + [...byCost].map(([k, v]) => `${k}→${f1(v.reduce((a, b) => a + b) / v.length)}`).join(" · "), ``);

// 2. 시작 덱
const base = evalDeck(STARTER, N, [1]);
out.push(`## 2. 시작 덱 (1층)`, ``, `전체 승률 ${pct(base.win)} · 평균 ${f1(base.turns)}턴 · 지휘관 피해 ${f1(base.hpLost)} · 30턴 초과 ${pct(base.timeout)}`, ``);
out.push(table(["전투 (방어 수)", "승률", "턴"], Object.entries(base.per).map(([k, v]) => [k, pct(v.win), f1(v.turns)])));
out.push(``);

// 3. 카드 2장 추가
const adds = Object.values(c.cards)
  .map((d) => {
    const r = evalDeck([...STARTER, d.id, d.id], N, [1]);
    const used = (r.stats[d.id]?.played ?? 0) / r.battles;
    return { d, dt: r.turns - base.turns, dw: r.win - base.win, dh: r.hpLost - base.hpLost, used };
  })
  .sort((a, b) => a.dt - b.dt);
out.push(`## 3. 시작 덱 + 카드 2장 (1층)`, ``, `턴은 줄수록 좋음 · 사용: 전투당 사용 횟수 (시작 덱에 있던 같은 카드 포함)`, ``);
out.push(table(["카드", "코", "Δ턴", "Δ승률", "Δ피해", "사용"], adds.map(({ d, dt, dw, dh, used }) => [d.name, d.type === "unit" ? d.cost : costLabel(d.pay), sgn(dt), sgn(dw * 100, 0) + "%p", sgn(dh), used.toFixed(1)])));
out.push(``);

// 3b. 아키타입 묶음: 시작 덱 + 계열 카드 묶음 → 같은 계열 카드끼리 시너지가 나는지
const ARCH: [string, string[]][] = [
  ["체 (소수)", ["factor", "sieve", "factorize", "sieve_all", "bless"]],
  ["배가 (2ⁿ)", ["power", "even", "twice", "double", "contract"]],
  ["수열 (피보나치)", ["fibo", "fibo", "sum", "spiral", "spiral"]],
  ["계단 (연속)", ["surveyor", "gauss", "induction", "sum", "twice"]],
  ["제곱 (쌍)", ["square", "jupan", "sq_shield", "oath", "squaring"]],
  ["큰 수 (합)", ["sangaji", "sangaji", "law", "add_die", "sum"]],
  ["반격 (적의 수)", ["euler", "counter", "counter", "taunt", "reduce"]],
  ["쌍둥이", ["twin", "twin", "twin_star", "twin_star", "bless"]],
];
const archBase = evalDeck(STARTER, N, [1, 2], 3);
out.push(`## 3b. 아키타입 묶음 (시작 덱 + 5장, 1~2층)`, ``, `시작 덱만: 승률 ${pct(archBase.win)} · ${f1(archBase.turns)}턴 · 사용: 묶음 카드의 전투당 사용 횟수`, ``);
out.push(
  table(
    ["묶음", "승률", "턴", "피해", "사용"],
    ARCH.map(([name, ids]) => {
      const r = evalDeck([...STARTER, ...ids], N, [1, 2], 3);
      const used = [...new Set(ids)].map((id) => `${c.cards[id].name} ${((r.stats[id]?.played ?? 0) / r.battles).toFixed(1)}`).join(", ");
      return [name, pct(r.win), f1(r.turns), f1(r.hpLost), used];
    }),
  ),
  ``,
);

// 4. 원정
out.push(`## 4. 원정 (${c.floors.length}층 본편)`, ``, `smart: 덱을 생각해서 고르는 봇 · random: 무작위로 고르는 봇 · 목표: random 40% ~ smart 80%`, ``);
const rows: (string | number)[][] = [];
const lenRows: (string | number)[][] = [];
const lostBy: Record<Strategy, Record<string, number>> = { smart: {}, random: {} };
for (const strat of ["smart", "random"] as Strategy[]) {
  let wins = 0, hpSum = 0, unitSum = 0;
  const len: Record<string, number[]> = { battle: [], elite: [], boss: [] };
  for (let i = 0; i < RUNS; i++) {
    const r = simRun(c, 7777 + i, strat);
    if (r.win) {
      wins++;
      hpSum += r.hp;
    } else {
      const key = `${r.floor}층 ${r.lostAt!.split(":")[1]}`;
      lostBy[strat][key] = (lostBy[strat][key] ?? 0) + 1;
    }
    unitSum += r.deck.filter((id) => c.cards[id].type === "unit").length;
    for (const [k, t] of r.battles) len[k]?.push(t);
  }
  rows.push([strat, `**${pct(wins / RUNS)}**`, wins ? f1(hpSum / wins) : "-", f1(unitSum / RUNS)]);
  for (const k of ["battle", "elite", "boss"]) {
    const v = len[k];
    if (!v.length) continue;
    const avg = v.reduce((a, b) => a + b, 0) / v.length;
    lenRows.push([strat, k, f1(avg), pct(v.filter((t) => t > 15).length / v.length), pct(v.filter((t) => t > 25).length / v.length)]);
  }
}
out.push(table(["봇", "승률", "클리어 HP", "최종 유닛 수"], rows), ``);
out.push(`전투 길이 (60턴에서 중단, 중단은 패배로 셈)`, ``, table(["봇", "칸", "평균 턴", "15턴+", "25턴+"], lenRows), ``);
const keys = [...new Set([...Object.keys(lostBy.smart), ...Object.keys(lostBy.random)])].sort();
if (keys.length) out.push(table(["패배 지점", "smart", "random"], keys.map((k) => [k, pct((lostBy.smart[k] ?? 0) / RUNS), pct((lostBy.random[k] ?? 0) / RUNS)])), ``);

// 4b. 난이도별 원정 승률 (지휘관 체력만 다름)
const diffRuns = Math.max(30, Math.floor(RUNS / 3));
out.push(`## 4b. 난이도별 원정 승률 (${diffRuns}회씩)`, ``);
out.push(
  table(
    ["난이도", "❤", "smart", "random"],
    c.run.difficulties.map((d) => {
      const rate = (strat: Strategy) => {
        let w = 0;
        for (let i = 0; i < diffRuns; i++) w += +simRun(c, 5555 + i, strat, 0, d.id).win;
        return pct(w / diffRuns);
      };
      return [d.name, d.hp, rate("smart"), rate("random")];
    }),
  ),
  ``,
);

// 5. 무한 모드
const EXTRA = 10;
const endlessRuns = Math.max(20, Math.floor(RUNS / 5));
let floorSum = 0, cleared = 0;
for (let i = 0; i < endlessRuns; i++) {
  const r = simRun(c, 99 + i, "smart", EXTRA);
  if (r.floor > c.floors.length) {
    cleared++;
    floorSum += Math.min(r.floor, c.floors.length + EXTRA + 1) - 1;
  }
}
out.push(`## 5. 무한 모드 (smart, 본편 클리어한 판만)`, ``, `평균 도달 층 ${cleared ? f1(floorSum / cleared) : "-"} (${cleared}/${endlessRuns}판, 최대 ${c.floors.length + EXTRA})`, ``);
out.push(`_소요 ${((Date.now() - t0) / 1000).toFixed(1)}초_`, ``);

const md = out.join("\n");
mkdirSync("reports", { recursive: true });
writeFileSync("reports/latest.md", md);
console.log(md);
