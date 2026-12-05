import { createBattle, endTurn } from "../src/core/battle";
import type { BattleEvent, BattleState, CardInstance, GameContent } from "../src/core/types";
import { botTurn } from "./bot";

export interface CardStat {
  played: number;
  attacks: number;
  hits: number;
  damage: number;
  kills: number;
  deaths: number;
}
export type Stats = Record<string, CardStat>;

export const newStat = (): CardStat => ({ played: 0, attacks: 0, hits: 0, damage: 0, kills: 0, deaths: 0 });

export interface BattleOutcome {
  win: boolean;
  turns: number;
  hp: number;
  timeout: boolean;
}

const MAX_TURNS = 30;

/** 전투 하나를 봇으로 끝까지 진행 */
export function simBattle(
  c: GameContent,
  deck: CardInstance[],
  enemies: string[],
  hp: number,
  maxHp: number,
  seed: number,
  stats?: Stats,
): BattleOutcome {
  const { state: s } = createBattle(c, { deck, enemies, commander: { hp, maxHp }, seed });
  const sink = stats ? statSink(stats) : undefined;
  while (s.phase === "player" && s.turn <= MAX_TURNS) {
    botTurn(c, s, sink);
    if (s.phase !== "player") break;
    const r = endTurn(c, s);
    if (r.ok && sink) sink(r.events, s);
  }
  return { win: s.phase === "won", turns: s.turn, hp: Math.max(0, s.commander.hp), timeout: s.phase === "player" };
}

function statSink(stats: Stats) {
  // uid → cardId (적은 무시)
  const owner = new Map<string, string>();
  return (events: BattleEvent[], s: BattleState) => {
    for (const u of s.field) owner.set(u.uid, u.cardId);
    const st = (uid: string) => {
      const id = owner.get(uid);
      return id ? (stats[id] ??= newStat()) : undefined;
    };
    for (const ev of events) {
      if (ev.type === "deploy") (stats[ev.cardId] ??= newStat()).played++;
      else if (ev.type === "spell") (stats[ev.cardId] ??= newStat()).played++;
      else if (ev.type === "attack") {
        const a = st(ev.attacker);
        if (a) {
          a.attacks++;
          if (ev.hit) a.hits++;
          a.damage += ev.damage;
          if (ev.killed) a.kills++;
        }
      } else if (ev.type === "destroyed") {
        const t = st(ev.target);
        if (t) t.deaths++;
      }
    }
  };
}

export const deckOf = (ids: string[]): CardInstance[] => ids.map((id, i) => ({ uid: i + 1, id }));
