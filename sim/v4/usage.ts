/**
 * 유닛별 일격·기술 사용률: 진영에 나온 턴 중 봇이 쓴 비율. 덱 = 시작 덱 + 그 유닛 2장 (PAIRS=1이면 짝꿍 유닛 2장도).
 * npx tsx sim/v4/usage.ts [전투=66] > 표.  BOT_LOOK=0이면 봇의 준비 행동 내다보기를 끈다.
 */
import { BASE } from "../../src/data/v4";
import { shrinkDefs, withLevels } from "../../src/data/v4/levels";
import { withRules } from "../../src/data/v4/axioms";
import { createBattle, strikeReady, skillReady } from "../../src/core/v4/battle";
import { botTurn, ctxOf, choices } from "./bot";
import { createRng, nextInt } from "../../src/core/rng";
const c: any = withRules(shrinkDefs(withLevels(BASE), 2), "normal", []);
const N = +(process.argv[2] ?? 60);
const PAIR: Record<string, string> = { doubler: "mersenne", sieve: "euclid", pythagoras: "sqshield", surveyor: "gauss", rabbit: "zeckendorf", cube: "splitter", abacus: "pascal" };
const ids = process.env.PAIRS ? Object.keys(PAIR) : Object.keys(c.units).filter((id) => !c.units[id].lv);
const encs: string[][] = [];
for (const z of c.zones) if (z.kind !== "boss") for (const e of z.encounters) encs.push(e);
const rows: string[] = [];
for (const uid of ids) {
  const d = c.units[uid];
  const deck = [...c.starter, uid, uid, ...(process.env.PAIRS ? [PAIR[uid], PAIR[uid]] : [])];
  let ft = 0, sOk = 0, sUse = 0, kOk = 0, kUse = 0;
  const rng = createRng(77);
  for (let i = 0; i < N; i++) {
    const enemies = encs[i % encs.length];
    const { s } = createBattle(c, { deck, enemies, seed: nextInt(rng, 1e9), commanderHp: 9 });
    const ctx = ctxOf(c, deck);
    while (s.phase === "player" && s.turn <= 15) {
      // 기회: 행동 직전마다 확인하는 대신, 턴 동안 한 번이라도 '쓸 수 있었나'를 track 콜백에서 기록
      const seen = new Map<string, [boolean, boolean]>();
      const look = () => { for (const u of s.field) if (u.id === uid) { const p = seen.get(u.uid) ?? [false, false];
        if (!p[0] && !strikeReady(c, s, u) && choices(c, s, d.strike, ctx).length) p[0] = true;
        if (!p[1] && d.skill && !skillReady(c, s, u) && choices(c, s, d.skill, ctx).length) p[1] = true; seen.set(u.uid, p); } };
      const used = new Set<string>();
      const snap = () => { for (const x of s.skillUnits) used.add(x); };
      look();
      botTurn(c, s, ctx, undefined, () => { snap(); if (s.phase === "player") look(); });
      for (const [u, p] of seen) { ft++; if (p[0]) sOk++; if (p[1]) kOk++; if (used.has("S:" + u)) sUse++; if (used.has(u)) kUse++; }
    }
  }
  const pc = (a: number, b: number) => b ? Math.round(100 * a / b) + "%" : "-";
  rows.push(`| ${d.name}${process.env.PAIRS ? "+" + c.units[PAIR[uid]].name : ""} | ${d.cost} | ${ft} | ${d.strikeAp} | ${pc(sOk, ft)} | ${pc(sUse, ft)} | ${pc(sUse, sOk)} | ${d.skill ? d.skillAp ?? 1 : "-"} | ${d.skill ? pc(kOk, ft) : "-"} | ${d.skill ? pc(kUse, ft) : "-"} | ${d.skill ? pc(kUse, kOk) : "-"} |`);
  console.error(rows[rows.length - 1]);
}
console.log("| 유닛 | 지휘 | 진영 턴 | 일격AP | 일격 가능 | 일격 사용 | 가능 중 사용 | 기술AP | 기술 가능 | 기술 사용 | 가능 중 사용 |\n|---|---|---|---|---|---|---|---|---|---|---|\n" + rows.join("\n"));
