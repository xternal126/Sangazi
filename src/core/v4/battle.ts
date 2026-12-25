/**
 * v4 전투: 나누기 공격. 방어 수가 곧 생명이고 1이 되면 쓰러진다.
 * 턴 시작에 진영 전체를 굴리고(산판에 들어감), 각 굴린 값으로 적 하나를 나눈다.
 */
import { createRng, nextFloat, nextInt, shuffle } from "../rng";
import { isPrime, isPow2, isSquare, isCube, isTriangular, isFibonacci, divisors, primeFactors } from "../numtheory";
import { facesOf, gcdAll, inFam, lcm, lucasSplit, nextPrime, nextTerm, tri, zeckendorfOk, FIB, BUILD_FAMS } from "./nums";
import type { AtkF, Card, Castable, Choice, Cost, EnemyRage, Num, Op, V4Content, V4Enemy, V4Event, V4State, V4Unit } from "./types";

const faceCache = new Map<string, number[]>();
export function faces(dice: string): number[] {
  let f = faceCache.get(dice);
  if (!f) faceCache.set(dice, (f = facesOf(dice)));
  return f;
}

export interface V4Setup { deck: string[]; enemies: string[]; seed: number; commanderHp: number }

export function createBattle(c: V4Content, o: V4Setup): { s: V4State; ev: V4Event[] } {
  const rng = createRng(o.seed);
  const cards: Card[] = o.deck.map((id, i) => ({ uid: i + 1, id }));
  const s: V4State = {
    rng, turn: 0, phase: "player",
    commander: { hp: o.commanderHp, maxHp: o.commanderHp },
    draw: shuffle(rng, cards), hand: [], discard: [],
    field: [], enemies: o.enemies.map((id, i) => ({ uid: "e" + i, id, def: c.enemies[id].def, maxDef: c.enemies[id].def, omen: omenEvery(c, id) ? omenEvery(c, id)! + i : undefined })),
    board: [], nextId: 1, ap: 0, skillsUsed: 0, skillUnits: [], once: [], battleOnce: [], shield: [], tauntUid: null, eraser: 0,
    stats: { built: 0, builtHits: 0, rollHits: 0, rolls: 0, commanderHits: 0 },
  };
  const ev: V4Event[] = [];
  // 첫 패에 유닛이 하나도 없으면 덱의 유닛 하나와 맞바꾼다 (뽑기는 배열 끝에서)
  const top = s.draw.length - Math.min(c.rules.drawPerTurn, s.draw.length);
  if (!s.draw.slice(top).some((x) => c.units[x.id])) {
    const ui = s.draw.findIndex((x, i) => i < top && c.units[x.id]);
    if (ui >= 0) {
      const j = top + nextInt(rng, s.draw.length - top);
      [s.draw[ui], s.draw[j]] = [s.draw[j], s.draw[ui]];
    }
  }
  s.enemyStart = s.enemies.length;
  s.spawned = s.enemies.length;
  if (has(c, "abacusbox")) { place(c, s, 1, "ally", ev); place(c, s, 1, "ally", ev); }
  startTurn(c, s, ev);
  return { s, ev };
}

/** 예고 공격 주기 (없으면 null) */
export function omenEvery(c: V4Content, id: string): number | null {
  if (!c.rules.omen) return null;
  return c.enemies[id].omen ?? c.rules.omen.every;
}
/** 이번 적 차례에 예고 공격이 나가는가 (저지 여부는 따로) */
export const omenDue = (e: V4Enemy) => e.omen === 1;
/** 이번 내 턴에 그 적의 방어 수를 깎아 저지했는가 */
export const omenBlocked = (e: V4Enemy) => e.turnDef !== undefined && e.def < e.turnDef;
/** 적 한 마리의 적 차례 굴림 횟수 */
export function enemyRollCount(c: V4Content, id: string): number {
  const r = c.rules.enemyRolls;
  if (!r) return 1;
  const t = c.enemies[id].tier;
  return t === "boss" ? r.boss : t === "elite" ? r.elite : r.normal;
}

export const clone = (s: V4State): V4State => JSON.parse(JSON.stringify(s));
/** 빠른 복사 (봇 평가용). 바뀌는 부분만 새로 만든다 */
export function lightClone(s: V4State): V4State {
  return {
    ...s,
    rng: { ...s.rng },
    commander: { ...s.commander },
    draw: s.draw.slice(), hand: s.hand.slice(), discard: s.discard.slice(), fallen: s.fallen?.slice(),
    field: s.field.map((u) => ({ ...u, pending: u.pending.map((p) => ({ ...p })) })),
    enemies: s.enemies.map((e) => ({ ...e })),
    board: s.board.map((b) => ({ ...b })),
    skillUnits: s.skillUnits.slice(), once: s.once.slice(), deployed: (s.deployed ?? []).slice(), battleOnce: s.battleOnce.slice(), shield: s.shield.slice(),
    stats: { ...s.stats },
  };
}

// ── 유물 (docs/relics.md) ──
const has = (c: V4Content, id: string) => !!c.rules.relics?.includes(id);
/** 유물이 수 하나를 고정 (같은 유물이 고정한 이전 수는 풀림) */
function relicPin(s: V4State, id: number, rp: string, ev: V4Event[], label: string) {
  for (const b of s.board) if (b.rp === rp) { b.pin = false; b.rp = undefined; }
  const b = s.board.find((x) => x.id === id);
  if (!b) return;
  b.pin = true; b.rp = rp;
  ev.push({ t: "info", text: `${label}: ${b.n} 고정` });
}
function relicPlace(c: V4Content, s: V4State, id: number, n: number, src: string | undefined, ev: V4Event[]) {
  if (!s.board.some((b) => b.id === id)) return;
  if (has(c, "nail") && !s.nailed && src) { s.nailed = true; relicPin(s, id, "nail", ev, "고정 못"); }
  if (has(c, "primecell") && isPrime(n) && !s.once.includes("relic:prime")) { s.once.push("relic:prime"); relicPin(s, id, "primecell", ev, "소수 칸"); }
  if (has(c, "squareruler") && !src && n >= 4 && isSquare(n)) relicPin(s, id, "squareruler", ev, "제곱자");
  if (has(c, "twinmirror") && !s.once.includes("relic:twin") && s.board.some((b) => b.id !== id && b.n === n)) {
    s.once.push("relic:twin");
    ev.push({ t: "info", text: `쌍둥이 거울: ${n} 하나 추가` });
    place(c, s, n, "ally", ev);
  }
}
const STAMP_FAMS = ["pow2", "prime", "square", "tri", "fib"] as const;
function relicHit(c: V4Content, s: V4State, v: number, ev: V4Event[]) {
  if (!has(c, "famstamp") || v < 2 || s.once.includes("relic:stamp")) return;
  const h = (s.famHits ??= {});
  for (const f of STAMP_FAMS) if (inFam(f, v)) {
    h[f] = (h[f] ?? 0) + 1;
    if (h[f] >= 2) { s.once.push("relic:stamp"); s.ap += 1; ev.push({ t: "ap", n: 1 }); ev.push({ t: "info", text: "계열 도장: 같은 계열로 두 번 적중 → AP +1" }); return; }
  }
}

// ── 산판 ──
/** src: 이 수를 만든 유닛·적 uid (연출에서 거기서 날아온다) */
export function place(c: V4Content, s: V4State, n: number, from: Num["from"], ev: V4Event[], src?: string): number {
  const id = s.nextId++;
  s.board.push({ id, n, from });
  const gone: Num[] = [];
  while (s.board.length > c.rules.boardSize) {
    const i = s.board.findIndex((b) => !b.pin);
    gone.push(...s.board.splice(i < 0 ? 0 : i, 1));
  }
  // 밀려난 수 → 새 수 순서 (새 수 자신이 밀려나면 그 뒤에)
  for (const g of gone) if (g.id !== id) ev.push({ t: "push", n: g.n, id: g.id });
  ev.push({ t: "add", n, id, from, src });
  if (gone.some((g) => g.id === id)) ev.push({ t: "push", n, id });
  if (from === "ally" && c.rules.relics?.length) relicPlace(c, s, id, n, src, ev);
  return id;
}
function burnIdx(s: V4State, idx: number[], ev: V4Event[], by?: string) {
  for (const i of [...idx].sort((a, b) => b - a)) {
    ev.push({ t: "burn", n: s.board[i].n, by, id: s.board[i].id });
    s.board.splice(i, 1);
  }
}

// ── 굴림 ──
function rollUnit(c: V4Content, s: V4State, u: V4Unit, ev: V4Event[]) {
  const fs = faces(c.units[u.id].dice);
  const v = fs[s.rng.dice?.length ? fs.indexOf(s.rng.dice.shift()!) : nextInt(s.rng, fs.length)] ?? fs[0];
  ev.push({ t: "roll", uid: u.uid, v });
  if (v === 1 && c.rules.dropOnes) {
    u.pending = [];
    ev.push({ t: "info", text: "1은 버려짐 (항등원 포기)" });
  } else u.pending = [{ v, ref: place(c, s, v, "ally", ev, u.uid) }];
  u.attacked = false;
  s.stats.rolls++;
  const p = c.units[u.id].passive;
  if (p === "abacus" && v === 1) place(c, s, 1, "ally", ev, u.uid);
  if (p === "evenKnight" && isPow2(v) && v >= 2) place(c, s, 2, "ally", ev, u.uid);
  if (p === "twin" && isPrime(v) && isPrime(v + 2)) place(c, s, v + 2, "ally", ev, u.uid);
}

export function drawCards(c: V4Content, s: V4State, n: number, ev: V4Event[]) {
  let got = 0;
  for (let i = 0; i < n && s.hand.length < c.rules.handMax; i++) {
    if (!s.draw.length) {
      if (!s.discard.length) break;
      s.draw = shuffle(s.rng, s.discard);
      s.discard = [];
    }
    s.hand.push(s.draw.pop()!);
    got++;
  }
  if (got) ev.push({ t: "draw", n: got });
}

function startTurn(c: V4Content, s: V4State, ev: V4Event[]) {
  s.turn++;
  ev.push({ t: "turn", n: s.turn });
  s.ap = s.turn === 1 ? (c.rules.ap.start ?? 0) : Math.min(c.rules.ap.max, s.ap + c.rules.ap.gain);
  if (s.apBonus) { s.ap += s.apBonus; ev.push({ t: "ap", n: s.apBonus }); s.apBonus = 0; }
  s.skillsUsed = 0;
  s.skillUnits = [];
  s.once = [];
  s.famHits = {};
  s.deployed = [];
  s.shield = [];
  s.tauntUid = null;
  for (const e of s.enemies) e.turnDef = e.def;
  drawCards(c, s, c.rules.drawPerTurn, ev);
  if (has(c, "gausspencil") && s.turn > 1) {
    const ix = s.board.map((b, i) => [b.n, i] as const).filter(([, i]) => !s.board[i].pin).sort((a, b) => a[0] - b[0]).slice(0, 2);
    if (ix.length === 2) {
      const n = ix[0][0] + ix[1][0];
      ev.push({ t: "info", text: `가우스의 연필: ${ix[0][0]} + ${ix[1][0]} → ${n}` });
      burnIdx(s, ix.map(([, i]) => i), ev, "relic");
      place(c, s, n, "ally", ev);
    }
  }
  for (const u of s.field) {
    if (c.units[u.id].passive === "zeckStart") {
      const fibs = s.board.filter((b) => isFibonacci(b.n)).map((b) => b.n);
      if (fibs.length) {
        const nx = nextTerm("fib", Math.max(...fibs));
        if (nx) place(c, s, nx, "ally", ev, u.uid);
      }
    }
  }
  for (const u of s.field) {
    rollUnit(c, s, u, ev);
    for (let k = 1; k < (c.rules.rollsPerUnit ?? 1); k++) {
      const keep = u.pending;
      rollUnit(c, s, u, ev);
      u.pending = [...keep, ...u.pending];
    }
  }
}

// ── 출격 ──
export function summon(c: V4Content, s: V4State, cardUid: number): V4Event[] | string {
  const i = s.hand.findIndex((h) => h.uid === cardUid);
  if (i < 0) return "손패에 없음";
  const card = s.hand[i];
  const d = c.units[card.id];
  if (!d) return "유닛 카드가 아님";
  if (s.field.length >= c.rules.fieldSize) return "진영이 가득 참";
  if (s.deployed?.includes(card.uid)) return "퇴각한 유닛은 이번 턴에 다시 출격할 수 없음";
  s.hand.splice(i, 1);
  (s.deployed ??= []).push(card.uid);
  const u: V4Unit = { uid: "u" + card.uid, card, id: card.id, def: card.def ?? d.def, maxDef: d.def, pending: [] };
  s.field.push(u);
  const ev: V4Event[] = [];
  rollUnit(c, s, u, ev);
  return ev;
}

/** 퇴각: 아직 공격하지 않은 유닛을 패로 되돌린다 (방어 수는 유지) */
export function retreat(c: V4Content, s: V4State, unitUid: string): string | null {
  const u = s.field.find((x) => x.uid === unitUid);
  if (!u || s.phase !== "player") return "유닛이 없음";
  if (u.attacked) return "이미 공격한 유닛은 퇴각할 수 없음";
  if (s.hand.length >= c.rules.handMax) return "손패가 가득 참";
  s.field = s.field.filter((x) => x !== u);
  s.hand.push({ ...u.card, def: u.def });
  return null;
}

// ── 공격 판정 ──
/** 굴린 값 v로 이 적을 나눌 수 있나 (작은 수 면역: 굴린 수만 막힘, 지어서 친 수는 통함) */
export const canDivide = (c: V4Content, e: V4Enemy, v: number) => v > 1 && Number.isInteger(v) && e.def % v === 0 && v >= (c.enemies[e.id].minDiv ?? 0);
function dealTo(c: V4Content, s: V4State, e: V4Enemy, v: number, src: string, ev: V4Event[], built: boolean, owner?: V4Unit) {
  const md = c.enemies[e.id].minDiv;
  if (md && !built && v > 1 && v < md && Number.isInteger(v) && e.def % v === 0) {
    ev.push({ t: "immune", src, target: e.uid, v });
    checkEnd(s);
    return;
  }
  if (v > 1 && Number.isInteger(v) && e.def % v === 0 && c.rules.evade && nextFloat(s.rng) < c.rules.evade) {
    ev.push({ t: "evade", src, target: e.uid, v });
    return;
  }
  if (v > 1 && Number.isInteger(v) && e.def % v === 0) {
    e.def /= v;
    ev.push({ t: "hit", src, target: e.uid, v, def: e.def, built });
    relicHit(c, s, v, ev);
    if (built) s.stats.builtHits++;
    else s.stats.rollHits++;
    const p = owner && c.units[owner.id].passive;
    if (p === "surveyor" && isTriangular(v)) place(c, s, tri(Math.round((Math.sqrt(8 * v + 1) - 1) / 2) + 1), "ally", ev, owner!.uid);
    if (p === "cube" && isCube(v)) place(c, s, Math.round(Math.cbrt(v)), "ally", ev, owner!.uid);
    if (e.def <= 1) {
      s.enemies = s.enemies.filter((x) => x !== e);
      ev.push({ t: "kill", target: e.uid });
      if (p === "sieve" && isPrime(v)) place(c, s, v, "ally", ev, owner!.uid);
    }
  } else ev.push({ t: "miss", src, target: e.uid, v });
  checkEnd(s);
}

/** 유닛의 굴린 값 하나로 공격 (pi = pending 위치) */
export function attack(c: V4Content, s: V4State, unitUid: string, pi: number, enemyUid: string): V4Event[] | string {
  const u = s.field.find((x) => x.uid === unitUid);
  const e = s.enemies.find((x) => x.uid === enemyUid);
  if (!u || !e || s.phase !== "player") return "대상이 없음";
  const p = u.pending[pi];
  if (!p) return "공격할 수가 없음";
  u.pending.splice(pi, 1);
  u.attacked = true;
  const ev: V4Event[] = [];
  dealTo(c, s, e, p.v, u.uid, ev, false, u);
  return ev;
}

function checkEnd(s: V4State) {
  if (s.phase !== "player") return;
  if (!s.enemies.length) s.phase = "won";
  else if (s.commander.hp <= 0) s.phase = "lost";
}

// ── 비용 ──
function famOk(cost: Cost, b: Num) {
  return inFam(cost.fam, b.n, b.from) && (cost.min === undefined || b.n >= cost.min) && (cost.max === undefined || b.n <= cost.max);
}
export function costRange(cost: Cost): [number, number] {
  return typeof cost.count === "number" ? [cost.count, cost.count] : cost.count;
}
/** 비용으로 낼 수 있는 산판 위치 조합 (규칙 포함). limit개까지 */
export function payOptions(s: V4State, cost: Cost | null, limit = 400): number[][] {
  if (!cost) return [[]];
  const ok = s.board.map((b, i) => (famOk(cost, b) ? i : -1)).filter((i) => i >= 0);
  if (cost.rule === "allNonPrime") return ok.length ? [ok] : [];
  const [lo, hi] = costRange(cost);
  const out: number[][] = [];
  const cur: number[] = [];
  const seen = new Set<string>();
  const rec = (start: number) => {
    if (out.length >= limit) return;
    if (cur.length >= lo) {
      const vals = cur.map((i) => s.board[i].n);
      const key = [...vals].sort((a, b) => a - b).join(",");
      if (!seen.has(key) && ruleOk(cost, vals)) {
        seen.add(key);
        out.push([...cur]);
      }
    }
    if (cur.length >= hi) return;
    for (let k = start; k < ok.length; k++) {
      cur.push(ok[k]);
      rec(k + 1);
      cur.pop();
    }
  };
  rec(0);
  return out;
}
function ruleOk(cost: Cost, v: number[]): boolean {
  switch (cost.rule) {
    case "twin": return Math.abs(v[0] - v[1]) === 2;
    case "zeck": return zeckendorfOk(v);
    case "run3": { const a = [...v].sort((x, y) => x - y); return a[1] === a[0] + 1 && a[2] === a[1] + 1; }
    case "sameTwo": return v[0] === v[1];
    default: return true;
  }
}

// ── 효과 ──
export function builtValue(f: AtkF, v: number[], sign = 0): number {
  switch (f) {
    case "sum": return v.reduce((a, b) => a + b, 0);
    case "product": return v.reduce((a, b) => a * b, 1);
    case "productPlus1": return v.reduce((a, b) => a * b, 1) + 1;
    case "lcm": return v.reduce((a, b) => lcm(a, b), 1);
    case "minus1": return v[0] - 1;
    case "double": return v[0] * 2;
    case "sqrt": { const r = Math.round(Math.sqrt(v[0])); return r * r === v[0] ? r : 0; }
    case "tri": return tri(v[0]);
    case "nextFib": { const i = FIB.indexOf(v[0]); return i >= 0 ? FIB[i + 1] ?? 0 : 0; }
    case "plus2": return v[0] + 2;
    case "maxPF": { const f = primeFactors(v[0]); return f.length ? Math.max(...f) : 0; }
    case "sqSum": return v.reduce((a, b) => a + b * b, 0);
    case "cube": return v[0] ** 3;
    case "sumPlus1": return v.reduce((a, b) => a + b, 0) + 1;
    case "pm": return v.reduce((a, b) => a + b, 0) + sign;
    case "min": return Math.min(...v);
  }
}

/** 효과 하나 적용. 실패하면 이유 문자열 */
function applyOp(c: V4Content, s: V4State, op: Op, burned: number[], ch: Choice, src: string, ev: V4Event[], owner?: V4Unit): string | null {
  const X = () => (ch.x !== undefined ? s.board.find((b) => b.id === ch.x) : undefined);
  const R = () => {
    if (!ch.roll) return undefined;
    const u = s.field.find((x) => x.uid === ch.roll![0]);
    return u?.pending[ch.roll[1]] ? { u, p: u.pending[ch.roll[1]] } : undefined;
  };
  const add = (n: number) => { if (n >= 1 && Number.isInteger(n)) place(c, s, n, "ally", ev); };
  switch (op.op) {
    case "addSum": add(burned.reduce((a, b) => a + b, 0)); return null;
    case "addPlus": add(burned[0] + op.n); return null;
    case "addCountSquare": add(burned.length ** 2); return null;
    case "add8T1": add(8 * burned[0] + 1); return null;
    case "addOnes": for (let i = 0; i < op.n; i++) add(1); return null;
    case "addPow": add(burned[0] ** op.e); return null;
    case "addTri": add(tri(burned[0])); return null;
    case "addFactors": for (const f of primeFactors(burned[0])) add(f); return null;
    case "lucasSplit": { const p = lucasSplit(burned[0]); if (!p) return "루카스 수가 아님"; add(p[0]); add(p[1]); return null; }
    case "duplicate": add(burned[0]); add(burned[0]); return null;
    case "nextPrimeOf": add(nextPrime(burned[0])); return null;
    case "step": { const x = X(); if (!x || !ch.sign) return "수를 고르세요"; if (x.n + ch.sign < 1) return "1보다 작아질 수 없음"; x.n += ch.sign; return null; }
    case "nextTerm": { const x = X(); if (!x || !ch.fam) return "수를 고르세요"; const nx = nextTerm(ch.fam, x.n); if (!nx) return "해당 계열의 수가 아님"; x.n = nx; return null; }
    case "mirror": { const x = X(); if (!x || x.n < 10 || x.n > 99) return "두 자리 수가 아님"; const r = +String(x.n).split("").reverse().join(""); if (r < 1) return "뒤집을 수 없음"; x.n = r; return null; }
    case "pin": { const x = X(); if (!x) return "수를 고르세요"; if (x.pin) return "이미 고정된 수입니다"; x.pin = true; return null; }
    case "doubleX": { const x = X(); if (!x || (op.fam && !inFam(op.fam, x.n))) return "수를 고르세요"; x.n *= 2; return null; }
    case "rollStep": { const r = R(); if (!r || !ch.sign || r.p.v + ch.sign < 1) return "값을 고르세요"; r.p.v += ch.sign; return null; }
    case "rollDouble": {
      const r = R(); if (!r) return "값을 고르세요";
      r.p.v *= 2;
      const b = s.board.find((x) => x.id === r.p.ref); if (b) b.n *= 2;
      return null;
    }
    case "rollSquare": { const r = R(); if (!r || r.p.v < 2) return "값을 고르세요"; r.p.v = r.p.v ** 2; return null; }
    case "rollDivisor": { const r = R(); if (!r || !ch.pick || ch.pick < 2 || r.p.v % ch.pick || ch.pick === r.p.v) return "약수를 고르세요"; r.p.v = ch.pick; return null; }
    case "rollSplit": {
      const r = R(); if (!r || !ch.pick || ch.pick < 2 || ch.pick >= r.p.v || r.p.v % ch.pick) return "인수를 고르세요";
      const i = r.u.pending.indexOf(r.p);
      r.u.pending.splice(i, 1, { v: ch.pick }, { v: r.p.v / ch.pick });
      return null;
    }
    case "atk": {
      const e = s.enemies.find((x) => x.uid === ch.target); if (!e) return "적을 고르세요";
      if (op.once) { if (s.battleOnce.includes(src)) return "전투당 1회"; s.battleOnce.push(src); }
      if (op.f === "pm" && ch.sign === undefined) return "부호를 고르세요";
      const v = builtValue(op.f, burned, ch.sign ?? 0);
      if (v < 2) return "공격할 수는 2 이상이어야 합니다.";
      s.stats.built++;
      dealTo(c, s, e, v, src, ev, true, owner);
      return null;
    }
    case "atkSplit": {
      const e = s.enemies.find((x) => x.uid === ch.target); if (!e) return "적을 고르세요";
      const fs = primeFactors(burned[0]);
      if (fs.length < 2) return "합성수가 아님";
      const p = Math.min(...fs);
      s.stats.built++;
      dealTo(c, s, e, p, src, ev, true, owner);
      const e2 = s.enemies.find((x) => x.uid === ch.target);
      if (e2) dealTo(c, s, e2, burned[0] / p, src, ev, true, owner);
      return null;
    }
    case "gcdShield": s.shield.push(gcdAll(burned)); return null;
    case "taunt": { const u = s.field.find((x) => x.uid === ch.target); if (!u) return "아군을 고르세요"; s.tauntUid = u.uid; return null; }
    case "eraser": s.eraser++; return null;
    case "healMul": {
      const u = s.field.find((x) => x.uid === ch.target); if (!u) return "아군을 고르세요";
      u.def = Math.min(u.maxDef, u.def * burned[0]); ev.push({ t: "heal", target: u.uid, def: u.def }); return null;
    }
    case "selfMul": {
      if (!owner) return "유닛 기술";
      const m = op.by === "two" ? 2 : Math.round(Math.sqrt(burned[0]));
      owner.def = Math.min(owner.maxDef, owner.def * m); ev.push({ t: "heal", target: owner.uid, def: owner.def }); return null;
    }
    case "draw": drawCards(c, s, op.n, ev); return null;
    case "drawPerBurn": drawCards(c, s, Math.min(op.max, burned.length), ev); return null;
    case "gather": {
      const many = BUILD_FAMS.some((f) => s.board.filter((b) => inFam(f, b.n)).length >= 3);
      drawCards(c, s, many ? 2 : 1, ev); return null;
    }
    case "ap": s.ap = Math.min(c.rules.ap.max, s.ap + op.n); ev.push({ t: "ap", n: op.n }); return null;
  }
}

/** 어떤 선택이 필요한가 (UI·봇 공용) */
export function needs(k: Castable) {
  const n = { x: false, roll: false, enemy: false, ally: false, sign: false, fam: false, pick: false };
  for (const o of k.ops) {
    if (["step", "nextTerm", "mirror", "doubleX", "pin"].includes(o.op)) n.x = true;
    if (o.op.startsWith("roll")) n.roll = true;
    if (o.op === "atk" || o.op === "atkSplit") n.enemy = true;
    if (o.op === "atk" && o.f === "pm") n.sign = true;
    if (o.op === "taunt" || o.op === "healMul") n.ally = true;
    if (o.op === "step" || o.op === "rollStep") n.sign = true;
    if (o.op === "nextTerm") n.fam = true;
    if (o.op === "rollDivisor" || o.op === "rollSplit") n.pick = true;
  }
  return n;
}

function cast(c: V4Content, s: V4State, k: Castable, ch: Choice, src: string, owner?: V4Unit, check = true): V4Event[] | string {
  if (s.phase !== "player") return "전투 종료";
  if (k.oncePerTurn && s.once.includes(src)) return "턴당 1회";
  const pay = ch.pay ?? [];
  if (!check) {
    const burned = pay.map((i) => s.board[i].n);
    const ev: V4Event[] = [];
    burnIdx(s, pay, ev, src);
    for (const op of k.ops) { const err = applyOp(c, s, op, burned, ch, src, ev, owner); if (err) return err; }
    if (k.oncePerTurn) s.once.push(src);
    return ev;
  }
  if (k.cost) {
    const okSet = payOptions(s, k.cost, 5000).some((o) => o.length === pay.length && o.every((i) => pay.includes(i)));
    if (!okSet) return "재료가 맞지 않음";
  } else if (pay.length) return "비용 없음";
  if (ch.x !== undefined && pay.some((i) => s.board[i]?.id === ch.x)) return "이미 없앤 수는 고를 수 없음";
  const burned = pay.map((i) => s.board[i].n);
  // 미리 검사하기 위해 복사본에서 적용해 본다
  const ev: V4Event[] = [];
  const t = lightClone(s);
  burnIdx(t, pay, [], src);
  const tOwner = owner && t.field.find((u) => u.uid === owner.uid);
  for (const op of k.ops) {
    const err = applyOp(c, t, op, burned, ch, src, [], tOwner);
    if (err) return err;
  }
  burnIdx(s, pay, ev, src);
  for (const op of k.ops) applyOp(c, s, op, burned, ch, src, ev, owner);
  if (k.oncePerTurn) s.once.push(src);
  return ev;
}

/** check=false: 검사 없이 적용 (봇이 복사본에서 시험할 때). 실패하면 상태가 반쯤 바뀌므로 버릴 것 */
export function playSpell(c: V4Content, s: V4State, cardUid: number, ch: Choice, check = true): V4Event[] | string {
  const i = s.hand.findIndex((h) => h.uid === cardUid);
  if (i < 0) return "손패에 없음";
  const d = c.spells[s.hand[i].id];
  if (!d) return "주문 카드가 아님";
  const r = cast(c, s, d, ch, d.id, undefined, check);
  if (typeof r === "string") return r;
  const j = s.hand.findIndex((h) => h.uid === cardUid);
  const used = s.hand.splice(j, 1);
  if (!d.exhaust) s.discard.push(...used);
  return r;
}

/** 기본 행동 (rules.freeCast, 턴당 1회) */
export function useFree(c: V4Content, s: V4State, ch: Choice, check = true, which?: string): V4Event[] | string {
  if (which) {
    const k = c.rules.freeCasts?.find((x) => x.id === which);
    if (!k) return "유물이 없음";
    return cast(c, s, { ...k, oncePerTurn: true }, ch, "free:" + which, undefined, check);
  }
  const k = c.rules.freeCast;
  if (!k) return "사용할 수 있는 기본 행동이 없음";
  return cast(c, s, { ...k, oncePerTurn: true }, ch, "free", undefined, check);
}

/** 보조 기술 AP (유닛마다) */
export function skillApCost(c: V4Content, u: V4Unit): number {
  return c.units[u.id].skillAp ?? 1;
}
export function skillReady(c: V4Content, s: V4State, u: V4Unit): string | null {
  if (!c.units[u.id].skill) return "기술이 없음";
  if (s.skillUnits.includes(u.uid)) return "이 유닛은 이번 턴에 이미 기술을 사용함";
  if (s.ap < skillApCost(c, u)) return "AP 부족";
  return null;
}
export function useSkill(c: V4Content, s: V4State, unitUid: string, ch: Choice, check = true): V4Event[] | string {
  const u = s.field.find((x) => x.uid === unitUid);
  if (!u) return "유닛이 없음";
  const why = skillReady(c, s, u);
  if (why) return why;
  const cost = skillApCost(c, u);
  const r = cast(c, s, c.units[u.id].skill!, ch, "skill:" + u.id, u, check);
  if (typeof r === "string") return r;
  s.ap -= cost;
  s.skillsUsed++;
  s.skillUnits.push(u.uid);
  return r;
}
/** 일격: 유닛마다 턴당 1번 */
export function strikeReady(c: V4Content, s: V4State, u: V4Unit): string | null {
  if (s.skillUnits.includes("S:" + u.uid)) return "이 유닛은 이번 턴에 이미 일격을 사용함";
  if (s.ap < c.units[u.id].strikeAp) return "AP 부족";
  return null;
}
export function useStrike(c: V4Content, s: V4State, unitUid: string, ch: Choice, check = true): V4Event[] | string {
  const u = s.field.find((x) => x.uid === unitUid);
  if (!u) return "유닛이 없음";
  const why = strikeReady(c, s, u);
  if (why) return why;
  const d = c.units[u.id];
  const r = cast(c, s, d.strike, ch, "strike:" + u.id, u, check);
  if (typeof r === "string") return r;
  s.ap -= d.strikeAp;
  s.skillUnits.push("S:" + u.uid);
  u.attacked = true;
  return r;
}

export function redraw(c: V4Content, s: V4State): V4Event[] | string {
  if (s.ap < c.rules.ap.redraw) return "AP 부족";
  s.ap -= c.rules.ap.redraw;
  s.draw = shuffle(s.rng, [...s.draw, ...s.hand]);
  s.hand = [];
  const ev: V4Event[] = [];
  drawCards(c, s, c.rules.redrawCards, ev);
  return ev;
}

// ── 적 ──
/** 적 주사위가 아군을 맞힐(효과 있게 나눌) 확률 */
export function hitChance(c: V4Content, s: V4State, e: V4Enemy, u: V4Unit, dice = c.enemies[e.id].dice): number {
  const fs = faces(dice);
  return fs.filter((f) => f > 1 && u.def % f === 0 && !s.shield.some((g) => g % f === 0)).length / fs.length;
}
/** 적의 공격 대상 (도발 우선, 그다음 맞히기 쉬운 유닛, 같으면 방어 수 작은 쪽). 진영이 비면 null = 지휘관 */
export function enemyTarget(c: V4Content, s: V4State, e: V4Enemy, dice = c.enemies[e.id].dice): V4Unit | null {
  const taunters = s.field.filter((u) => u.uid === s.tauntUid || (c.units[u.id].passive === "taunt"));
  const pool = taunters.length ? taunters : s.field;
  let best: V4Unit | null = null;
  let bp = 0;
  for (const u of pool) {
    const p = hitChance(c, s, e, u, dice);
    if (p > bp + 1e-9 || (best && Math.abs(p - bp) < 1e-9 && u.def < best.def)) { best = u; bp = p; }
  }
  // 맞힐 유닛이 없어도 진영에 유닛이 있으면 그 유닛을 노린다 (빗나감). 진영이 비었을 때만 지휘관
  return best ?? pool[0] ?? null;
}

/** 이번 적 턴에 분노 주사위를 굴리는가 (내 턴 동안 바뀌는 상태로 판단 → 화면에 미리 보임) */
export function rageReady(c: V4Content, s: V4State, e: V4Enemy): boolean {
  const r = c.enemies[e.id].rage;
  if (!r || e.def <= 1) return false;
  const w = r.when;
  const ez = c.rules.rageEasy ? 1 : 0;
  switch (w.kind) {
    case "hit": return e.turnDef !== undefined && e.def < e.turnDef;
    case "miss": return !!e.missed;
    case "low": return e.def <= e.maxDef * w.frac * (ez ? 4 : 1);
    case "full": return s.board.length >= c.rules.boardSize - ez;
    case "every": return s.turn % Math.max(1, w.n - ez) === 0;
    case "alone": return (s.enemyStart ?? 1) > 1 && s.enemies.length === 1;
    case "divs": return s.board.filter((b) => b.n > 1 && e.def % b.n === 0).length >= w.n - ez;
  }
}
/** 분노 주사위: 적에 정해진 것이 있으면 그것, 없으면 풀에서 지금 진영의 유닛을 맞힐 수 있는 것 중 하나.
 *  고르는 순서는 턴·적으로 정해져서 내 턴 동안 미리 보여 줄 수 있다 (진영을 바꾸면 바뀔 수 있음) */
export function rageDice(c: V4Content, s: V4State, e: V4Enemy): string | null {
  const r = c.enemies[e.id].rage;
  if (!r) return null;
  if (r.dice) return r.dice;
  const pool = c.ragePool ?? [];
  if (!pool.length) return null;
  const taunters = s.field.filter((u) => u.uid === s.tauntUid || c.units[u.id].passive === "taunt");
  const targets = taunters.length ? taunters : s.field;
  const ok = pool.filter((d) => targets.some((u) => hitChance(c, s, e, u, d) > 0));
  const from = ok.length ? ok : pool;
  const h = (s.turn * 7919 + (+e.uid.slice(1) + 1) * 104729) >>> 0;
  return from[h % from.length];
}
export function rageText(r: EnemyRage): string {
  const w = r.when;
  const cond = w.kind === "hit" ? "이번 턴에 공격받으면" : w.kind === "miss" ? "지난 턴에 공격하지 못했다면"
    : w.kind === "low" ? `방어 수가 원래 값의 1/${Math.round(1 / w.frac)} 이하이면` : w.kind === "full" ? "산판이 가득 차면"
    : w.kind === "every" ? `${w.n}턴마다` : w.kind === "alone" ? "혼자 남으면" : `산판에 내 약수가 ${w.n}개 이상이면`;
  return `분노: ${cond} 한 번 더 공격`;
}

/** 적의 공격 한 번. 맞혔으면 true */
function enemyStrike(c: V4Content, s: V4State, e: V4Enemy, dice: string, ev: V4Event[], rage = false, onBoard = true): boolean {
  const fs = faces(dice);
  const t = enemyTarget(c, s, e, dice);
  const v = fs[nextInt(s.rng, fs.length)];
  (e.rolled ??= []).push(v);
  ev.push({ t: "eroll", src: e.uid, v, rage });
  if (onBoard) place(c, s, v, "enemy", ev, e.uid);
  if (!t && s.field.length && c.rules.commanderHit !== "noTarget") {
    ev.push({ t: "info", text: "공격할 아군이 없음" });
    return false;
  }
  if (!t) {
    s.commander.hp -= 1;
    s.stats.commanderHits++;
    ev.push({ t: "commander", dmg: 1 });
    checkEnd(s);
    return true;
  }
  if (v > 1 && t.def % v === 0) {
    if (s.shield.some((g) => g % v === 0)) { ev.push({ t: "blocked", target: t.uid, v }); return false; }
    const div = c.units[t.id].passive === "squareShield" && isSquare(v) ? Math.round(Math.sqrt(v)) : v;
    t.def /= div;
    ev.push({ t: "hit", src: e.uid, target: t.uid, v, def: t.def });
    if (t.def <= 1) unitFalls(c, s, t, ev);
    return true;
  }
  if (subtracts(c, e) && v > 1) {
    t.def = Math.max(1, t.def - v);
    ev.push({ t: "hit", src: e.uid, target: t.uid, v: -v, def: t.def });
    if (t.def <= 1) unitFalls(c, s, t, ev);
    return true;
  }
  ev.push({ t: "miss", src: e.uid, target: t.uid, v });
  return false;
}

/** 이 적은 못 나누면 빼는가 (적 기믹, 또는 규칙으로 전부) */
export const subtracts = (c: V4Content, e: V4Enemy) => c.rules.enemyMiss === "subtract" || !!c.enemies[e.id].subtract;

/** 적에게 맞아 유닛이 쓰러짐 */
function unitFalls(c: V4Content, s: V4State, t: V4Unit, ev: V4Event[]) {
  s.field = s.field.filter((x) => x !== t);
  if (c.rules.fallen === "gone") (s.fallen ??= []).push({ uid: t.card.uid, id: t.card.id });
  else s.discard.push({ uid: t.card.uid, id: t.card.id });
  ev.push({ t: "kill", target: t.uid });
  s.stats.unitsLost = (s.stats.unitsLost ?? 0) + 1;
  if (c.rules.pierce) {
    s.commander.hp -= 1;
    s.stats.commanderHits++;
    ev.push({ t: "commander", dmg: 1 });
    checkEnd(s);
  }
}

function enemyGimmick(c: V4Content, s: V4State, e: V4Enemy, ev: V4Event[]) {
  const g = c.enemies[e.id].gimmick;
  if (!g) return;
  const useEraser = () => { if (s.eraser > 0) { s.eraser--; ev.push({ t: "info", text: "지우개로 막음" }); return true; } return false; };
  switch (g.kind) {
    case "growEvery":
      if (s.turn % g.every === 0) { const was = e.def; e.def = Math.min(e.maxDef, e.def * g.mul); if (e.def !== was) ev.push({ t: "grow", target: e.uid, mul: g.mul, def: e.def }); }
      return;
    case "burnPrimesHeal": {
      const ps = s.board.map((b, i) => (isPrime(b.n) && !b.pin ? i : -1)).filter((i) => i >= 0);
      if (ps.length < 2 || e.def >= e.maxDef || useEraser()) return;
      const pick = ps.sort((a, b) => s.board[b].n - s.board[a].n).slice(0, 2);
      const prod = pick.reduce((a, i) => a * s.board[i].n, 1);
      burnIdx(s, pick, ev, e.uid);
      e.def = Math.min(e.maxDef, e.def * prod);
      return;
    }
    case "burn": {
      let idx = -1;
      if (g.what === "one") idx = s.board.findIndex((b) => b.n === 1 && !b.pin);
      if (g.what === "square") idx = s.board.findIndex((b) => isSquare(b.n) && b.n > 1 && !b.pin);
      if (g.what === "max") idx = s.board.reduce((bi, b, i) => (!b.pin && (bi < 0 || b.n > s.board[bi].n) ? i : bi), -1);
      if (idx < 0 || useEraser()) return;
      burnIdx(s, [idx], ev, e.uid);
      return;
    }
    case "coin":
      if (nextFloat(s.rng) < 0.5) {
        const was = e.def;
        e.def = Math.min(e.maxDef, e.def * g.mul);
        ev.push({ t: "coin", src: e.uid, heads: true, mul: g.mul, def: e.def, same: e.def === was });
      } else {
        s.apBonus = (s.apBonus ?? 0) + 1;
        ev.push({ t: "coin", src: e.uid, heads: false, mul: g.mul, def: e.def, same: false });
      }
      return;
    case "mirror": {
      const rev = (n: number) => +String(n).split("").reverse().join("");
      const ix = s.board.map((b, i) => (!b.pin && b.n >= 10 && b.n <= 99 && rev(b.n) !== b.n ? i : -1)).filter((i) => i >= 0);
      for (let k = 0; k < g.n && ix.length; k++) {
        const i = ix.splice(nextInt(s.rng, ix.length), 1)[0];
        if (useEraser()) return;
        const b = s.board[i], to = rev(b.n);
        ev.push({ t: "mirror", id: b.id, from: b.n, to, by: e.uid });
        b.n = to;
      }
      return;
    }
    case "summon": {
      if (s.turn % g.every !== 0 || s.enemies.length >= 3 || !c.enemies[g.id]) return;
      const uid = "e" + (s.spawned = (s.spawned ?? s.enemies.length) + 1);
      const def = c.enemies[g.id].def;
      s.enemies.push({ uid, id: g.id, def, maxDef: def, turnDef: def });
      s.enemyStart = (s.enemyStart ?? 0) + 1;
      ev.push({ t: "summon", src: e.uid, uid, id: g.id });
      return;
    }
    case "boss": {
      if (s.turn % g.every === 0 && !(g.maxExp && expOf(e.def, g.shell) >= g.maxExp)) { e.def *= g.shell; ev.push({ t: "grow", target: e.uid, mul: g.shell, def: e.def }); }
      const fam = g.order[(s.turn - 1) % g.order.length];
      const idx = s.board.map((b, i) => (inFam(fam, b.n) && !b.pin ? i : -1)).filter((i) => i >= 0).slice(-2);
      if (idx.length && !useEraser()) burnIdx(s, idx, ev, e.uid);
      return;
    }
  }
}

/** n 속에 p가 몇 번 곱해져 있는가 */
export function expOf(n: number, p: number): number { let k = 0; while (n % p === 0 && n > 1) { n /= p; k++; } return k; }

export function bossFam(c: V4Content, s: V4State, e: V4Enemy) {
  const g = c.enemies[e.id].gimmick;
  return g?.kind === "boss" ? g.order[(s.turn - 1) % g.order.length] : null;
}

export function endTurn(c: V4Content, s: V4State): V4Event[] {
  const ev: V4Event[] = [];
  if (s.phase !== "player") return ev;
  // 턴 끝 패시브
  for (const u of s.field) {
    const p = c.units[u.id].passive;
    if (p === "doubler") {
      for (let i = 0; i < s.board.length; i++) {
        if (s.board[i].pin) continue;
        const j = s.board.findIndex((b, k) => k > i && !b.pin && b.n === s.board[i].n && isPow2(b.n) && b.n >= 2);
        if (j > 0) { const n = s.board[i].n * 2; ev.push({ t: "info", text: `✨ ${c.units[u.id].name}: ${s.board[i].n} + ${s.board[i].n} → ${n}` }); burnIdx(s, [i, j], ev, u.uid); place(c, s, n, "ally", ev, u.uid); break; }
      }
    }
    if (p === "pascal") {
      const ts = [...new Set(s.board.filter((b) => isTriangular(b.n)).map((b) => b.n))].sort((a, b) => a - b);
      for (let i = ts.length - 1; i > 0; i--) {
        const k = Math.round((Math.sqrt(8 * ts[i] + 1) - 1) / 2);
        if (ts[i - 1] === tri(k - 1)) { ev.push({ t: "info", text: `✨ ${c.units[u.id].name}: ${ts[i - 1]} + ${ts[i]} → ${ts[i] + ts[i - 1]}` }); place(c, s, ts[i] + ts[i - 1], "ally", ev, u.uid); break; }
      }
    }
    if (p === "rabbit") {
      const fs = new Set(s.board.map((b) => b.n).filter((n) => isFibonacci(n)));
      for (let i = FIB.length - 2; i > 0; i--)
        if (fs.has(FIB[i]) && fs.has(FIB[i - 1]) && !fs.has(FIB[i + 1])) { ev.push({ t: "info", text: `✨ ${c.units[u.id].name}: ${FIB[i - 1]} + ${FIB[i]} → ${FIB[i + 1]}` }); place(c, s, FIB[i + 1], "ally", ev, u.uid); break; }
    }
  }
  if (has(c, "evenscale"))
    for (let guard = 0; guard < 8; guard++) {
      const i = s.board.findIndex((b) => !b.pin && b.n >= 2 && isPow2(b.n) && s.board.some((x) => x !== b && !x.pin && x.n === b.n));
      if (i < 0) break;
      const j = s.board.findIndex((x, k) => k !== i && !x.pin && x.n === s.board[i].n);
      const n = s.board[i].n * 2;
      ev.push({ t: "info", text: `짝수 저울: ${n / 2} + ${n / 2} → ${n}` });
      burnIdx(s, [i, j], ev, "relic");
      place(c, s, n, "ally", ev);
    }
  if (has(c, "sieve")) {
    const ix = s.board.map((b, i) => (b.n === 1 && !b.pin ? i : -1)).filter((i) => i >= 0);
    if (ix.length) { burnIdx(s, ix, ev, "relic"); s.relicGold = (s.relicGold ?? 0) + ix.length; ev.push({ t: "info", text: `체: 1 ${ix.length}개 → ${ix.length}냥` }); }
  }
  s.discard.push(...s.hand);
  s.hand = [];
  for (const u of s.field) u.pending = [];
  // 적 턴 (분노 여부는 적 턴이 시작될 때 정한다)
  // 분노 주사위도 이때(내 턴 끝 진영 기준) 정한다 → 화면 미리보기와 같음
  const rage = new Map(s.enemies.filter((e) => rageReady(c, s, e)).map((e) => [e.uid, rageDice(c, s, e)]));
  if (c.rules.regen)
    for (const e of s.enemies)
      if (e.turnDef !== undefined && e.def >= e.turnDef && e.def < e.maxDef) {
        const p = primeFactors(e.def)[0] ?? 2;
        e.def = Math.min(e.maxDef, e.def * p);
        ev.push({ t: "heal", target: e.uid, def: e.def });
      }
  for (const e of [...s.enemies]) {
    if (s.phase !== "player") break;
    enemyGimmick(c, s, e, ev);
    const d = c.enemies[e.id];
    e.rolled = [];
    // 예고 공격: 진영을 무시하고 지휘관을 친다. 이번 턴에 방어 수를 깎였으면 저지
    if (e.omen !== undefined) {
      if (e.omen <= 1) {
        const blocked = omenBlocked(e);
        const dmg = c.rules.omen!.dmg;
        ev.push({ t: "omen", src: e.uid, blocked, dmg });
        s.stats.omens = (s.stats.omens ?? 0) + 1;
        if (blocked) s.stats.omensBlocked = (s.stats.omensBlocked ?? 0) + 1;
        else {
          s.commander.hp -= dmg;
          s.stats.commanderHits++;
          ev.push({ t: "commander", dmg });
          checkEnd(s);
          if (s.phase !== "player") break;
        }
        e.omen = omenEvery(c, e.id)!;
      } else e.omen--;
    }
    let anyHit = false;
    for (let k = 0; k < enemyRollCount(c, e.id) + (s.turn === 1 ? c.rules.firstEnemyExtra ?? 0 : 0) && s.phase === "player"; k++) anyHit = enemyStrike(c, s, e, d.dice, ev, false, k === 0 || !c.rules.extraRollsOffBoard) || anyHit;
    e.missed = !anyHit;
    const rd = s.phase === "player" ? rage.get(e.uid) : null;
    if (rd) {
      ev.push({ t: "rage", src: e.uid });
      s.stats.rages = (s.stats.rages ?? 0) + 1;
      enemyStrike(c, s, e, rd, ev, true);
    }
  }
  if (s.phase === "player" && c.rules.leak) {
    const ix = s.board.map((b, i) => (b.pin ? -1 : i)).filter((i) => i >= 0);
    if (ix.length) burnIdx(s, [ix[nextInt(s.rng, ix.length)]], ev, "leak");
  }
  if (s.phase === "player") startTurn(c, s, ev);
  return ev;
}

export { divisors };
