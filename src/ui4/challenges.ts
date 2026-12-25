/**
 * 도전 과제: 원정이 끝날 때 확인해서 한 번씩 포인트를 준다. DOM 없음.
 * 원정 과제(이번 원정의 결과로 판정)와 누적 과제(카드함 meta.life로 판정) 두 가지.
 */
import type { V4Content } from "../core/v4/types";
import { inUnitFam, type Meta, type RunRecord } from "./meta";

/** 누적 기록 (카드함 저장에 들어감) */
export interface Life { kills: number; elites: number; bosses: number; runs: number; wins: number; /** 쓰러뜨린 최종 우두머리 id */ finals: string[] }
/** 원정 하나의 결과 */
export interface RunCtx {
  win: boolean; short: boolean; diff: string; boss: string;
  rec: RunRecord; deck: string[]; relics: number; weight: number;
}
export interface Challenge {
  id: string; group: string; name: string; text: string; pts: number;
  /** 원정 과제: 이번 원정으로 이뤘는지 */ run?: (x: RunCtx, c: V4Content) => boolean;
  /** 누적 과제: [지금, 목표] */ life?: (l: Life) => [number, number];
}

const DIFF_RANK: Record<string, number> = { easy: 0, normal: 1, hard: 2, hell: 3 };
const won = (f: (x: RunCtx, c: V4Content) => boolean) => (x: RunCtx, c: V4Content) => x.win && f(x, c);
/** 계열 덱: 중립이 아닌 유닛이 3장 이상이고 모두 그 계열 */
export function famDeck(c: V4Content, deck: string[], fam: string): boolean {
  const us = deck.filter((id) => c.units[id] && c.units[id].fam !== "중립");
  return us.length >= 3 && us.every((id) => inUnitFam(c, id, fam));
}
const fam = (f: string, name: string, pts: number): Challenge => ({
  id: "fam_" + f, group: "계열", name, pts,
  text: `중립이 아닌 유닛이 모두 ${f} 계열인 덱(3장 이상)으로 원정 완주`,
  run: won((x, c) => famDeck(c, x.deck, f)),
});
/** 최종 우두머리 수 (FINAL_BOSSES 길이) — 진행 표시용 */
export const FINAL_COUNT = 4;

export const CHALLENGES: Challenge[] = [
  { id: "first_win", group: "원정", name: "첫 완주", text: "원정 완주 (빠른 원정도 인정)", pts: 20, run: won(() => true) },
  { id: "quick_win", group: "원정", name: "날랜 걸음", text: "빠른 원정 완주", pts: 15, run: won((x) => x.short) },
  { id: "long_win", group: "원정", name: "먼 길", text: "긴 원정 완주", pts: 30, run: won((x) => !x.short) },
  { id: "hard_win", group: "원정", name: "가시밭길", text: "어려움 이상으로 원정 완주", pts: 50, run: won((x) => (DIFF_RANK[x.diff] ?? 1) >= 2) },
  { id: "hell_win", group: "원정", name: "지옥 순례", text: "지옥 난이도로 원정 완주", pts: 100, run: won((x) => x.diff === "hell") },
  { id: "all_finals", group: "원정", name: "네 왕의 몰락", text: `최종 우두머리 ${FINAL_COUNT}종류를 모두 쓰러뜨리기`, pts: 80, life: (l) => [l.finals.length, FINAL_COUNT] },

  { id: "no_damage", group: "솜씨", name: "털끝 하나", text: "지휘관이 피해를 입지 않고 원정 완주", pts: 40, run: won((x) => x.rec.damage === 0) },
  { id: "no_loss", group: "솜씨", name: "한 명도 잃지 않고", text: "유닛을 하나도 잃지 않고 원정 완주", pts: 40, run: won((x) => x.rec.unitsLost === 0) },
  { id: "thin", group: "솜씨", name: "가벼운 짐", text: "덱 10장 이하로 원정 완주", pts: 30, run: won((x) => x.deck.length <= 10) },
  { id: "fast", group: "솜씨", name: "번개", text: "전투당 평균 3턴 이하로 원정 완주", pts: 30, run: won((x) => x.rec.battles > 0 && x.rec.turns <= x.rec.battles * 3) },
  { id: "relic5", group: "솜씨", name: "보물 상자", text: "유물 5개 이상을 지닌 채 원정 완주", pts: 25, run: won((x) => x.relics >= 5) },
  { id: "weight10", group: "솜씨", name: "공리를 버린 자", text: "공리 무게 10 이상을 포기하고 원정 완주", pts: 40, run: won((x) => x.weight >= 10) },

  fam("2ⁿ", "두 배의 길", 50),
  fam("소수", "쪼개지지 않는 자", 30),
  fam("제곱", "네모난 군대", 30),
  fam("삼각", "쌓아 올린 탑", 30),
  fam("피보", "토끼의 행진", 30),

  { id: "kills300", group: "누적", name: "산가지 산", text: "적 300마리 격파", pts: 30, life: (l) => [l.kills, 300] },
  { id: "elites30", group: "누적", name: "정예 사냥꾼", text: "정예 30마리 격파", pts: 30, life: (l) => [l.elites, 30] },
  { id: "bosses15", group: "누적", name: "우두머리 사냥꾼", text: "우두머리 15마리 격파", pts: 30, life: (l) => [l.bosses, 15] },
  { id: "runs10", group: "누적", name: "단골 원정대", text: "원정 10회 출발", pts: 20, life: (l) => [l.runs, 10] },
  { id: "wins5", group: "누적", name: "노련한 지휘관", text: "원정 5회 완주", pts: 40, life: (l) => [l.wins, 5] },
];
export const CHALLENGE = Object.fromEntries(CHALLENGES.map((x) => [x.id, x]));

export function lifeOf(m: Meta): Life {
  return (m.life ??= { kills: 0, elites: 0, bosses: 0, runs: m.runs, wins: m.wins, finals: [] });
}
/** 원정 결과를 누적 기록에 더한다 (runs·wins는 meta 쪽 값을 그대로 씀) */
export function addLife(m: Meta, x: RunCtx) {
  const l = lifeOf(m);
  l.kills += x.rec.kills; l.elites += x.rec.elites; l.bosses += x.rec.bosses;
  l.runs = m.runs; l.wins = m.wins;
  if (x.win && !l.finals.includes(x.boss)) l.finals.push(x.boss);
}
/** 새로 이룬 과제를 기록하고 포인트를 더한다. 이룬 과제 목록 */
export function checkChallenges(c: V4Content, m: Meta, x: RunCtx | null): Challenge[] {
  const done = (m.ach ??= []);
  const l = lifeOf(m);
  const out: Challenge[] = [];
  for (const ch of CHALLENGES) {
    if (done.includes(ch.id)) continue;
    const ok = ch.run ? !!x && ch.run(x, c) : ch.life ? (([a, b]) => a >= b)(ch.life(l)) : false;
    if (ok) { done.push(ch.id); m.points += ch.pts; out.push(ch); }
  }
  return out;
}
