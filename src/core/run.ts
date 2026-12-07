/**
 * 원정(런) 진행: 지도, 전투 연결, 보상, 상점, 휴식, 개조. DOM 의존 없음, 상태는 JSON 직렬화 가능.
 * UI와 시뮬레이터가 같은 함수를 쓴다.
 */
import { createBattle } from "./battle";
import { adjustMod, stepFace } from "./dice";
import { createRng, nextFloat, nextInt, pick, Rng, shuffle } from "./rng";
import type { BattleState, CardInstance, EnemyScale, Encounters, GameContent, NodeType, Rarity, UnitCardDef } from "./types";

export const RUN_VERSION = 4;

export interface MapNode {
  type: NodeType;
  enemies: string[] | null;
}

export interface RunMap {
  /** rows[r][c]. 마지막 행은 보스 하나 (가운데 칸) */
  rows: (MapNode | null)[][];
  /** edges[r][c] = 다음 행에서 갈 수 있는 칸 번호들 (보스 직전 행은 생략: 모두 보스로) */
  edges: number[][][];
}

export type Screen = "map" | "battle" | "reward" | "shop" | "rest" | "won" | "lost";

export interface ShopItem {
  id: string;
  price: number;
  sold: boolean;
}

export interface RunState {
  version: number;
  rng: Rng;
  hp: number;
  maxHp: number;
  /** 난이도 id (RunConfig.difficulties) */
  difficulty: string;
  gold: number;
  deck: CardInstance[];
  nextUid: number;
  map: RunMap;
  pos: { r: number; c: number } | null;
  path: [number, number][];
  screen: Screen;
  battle: BattleState | null;
  reward: { gold: number; cards: string[]; elite: boolean; boss?: boolean; command?: number } | null;
  shop: { items: ShopItem[]; removed: boolean; modded: boolean; upgraded?: boolean } | null;
  stats: { battles: number; turns: number };
  /** 현재 층 (1부터). 본편 층 수를 넘으면 무한 모드 */
  floor: number;
  /** 지휘력: 덱 유닛 코스트 합 상한 */
  command: number;
  endless: boolean;
}

export type ModOp = "down" | "plus" | "minus";

export type RunResult = { ok: true } | { ok: false; reason: string };
const fail = (reason: string): RunResult => ({ ok: false, reason });
const OK: RunResult = { ok: true };

/* ---------------- 생성 ---------------- */

export function difficultyOf(c: GameContent, id?: string) {
  return c.run.difficulties.find((d) => d.id === id) ?? c.run.difficulties[0];
}

export function newRun(c: GameContent, seed: number, difficulty?: string): RunState {
  const rng = createRng(seed);
  const diff = difficultyOf(c, difficulty);
  const run: RunState = {
    version: RUN_VERSION,
    rng,
    hp: diff.hp,
    maxHp: diff.hp,
    difficulty: diff.id,
    gold: c.run.startGold,
    deck: [],
    nextUid: 1,
    map: genMap(c, rng, 1),
    pos: null,
    path: [],
    screen: "map",
    battle: null,
    reward: null,
    shop: null,
    stats: { battles: 0, turns: 0 },
    floor: 1,
    command: c.run.commandStart,
    endless: false,
  };
  for (const id of c.run.starterDeck) addCard(run, id);
  return run;
}

export function addCard(run: RunState, id: string) {
  run.deck.push({ uid: run.nextUid++, id });
}

function rollNodeType(c: GameContent, rng: Rng, r: number): NodeType {
  const o = c.run.nodeOdds;
  const eliteOk = r >= c.run.eliteFromRow;
  const total = o.battle + (eliteOk ? o.elite : 0) + o.shop + o.rest;
  let x = nextFloat(rng) * total;
  if ((x -= o.battle) < 0) return "battle";
  if (eliteOk && (x -= o.elite) < 0) return "elite";
  if ((x -= o.shop) < 0) return "shop";
  return "rest";
}

/** 층의 전투 구성 (무한 모드는 마지막 층) */
export function floorEncounters(c: GameContent, floor: number): Encounters {
  return c.floors[Math.min(floor, c.floors.length) - 1];
}

/** 무한 모드 적 강화 */
export function floorScale(c: GameContent, floor: number): EnemyScale | undefined {
  const extra = floor - c.floors.length;
  if (extra <= 0) return undefined;
  return { hpMult: 1 + c.run.endless.hpPerFloor * extra, dmgAdd: Math.floor(extra / c.run.endless.dmgEvery) };
}

export function genMap(c: GameContent, rng: Rng, floor: number): RunMap {
  const R = c.run.mapRows, C = c.run.mapCols;
  const enc = floorEncounters(c, floor);
  const rows: (MapNode | null)[][] = [];
  for (let r = 0; r < R; r++) {
    const row: MapNode[] = [];
    for (let col = 0; col < C; col++) {
      const t: NodeType = r === 0 ? "battle" : r === R - 1 ? "rest" : rollNodeType(c, rng, r);
      const enemies =
        t === "battle" ? [...pick(rng, r <= c.run.earlyRows ? enc.early : enc.late)] : t === "elite" ? [...pick(rng, enc.elite)] : null;
      row.push({ type: t, enemies });
    }
    rows.push(row);
  }
  // 상점이 하나도 없으면 가운데에 하나
  if (!rows.slice(1, R - 1).some((row) => row.some((n) => n?.type === "shop"))) rows[Math.floor(R / 2)][Math.floor(C / 2)] = { type: "shop", enemies: null };
  const bossRow: (MapNode | null)[] = Array(C).fill(null);
  bossRow[Math.floor(C / 2)] = { type: "boss", enemies: [...pick(rng, enc.boss)] };
  rows.push(bossRow);

  const edges: number[][][] = [];
  for (let r = 0; r < R - 1; r++) {
    const E: number[][] = [];
    for (let col = 0; col < C; col++) {
      const opts = shuffle(rng, [col - 1, col, col + 1].filter((x) => x >= 0 && x < C));
      E.push(opts.slice(0, nextFloat(rng) < 0.4 ? 2 : 1));
    }
    // 교차 제거
    for (let col = 0; col < C - 1; col++) {
      if (E[col].includes(col + 1) && E[col + 1].includes(col)) {
        E[col + 1] = E[col + 1].filter((x) => x !== col);
        if (!E[col + 1].length) E[col + 1].push(col + 1);
      }
    }
    // 들어오는 길이 없는 칸은 바로 아래에서 잇는다
    for (let nc = 0; nc < C; nc++) if (!E.some((a) => a.includes(nc))) E[nc].push(nc);
    for (const a of E) a.sort((x, y) => x - y);
    edges.push(E);
  }
  return { rows, edges };
}

/* ---------------- 지도 ---------------- */

export function currentNode(run: RunState): MapNode | null {
  return run.pos ? run.map.rows[run.pos.r][run.pos.c] : null;
}

export function reachable(run: RunState, r: number, c: number): boolean {
  if (run.screen !== "map") return false;
  const node = run.map.rows[r]?.[c];
  if (!node) return false;
  if (!run.pos) return r === 0;
  if (r !== run.pos.r + 1) return false;
  if (r === run.map.rows.length - 1) return true; // 보스
  return run.map.edges[run.pos.r][run.pos.c].includes(c);
}

export function reachableNodes(run: RunState): { r: number; c: number }[] {
  const out: { r: number; c: number }[] = [];
  for (let r = 0; r < run.map.rows.length; r++) for (let c = 0; c < run.map.rows[r].length; c++) if (reachable(run, r, c)) out.push({ r, c });
  return out;
}

const randInt = (rng: Rng, [lo, hi]: [number, number]) => lo + nextInt(rng, hi - lo + 1);

export function enterNode(c: GameContent, run: RunState, r: number, col: number): RunResult {
  if (!reachable(run, r, col)) return fail("갈 수 없는 칸입니다");
  run.pos = { r, c: col };
  run.path.push([r, col]);
  const node = currentNode(run)!;
  switch (node.type) {
    case "battle":
    case "elite":
    case "boss":
      startNodeBattle(c, run);
      break;
    case "shop":
      run.shop = genShop(c, run.rng);
      run.screen = "shop";
      break;
    case "rest":
      run.screen = "rest";
      break;
  }
  return OK;
}

/** 현재 칸의 전투를 (다시) 시작한다 */
export function startNodeBattle(c: GameContent, run: RunState) {
  const node = currentNode(run)!;
  const { state } = createBattle(c, {
    deck: run.deck,
    enemies: node.enemies!,
    commander: { hp: run.hp, maxHp: run.maxHp },
    seed: nextInt(run.rng, 2 ** 31),
    scale: floorScale(c, run.floor),
  });
  run.battle = state;
  run.screen = "battle";
}

/** 전투가 끝난 뒤 호출: 지휘관 HP 반영, 보상 또는 종료 화면 */
export function finishBattle(c: GameContent, run: RunState): RunResult {
  const b = run.battle;
  if (!b || b.phase === "player") return fail("전투가 끝나지 않았습니다");
  run.hp = Math.max(0, b.commander.hp);
  run.stats.battles++;
  run.stats.turns += b.turn;
  run.battle = null;
  if (b.phase === "lost" || run.hp <= 0) {
    run.screen = "lost";
    return OK;
  }
  const node = currentNode(run)!;
  const elite = node.type === "elite";
  const boss = node.type === "boss";
  const gold = randInt(run.rng, elite || boss ? c.run.eliteGold : c.run.battleGold);
  const command = boss ? c.run.commandGain.boss : elite ? c.run.commandGain.elite : 0;
  run.gold += gold;
  run.command += command;
  run.reward = { gold, cards: rollCards(c, run.rng, c.run.rewardChoices, boss ? "boss" : elite ? "elite" : "normal"), elite, boss, command };
  run.screen = "reward";
  return OK;
}

/** 보스를 깬 뒤: 다음 층으로, 또는 본편 클리어 */
function afterBoss(c: GameContent, run: RunState) {
  if (run.floor >= c.floors.length && !run.endless) {
    run.screen = "won";
    return;
  }
  nextFloor(c, run);
}

function nextFloor(c: GameContent, run: RunState) {
  run.floor++;
  run.map = genMap(c, run.rng, run.floor);
  run.pos = null;
  run.path = [];
  run.hp = Math.min(run.maxHp, run.hp + Math.ceil(run.maxHp * c.run.floorHealFrac));
  run.screen = "map";
}

/** 본편 클리어 화면에서 무한 모드로 계속 */
export function continueEndless(c: GameContent, run: RunState): RunResult {
  if (run.screen !== "won") return fail("클리어 후에만 계속할 수 있습니다");
  run.endless = true;
  nextFloor(c, run);
  return OK;
}

/* ---------------- 지휘력 ---------------- */

export function unitCost(c: GameContent, deck: { id: string }[]): number {
  let s = 0;
  for (const k of deck) {
    const d = c.cards[k.id];
    if (d?.type === "unit") s += d.cost;
  }
  return s;
}

/**
 * 카드를 덱에 넣을 수 있는지. 유닛이 지휘력을 넘으면 replaceUid(내보낼 유닛)가 필요하다.
 * 문제 없으면 null.
 */
export function commandCheck(c: GameContent, run: RunState, addId: string, replaceUid?: number): string | null {
  const d = c.cards[addId];
  if (!d || d.type !== "unit") return null;
  let deck = run.deck;
  if (replaceUid !== undefined) {
    const out = deck.find((k) => k.uid === replaceUid);
    if (!out || c.cards[out.id].type !== "unit") return "교체할 유닛을 고르세요";
    deck = deck.filter((k) => k !== out);
  }
  const after = unitCost(c, deck) + d.cost;
  if (after > run.command) return `지휘력 초과 (${after}/${run.command})`;
  return null;
}

/** 교체하면 들어갈 수 있게 되는 유닛 목록 */
export function replaceOptions(c: GameContent, run: RunState, addId: string): number[] {
  return run.deck.filter((k) => c.cards[k.id].type === "unit" && commandCheck(c, run, addId, k.uid) === null).map((k) => k.uid);
}

function addWithReplace(c: GameContent, run: RunState, id: string, replaceUid?: number): RunResult {
  const why = commandCheck(c, run, id, replaceUid);
  if (why) return fail(why);
  if (replaceUid !== undefined && c.cards[id].type === "unit") run.deck = run.deck.filter((k) => k.uid !== replaceUid);
  addCard(run, id);
  return OK;
}

/* ---------------- 보상 ---------------- */

function rollRarity(rng: Rng, w: [number, number, number]): Rarity {
  let x = nextFloat(rng) * (w[0] + w[1] + w[2]);
  if ((x -= w[0]) < 0) return 0;
  if ((x -= w[1]) < 0) return 1;
  return 2;
}

export function rollCards(c: GameContent, rng: Rng, n: number, kind: "normal" | "elite" | "boss" | "shop"): string[] {
  const pools: string[][] = [[], [], []];
  for (const d of Object.values(c.cards)) if (!d.base) pools[d.rarity].push(d.id);
  const out: string[] = [];
  for (let g = 0; out.length < n && g < 200; g++) {
    const pool = pools[rollRarity(rng, c.run.rewardRarity[kind])];
    if (!pool.length) continue;
    const id = pick(rng, pool);
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** 보상 카드 선택. index가 null이면 건너뛰기. 지휘력을 넘는 유닛은 replaceUid와 교체 */
export function takeReward(c: GameContent, run: RunState, index: number | null, replaceUid?: number): RunResult {
  if (run.screen !== "reward" || !run.reward) return fail("보상이 없습니다");
  if (index !== null) {
    const id = run.reward.cards[index];
    if (!id) return fail("없는 카드");
    const r = addWithReplace(c, run, id, replaceUid);
    if (!r.ok) return r;
  }
  const boss = run.reward.boss;
  run.reward = null;
  run.screen = "map";
  if (boss) afterBoss(c, run);
  return OK;
}

/* ---------------- 상점 ---------------- */

export function genShop(c: GameContent, rng: Rng) {
  const ids = rollCards(c, rng, c.run.shopItems, "shop");
  return {
    items: ids.map((id) => ({ id, price: c.run.shopPrice[c.cards[id].rarity] + nextInt(rng, 11) - 5, sold: false })),
    removed: false,
    modded: false,
  };
}

export function buy(c: GameContent, run: RunState, i: number, replaceUid?: number): RunResult {
  const it = run.shop?.items[i];
  if (run.screen !== "shop" || !it) return fail("상점이 아닙니다");
  if (it.sold) return fail("이미 판매됨");
  if (run.gold < it.price) return fail("💰 부족");
  if (!c.cards[it.id]) return fail("없는 카드");
  const r = addWithReplace(c, run, it.id, replaceUid);
  if (!r.ok) return r;
  run.gold -= it.price;
  it.sold = true;
  return OK;
}

export function canRemove(c: GameContent, run: RunState, uid: number): string | null {
  const k = run.deck.find((x) => x.uid === uid);
  if (!k) return "없는 카드";
  if (c.cards[k.id].type === "unit" && run.deck.filter((x) => c.cards[x.id].type === "unit").length <= c.run.minUnits)
    return `유닛은 최소 ${c.run.minUnits}장 필요`;
  return null;
}

export function removeCard(c: GameContent, run: RunState, uid: number): RunResult {
  if (run.screen !== "shop" || !run.shop) return fail("상점이 아닙니다");
  if (run.shop.removed) return fail("이번 상점에서 이미 제거했습니다");
  if (run.gold < c.run.removePrice) return fail("💰 부족");
  const why = canRemove(c, run, uid);
  if (why) return fail(why);
  run.deck = run.deck.filter((x) => x.uid !== uid);
  run.gold -= c.run.removePrice;
  run.shop.removed = true;
  return OK;
}

export function leaveShop(run: RunState): RunResult {
  if (run.screen !== "shop") return fail("상점이 아닙니다");
  run.shop = null;
  run.screen = "map";
  return OK;
}

/* ---------------- 개조 ---------------- */

/** 개조 결과 주사위. 바뀌지 않으면 null (키우는 개조는 없음) */
export function modResult(c: GameContent, card: CardInstance, op: ModOp): string | null {
  const d = c.cards[card.id];
  if (!d || d.type !== "unit") return null;
  const before = card.die ?? (d as UnitCardDef).die;
  const after =
    op === "down" ? stepFace(before, -1, c.rules.minFace, c.rules.maxFace) : adjustMod(before, op === "plus" ? 1 : -1, c.run.modLimit);
  return after === before ? null : after;
}

function applyMod(c: GameContent, run: RunState, uid: number, op: ModOp): RunResult {
  const k = run.deck.find((x) => x.uid === uid);
  if (!k) return fail("없는 카드");
  const after = modResult(c, k, op);
  if (!after) return fail("더 바꿀 수 없습니다");
  k.die = after;
  return OK;
}

export function shopModify(c: GameContent, run: RunState, uid: number, op: ModOp): RunResult {
  if (run.screen !== "shop" || !run.shop) return fail("상점이 아닙니다");
  if (run.shop.modded) return fail("이번 상점에서 이미 개조했습니다");
  if (run.gold < c.run.modPrice) return fail("💰 부족");
  const r = applyMod(c, run, uid, op);
  if (!r.ok) return r;
  run.gold -= c.run.modPrice;
  run.shop.modded = true;
  return OK;
}

/* ---------------- 고유 강화 ---------------- */

/** 강화하면 될 카드 id (없으면 null) */
export function upgradeTo(c: GameContent, card: CardInstance): string | null {
  return c.cards[card.id]?.up ?? null;
}

/** 이 로스터에 강화가 있는가 (본편은 없음) */
export function hasUpgrades(c: GameContent): boolean {
  return Object.values(c.cards).some((d) => d.up);
}

function applyUpgrade(c: GameContent, run: RunState, uid: number): RunResult {
  const k = run.deck.find((x) => x.uid === uid);
  if (!k) return fail("없는 카드");
  const to = upgradeTo(c, k);
  if (!to) return fail("더 강화할 수 없습니다");
  k.id = to;
  return OK;
}

export function shopUpgrade(c: GameContent, run: RunState, uid: number): RunResult {
  if (run.screen !== "shop" || !run.shop) return fail("상점이 아닙니다");
  if (run.shop.upgraded) return fail("이번 상점에서 이미 강화했습니다");
  const price = c.run.upgradePrice ?? 50;
  if (run.gold < price) return fail("💰 부족");
  const r = applyUpgrade(c, run, uid);
  if (!r.ok) return r;
  run.gold -= price;
  run.shop.upgraded = true;
  return OK;
}

export function restUpgrade(c: GameContent, run: RunState, uid: number): RunResult {
  if (run.screen !== "rest") return fail("휴식처가 아닙니다");
  const r = applyUpgrade(c, run, uid);
  if (!r.ok) return r;
  run.screen = "map";
  return OK;
}

/* ---------------- 휴식 ---------------- */

export const restHealAmount = (c: GameContent, run: RunState) => Math.ceil(run.maxHp * c.run.restHealFrac);

export function restHeal(c: GameContent, run: RunState): RunResult {
  if (run.screen !== "rest") return fail("휴식처가 아닙니다");
  run.hp = Math.min(run.maxHp, run.hp + restHealAmount(c, run));
  run.screen = "map";
  return OK;
}

export function restModify(c: GameContent, run: RunState, uid: number, op: ModOp): RunResult {
  if (run.screen !== "rest") return fail("휴식처가 아닙니다");
  const r = applyMod(c, run, uid, op);
  if (!r.ok) return r;
  run.screen = "map";
  return OK;
}
