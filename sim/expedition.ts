/**
 * 원정 근사 시뮬. 실제 지도·상점 로직은 M4에서 core로 옮기고 이 파일이 그걸 쓰게 바꾼다.
 * 지금은 한 경로를 고정 순서로 근사한다: 초반 전투 3 → 휴식 → 후반 전투 + 정예 + 후반 전투 → 휴식 → 보스.
 */
import { createRng, nextFloat, pick, Rng } from "../src/core/rng";
import type { CardDef, GameContent, Rarity } from "../src/core/types";
import { deckOf, simBattle } from "./battle";

export interface Encounters {
  early: string[][];
  late: string[][];
  elite: string[][];
  boss: string[][];
}

export type Step = "early" | "late" | "elite" | "rest" | "boss";
export const ROUTE: Step[] = ["early", "early", "early", "rest", "late", "elite", "late", "rest", "boss"];

const COMMANDER_HP = 30;

function rollRarity(r: Rng, kind: "normal" | "elite"): Rarity {
  const x = nextFloat(r);
  if (kind === "elite") return x < 0.55 ? 1 : x < 0.9 ? 2 : 0;
  return x < 0.6 ? 0 : x < 0.9 ? 1 : 2;
}

function rewardChoices(c: GameContent, r: Rng, kind: "normal" | "elite"): string[] {
  const pools: string[][] = [[], [], []];
  for (const d of Object.values(c.cards)) pools[d.rarity].push(d.id);
  const out: string[] = [];
  for (let g = 0; out.length < 3 && g < 100; g++) {
    const id = pick(r, pools[rollRarity(r, kind)]);
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/** 봇 보상 선택: 유닛이 7장 미만이거나 비싼 유닛이면 가장 비싼 유닛, 아니면 고급 이상 주문 */
function pickReward(c: GameContent, deck: string[], choices: string[]): string | null {
  const card = (id: string): CardDef => c.cards[id];
  const units = choices.filter((id) => card(id).type === "unit").sort((a, b) => card(b).cost - card(a).cost);
  const nUnits = deck.filter((id) => card(id).type === "unit").length;
  if (units.length && (nUnits < 7 || card(units[0]).cost >= 4)) return units[0];
  const spells = choices.filter((id) => card(id).type === "spell" && card(id).rarity >= 1);
  return spells[0] ?? null;
}

export interface RunOutcome {
  win: boolean;
  lostAt?: string; // "단계번호:종류"
  hp: number;
  deck: string[];
}

export function simRun(c: GameContent, enc: Encounters, starter: string[], seed: number): RunOutcome {
  const r = createRng(seed);
  const deck = [...starter];
  let hp = COMMANDER_HP;
  for (let i = 0; i < ROUTE.length; i++) {
    const step = ROUTE[i];
    if (step === "rest") {
      hp = Math.min(COMMANDER_HP, hp + Math.ceil(COMMANDER_HP * 0.3));
      continue;
    }
    const enemies = pick(r, enc[step]);
    const out = simBattle(c, deckOf(deck), enemies, hp, COMMANDER_HP, Math.floor(nextFloat(r) * 2 ** 31));
    if (!out.win) return { win: false, lostAt: `${i + 1}:${step}`, hp: out.hp, deck };
    hp = out.hp;
    if (step !== "boss") {
      const p = pickReward(c, deck, rewardChoices(c, r, step === "elite" ? "elite" : "normal"));
      if (p) deck.push(p);
    }
  }
  return { win: true, hp, deck };
}
