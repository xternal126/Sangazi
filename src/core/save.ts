/**
 * 저장 형식과 마이그레이션. 저장소 접근(localStorage)은 UI가 한다.
 * 로스터가 바뀌어도 예전 저장이 깨지지 않게: 없어진 카드는 빼고, 없어진 적이 있는 칸은 다시 고르고,
 * 진행 중 전투가 맞지 않으면 그 전투를 처음부터 다시 시작한다.
 */
import { pick } from "./rng";
import { currentNode, difficultyOf, finishBattle, floorEncounters, RUN_VERSION, RunState, startNodeBattle, unitCost } from "./run";
import type { BattleState, GameContent } from "./types";

export const SAVE_KEY = "sangazi_run";

/** 버전 n → n+1 변환. 형식을 바꿀 때 여기에 추가하고 RUN_VERSION을 올린다. */
const MIGRATIONS: Record<number, (raw: any) => any> = {
  // v1 → v2: 층·지휘력·무한 모드 추가
  1: (raw) => ({ ...raw, floor: 1, command: null, endless: false }),
  // v2 → v3: 산판 개편 (EP 폐지). 진행 중 전투는 처음부터 다시
  2: (raw) => ({ ...raw, battle: null }),
  // v3 → v4: 난이도 (예전 원정은 최대 체력으로 추정, 없으면 기본)
  3: (raw) => ({ ...raw, difficulty: ({ 30: "easy", 10: "normal", 5: "hard", 1: "hell" } as Record<number, string>)[raw.maxHp] ?? "easy" }),
};

export function serializeRun(run: RunState): string {
  return JSON.stringify(run);
}

export function loadRun(c: GameContent, json: string | null): RunState | null {
  if (!json) return null;
  let raw: any;
  try {
    raw = JSON.parse(json);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object") return null;
  let v = typeof raw.version === "number" ? raw.version : 0;
  if (v > RUN_VERSION) return null; // 더 새 버전의 저장
  while (v < RUN_VERSION) {
    const m = MIGRATIONS[v];
    if (!m) return null;
    raw = m(raw);
    v++;
  }
  raw.version = RUN_VERSION;
  return sanitize(c, raw as RunState);
}

function sanitize(c: GameContent, run: RunState): RunState {
  // 지휘력이 없거나 이미 덱이 넘으면 현재 덱이 들어가게 맞춘다
  if (typeof run.command !== "number") run.command = c.run.commandStart;
  run.difficulty = difficultyOf(c, run.difficulty).id;
  run.command = Math.max(run.command, unitCost(c, run.deck));
  const known = (id: string) => !!c.cards[id];
  // 없어진 강화판(이름 끝 +)은 남아 있는 가장 높은 단계로 되돌린다
  for (const k of run.deck) while (!known(k.id) && k.id.endsWith("+")) k.id = k.id.slice(0, -1);
  run.deck = run.deck.filter((k) => known(k.id));
  if (run.reward) run.reward.cards = run.reward.cards.filter(known);
  if (run.shop) run.shop.items = run.shop.items.filter((it) => known(it.id));

  // 없어진 적이 있는 칸은 같은 종류에서 다시 고른다
  run.map.rows.forEach((row, r) =>
    row.forEach((n) => {
      if (!n?.enemies || n.enemies.every((id) => c.enemies[id])) return;
      const e = floorEncounters(c, run.floor);
      const pool = n.type === "boss" ? e.boss : n.type === "elite" ? e.elite : r <= c.run.earlyRows ? e.early : e.late;
      n.enemies = [...pick(run.rng, pool)];
    }),
  );

  if (run.screen === "battle") {
    if (run.battle && run.battle.phase !== "player" && battleValid(c, run.battle, true)) finishBattle(c, run);
    else if (!run.battle || !battleValid(c, run.battle)) {
      if (currentNode(run)?.enemies) startNodeBattle(c, run);
      else run.screen = "map";
    }
  } else run.battle = null;
  return run;
}

function battleValid(c: GameContent, b: BattleState, ended = false): boolean {
  const cards = [...b.drawPile, ...b.hand, ...b.discard, ...b.exhaust];
  return (
    (ended || b.phase === "player") &&
    Array.isArray(b.board) &&
    cards.every((k) => c.cards[k.id]) &&
    b.field.every((u) => c.cards[u.cardId]) &&
    b.enemies.every((e) => c.enemies[e.enemyId])
  );
}
