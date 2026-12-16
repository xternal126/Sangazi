/**
 * v4 메타 성장: 원정 기록 → 점수(포인트) → 상점에서 카드 팩 → 카드함 → 시작 덱 구성.
 * localStorage `sangazi_v4_meta` (버전 필드 있음). DOM은 쓰지 않는다 (localStorage만).
 */
import type { V4Content } from "../core/v4/types";
import { unitCostSum } from "../core/v4/run";

export const META_KEY = "sangazi_v4_meta";
export const META_VERSION = 1;
/** 카드 팩: 값, 장수, 한 장이 유닛일 확률 (나머지는 주문) */
export const PACK_PRICE = 25;
export const PACK_SIZE = 3;
export const PACK_UNIT = 0.1;
/** 유닛 뽑기: 1기. 계열 밀기 = 추가 포인트 → 고른 계열에서 나올 확률 */
export const UNIT_PRICE = 40;
export const FAM_PUSH = [{ cost: 10, p: 0.5 }, { cost: 25, p: 0.85 }];
/** 밀 수 있는 계열 (유닛 fam 글자에 들어 있으면 그 계열: 파스칼 "삼각→제곱"은 삼각·제곱 둘 다) */
export const UNIT_FAMS = ["중립", "2ⁿ", "소수", "제곱", "삼각", "피보"];
/** 카드함 한도: 같은 유닛 2장, 같은 주문 4장 (뽑기에서 한도에 닿은 카드는 안 나옴) */
export const UNIT_CAP = 2, SPELL_CAP = 4;
/** 골라 사기(이미 가진 카드 한 장 더): 주문, 유닛 희귀도별 값. 분해: 돌려받는 포인트 */
export const COPY_SPELL = 12, COPY_UNIT = [50, 80, 130];
export const SCRAP_SPELL = 4, SCRAP_UNIT = [12, 20, 35];
/** 덱 칸: 최대 3칸, 2·3번째 칸 값 */
export const DECK_SLOTS = 3, SLOT_PRICE = [0, 40, 80];
/** 시작 덱 조건 */
export const DECK_MIN = 6, DECK_MAX = 12;

export interface Meta {
  v: number;
  points: number;
  /** 카드함: 카드 id → 장수 */
  owned: Record<string, number>;
  /** 시작 덱 (카드 id 목록, 카드함 장수 안에서) */
  deck: string[];
  /** 기록 */
  runs: number; wins: number; best: number;
  /** 뽑기 한도에 세는 장수 (계열이 모두 한도에 닿으면 그 계열은 0으로 초기화). 없으면 owned로 채움 */
  got?: Record<string, number>;
  /** 도전 과제: 이룬 과제 id, 누적 기록 (src/ui4/challenges.ts) */
  ach?: string[]; life?: import("./challenges").Life;
  /** 덱 칸: 산 칸 수(1~DECK_SLOTS), 칸마다 저장한 덱, 지금 칸 (deck은 지금 칸의 덱) */
  slots?: number; decks?: string[][]; slot?: number;
}

/** 원정 하나의 기록 (전투가 끝날 때마다 더한다) */
export interface RunRecord {
  kills: number; elites: number; bosses: number; battles: number;
  turns: number; unitsLost: number; damage: number; won?: boolean; hpLeft?: number;
}
export const emptyRecord = (): RunRecord => ({ kills: 0, elites: 0, bosses: 0, battles: 0, turns: 0, unitsLost: 0, damage: 0 });

/** 점수 항목: [이름, 점수] */
export function scoreOf(r: RunRecord): [string, number][] {
  const out: [string, number][] = [];
  out.push([`쓰러뜨린 적 ${r.kills}`, r.kills]);
  if (r.elites) out.push([`⚔ 쓰러뜨린 정예 ${r.elites}`, r.elites * 8]);
  if (r.bosses) out.push([`쓰러뜨린 막 우두머리 ${r.bosses}`, r.bosses * 12]);
  if (r.won) out.push(["원정 완주", 30]);
  // 빠르기: 전투당 4턴보다 빨리 끝낸 만큼
  const speed = Math.max(0, Math.round((r.battles * 4 - r.turns) / 2));
  if (speed) out.push([`속도 (전투 ${r.battles}회 · ${r.turns}턴)`, speed]);
  // 깔끔함: 유닛을 덜 잃을수록
  const clean = Math.max(0, 10 - 2 * r.unitsLost);
  if (r.battles && clean) out.push([`전투 손실 (쓰러진 유닛 ${r.unitsLost})`, clean]);
  // 지휘관: 입은 피해가 적을수록 (완주했을 때만)
  if (r.won) out.push([`지휘관 피해 ${r.damage}`, Math.max(0, 15 - 5 * r.damage)]);
  return out.filter(([, v]) => v > 0);
}
export const total = (items: [string, number][]) => items.reduce((a, [, v]) => a + v, 0);

export function freshMeta(c: V4Content): Meta {
  const owned: Record<string, number> = {};
  for (const id of c.starter) owned[id] = (owned[id] ?? 0) + 1;
  return { v: META_VERSION, points: 0, owned, deck: [...c.starter], runs: 0, wins: 0, best: 0 };
}
export function loadMeta(c: V4Content, key = META_KEY): Meta {
  try {
    const d = JSON.parse(localStorage.getItem(key) ?? "null") as Meta | null;
    if (d && d.v === META_VERSION) {
      // 없어진 카드 정리, 시작 덱이 기본 카드를 잃지 않게
      const known = (id: string) => !!(c.units[id] || c.spells[id]);
      for (const id of Object.keys(d.owned)) if (!known(id)) delete d.owned[id];
      for (const id of c.starter) d.owned[id] = Math.max(d.owned[id] ?? 0, c.starter.filter((x) => x === id).length);
      d.deck = d.deck.filter(known);
      if (deckProblem(c, d, d.deck)) d.deck = [...c.starter];
      if (d.decks) d.decks = d.decks.map((k) => (deckProblem(c, d, k.filter(known)) ? [...c.starter] : k.filter(known)));
      return d;
    }
  } catch { /* 깨진 저장 */ }
  return freshMeta(c);
}
export function saveMeta(m: Meta, key = META_KEY) {
  try { localStorage.setItem(key, JSON.stringify(m)); } catch { /* 저장 불가 */ }
}

/** 시작 덱이 쓸 수 없으면 이유 */
export function deckProblem(c: V4Content, m: Meta, deck: string[]): string | null {
  if (deck.length < DECK_MIN) return `덱은 ${DECK_MIN}장 이상이어야 합니다.`;
  if (deck.length > DECK_MAX) return `덱은 ${DECK_MAX}장 이하여야 합니다.`;
  if (!deck.some((id) => c.units[id])) return "유닛을 1장 이상 넣으세요.";
  if (unitCostSum(c, deck) > c.rules.commandStart) return `유닛 지휘력 합은 ${c.rules.commandStart} 이하여야 합니다.`;
  for (const id of new Set(deck)) if (deck.filter((x) => x === id).length > (m.owned[id] ?? 0)) return "카드함에 있는 수보다 많이 넣을 수 없습니다.";
  return null;
}

/** 희귀도: 유닛은 지휘력 1 = 보통, 2 = 고급, 3~4 = 희귀. 주문은 보통 */
export function rarity(c: V4Content, id: string): 0 | 1 | 2 {
  const u = c.units[id];
  if (!u) return 0;
  return u.cost >= 3 ? 2 : u.cost === 2 ? 1 : 0;
}
export const RARITY_NAME = ["보통", "고급", "희귀"];
const RARITY_W = [70, 24, 6];

const unitPool = (c: V4Content) => Object.keys(c.units).filter((id) => !c.units[id].base && !id.endsWith("_ctrl"));
const spellPool = (c: V4Content) => Object.keys(c.spells).filter((id) => !id.endsWith("_ctrl"));
const pick = <T>(a: T[], rnd: () => number) => a[Math.floor(rnd() * a.length)];
export const inUnitFam = (c: V4Content, id: string, fam: string) => (fam === "중립" ? c.units[id].fam === "중립" : c.units[id].fam.includes(fam));
/** 한도에 세는 장수 */
export function gotOf(m: Meta, id: string): number {
  m.got ??= Object.fromEntries(Object.entries(m.owned).map(([k, v]) => [k, v]));
  return m.got[id] ?? 0;
}
export const capOf = (c: V4Content, id: string) => (c.units[id] ? UNIT_CAP : SPELL_CAP);
const open = (c: V4Content, m: Meta, id: string) => gotOf(m, id) < capOf(c, id);
/** 계열의 유닛이 모두 한도에 닿았으면 그 계열 한도를 초기화. 초기화한 계열 이름들 */
export function resetFullFams(c: V4Content, m: Meta): string[] {
  const out: string[] = [];
  for (const f of UNIT_FAMS) {
    const ids = unitPool(c).filter((id) => inUnitFam(c, id, f));
    if (ids.length && ids.every((id) => !open(c, m, id))) { for (const id of ids) m.got![id] = 0; out.push(f); }
  }
  const sp = spellPool(c);
  if (sp.every((id) => !open(c, m, id))) for (const id of sp) m.got![id] = 0;
  return out;
}
const give = (m: Meta, id: string) => { m.owned[id] = (m.owned[id] ?? 0) + 1; m.got![id] = (m.got![id] ?? 0) + 1; };
/** 희귀도 가중치로 유닛 하나 (후보에 그 희귀도가 없으면 후보 아무거나) */
function rollUnit(c: V4Content, cand: string[], rnd: () => number): string {
  let r = rnd() * 100, tier = 0;
  while (tier < 2 && r >= RARITY_W[tier]) { r -= RARITY_W[tier]; tier++; }
  const t = cand.filter((id) => rarity(c, id) === tier);
  return pick(t.length ? t : cand, rnd);
}

/** 카드 팩 3장: 한 장마다 10%로 유닛, 아니면 주문. 포인트가 모자라면 null */
export function openPack(c: V4Content, m: Meta, key = META_KEY, rnd: () => number = Math.random): string[] | null {
  if (m.points < PACK_PRICE) return null;
  m.points -= PACK_PRICE;
  const out: string[] = [];
  for (let i = 0; i < PACK_SIZE; i++) {
    resetFullFams(c, m);
    const id = rnd() < PACK_UNIT ? rollUnit(c, unitPool(c).filter((x) => open(c, m, x)), rnd) : pick(spellPool(c).filter((x) => open(c, m, x)), rnd);
    out.push(id);
    give(m, id);
  }
  saveMeta(m, key);
  return out;
}
/** 유닛 뽑기 값 (push: FAM_PUSH 번호, 없으면 −1) */
export const unitPullPrice = (push: number) => UNIT_PRICE + (FAM_PUSH[push]?.cost ?? 0);
/** 유닛 1기 뽑기. fam과 push를 주면 그 확률로 그 계열에서 */
export function pullUnit(c: V4Content, m: Meta, fam: string | null, push: number, key = META_KEY, rnd: () => number = Math.random): string | null {
  const price = unitPullPrice(fam ? push : -1);
  if (m.points < price) return null;
  m.points -= price;
  resetFullFams(c, m);
  const all = unitPool(c).filter((id) => open(c, m, id));
  const famPool = fam ? all.filter((id) => inUnitFam(c, id, fam)) : [];
  const id = famPool.length && rnd() < (FAM_PUSH[push]?.p ?? 0) ? rollUnit(c, famPool, rnd) : rollUnit(c, all, rnd);
  give(m, id);
  saveMeta(m, key);
  return id;
}

/* ── 포인트 사용처: 골라 사기, 분해, 덱 칸 ── */

/** 한 장 더 사는 값 (null = 살 수 없음: 하나도 없거나 한도만큼 가짐) */
export function copyPrice(c: V4Content, m: Meta, id: string): number | null {
  const have = m.owned[id] ?? 0;
  if (!have || have >= capOf(c, id)) return null;
  return c.units[id] ? COPY_UNIT[rarity(c, id)] : COPY_SPELL;
}
export function buyCopy(c: V4Content, m: Meta, id: string, key = META_KEY): boolean {
  const p = copyPrice(c, m, id);
  if (p === null || m.points < p) return false;
  m.points -= p;
  m.owned[id]++;
  saveMeta(m, key);
  return true;
}
/** 덱 칸 전부에서 이 카드를 가장 많이 넣은 장수 (분해해도 이만큼은 남아야) */
const deckNeed = (m: Meta, id: string) => Math.max(...[m.deck, ...(m.decks ?? [])].map((k) => k.filter((x) => x === id).length));
/** 분해로 받는 포인트 (null = 분해 불가: 덱에 다 쓰거나 기본 카드 장수만 남음) */
export function scrapValue(c: V4Content, m: Meta, id: string): number | null {
  const have = m.owned[id] ?? 0;
  const keep = Math.max(deckNeed(m, id), c.starter.filter((x) => x === id).length);
  if (have <= keep) return null;
  return c.units[id] ? SCRAP_UNIT[rarity(c, id)] : SCRAP_SPELL;
}
export function scrap(c: V4Content, m: Meta, id: string, key = META_KEY): boolean {
  const v = scrapValue(c, m, id);
  if (v === null) return false;
  m.owned[id]--;
  m.points += v;
  saveMeta(m, key);
  return true;
}
/** 덱 칸 목록 (지금 칸에는 m.deck을 씀) */
export function deckSlots(m: Meta): string[][] {
  const n = m.slots ?? 1, cur = m.slot ?? 0;
  const ks = m.decks ?? [];
  return Array.from({ length: n }, (_, i) => (i === cur ? m.deck : ks[i] ?? [...m.deck]));
}
/** 덱 칸 바꾸기 (지금 덱을 제 칸에 저장하고 다른 칸을 꺼냄) */
export function switchSlot(m: Meta, i: number, key = META_KEY) {
  const n = m.slots ?? 1;
  if (i < 0 || i >= n) return;
  m.decks = deckSlots(m).map((k) => [...k]);
  m.slot = i;
  m.deck = [...m.decks[i]];
  saveMeta(m, key);
}
/** 다음 덱 칸 사기 (지금 덱을 복사해서 새 칸으로) */
export function buySlot(m: Meta, key = META_KEY): boolean {
  const n = m.slots ?? 1;
  if (n >= DECK_SLOTS || m.points < SLOT_PRICE[n]) return false;
  m.points -= SLOT_PRICE[n];
  m.decks = deckSlots(m).map((k) => [...k]);
  m.decks.push([...m.deck]);
  m.slots = n + 1;
  saveMeta(m, key);
  return true;
}
