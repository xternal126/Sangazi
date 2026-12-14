/**
 * 원정 시뮬: core/run.ts의 실제 지도·보상·상점·휴식을 봇이 진행한다.
 * 봇 두 종류로 덱 구성 실력의 영향을 잰다:
 *  - smart: 비싼 유닛 우선, 지휘력이 차면 약한 유닛과 교체, 고급 이상 주문, HP에 따라 경로 선택
 *  - random: 보상·상점·경로를 무작위로 (가끔 건너뜀)
 */
import { endTurn } from "../src/core/battle";
import { hitProb } from "../src/core/judge";
import { nextFloat, nextInt, Rng } from "../src/core/rng";
import {
  buy, commandCheck, continueEndless, currentNode, enterNode, finishBattle, floorEncounters, leaveShop, modResult, newRun,
  reachableNodes, removeCard, replaceOptions, restHeal, restModify, restUpgrade, RunState, shopModify, shopUpgrade, takeReward, upgradeTo,
} from "../src/core/run";
import type { GameContent, UnitCardDef } from "../src/core/types";
import { botTurn, countEvents, Metrics } from "./bot";
import CARD_VALUES from "./card-values.json";

/** 측정한 카드 가치 (죽은 카드 대비, sim/cardvalue-table.ts로 갱신). OLDPICK=1이면 예전 희귀도 규칙 */
const VALUES: Record<string, number> | null = process.env.OLDPICK ? null : CARD_VALUES;
/** 주문 보상: 측정 가치(죽은 카드 대비)가 이보다 커야 받는다. 지옥 표 기준 0.5 (12.8 측정: 0.15→53%, 0.4→64%, 0.5→66%, 0.7→66%, 1.0→55%) */
const SPELL_TAKE_MIN = +(process.env.TAKE_MIN ?? 0.5);

const MAX_TURNS = 60;

export type Strategy = "smart" | "random";

export interface RunOutcome {
  win: boolean;
  /** 패배 지점 "층-행:칸종류" */
  lostAt?: string;
  floor: number;
  hp: number;
  deck: string[];
  /** 치른 전투별 [칸 종류, 턴 수] */
  battles: [string, number][];
}

/** 유닛 가치: 이번 층 적들에 대한 평균 명중률 × 피해 + 버티기 */
function unitValue(c: GameContent, run: RunState, id: string, die?: string): number {
  const d = c.cards[id] as UnitCardDef;
  const enc = floorEncounters(c, run.floor);
  const ids = [...new Set([...enc.early, ...enc.late, ...enc.elite, ...enc.boss, ...enc.boss].flat())];
  let atk = 0, dfn = 0;
  for (const e of ids) {
    atk += hitProb([die ?? d.die], c.enemies[e].def);
    dfn += hitProb(c.enemies[e].dice, d.def);
  }
  atk /= ids.length;
  dfn /= ids.length;
  return atk * d.dmg * 4 + (1 - dfn) * 1.5 + d.hp * 0.1 + d.effects.length * 0.4;
}

type Choice = { index: number | null; replace?: number };

/** 보상·상점에서 무엇을 받을지 */
function choose(c: GameContent, run: RunState, ids: string[], strat: Strategy, rng: Rng): Choice {
  if (!ids.length) return { index: null };
  if (strat === "random") {
    if (nextFloat(rng) < 0.2) return { index: null };
    const i = nextInt(rng, ids.length);
    const opts = replaceOptions(c, run, ids[i]);
    if (commandCheck(c, run, ids[i]) === null) return { index: i };
    return opts.length ? { index: i, replace: opts[nextInt(rng, opts.length)] } : { index: null };
  }
  let best: Choice = { index: null };
  let bestGain = 0.15;
  ids.forEach((id, i) => {
    const d = c.cards[id];
    if (d.type === "spell") {
      const v = VALUES?.[d.base ?? id];
      // 측정값이 있으면 그 값(기준 이하면 건너뜀), 없으면 희귀도로 어림
      const gain = v !== undefined ? (v > SPELL_TAKE_MIN ? v : 0) : d.rarity >= 1 ? 0.5 + d.rarity * 0.2 : 0.2;
      if (gain > bestGain) [bestGain, best] = [gain, { index: i }];
      return;
    }
    const v = unitValue(c, run, id);
    if (commandCheck(c, run, id) === null) {
      const gain = v;
      if (gain > bestGain) [bestGain, best] = [gain, { index: i }];
      return;
    }
    for (const uid of replaceOptions(c, run, id)) {
      const k = run.deck.find((x) => x.uid === uid)!;
      const gain = v - unitValue(c, run, k.id, k.die);
      if (gain > bestGain) [bestGain, best] = [gain, { index: i, replace: uid }];
    }
  });
  return best;
}

function botModTarget(c: GameContent, run: RunState): number | null {
  const units = run.deck
    .filter((k) => c.cards[k.id].type === "unit" && modResult(c, k, "down"))
    .sort((a, b) => (c.cards[b.id] as UnitCardDef).cost - (c.cards[a.id] as UnitCardDef).cost);
  return units[0]?.uid ?? null;
}

/** 강화 대상: 유닛(코스트 큰 순) 먼저, 그다음 주문 (희귀도 높은 순) */
function botUpgradeTarget(c: GameContent, run: RunState): number | null {
  const ks = run.deck
    .filter((k) => upgradeTo(c, k))
    .sort((a, b) => {
      const A = c.cards[a.id], B = c.cards[b.id];
      const va = A.type === "unit" ? 10 + A.cost : A.rarity, vb = B.type === "unit" ? 10 + B.cost : B.rarity;
      return vb - va;
    });
  return ks[0]?.uid ?? null;
}

function botRemoveTarget(c: GameContent, run: RunState): number | null {
  if (VALUES) {
    // 측정 가치가 가장 낮은 주문 (기준 이하일 때만)
    const val = (id: string) => VALUES[c.cards[id].base ?? id] ?? 0.3;
    const spells = run.deck.filter((k) => c.cards[k.id].type === "spell" && val(k.id) <= SPELL_TAKE_MIN).sort((a, b) => val(a.id) - val(b.id));
    return spells[0]?.uid ?? null;
  }
  const spells = run.deck.filter((k) => c.cards[k.id].type === "spell" && c.cards[k.id].rarity === 0);
  if (spells.length) return spells[0].uid;
  return null;
}

function chooseNode(c: GameContent, run: RunState, strat: Strategy, rng: Rng) {
  const opts = reachableNodes(run);
  if (strat === "random") return opts[nextInt(rng, opts.length)];
  const hpFrac = run.hp / run.maxHp;
  const score = (o: { r: number; c: number }) => {
    switch (run.map.rows[o.r][o.c]!.type) {
      case "rest": return hpFrac < 0.6 ? 3 : 1;
      case "shop": return run.gold >= c.run.shopPrice[1] ? 2.5 : 0.5;
      case "elite": return hpFrac > 0.7 ? 2 : 0;
      case "battle": return 1.5;
      case "boss": return 9;
    }
  };
  let best = opts[0], bs = -1;
  for (const o of opts) {
    const s = score(o) + nextFloat(rng) / 10;
    if (s > bs) [bs, best] = [s, o];
  }
  return best;
}

function playBattle(c: GameContent, run: RunState, log: [string, number][], m?: Metrics) {
  const s = run.battle!;
  while (s.phase === "player" && s.turn <= MAX_TURNS) {
    botTurn(c, s, undefined, m);
    if (s.phase !== "player") break;
    const r = endTurn(c, s);
    if (r.ok) countEvents(m, r.events, s);
  }
  if (s.phase === "player") s.phase = "lost"; // 시간 초과는 패배로 본다
  log.push([currentNode(run)!.type, s.turn]);
}

/**
 * 원정 한 판. endlessFloors > 0이면 본편 클리어 후 무한 모드로 그만큼 더 간다.
 */
export function simRun(c: GameContent, seed: number, strat: Strategy = "smart", endlessFloors = 0, difficulty?: string, m?: Metrics): RunOutcome {
  const run = newRun(c, seed, difficulty);
  const rng: Rng = { state: (seed * 2654435761) >>> 0 };
  const battles: [string, number][] = [];
  let restCount = 0;
  for (let guard = 0; guard < 1000; guard++) {
    switch (run.screen) {
      case "map": {
        const o = chooseNode(c, run, strat, rng);
        enterNode(c, run, o.r, o.c);
        break;
      }
      case "battle":
        playBattle(c, run, battles, m);
        finishBattle(c, run);
        break;
      case "reward": {
        const ch = choose(c, run, run.reward!.cards, strat, rng);
        if (!takeReward(c, run, ch.index, ch.replace).ok) takeReward(c, run, null);
        break;
      }
      case "shop": {
        const shop = run.shop!;
        for (let n = 0; n < 5; n++) {
          const avail = shop.items.map((it, i) => ({ it, i })).filter(({ it }) => !it.sold && it.price <= run.gold);
          const ch = choose(c, run, avail.map(({ it }) => it.id), strat, rng);
          if (ch.index === null) break;
          if (!buy(c, run, avail[ch.index].i, ch.replace).ok) break;
        }
        const m = botModTarget(c, run);
        if (m !== null && strat === "smart") shopModify(c, run, m, "down");
        const u = strat === "smart" ? botUpgradeTarget(c, run) : null;
        if (u !== null) shopUpgrade(c, run, u);
        const rm = strat === "smart" ? botRemoveTarget(c, run) : null;
        if (rm !== null) removeCard(c, run, rm);
        leaveShop(run);
        break;
      }
      case "rest": {
        const m = botModTarget(c, run);
        const u = botUpgradeTarget(c, run);
        restCount++;
        if (run.hp / run.maxHp < 0.7 || (m === null && u === null) || (strat === "random" && nextFloat(rng) < 0.5)) restHeal(c, run);
        else if (u !== null && (m === null || restCount % 2 === 0)) restUpgrade(c, run, u);
        else restModify(c, run, m!, "down");
        break;
      }
      case "won":
        if (endlessFloors > 0) {
          continueEndless(c, run);
          break;
        }
        return { win: true, floor: run.floor, hp: run.hp, deck: run.deck.map((k) => k.id), battles };
      case "lost":
        return {
          win: run.endless,
          lostAt: `${run.floor}-${run.pos!.r + 1}:${currentNode(run)!.type}`,
          floor: run.floor,
          hp: run.hp,
          deck: run.deck.map((k) => k.id),
          battles,
        };
    }
    if (run.endless && run.floor > c.floors.length + endlessFloors)
      return { win: true, floor: run.floor, hp: run.hp, deck: run.deck.map((k) => k.id), battles };
  }
  throw new Error("원정 시뮬이 끝나지 않음");
}
