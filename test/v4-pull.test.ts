import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { freshMeta, gotOf, resetFullFams, SPELL_CAP, UNIT_CAP, inUnitFam, openPack, pullUnit, unitPullPrice, PACK_PRICE, PACK_SIZE, UNIT_PRICE } from "../src/ui4/meta";

let seed = 1;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
const rich = () => { const m = freshMeta(BASE); m.points = 1e6; return m; };

describe("카드 뽑기", () => {
  it("카드 팩은 3장, 유닛은 드물다", () => {
    const m = rich();
    let units = 0, n = 0;
    for (let i = 0; i < 300; i++) { const p = openPack(BASE, m, "t", rnd)!; expect(p.length).toBe(PACK_SIZE); n += p.length; units += p.filter((id) => BASE.units[id]).length; }
    expect(units / n).toBeGreaterThan(0.05);
    expect(units / n).toBeLessThan(0.16);
    expect(m.points).toBe(1e6 - 300 * PACK_PRICE);
  });
  it("유닛 뽑기는 1기, 계열 밀기", () => {
    const m = rich();
    let hit = 0;
    for (let i = 0; i < 400; i++) { const id = pullUnit(BASE, m, "소수", 1, "t", rnd)!; expect(BASE.units[id]).toBeTruthy(); if (inUnitFam(BASE, id, "소수")) hit++; }
    expect(hit / 400).toBeGreaterThan(0.8);
    expect(unitPullPrice(-1)).toBe(UNIT_PRICE);
    expect(unitPullPrice(1)).toBeGreaterThan(UNIT_PRICE);
  });
  it("포인트가 모자라면 못 뽑는다", () => {
    const m = freshMeta(BASE);
    expect(pullUnit(BASE, m, null, 0, "t")).toBeNull();
    expect(openPack(BASE, m, "t")).toBeNull();
  });
  it("한도: 유닛 2장·주문 4장, 계열이 모두 차면 초기화", () => {
    const m = rich();
    for (let i = 0; i < 200; i++) pullUnit(BASE, m, null, 0, "t", rnd);
    for (let i = 0; i < 200; i++) openPack(BASE, m, "t", rnd);
    for (const id of Object.keys(m.owned)) expect(gotOf(m, id)).toBeLessThanOrEqual(BASE.units[id] ? UNIT_CAP : SPELL_CAP);
    const f = Object.keys(BASE.units).filter((id) => !BASE.units[id].base && inUnitFam(BASE, id, "피보"));
    for (const id of f) m.got![id] = UNIT_CAP;
    expect(resetFullFams(BASE, m)).toContain("피보");
    for (const id of f) expect(gotOf(m, id)).toBe(0);
  });
});
