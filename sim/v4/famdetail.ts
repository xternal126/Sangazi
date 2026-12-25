/// <reference types="node" />
/** 계열 덱이 어떻게 돌아가는지: 피해 출처·행동·산판 공급. npx tsx sim/v4/famdetail.ts [시드=10] → reports/v4-famdetail.md */
import { writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createBattle } from "../../src/core/v4/battle";
import type { V4Event, V4State } from "../../src/core/v4/types";
import { botTurn, ctxOf, type BotMetrics } from "./bot";
import { DECKS, content, fights } from "./families";
import { MAX_TURNS } from "./run";

const W = process.argv[2] === "worker";
const SEEDS = W ? +process.argv[4] : +(process.argv[2] ?? 10);
type Tally = Record<string, number>;
interface Out { battles: number; turns: number; won: number; dmg: Tally; hits: Tally; acts: Tally; adds: Tally; used: Tally; board: number; boardN: number }

function runDeck(name: string): Out {
  const c = content();
  const d = DECKS[name];
  const deck = [...c.starter, ...d.units, ...d.spells];
  const ctx = ctxOf(c, deck);
  const o: Out = { battles: 0, turns: 0, won: 0, dmg: {}, hits: {}, acts: {}, adds: {}, used: {}, board: 0, boardN: 0 };
  const inc = (t: Tally, k: string, v = 1) => { t[k] = (t[k] ?? 0) + v; };
  fights(c).filter((f) => f.kind !== "final").forEach((f, fi) => {
    for (let i = 0; i < SEEDS; i++) {
      const { s } = createBattle(c, { deck, enemies: f.enemies, seed: 7000 * fi + i + 1, commanderHp: 5 });
      const uid = new Map<string, string>();
      const name = (src?: string) => {
        if (!src) return "?";
        if (src.startsWith("e")) return "적";
        const u = s.field.find((x) => x.uid === src);
        if (u) uid.set(src, u.id);
        const id = uid.get(src);
        return id ? (c.units[id.replace(/\+\d$/, "")]?.name ?? id) : src;
      };
      const m: BotMetrics = { actions: {}, redraws: 0 };
      const track = (ev: V4Event[]) => {
        for (const u of s.field) uid.set(u.uid, u.id);
        for (const e of ev) {
          if (e.t === "hit" && e.target.startsWith("e") && e.v > 1) {
            const k = e.built ? "지은 수" : "굴린 수";
            inc(o.dmg, k, Math.log2(e.v)); inc(o.hits, k);
          }
          if (e.t === "add") {
            const who = e.from === "enemy" ? "적 주사위" : e.src?.startsWith("u") ? name(e.src) : e.src && !e.src.startsWith("e") ? "주문·기타" : "주문·기타";
            inc(o.adds, who);
          }
        }
      };
      while (s.phase === "player" && s.turn <= MAX_TURNS) {
        for (const u of s.field) uid.set(u.uid, u.id);
        o.board += s.board.length; o.boardN++;
        const ev = botTurn(c, s, ctx, m, track);
        track(ev);
      }
      o.battles++; o.turns += s.turn; o.won += (s as V4State).phase === "won" ? 1 : 0;
      for (const [k, v] of Object.entries(m.actions)) {
        const [kind, id] = k.includes(":") ? k.split(":") : ["spell", k];
        const nm = kind === "spell" ? (c.spells[id]?.name ?? id) : (c.units[id.replace(/\+\d$/, "")]?.name ?? id) + (kind === "skill" ? " 기술" : kind === "strike" ? " 일격" : "");
        inc(o.acts, nm, v);
      }
    }
  });
  return o;
}

const SELF = fileURLToPath(import.meta.url);
async function main() {
  const names = Object.keys(DECKS).filter((n) => !n.startsWith("섞음"));
  const all = await Promise.all(names.map((n) => new Promise<Out>((ok, bad) => {
    const ch = spawn(process.execPath, [...process.execArgv, SELF, "worker", n, String(SEEDS)], { stdio: ["ignore", "pipe", "inherit"] });
    let buf = ""; ch.stdout.on("data", (x) => (buf += x));
    ch.on("close", (code) => (code === 0 ? ok(JSON.parse(buf)) : bad(new Error(n))));
  })));
  const L = [`# 계열 덱 작동 분석 (구역·정예·1·2막 보스 전투, 조합마다 시드 ${SEEDS})`, "", "전투당 평균. 피해 = 명중한 수의 log₂ 합 (나눈 만큼).", ""];
  names.forEach((n, i) => {
    const o = all[i], B = o.battles;
    const top = (t: Tally, k = 8) => Object.entries(t).sort((a, b) => b[1] - a[1]).slice(0, k).map(([a, v]) => `${a} ${(v / B).toFixed(2)}`).join(" · ");
    const dr = o.dmg["굴린 수"] ?? 0, db = o.dmg["지은 수"] ?? 0;
    L.push(`## ${n}`, "",
      `- 승률 ${((o.won / B) * 100).toFixed(0)}% · 평균 ${(o.turns / B).toFixed(1)}턴 · 산판 평균 ${(o.board / o.boardN).toFixed(1)}개`,
      `- 피해: 굴린 수 ${(dr / B).toFixed(1)} (${((dr / Math.max(1, dr + db)) * 100).toFixed(0)}%) / 지은 수 ${(db / B).toFixed(1)} · 명중 굴린 ${((o.hits["굴린 수"] ?? 0) / B).toFixed(1)}회, 지은 ${((o.hits["지은 수"] ?? 0) / B).toFixed(1)}회`,
      `- 행동: ${top(o.acts, 10)}`,
      `- 산판 공급: ${top(o.adds)}`, "");
  });
  writeFileSync("reports/v4-famdetail.md", L.join("\n"));
  console.log(L.join("\n"));
}
if (W) process.stdout.write(JSON.stringify(runDeck(process.argv[3])));
else main();
