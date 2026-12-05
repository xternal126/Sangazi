import { describe, expect, it } from "vitest";
import { CONTENT, ENCOUNTERS, STARTER_DECK } from "../src/data";
import { deckOf, simBattle } from "../sim/battle";
import { Encounters, simRun } from "../sim/expedition";

describe("시뮬레이터", () => {
  it("봇 전투는 끝나고, 같은 시드면 같은 결과", () => {
    const a = simBattle(CONTENT, deckOf(STARTER_DECK), ENCOUNTERS.early[0], 30, 30, 5);
    const b = simBattle(CONTENT, deckOf(STARTER_DECK), ENCOUNTERS.early[0], 30, 30, 5);
    expect(a).toEqual(b);
    expect(a.turns).toBeGreaterThan(0);
  });
  it("원정 시뮬이 돈다", () => {
    const r = simRun(CONTENT, ENCOUNTERS as Encounters, STARTER_DECK, 1);
    expect(typeof r.win).toBe("boolean");
    expect(r.deck.length).toBeGreaterThanOrEqual(STARTER_DECK.length);
  });
});
