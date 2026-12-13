/// <reference types="node" />
/** 무작위 행동으로 규칙 불변식 검사. npx tsx sim/v4/fuzz.ts [전투=3000] */
import { BASE } from "../../src/data/v4";
import { attack, createBattle, endTurn, redraw, retreat, summon, skillReady, strikeReady } from "../../src/core/v4/battle";
import { choices, ctxOf, doAct, type Act } from "./bot";
import { createRng, nextInt } from "../../src/core/rng";
import type { V4State } from "../../src/core/v4/types";

const c = BASE;
const N = +(process.argv[2] ?? 3000);
const ids = [...Object.keys(c.units), ...Object.keys(c.spells)];
const enc = [...c.encounters.map((e) => e.enemies), ...(c.zones ?? []).flatMap((z) => z.encounters)];
const probs: Record<string, number> = {};
const bad = (k: string, info: string) => { if (!probs[k]) console.log("문제:", k, info); probs[k] = (probs[k] ?? 0) + 1; };
const ok = (n: number) => Number.isFinite(n) && Number.isInteger(n);

function check(s: V4State, deckN: number, what: string) {
  for (const e of s.enemies) if (!ok(e.def) || e.def < 2) bad("적 방어 수 이상", `${what} ${e.id} ${e.def}`);
  for (const u of s.field) if (!ok(u.def) || u.def < 2) bad("유닛 방어 수 이상", `${what} ${u.id} ${u.def}`);
  if (s.board.length > c.rules.boardSize) bad("산판 넘침", what + " " + s.board.length);
  for (const b of s.board) if (!ok(b.n) || b.n < 1 || b.n > 1e12) bad("산판 수 이상", `${what} ${b.n}`);
  if (s.hand.length > c.rules.handMax) bad("패 넘침", what + " " + s.hand.length);
  if (s.ap < 0 || s.ap > c.rules.ap.max) bad("AP 범위", what + " " + s.ap);
  if (s.field.length > c.rules.fieldSize) bad("진영 넘침", what);
  const uids = [...s.draw, ...s.hand, ...s.discard].map((x) => x.uid).concat(s.field.map((u) => u.card.uid));
  if (new Set(uids).size !== uids.length) bad("카드 중복", what);
  if (uids.length > deckN) bad("카드 늘어남", `${what} ${uids.length}/${deckN}`);
  if (uids.length < deckN) bad("카드 사라짐(소멸 주문 아니면 문제)", `${what} ${uids.length}/${deckN}`);
}

const rng = createRng(7);
const pick = <T,>(a: T[]) => a[nextInt(rng, a.length)];
let turns = 0;
for (let b = 0; b < N; b++) {
  const deck = Array.from({ length: 8 + nextInt(rng, 8) }, () => pick(ids));
  if (!deck.some((d) => c.units[d])) deck.push("sangaji");
  const { s } = createBattle(c, { deck, enemies: pick(enc), seed: b, commanderHp: 3 });
  const ctx = ctxOf(c, deck);
  let steps = 0;
  try {
    while (s.phase === "player" && s.turn < 40 && steps++ < 400) {
      const r = nextInt(rng, 10);
      let what = "";
      if (r === 0) { what = "endTurn"; endTurn(c, s); turns++; }
      else if (r === 1 && s.hand.some((h) => c.units[h.id])) { what = "summon"; summon(c, s, pick(s.hand.filter((h) => c.units[h.id])).uid); }
      else if (r === 2 && s.field.length) { what = "retreat"; retreat(c, s, pick(s.field).uid); }
      else if (r <= 4 && s.field.some((u) => u.pending.length) && s.enemies.length) {
        const u = pick(s.field.filter((u) => u.pending.length));
        what = "attack"; attack(c, s, u.uid, nextInt(rng, u.pending.length), pick(s.enemies).uid);
      } else if (r === 5) { what = "redraw"; redraw(c, s); }
      else {
        const acts: Act[] = [];
        for (const h of s.hand) { const k = c.spells[h.id]; if (k) for (const ch of choices(c, s, k, ctx).slice(0, 30)) acts.push({ kind: "spell", uid: h.uid, ch }); }
        for (const u of s.field) {
          const d = c.units[u.id];
          if (d.skill && !skillReady(c, s, u)) for (const ch of choices(c, s, d.skill, ctx).slice(0, 30)) acts.push({ kind: "skill", uid: u.uid, ch });
          if (!strikeReady(c, s, u)) for (const ch of choices(c, s, d.strike, ctx).slice(0, 30)) acts.push({ kind: "strike", uid: u.uid, ch });
        }
        if (!acts.length) continue;
        const a = pick(acts);
        what = a.kind + ":" + (a.kind === "spell" ? s.hand.find((h) => h.uid === a.uid)!.id : a.kind !== "free" ? s.field.find((u) => u.uid === a.uid)!.id : "free");
        doAct(c, s, a, true);
      }
      check(s, deck.length, what);
    }
  } catch (e) { bad("예외", String((e as Error).stack).split("\n").slice(0, 3).join(" | ")); }
}
console.log(`전투 ${N}, 턴 ${turns}`, probs);
