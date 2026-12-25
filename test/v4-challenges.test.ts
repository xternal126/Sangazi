import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { freshMeta, emptyRecord, buyCopy, copyPrice, scrap, scrapValue, buySlot, switchSlot, deckSlots, COPY_SPELL, SLOT_PRICE, DECK_SLOTS } from "../src/ui4/meta";
import { CHALLENGES, addLife, checkChallenges, famDeck, type RunCtx } from "../src/ui4/challenges";

const ctx = (o: Partial<RunCtx> = {}): RunCtx => ({ win: true, short: false, diff: "normal", boss: "lord", rec: { ...emptyRecord(), battles: 10, turns: 40, damage: 2, unitsLost: 3, kills: 30 }, deck: [...BASE.starter, "x", "y", "z"], relics: 2, weight: 3, ...o });

describe("도전 과제", () => {
  it("id가 겹치지 않는다", () => expect(new Set(CHALLENGES.map((x) => x.id)).size).toBe(CHALLENGES.length));
  it("완주하면 원정 과제를 한 번만 준다", () => {
    const m = freshMeta(BASE);
    const got = checkChallenges(BASE, m, ctx()).map((x) => x.id);
    expect(got).toContain("first_win");
    expect(got).toContain("long_win");
    expect(got).not.toContain("quick_win");
    expect(got).not.toContain("no_damage");
    const p = m.points;
    expect(p).toBeGreaterThan(0);
    expect(checkChallenges(BASE, m, ctx()).length).toBe(0);
    expect(m.points).toBe(p);
  });
  it("패배는 원정 과제를 주지 않는다", () => {
    const m = freshMeta(BASE);
    expect(checkChallenges(BASE, m, ctx({ win: false, rec: { ...emptyRecord(), damage: 0 } }))).toEqual([]);
  });
  it("누적 과제", () => {
    const m = freshMeta(BASE);
    for (let i = 0; i < 10; i++) { m.runs++; addLife(m, ctx({ win: false })); }
    const got = checkChallenges(BASE, m, null).map((x) => x.id);
    expect(got).toContain("kills300");
    expect(got).toContain("runs10");
  });
  it("계열 덱 판정", () => {
    expect(famDeck(BASE, [...BASE.starter, "sieve", "twin", "euclid"], "소수")).toBe(true);
    expect(famDeck(BASE, [...BASE.starter, "sieve", "twin", "doubler"], "소수")).toBe(false);
    expect(famDeck(BASE, [...BASE.starter, "sieve", "twin"], "소수")).toBe(false);
  });
});

describe("골라 사기 · 분해 · 덱 칸", () => {
  it("가진 카드만 한도까지 한 장 더", () => {
    const m = freshMeta(BASE); m.points = 1000;
    expect(copyPrice(BASE, m, "sieve")).toBeNull();
    expect(copyPrice(BASE, m, "merge")).toBe(COPY_SPELL);
    expect(buyCopy(BASE, m, "merge", "t")).toBe(true);
    expect(m.owned.merge).toBe(3);
    expect(m.points).toBe(1000 - COPY_SPELL);
    expect(copyPrice(BASE, m, "sangaji")).toBeNull(); // 유닛 한도 2
  });
  it("분해는 기본 카드와 덱에 넣은 장수를 남긴다", () => {
    const m = freshMeta(BASE);
    expect(scrapValue(BASE, m, "merge")).toBeNull();
    m.owned.merge = 3;
    expect(scrap(BASE, m, "merge", "t")).toBe(true);
    expect(m.owned.merge).toBe(2);
    expect(scrap(BASE, m, "merge", "t")).toBe(false);
  });
  it("덱 칸 사기와 바꾸기", () => {
    const m = freshMeta(BASE); m.points = 1000;
    expect(buySlot(m, "t")).toBe(true);
    expect(m.points).toBe(1000 - SLOT_PRICE[1]);
    switchSlot(m, 1, "t");
    m.deck.pop();
    switchSlot(m, 0, "t");
    expect(m.deck.length).toBe(BASE.starter.length);
    expect(deckSlots(m)[1].length).toBe(BASE.starter.length - 1);
    while (buySlot(m, "t"));
    expect(m.slots).toBe(DECK_SLOTS);
  });
});
