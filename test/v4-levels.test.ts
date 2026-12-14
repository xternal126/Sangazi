import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { withLevels } from "../src/data/v4/levels";
import { poolIds, upgradable, upgradeAt } from "../src/core/v4/run";
import { builtValue } from "../src/core/v4/battle";

describe("v4 고유 강화", () => {
  const c = withLevels(BASE);
  it("단계 카드가 생기고 보상 후보에서는 빠진다", () => {
    expect(c.units["sangaji+2"].strikeText).toBe(BASE.units.sangaji.strikeText);
    expect(c.units.sangaji.next).toBe("sangaji+1");
    expect(c.units["sangaji+2"].next).toBeUndefined();
    expect(poolIds(c)).toContain("sangaji");
    expect(poolIds(c)).not.toContain("sangaji+1");
  });
  it("덱 강화", () => {
    const deck = [...c.starter];
    const ix = upgradable(c, deck);
    expect(ix.map((i) => deck[i])).toEqual(["sangaji", "splitter", "abacus"]);
    upgradeAt(c, deck, ix[0]);
    expect(deck[0]).toBe("sangaji+1");
    expect(upgradable(c, deck).map((i) => deck[i])).toContain("sangaji");
  });
  it("min", () => expect(builtValue("min", [9, 4])).toBe(4));
});
