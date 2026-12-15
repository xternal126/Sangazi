import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { AXIOMS, axiomWeight, withRules } from "../src/data/v4/axioms";
import { attack, createBattle, endTurn, rageReady, summon } from "../src/core/v4/battle";

const setup = (rules: object, unitDice = "[4]", enemyDice = "[7]", def = 64) => {
  const c = JSON.parse(JSON.stringify(BASE));
  Object.assign(c.rules, rules);
  c.units.sangaji.dice = unitDice;
  c.enemies.x = { id: "x", name: "x", floor: 1, def, dice: enemyDice, diceLabel: "?" };
  const { s } = createBattle(c, { deck: Array(6).fill("sangaji"), enemies: ["x"], seed: 3, commanderHp: 3 });
  return { c, s };
};

describe("공리", () => {
  it("무게 합·적용", () => {
    expect(AXIOMS.length).toBe(15);
    expect(axiomWeight(["equality", "peano"])).toBe(4);
    const c = withRules(BASE, "hell", ["infinity", "associative", "parallel"]);
    expect(c.rules.boardSize).toBe(6);
    expect(c.rules.fieldSize).toBe(2);
    expect(c.spells.merge.cost!.count).toBe(3);
    expect(c.enemies.drifter.def).toBe(BASE.enemies.drifter.def * 6);
    expect(BASE.rules.boardSize).toBe(8); // 원본은 그대로
  });
  it("배중률: 회피 확률 1이면 나눠떨어져도 빗나감", () => {
    const { c, s } = setup({ evade: 1 });
    summon(c, s, s.hand[0].uid);
    const ev = attack(c, s, s.field[0].uid, 0, "e0");
    expect(Array.isArray(ev) && ev.some((e) => e.t === "evade")).toBe(true);
    expect(s.enemies[0].def).toBe(64);
  });
  it("항등원: 1을 굴리면 산판에 안 쌓임", () => {
    const { c, s } = setup({ dropOnes: true }, "[1]");
    const n = s.board.length;
    summon(c, s, s.hand[0].uid);
    expect(s.board.length).toBe(n);
    expect(s.field[0].pending.length).toBe(0);
  });
  it("닫힘: 적 턴 끝에 산판 수 하나 삭제", () => {
    const a = setup({}), b = setup({ leak: true });
    summon(a.c, a.s, a.s.hand[0].uid); summon(b.c, b.s, b.s.hand[0].uid);
    endTurn(a.c, a.s); endTurn(b.c, b.s);
    expect(b.s.board.length).toBe(a.s.board.length - 1);
  });
  it("연속성: 3턴마다 분노가 2턴마다로", () => {
    const { c, s } = setup({ rageEasy: true });
    c.enemies.x.rage = { when: { kind: "every", n: 3 } };
    s.turn = 2;
    expect(rageReady(c, s, s.enemies[0])).toBe(true);
  });
  it("코시 수렴: 안 맞은 적은 가장 작은 소인수만큼 회복", () => {
    const { c, s } = setup({ regen: true });
    s.enemies[0].def = 16; s.enemies[0].turnDef = 16;
    endTurn(c, s);
    expect(s.enemies[0].def).toBe(32);
  });
});

describe("노름꾼 동전 기믹", () => {
  it("앞면이면 방어 수가 늘고(원래 값까지), 뒷면이면 다음 턴 AP +1", async () => {
    const { BASE } = await import("../src/data/v4");
    const { createBattle, endTurn } = await import("../src/core/v4/battle");
    let heads = 0, tails = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const { s } = createBattle(BASE, { deck: ["sangaji"], enemies: ["gambler1"], seed, commanderHp: 99 });
      s.enemies[0].def = 66; // 4356 / 66 = 66
      const ap0 = s.ap;
      endTurn(BASE, s);
      if (s.enemies[0].def === 132) heads++;
      else { expect(s.enemies[0].def).toBe(66); expect(s.ap).toBe(Math.min(BASE.rules.ap.max, ap0 + BASE.rules.ap.gain) + 1); tails++; }
    }
    expect(heads).toBeGreaterThan(5);
    expect(tails).toBeGreaterThan(5);
  });
});
