/**
 * v4 원정: 3층, 층마다 [일반, 일반, 일반, 정예(1층은 일반), 일반, 층 끝]. 층 끝은 1·2층 강한 무리, 3층 보스.
 * 상점·휴식·개조는 아직 없음. 보상은 매 전투 뒤 3장 중 1장(또는 건너뛰기).
 */
import { createBattle, faces } from "../../src/core/v4/battle";
import { createRng, nextFloat, nextInt, type Rng } from "../../src/core/rng";
import type { V4Content, V4Event, V4State } from "../../src/core/v4/types";
import { ACT_PLAN, ACTS, FLOOR_PLAN, pickEncounter, poolIds, unitCostSum, upgradable, upgradeAt, zoneOptions } from "../../src/core/v4/run";
export { FLOOR_PLAN, unitCostSum };
import { botTurn, ctxOf, type BotMetrics } from "./bot";
import { relicOptions, withRelics } from "../../src/data/v4/relics";

export const MAX_TURNS = 30;

export interface BattleLog {
  floor: number; kind: string; enemies: string[]; zone?: string; won: boolean; turns: number;
  /** 유닛별 [적 굴림이 향한 횟수, 쓰러졌나] */
  units: { id: string; aimed: number; died: boolean }[];
  /** 보스·정예: 큰 소인수가 드러난 턴 → 쓰러뜨린 턴 */
  coreTurn?: number; killTurn?: number;
  built: number; builtHits: number; rollHits: number; rolls: number;
  /** 유닛 종류별 [굴림 수, 굴림으로 깎은 log₂ 합] */
  dice: Record<string, [number, number]>;
  lostBy?: "commander" | "timeout";
  cmdHits: number; rages?: number; lost?: number; omens?: number; omensBlocked?: number;
  /** 내 턴 수, 그중 적을 하나도 못 깎은 턴 */
  pTurns: number; dry: number;
}
export interface RunLog { won: boolean; battlesWon: number; floor: number; deck: string[]; battles: BattleLog[]; hp: number }

export type Picker = (c: V4Content, deck: string[], opts: string[], floor: number, rng: Rng, command: number) => string | null;

const SMOOTH = 13;
const bigFactor = (n: number) => { let m = n; for (let p = 2; p <= SMOOTH; p++) while (m % p === 0) m /= p; return m; };

export function simBattle(c: V4Content, deck: string[], enemies: string[], seed: number, hp: number, m?: BotMetrics): { s: V4State; log: Omit<BattleLog, "floor" | "kind"> } {
  const { s, ev: startEv } = createBattle(c, { deck, enemies, seed, commanderHp: hp });
  const dice: Record<string, [number, number]> = {};
  const ctx = ctxOf(c, deck);
  const aimed = new Map<string, { id: string; aimed: number; died: boolean }>();
  let coreTurn: number | undefined, killTurn: number | undefined;
  let pTurns = 0, dry = 0;
  const hasCore = enemies.some((id) => bigFactor(c.enemies[id].def) > 1);
  while (s.phase === "player" && s.turn <= MAX_TURNS) {
    const turn = s.turn;
    for (const u of s.field) if (!aimed.has(u.uid)) aimed.set(u.uid, { id: u.id, aimed: 0, died: false });
    const fieldIds = new Map<string, string>();
    const track = (ev: { t: string }[]) => {
      for (const u of s.field) fieldIds.set(u.uid, u.id);
      for (const e of ev as V4Event[]) {
        if (e.t === "roll") { fieldIds.set(e.uid, s.field.find((u) => u.uid === e.uid)?.id ?? fieldIds.get(e.uid) ?? "?"); const id = fieldIds.get(e.uid)!; (dice[id] ??= [0, 0])[0]++; }
        if (e.t === "hit" && !e.built && e.src.startsWith("u")) { const id = fieldIds.get(e.src) ?? s.field.find((u) => u.uid === e.src)?.id; if (id) (dice[id] ??= [0, 0])[1] += Math.log2(e.v); }
      }
    };
    if (turn === 1) track(startEv);
    let hits = 0;
    const ev = botTurn(c, s, ctx, m, (e) => { track(e); for (const x of e) if (x.t === "hit" && !x.src.startsWith("e")) hits++; });
    track(ev);
    for (const x of ev) if (x.t === "hit" && !x.src.startsWith("e")) hits++;
    pTurns++;
    if (!hits) dry++;
    for (const u of s.field) if (!aimed.has(u.uid)) aimed.set(u.uid, { id: u.id, aimed: 0, died: false });
    for (const e of ev) {
      if ((e.t === "hit" || e.t === "miss" || e.t === "blocked") && e.target.startsWith("u") && aimed.has(e.target)) aimed.get(e.target)!.aimed++;
      if (e.t === "kill" && e.target.startsWith("u") && aimed.has(e.target)) aimed.get(e.target)!.died = true;
    }
    if (hasCore && coreTurn === undefined) {
      if (s.enemies.some((e) => bigFactor(e.def) > 1 && e.def === bigFactor(e.def))) coreTurn = turn;
    }
    if (hasCore && killTurn === undefined && (s.phase as string) === "won") killTurn = turn;
  }
  const lostBy = s.phase === "won" ? undefined : s.phase === "lost" ? ("commander" as const) : ("timeout" as const);
  if (s.phase === "player") s.phase = "lost";
  return {
    s,
    log: {
      enemies, won: s.phase === "won", turns: s.turn, units: [...aimed.values()], coreTurn, killTurn,
      built: s.stats.built, builtHits: s.stats.builtHits, rollHits: s.stats.rollHits, rolls: s.stats.rolls, dice, lostBy, cmdHits: s.stats.commanderHits, rages: s.stats.rages ?? 0, lost: s.stats.unitsLost ?? 0, omens: s.stats.omens ?? 0, omensBlocked: s.stats.omensBlocked ?? 0, pTurns, dry,
    },
  };
}


export interface RunOpts { hp: number; extra?: string[]; picker: Picker; metrics?: BotMetrics; floorHeal?: number;
  /** 고유 강화 기회: zone = 구역을 마칠 때마다(정예 구역은 2번), elite = 정예 구역·보스 뒤에만, none */
  upgrade?: "zone" | "elite" | "none";
  /** 빠른 원정: 1·2·3막 구역 하나씩 + 최종 우두머리. 구역 끝 강화 수, 시작 추가 강화, 구역 끝 지휘력 */
  short?: { ups: number; startUps: number; command: number; picks?: number };
  /** 처음부터 가진 유물, earn = 정예·1·2막 우두머리를 이기면 무작위 유물 */
  relics?: string[]; earnRelics?: boolean }

/** 봇 강화 순서: 단계가 가장 낮은 유닛, 같으면 이 순서 (합으로 공격하는 주판알이 먼저) */
const UP_ORDER = ["abacus", "sangaji", "wall", "splitter"];
export function botUpgrade(c: V4Content, deck: string[]) {
  const ix = upgradable(c, deck);
  if (!ix.length) return;
  const pri = (i: number) => { const k = UP_ORDER.indexOf(c.units[deck[i]].base ?? deck[i]); return k < 0 ? 9 : k; };
  ix.sort((a, b) => (c.units[deck[a]].lv ?? 0) - (c.units[deck[b]].lv ?? 0) || pri(a) - pri(b) || a - b);
  upgradeAt(c, deck, ix[0]);
}

export function simRun(c: V4Content, seed: number, o: RunOpts): RunLog {
  if (c.zones?.length) return simZoneRun(c, seed, o);
  const rng = createRng(seed * 7919 + 13);
  const deck = [...c.starter, ...(o.extra ?? [])];
  let hp = o.hp;
  let command = c.rules.commandStart;
  const battles: BattleLog[] = [];
  let won = 0;
  const pool = poolIds(c);
  for (let floor = 1; floor <= 3; floor++) {
    for (const kind of FLOOR_PLAN) {
      const enc = pickEncounter(c, rng, floor, kind);
      const r = simBattle(c, deck, enc.enemies, nextInt(rng, 1e9), hp, o.metrics);
      battles.push({ floor, kind, ...r.log });
      if (!r.log.won) return { won: false, battlesWon: won, floor, deck, battles, hp: 0 };
      won++;
      hp = r.s.commander.hp;
      if (kind === "elite") command += 1;
      if (kind === "boss") command += 3;
      if (floor === 3 && kind === "boss") return { won: true, battlesWon: won, floor, deck, battles, hp };
      const opts: string[] = [];
      while (opts.length < 3) { const id = pool[nextInt(rng, pool.length)]; if (!opts.includes(id)) opts.push(id); }
      const pick = o.picker(c, deck, opts, floor, rng, command);
      if (pick) deck.push(pick);
    }
    hp = Math.min(o.hp, hp + Math.ceil((o.hp - hp) * (o.floorHeal ?? 0.5)));
  }
  return { won: false, battlesWon: won, floor: 3, deck, battles, hp };
}

/** 막·구역 구조 원정. 봇은 구역을 무작위로 간다 (선택권 안 씀) */
function simZoneRun(c0: V4Content, seed: number, o: RunOpts): RunLog {
  const rng = createRng(seed * 7919 + 13);
  const deck = [...c0.starter, ...(o.extra ?? [])];
  const rel = [...(o.relics ?? [])];
  let c = withRelics(c0, rel);
  let maxHp = o.hp - (rel.includes("goldabacus") ? 2 : 0);
  let hp = maxHp;
  const gain = (id: string | undefined) => {
    if (!id) return;
    rel.push(id); c = withRelics(c0, rel);
    if (id === "goldabacus") { maxHp -= 2; hp = Math.max(1, hp - 2); }
  };
  let command = c.rules.commandStart;
  const battles: BattleLog[] = [];
  let won = 0;
  const used: string[] = [];
  const pool = poolIds(c);
  const sh = o.short;
  if (sh) for (let k = 0; k < sh.startUps; k++) botUpgrade(c, deck);
  const plan: [number, (typeof ACT_PLAN)[number]][][] = sh
    ? [[[1, "zone"]], [[2, "zone"]], [[3, "zone"], [3, "boss"]]]
    : Array.from({ length: ACTS }, (_, a) => ACT_PLAN.map((x) => [a + 1, x] as [number, (typeof ACT_PLAN)[number]]));
  for (const actPlan of plan) {
    for (const [act, slot] of actPlan) {
      let encs: string[][];
      let zone = "boss" + act;
      if (slot === "boss") encs = [pickEncounter(c, rng, act, "boss").enemies];
      else {
        const opts = zoneOptions(c, rng, act, used);
        const z = opts[nextInt(rng, opts.length)];
        used.push(z.id);
        zone = z.id;
        encs = z.encounters;
      }
      for (const enemies of encs) {
        const r = simBattle(c, deck, enemies, nextInt(rng, 1e9), hp, o.metrics);
        const kind = slot === "boss" ? "boss" : c.zones!.find((x) => x.id === zone)!.kind === "elite" ? "elite" : "normal";
        battles.push({ floor: act, kind, zone, ...r.log });
        if (!r.log.won) return { won: false, battlesWon: won, floor: act, deck, battles, hp: 0 };
        won++;
        hp = r.s.commander.hp;
        if (kind === "elite") command += 1;
        if (slot === "boss") command += 3;
        if (act === ACTS && slot === "boss") return { won: true, battlesWon: won, floor: act, deck, battles, hp };
        if (slot === "boss" && rel.includes("herb")) { maxHp++; hp++; }
        if (o.earnRelics && (kind === "elite" || slot === "boss")) gain(relicOptions(() => nextFloat(rng), rel, slot === "boss" ? ["boss"] : ["common", "rare"], 1)[0]);
        const opts: string[] = [];
        while (opts.length < 3) { const id = pool[nextInt(rng, pool.length)]; if (!opts.includes(id)) opts.push(id); }
        for (let q = 0; q < (sh?.picks ?? 1); q++) {
          const pick = o.picker(c, deck, opts.filter((x, i) => opts.indexOf(x) === i), act, rng, command);
          if (pick) { deck.push(pick); opts.splice(opts.indexOf(pick), 1); }
        }
      }
      const up = o.upgrade ?? "none";
      const isElite = slot !== "boss" && c.zones!.find((x) => x.id === zone)!.kind === "elite";
      const n = up === "zone" ? (slot === "boss" ? 1 : isElite ? 2 : 1) : up === "elite" ? (slot === "boss" || isElite ? 1 : 0) : 0;
      for (let k = 0; k < (sh && slot !== "boss" ? sh.ups + (isElite ? 1 : 0) : n); k++) botUpgrade(c, deck);
      if (sh && slot !== "boss") command += sh.command;
    }
    hp = Math.min(maxHp, hp + Math.ceil((maxHp - hp) * (o.floorHeal ?? 0.5)));
  }
  return { won: false, battlesWon: won, floor: ACTS, deck, battles, hp };
}

/** 기본 보상 선택: 유닛은 지휘력 안에서 주사위 강도+짓기 기술, 주문은 같은 계열 재료가 덱에 있으면 */
export const heuristicPicker: Picker = (c, deck, opts, floor, _rng, command) => {
  const foes = [...c.encounters.filter((e) => e.floor >= floor).flatMap((e) => e.enemies), ...(c.zones ?? []).filter((z) => z.act >= floor).flatMap((z) => z.encounters.flat())].map((id) => c.enemies[id].def);
  const famCount = (fam: string) => deck.filter((id) => c.units[id]?.fam.includes(fam)).length;
  let best: string | null = null;
  let bs = 0.4;
  for (const id of opts) {
    let sc = 0;
    const u = c.units[id];
    if (u) {
      if (unitCostSum(c, deck) + u.cost > command) continue;
      const fs = faces(u.dice);
      let e = 0;
      for (const d of foes) for (const f of fs) if (f > 1 && d % f === 0) e += Math.log2(f);
      sc = e / fs.length / foes.length + 0.4 / u.strikeAp + 0.15 * famCount(u.fam.slice(0, 2)) - 0.1 * u.cost;
      const nu = deck.filter((x) => c.units[x]).length;
      if (nu >= 7) sc -= 0.5;
    } else {
      const sp = c.spells[id];
      if (!sp) continue;
      sc = 0.6 + (sp.ops.some((o) => o.op === "atk") ? 0.4 : 0) - 0.015 * deck.length;
    }
    if (sc > bs) { bs = sc; best = id; }
  }
  return best;
};
