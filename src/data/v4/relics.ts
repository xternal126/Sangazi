/** 유물: 원정 내내 붙는 패시브 (docs/relics.md). 효과는 c.rules.relics의 id로 battle.ts가 걸고, 규칙형은 여기서 내용물을 고친다 */
import type { V4Content } from "../../core/v4/types";

export type RelicTier = "common" | "rare" | "boss";
export interface RelicDef {
  id: string; name: string; tier: RelicTier; text: string;
  /** 우두머리 유물의 대가 */ cost?: string;
  /** 내용물 고치기 (전투 규칙) */ rules?: (c: V4Content) => void;
}

const R = (r: RelicDef) => r;
export const RELICS: RelicDef[] = [
  // ── 일반 ──
  R({ id: "abacusbox", name: "주판 상자", tier: "common", text: "전투 시작 시 산판에 1 두 개를 놓음" }),
  R({ id: "brush", name: "붓통", tier: "common", text: "첫 턴 AP +1", rules: (c) => { c.rules.ap.start = (c.rules.ap.start ?? 0) + 1; } }),
  R({ id: "wideboard", name: "넓은 산판", tier: "common", text: "산판 칸 +1", rules: (c) => { c.rules.boardSize += 1; } }),
  R({ id: "nail", name: "고정 못", tier: "common", text: "전투마다 처음 산판에 놓인 내 수(굴림·상시 능력)를 고정함" }),
  R({ id: "evenscale", name: "짝수 저울", tier: "common", text: "내 턴 종료 시, 산판의 같은 2ⁿ 둘을 합쳐 2ⁿ⁺¹로 만듦" }),
  R({ id: "sieve", name: "체", tier: "common", text: "내 턴 종료 시, 산판의 1을 모두 없애고 하나당 1냥을 얻음" }),
  R({ id: "pouch", name: "엽전 꾸러미", tier: "common", text: "전투에서 이길 때마다 냥 +6" }),
  R({ id: "herb", name: "약초", tier: "common", text: "1·2막 우두머리를 쓰러뜨리면 최대 ♥ +1 (회복도 +1)" }),
  // ── 희귀 ──
  R({ id: "mersenne", name: "메르센 노트", tier: "rare", text: "턴당 1회 무료: 산판의 2ⁿ(4 이상) 1개 → 2ⁿ−1",
    rules: (c) => { (c.rules.freeCasts ??= []).push({ id: "mersenne", name: "메르센 노트", text: "2ⁿ → 2ⁿ−1", cost: { fam: "pow2", count: 1, min: 4 }, ops: [{ op: "addPlus", n: -1 }] }); } }),
  R({ id: "fermat", name: "페르마 노트", tier: "rare", text: "턴당 1회 무료: 산판의 2ⁿ 1개 → 2ⁿ+1",
    rules: (c) => { (c.rules.freeCasts ??= []).push({ id: "fermat", name: "페르마 노트", text: "2ⁿ → 2ⁿ+1", cost: { fam: "pow2", count: 1 }, ops: [{ op: "addPlus", n: 1 }] }); } }),
  R({ id: "famstamp", name: "계열 도장", tier: "rare", text: "한 턴에 같은 계열 수(2ⁿ·소수·제곱·삼각·피보)로 두 번 적중하면 AP +1 (턴당 1회)" }),
  R({ id: "primecell", name: "소수 칸", tier: "rare", text: "턴마다 처음 산판에 놓인 내 소수를 고정함 (하나만 유지)" }),
  R({ id: "squareruler", name: "제곱자", tier: "rare", text: "주문·기술로 만든 제곱수(4 이상)를 고정함 (하나만 유지)" }),
  R({ id: "twinmirror", name: "쌍둥이 거울", tier: "rare", text: "산판에 이미 있는 수를 다시 놓으면 하나를 더 놓음 (턴당 1회)" }),
  // ── 우두머리 ──
  R({ id: "goldabacus", name: "황금 주판", tier: "boss", text: "AP 최대 +2, 매 턴 AP +1", cost: "최대 체력 −2",
    rules: (c) => { c.rules.ap.max += 2; c.rules.ap.gain += 1; } }),
  R({ id: "infiniteboard", name: "무한 산판", tier: "boss", text: "산판 칸 +4", cost: "매 턴 뽑는 카드 −1",
    rules: (c) => { c.rules.boardSize += 4; c.rules.drawPerTurn -= 1; } }),
  R({ id: "fourth", name: "넷째 자리", tier: "boss", text: "진영 칸 +1", cost: "적이 첫 차례에 한 번 더 굴림",
    rules: (c) => { c.rules.fieldSize += 1; c.rules.firstEnemyExtra = (c.rules.firstEnemyExtra ?? 0) + 1; } }),
  R({ id: "gausspencil", name: "가우스의 연필", tier: "boss", text: "둘째 턴부터 턴 시작 시, 산판의 가장 작은 두 수를 합쳐 하나로 만듦", cost: "다시 뽑기 AP +1",
    rules: (c) => { c.rules.ap.redraw += 1; } }),
  R({ id: "crown", name: "산가지 왕관", tier: "boss", text: "손패 최대 +2, 매 턴 카드 1장 추가로 뽑음", cost: "상점 가격 +50%",
    rules: (c) => { c.rules.handMax += 2; c.rules.drawPerTurn += 1; } }),
];
export const RELIC: Record<string, RelicDef> = Object.fromEntries(RELICS.map((r) => [r.id, r]));
export const RELIC_PRICE = { common: 70, rare: 110 };

/** 유물을 붙인 내용물 (원본은 그대로) */
export function withRelics(base: V4Content, ids: string[]): V4Content {
  if (!ids.length) return base;
  const c: V4Content = { ...base, rules: JSON.parse(JSON.stringify(base.rules)) };
  c.rules.relics = [...ids];
  for (const id of ids) RELIC[id]?.rules?.(c);
  return c;
}

/** 후보 n개: 가진 것 빼고. tiers에서 고른다 (희귀는 rareChance 확률로 섞임) */
export function relicOptions(rand: () => number, owned: string[], tiers: RelicTier[], n: number): string[] {
  const pool = RELICS.filter((r) => tiers.includes(r.tier) && !owned.includes(r.id)).map((r) => r.id);
  const out: string[] = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}
