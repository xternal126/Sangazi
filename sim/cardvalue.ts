/** 카드 가치: 시작 덱에 그 카드 2장을 더한 원정 vs 빈 카드(무료·1장 뽑기·소멸 = 없는 것과 같음) 2장.
 * 같은 시드로 비교. 지표 = 이긴 전투 수 + 원정 승리 보너스 3.
 * [IDS=a,b] npx tsx sim/cardvalue.ts <샤드> <샤드 수> <원정 수> [난이도] */
import type { SpellCardDef } from "../src/core/types";
import { buildContent, P_OPTS } from "../src/data/tension";
import { newMetrics } from "./bot";
import { simRun } from "./expedition";

const [shard, shards, N, diff] = [+(process.argv[2] ?? 0), +(process.argv[3] ?? 1), +(process.argv[4] ?? 100), process.argv[5] ?? "hard"];
const base = buildContent(P_OPTS);
const NULL: SpellCardDef = { type: "spell", id: "null_ctrl", name: "빈 카드", rarity: 0, target: "none", pay: { kind: "free" }, ops: [{ op: "draw", n: 1 }], exhaust: true, text: "1장 뽑기" };
// IDS=a,b,c 로 일부만 (빈 카드 대조군은 항상 포함)
const only = process.env.IDS?.split(",");
const ids = ["null_ctrl", ...Object.values(base.cards).filter((d) => !d.base && (!only || only.includes(d.id))).map((d) => d.id)];
for (let k = 0; k < ids.length; k++) {
  if (k % shards !== shard) continue;
  const id = ids[k];
  const c = buildContent(P_OPTS);
  c.cards.null_ctrl = { ...NULL };
  c.run = { ...c.run, starterDeck: [...c.run.starterDeck, id, id] };
  const m = newMetrics();
  let score = 0, wins = 0;
  for (let i = 0; i < N; i++) {
    const r = simRun(c, 9000 + i, "smart", 0, diff, m);
    const won = r.battles.length - (r.win ? 0 : 1);
    score += won + (r.win ? 3 : 0);
    wins += +r.win;
  }
  const sp = m.spells[id];
  console.log(JSON.stringify({ id, type: c.cards[id].type, rarity: c.cards[id].rarity, score: score / N, win: wins / N, use: sp ? sp.used / Math.max(1, sp.hand) : null, unit: m.units[id] ? { ...m.units[id], trig: undefined } : null }));
}
