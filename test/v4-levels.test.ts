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

import { createBattle, endTurn, summon } from "../src/core/v4/battle";
describe("쓰러진 유닛 사라짐", () => {
  it("rules.fallen = gone 이면 버린 더미로 가지 않는다", () => {
    const c = JSON.parse(JSON.stringify(BASE));
    c.rules.fallen = "gone";
    c.units.sangaji.def = 2;
    c.enemies.x = { id: "x", name: "x", floor: 1, def: 999999, dice: "[2]", diceLabel: "2" };
    const { s } = createBattle(c, { deck: ["sangaji", "sangaji", "sangaji", "sangaji", "sangaji"], enemies: ["x"], seed: 1, commanderHp: 3 });
    const h = s.hand.find((x) => x.id === "sangaji")!;
    summon(c, s, h.uid);
    endTurn(c, s);
    expect(s.fallen?.length).toBe(1);
    expect(s.discard.some((x) => x.uid === h.uid)).toBe(false);
  });
});

describe("적 공격 빼기·관통", () => {
  const setup = (rules: object) => {
    const c = JSON.parse(JSON.stringify(BASE));
    Object.assign(c.rules, rules);
    c.units.sangaji.def = 9;
    c.enemies.x = { id: "x", name: "x", floor: 1, def: 999999, dice: "[4]", diceLabel: "4" };
    const { s } = createBattle(c, { deck: ["sangaji", "sangaji", "sangaji", "sangaji", "sangaji"], enemies: ["x"], seed: 1, commanderHp: 3 });
    summon(c, s, s.hand[0].uid);
    return { c, s };
  };
  it("못 나누면 빼기: 9 − 4 = 5, 다음 턴 5 − 4 = 1 → 쓰러짐, 관통이면 지휘관 −1", () => {
    const { c, s } = setup({ enemyMiss: "subtract", pierce: true });
    endTurn(c, s);
    expect(s.field[0].def).toBe(5);
    endTurn(c, s);
    expect(s.field.length).toBe(0);
    expect(s.commander.hp).toBe(2);
  });
  it("기본은 빗나감", () => {
    const { c, s } = setup({});
    endTurn(c, s);
    expect(s.field[0].def).toBe(9);
  });
});

describe("빼기 기믹", () => {
  it("subtract가 붙은 적만 뺀다", () => {
    const c = JSON.parse(JSON.stringify(BASE));
    expect(c.enemies.lord.subtract).toBe(true);
    c.units.sangaji.def = 9;
    c.enemies.x = { id: "x", name: "x", floor: 1, def: 999999, dice: "[4]", diceLabel: "4", subtract: true };
    const { s } = createBattle(c, { deck: ["sangaji", "sangaji", "sangaji", "sangaji", "sangaji"], enemies: ["x"], seed: 1, commanderHp: 3 });
    summon(c, s, s.hand[0].uid);
    endTurn(c, s);
    expect(s.field[0].def).toBe(5);
  });
});

describe("토끼 사육사 일격 (다음 피보나치)", () => {
  it("2 → 3, 3 → 5, 8 → 13", () => {
    expect(builtValue("nextFib", [2])).toBe(3);
    expect(builtValue("nextFib", [3])).toBe(5);
    expect(builtValue("nextFib", [8])).toBe(13);
  });
});
