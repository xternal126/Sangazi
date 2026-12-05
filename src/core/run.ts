/**
 * 원정(런) 진행: 지도, 전투 연결, 보상, 상점, 휴식, 개조. DOM 의존 없음, 상태는 JSON 직렬화 가능.
 * UI와 시뮬레이터가 같은 함수를 쓴다.
 */
import { createBattle } from "./battle";
import { adjustMod, stepFace } from "./dice";
import { createRng, nextFloat, nextInt, pick, Rng, shuffle } from "./rng";
import type { BattleState, CardInstance, GameContent, NodeType, Rarity, UnitCardDef } from "./types";

export const RUN_VERSION = 1;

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
  gold: number;
  deck: CardInstance[];
  nextUid: number;
  map: RunMap;
  pos: { r: number; c: number } | null;
  path: [number, number][];
  screen: Screen;
  battle: BattleState | null;
  reward: { gold: number; cards: string[]; elite: boolean } | null;
  shop: { items: ShopItem[]; removed: boolean; modded: boolean } | null;
  stats: { battles: number; turns: number };
}

export type ModOp = "down" | "plus" | "minus";

export type RunResult = { ok: true } | { ok: false; reason: string };
const fail = (reason: string): RunResult => ({ ok: false, reason });
const OK: RunResult = { ok: true };

/* ---------------- 생성 ---------------- */

export function newRun(c: GameContent, seed: number): RunState {
  const rng = createRng(seed);
  const run: RunState = {
    version: RUN_VERSION,
    rng,
    hp: c.run.commanderHp,
    maxHp: c.run.commanderHp,
    gold: c.run.startGold,
    deck: [],
    nextUid: 1,
    map: genMap(c, rng),
    pos: null,
    path: [],
    screen: "map",
    battle: null,
    reward: null,
    shop: null,
    stats: { battles: 0, turns: 0 },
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

export function genMap(c: GameContent, rng: Rng): RunMap {
  const R = c.run.mapRows, C = c.run.mapCols;
  const enc = c.encounters;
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
  if (node.type === "boss") {
    run.screen = "won";
    return OK;
  }
  const elite = node.type === "elite";
  const gold = randInt(run.rng, elite ? c.run.eliteGold : c.run.battleGold);
  run.gold += gold;
  run.reward = { gold, cards: rollCards(c, run.rng, c.run.rewardChoices, elite ? "elite" : "normal"), elite };
  run.screen = "reward";
  return OK;
}

/* ---------------- 보상 ---------------- */

function rollRarity(rng: Rng, w: [number, number, number]): Rarity {
  let x = nextFloat(rng) * (w[0] + w[1] + w[2]);
  if ((x -= w[0]) < 0) return 0;
  if ((x -= w[1]) < 0) return 1;
  return 2;
}

export function rollCards(c: GameContent, rng: Rng, n: number, kind: "normal" | "elite" | "shop"): string[] {
  const pools: string[][] = [[], [], []];
  for (const d of Object.values(c.cards)) pools[d.rarity].push(d.id);
  const out: string[] = [];
  for (let g = 0; out.length < n && g < 200; g++) {
    const pool = pools[rollRarity(rng, c.run.rewardRarity[kind])];
    if (!pool.length) continue;
    const id = pick(rng, pool);
    if (!out.includes(id)) out.push(id);
  }
  return out;
}

/** 보상 카드 선택. index가 null이면 건너뛰기 */
export function takeReward(run: RunState, index: number | null): RunResult {
  if (run.screen !== "reward" || !run.reward) return fail("보상이 없습니다");
  if (index !== null) {
    const id = run.reward.cards[index];
    if (!id) return fail("없는 카드");
    addCard(run, id);
  }
  run.reward = null;
  run.screen = "map";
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

export function buy(c: GameContent, run: RunState, i: number): RunResult {
  const it = run.shop?.items[i];
  if (run.screen !== "shop" || !it) return fail("상점이 아닙니다");
  if (it.sold) return fail("이미 판매됨");
  if (run.gold < it.price) return fail("💰 부족");
  if (!c.cards[it.id]) return fail("없는 카드");
  run.gold -= it.price;
  it.sold = true;
  addCard(run, it.id);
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
