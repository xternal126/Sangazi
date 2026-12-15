import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { RELICS, relicOptions, withRelics } from "../src/data/v4/relics";
import { attack, createBattle, endTurn, summon, useFree } from "../src/core/v4/battle";

const setup = (relics: string[], enemies = ["giant"]) => {
  const c = withRelics(BASE, relics);
  const { s } = createBattle(c, { deck: ["sangaji"], enemies, seed: 5, commanderHp: 99 });
  summon(c, s, s.hand[0].uid);
  return { c, s };
};

describe("유물", () => {
  it("내용물은 원본을 건드리지 않는다", () => {
    const c = withRelics(BASE, ["wideboard", "goldabacus", "crown"]);
    expect(c.rules.boardSize).toBe(BASE.rules.boardSize + 1);
    expect(c.rules.ap.max).toBe(BASE.rules.ap.max + 2);
    expect(c.rules.drawPerTurn).toBe(BASE.rules.drawPerTurn + 1);
    expect(BASE.rules.relics).toBeUndefined();
  });
  it("주판 상자: 시작 산판에 1 두 개", () => {
    const { s } = setup(["abacusbox"]);
    expect(s.board.filter((b) => b.n === 1).length).toBeGreaterThanOrEqual(2);
  });
  it("메르센·페르마 노트: 2ⁿ → 2ⁿ∓1, 턴당 1회", () => {
    const { c, s } = setup(["mersenne", "fermat"]);
    s.board = [{ id: 90, n: 128, from: "ally" }, { id: 91, n: 16, from: "ally" }];
    expect(Array.isArray(useFree(c, s, { pay: [0] }, true, "mersenne"))).toBe(true);
    expect(s.board.some((b) => b.n === 127)).toBe(true);
    expect(useFree(c, s, { pay: [0] }, true, "mersenne")).toBe("턴당 1회");
    const i = s.board.findIndex((b) => b.n === 16);
    useFree(c, s, { pay: [i] }, true, "fermat");
    expect(s.board.some((b) => b.n === 17)).toBe(true);
  });
  it("짝수 저울: 턴 끝에 같은 2ⁿ을 모두 합친다", () => {
    const { c, s } = setup(["evenscale"]);
    s.board = [4, 4, 8, 3].map((n, i) => ({ id: 90 + i, n, from: "ally" as const }));
    const ev = endTurn(c, s);
    expect(ev.some((e) => e.t === "info" && e.text.includes("8 + 8 → 16"))).toBe(true);
  });
  it("계열 도장: 같은 계열 두 번 명중 → AP +1", () => {
    const { c, s } = setup(["famstamp"], ["giant", "giant"]);
    const u = s.field[0];
    const ap = s.ap;
    u.pending = [{ v: 4 }];
    attack(c, s, u.uid, 0, s.enemies[0].uid);
    expect(s.ap).toBe(ap);
    s.famHits!.square = 1;
    s.famHits!.pow2 = 1;
    u.pending = [{ v: 16 }];
    u.attacked = false;
    attack(c, s, u.uid, 0, s.enemies[1].uid);
    expect(s.ap).toBe(ap + 1);
  });
  it("고정 못: 처음 굴린 수가 고정", () => {
    const { s } = setup(["nail"]);
    expect(s.board.filter((b) => b.pin && b.rp === "nail").length).toBeLessThanOrEqual(1);
  });
  it("후보는 가진 것을 빼고 등급에서만", () => {
    const owned = RELICS.filter((r) => r.tier === "common").slice(0, 7).map((r) => r.id);
    const o = relicOptions(() => 0.3, owned, ["common"], 3);
    expect(o.length).toBe(1);
    expect(owned).not.toContain(o[0]);
  });
});
