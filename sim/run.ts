/// <reference types="node" />
/**
 * 밸런스 리포트: npm run sim -- [전투당 반복 N=20] [원정 수=300]
 * 결과를 reports/latest.md에 저장하고 콘솔에도 출력한다.
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { hitProb } from "../src/core/judge";
import type { GameContent, UnitCardDef } from "../src/core/types";
import { validateContent } from "../src/core/validate";
import { CONTENT, STARTER_DECK } from "../src/data";
import { deckOf, simBattle, Stats } from "./battle";
import { simRun } from "./expedition";
import type { Encounters } from "../src/core/types";

const N = +(process.argv[2] ?? 20);
const RUNS = +(process.argv[3] ?? 300);

const c: GameContent = CONTENT;
const enc = c.encounters;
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

function evalDeck(ids: string[], n: number, seed = 1): DeckEval {
  const stats: Stats = {};
  let w = 0, turns = 0, hpLost = 0, tot = 0, to = 0;
  const per: DeckEval["per"] = {};
  for (const [kind, wt] of WEIGHTS) {
    for (const enemies of enc[kind]) {
      let ww = 0, tt = 0;
      const m = n * wt;
      for (let i = 0; i < m; i++) {
        const r = simBattle(c, deckOf(ids), enemies, 30, 30, seed * 100003 + tot, stats);
        ww += +r.win;
        tt += r.turns;
        hpLost += 30 - r.hp;
        to += +r.timeout;
        tot++;
      }
      w += ww;
      turns += tt;
      per[`${kind}:${enemies.map((id) => c.enemies[id].def).join("·")}`] = { win: ww / m, turns: tt / m };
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
out.push(`# 밸런스 리포트`, ``, `전투당 반복 ${N} (가중 초반3·후반3·정예2·보스4) · 원정 ${RUNS}회 · 임시 로스터`, ``);

// 1. 코스트 곡선
const allEnemies = Object.values(c.enemies);
const units = Object.values(c.cards).filter((d): d is UnitCardDef => d.type === "unit");
const curve = units
  .map((u) => {
    const atk = allEnemies.reduce((a, e) => a + hitProb([u.die], e.def), 0) / allEnemies.length;
    const dfn = allEnemies.reduce((a, e) => a + hitProb(e.dice, u.def), 0) / allEnemies.length;
    const r = evalDeck(Array(6).fill(u.id), N);
    return { u, atk, dfn, r };
  })
  .sort((a, b) => a.u.cost - b.u.cost || a.r.turns - b.r.turns);
out.push(`## 1. 코스트 곡선 (같은 유닛 6장 덱)`, ``, `공격: 적 평균 명중률 · 피격: 적이 이 유닛을 맞힐 확률`, ``);
out.push(table(["유닛", "코", "주사위", "공격", "피격", "턴", "승률"], curve.map(({ u, atk, dfn, r }) => [u.name, u.cost, u.die, pct(atk), pct(dfn), f1(r.turns), pct(r.win)])));
const byCost = new Map<number, number[]>();
for (const { u, r } of curve) byCost.set(u.cost, [...(byCost.get(u.cost) ?? []), r.turns]);
out.push(``, `코스트별 평균 턴: ` + [...byCost].map(([k, v]) => `${k}→${f1(v.reduce((a, b) => a + b) / v.length)}`).join(" · "), ``);

// 2. 시작 덱
const base = evalDeck(STARTER_DECK, N);
out.push(`## 2. 시작 덱`, ``, `전체 승률 ${pct(base.win)} · 평균 ${f1(base.turns)}턴 · 지휘관 피해 ${f1(base.hpLost)} · 30턴 시간초과 ${pct(base.timeout)}`, ``);
out.push(table(["전투 (방어 수)", "승률", "턴"], Object.entries(base.per).map(([k, v]) => [k, pct(v.win), f1(v.turns)])));
out.push(``);

// 3. 카드 2장 추가
const adds = Object.values(c.cards)
  .map((d) => {
    const r = evalDeck([...STARTER_DECK, d.id, d.id], N);
    const used = (r.stats[d.id]?.played ?? 0) / r.battles;
    return { d, dt: r.turns - base.turns, dw: r.win - base.win, dh: r.hpLost - base.hpLost, used };
  })
  .sort((a, b) => a.dt - b.dt);
out.push(`## 3. 시작 덱 + 카드 2장`, ``, `턴·승률·지휘관 피해 변화 (턴은 줄수록 좋음) · 사용: 전투당 사용 횟수`, ``);
out.push(table(["카드", "코", "Δ턴", "Δ승률", "Δ피해", "사용"], adds.map(({ d, dt, dw, dh, used }) => [d.name, d.cost, sgn(dt), sgn(dw * 100, 0) + "%p", sgn(dh), used.toFixed(1)])));
out.push(``);

// 4. 원정
let wins = 0, hpSum = 0;
const lost: Record<string, number> = {};
for (let i = 0; i < RUNS; i++) {
  const r = simRun(c, 7777 + i);
  if (r.win) {
    wins++;
    hpSum += r.hp;
  } else lost[r.lostAt!] = (lost[r.lostAt!] ?? 0) + 1;
}
out.push(`## 4. 원정 (실제 지도, 봇 경로 선택)`, ``, `승률 **${pct(wins / RUNS)}** · 클리어 시 평균 지휘관 HP ${wins ? f1(hpSum / wins) : "-"}/${c.run.commanderHp}`, ``);
const lostRows = Object.entries(lost).sort((a, b) => +a[0].split(":")[0] - +b[0].split(":")[0]);
if (lostRows.length) out.push(table(["패배 지점", "비율"], lostRows.map(([k, v]) => [k, ((v / RUNS) * 100).toFixed(1) + "%"])));
out.push(``, `_소요 ${((Date.now() - t0) / 1000).toFixed(1)}초_`, ``);

const md = out.join("\n");
mkdirSync("reports", { recursive: true });
writeFileSync("reports/latest.md", md);
console.log(md);
