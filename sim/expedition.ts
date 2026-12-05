/**
 * 원정 시뮬: core/run.ts의 실제 지도·보상·상점·휴식 로직을 봇이 진행한다.
 */
import { endTurn } from "../src/core/battle";
import { nextInt } from "../src/core/rng";
import {
  buy, currentNode, enterNode, finishBattle, leaveShop, modResult, newRun, reachableNodes, removeCard, restHeal, restModify,
  RunState, shopModify, takeReward,
} from "../src/core/run";
import type { CardDef, GameContent, UnitCardDef } from "../src/core/types";
import { botTurn } from "./bot";
import type { BattleOutcome } from "./battle";

const MAX_TURNS = 30;

export interface RunOutcome {
  win: boolean;
  /** 패배 지점: "행번호:칸종류" (1부터) */
  lostAt?: string;
  hp: number;
  deck: string[];
  path: string[];
}

/** 봇 보상 선택: 유닛이 7장 미만이거나 비싼 유닛이면 가장 비싼 유닛, 아니면 고급 이상 주문 */
export function botPickCard(c: GameContent, deck: string[], choices: string[]): number | null {
  const card = (id: string): CardDef => c.cards[id];
  const idx = choices.map((_, i) => i);
  const units = idx.filter((i) => card(choices[i]).type === "unit").sort((a, b) => card(choices[b]).cost - card(choices[a]).cost);
  const nUnits = deck.filter((id) => card(id).type === "unit").length;
  if (units.length && (nUnits < 7 || card(choices[units[0]]).cost >= 4)) return units[0];
  const spells = idx.filter((i) => card(choices[i]).type === "spell" && card(choices[i]).rarity >= 1);
  return spells[0] ?? null;
}

/** 개조할 유닛: 가장 비싼 유닛 중 면을 줄일 수 있는 것 */
function botModTarget(c: GameContent, run: RunState): number | null {
  const units = run.deck
    .filter((k) => c.cards[k.id].type === "unit" && modResult(c, k, "down"))
    .sort((a, b) => c.cards[b.id].cost - c.cards[a.id].cost);
  return units[0]?.uid ?? null;
}

/** 가장 약한 카드 (제거용): 가장 싼 유닛 중 큰 주사위 */
function botRemoveTarget(c: GameContent, run: RunState): number | null {
  const units = run.deck
    .filter((k) => c.cards[k.id].type === "unit")
    .sort((a, b) => c.cards[a.id].cost - c.cards[b.id].cost || (c.cards[b.id] as UnitCardDef).def - (c.cards[a.id] as UnitCardDef).def);
  return units[0]?.uid ?? null;
}

/** 경로 선택: HP가 낮으면 휴식, 돈이 있으면 상점, 그 외 전투 > 정예(HP 충분할 때) */
function botChooseNode(c: GameContent, run: RunState): { r: number; c: number } {
  const opts = reachableNodes(run);
  const score = (o: { r: number; c: number }) => {
    const t = run.map.rows[o.r][o.c]!.type;
    const hpFrac = run.hp / run.maxHp;
    switch (t) {
      case "rest": return hpFrac < 0.6 ? 3 : 1;
      case "shop": return run.gold >= c.run.shopPrice[1] ? 2.5 : 0.5;
      case "elite": return hpFrac > 0.7 ? 2 : 0;
      case "battle": return 1.5;
      case "boss": return 9;
    }
  };
  let best = opts[0], bs = -1;
  for (const o of opts) {
    const s = score(o) + nextInt(run.rng, 100) / 1000;
    if (s > bs) [bs, best] = [s, o];
  }
  return best;
}

function playBattle(c: GameContent, run: RunState): BattleOutcome {
  const s = run.battle!;
  while (s.phase === "player" && s.turn <= MAX_TURNS) {
    botTurn(c, s);
    if (s.phase !== "player") break;
    endTurn(c, s);
  }
  if (s.phase === "player") s.phase = "lost"; // 시간 초과는 패배로 본다
  return { win: s.phase === "won", turns: s.turn, hp: Math.max(0, s.commander.hp), timeout: false };
}

export function simRun(c: GameContent, seed: number): RunOutcome {
  const run = newRun(c, seed);
  const path: string[] = [];
  for (let guard = 0; guard < 100; guard++) {
    switch (run.screen) {
      case "map": {
        const o = botChooseNode(c, run);
        enterNode(c, run, o.r, o.c);
        path.push(currentNode(run)!.type);
        break;
      }
      case "battle":
        playBattle(c, run);
        finishBattle(c, run);
        break;
      case "reward":
        takeReward(run, botPickCard(c, run.deck.map((k) => k.id), run.reward!.cards));
        break;
      case "shop": {
        const shop = run.shop!;
        // 비싼 것부터 살 수 있는 만큼 (봇 보상 선택 규칙으로 걸러서)
        for (;;) {
          const avail = shop.items.map((it, i) => ({ it, i })).filter(({ it }) => !it.sold && it.price <= run.gold);
          const pick = botPickCard(c, run.deck.map((k) => k.id), avail.map(({ it }) => it.id));
          if (pick === null) break;
          buy(c, run, avail[pick].i);
        }
        const m = botModTarget(c, run);
        if (m !== null) shopModify(c, run, m, "down");
        if (run.deck.length > 12) {
          const rm = botRemoveTarget(c, run);
          if (rm !== null) removeCard(c, run, rm);
        }
        leaveShop(run);
        break;
      }
      case "rest": {
        const m = botModTarget(c, run);
        if (run.hp / run.maxHp < 0.7 || m === null) restHeal(c, run);
        else restModify(c, run, m, "down");
        break;
      }
      case "won":
      case "lost":
        return {
          win: run.screen === "won",
          lostAt: run.screen === "lost" ? `${run.pos!.r + 1}:${currentNode(run)!.type}` : undefined,
          hp: run.hp,
          deck: run.deck.map((k) => k.id),
          path,
        };
    }
  }
  throw new Error("원정 시뮬이 끝나지 않음");
}
