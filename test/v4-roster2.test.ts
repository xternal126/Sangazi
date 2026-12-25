import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { attack, canDivide, createBattle, endTurn, summon } from "../src/core/v4/battle";
import { planAttacks } from "../src/core/v4/plan";

const setup = (enemies: string[]) => {
  const { s } = createBattle(BASE, { deck: ["sangaji"], enemies, seed: 5, commanderHp: 99 });
  summon(BASE, s, s.hand[0].uid);
  return s;
};

describe("로스터 확장 기믹", () => {
  it("거울: 두 자리 수를 뒤집는다", () => {
    const s = setup(["mirrorfairy"]);
    s.board = [{ id: 90, n: 12, from: "ally" }, { id: 91, n: 5, from: "ally" }];
    const ev = endTurn(BASE, s);
    const m = ev.find((e) => e.t === "mirror");
    expect(m).toMatchObject({ id: 90, from: 12, to: 21 });
    expect(s.board.find((b) => b.id === 90)?.n).toBe(21);
  });
  it("소환: 3턴마다 짝수 병정, 3마리까지", () => {
    const s = setup(["drummer"]);
    for (let k = 0; k < 9 && s.phase === "player"; k++) endTurn(BASE, s);
    expect(s.enemies.filter((e) => e.id === "evensoldier").length).toBeGreaterThan(0);
    expect(s.enemies.length).toBeLessThanOrEqual(3);
    expect(new Set(s.enemies.map((e) => e.uid)).size).toBe(s.enemies.length);
  });
  it("작은 수 면역: 6 미만은 막히고 9는 통한다", () => {
    const s = setup(["gatekeeper"]);
    const e = s.enemies[0];
    expect(canDivide(BASE, e, 3)).toBe(false);
    expect(canDivide(BASE, e, 9)).toBe(true);
    const u = s.field[0];
    u.pending = [{ v: 5 }];
    const ev = attack(BASE, s, u.uid, 0, e.uid) as { t: string }[];
    expect(ev.some((x) => x.t === "immune")).toBe(true);
    expect(e.def).toBe(3465);
    u.pending = [{ v: 3 }, { v: 9 }];
    u.attacked = false;
    expect(planAttacks(s, BASE).map((p) => p[1])).toEqual([9]);
  });
});
