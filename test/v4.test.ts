import { describe, expect, it } from "vitest";
import { facesOf, lucasSplit, nextTerm, zeckendorfOk } from "../src/core/v4/nums";
import { attack, createBattle, endTurn, payOptions, place, playSpell, retreat, summon, useSkill } from "../src/core/v4/battle";
import { BASE, adjusted } from "../src/data/v4";

describe("v4 식 주사위", () => {
  it("면 목록", () => {
    expect(facesOf("2*k@4")).toEqual([2, 4, 6, 8]);
    expect(facesOf("(k+1)^2@4")).toEqual([4, 9, 16, 25]);
    expect(facesOf("6*k-1@4")).toEqual([5, 11, 17, 23]);
    expect(facesOf("prime(k)@6")).toEqual([2, 3, 5, 7, 11, 13]);
    expect(facesOf("fib(k)@6")).toEqual([1, 2, 3, 5, 8, 13]);
    expect(facesOf("tri(k+3)@4")).toEqual([10, 15, 21, 28]);
    expect(facesOf("lucas(k)@6")).toEqual([1, 3, 4, 7, 11, 18]);
    expect(facesOf("2^k-1@4")).toEqual([1, 3, 7, 15]);
  });
  it("모든 로스터 주사위가 풀린다", () => {
    for (const u of Object.values(BASE.units)) expect(facesOf(u.dice).length).toBeGreaterThan(0);
    for (const e of Object.values(adjusted().enemies)) expect(facesOf(e.dice).length).toBeGreaterThan(0);
  });
  it("계열 연산", () => {
    expect(lucasSplit(7)).toEqual([2, 5]);
    expect(lucasSplit(18)).toEqual([5, 13]);
    expect(nextTerm("tri", 3)).toBe(6);
    expect(nextTerm("fib", 3)).toBe(5);
    expect(nextTerm("prime", 3)).toBe(5);
    expect(zeckendorfOk([89, 34, 3, 1])).toBe(true);
    expect(zeckendorfOk([5, 8])).toBe(false);
  });
});

describe("v4 전투", () => {
  const c = BASE;
  it("나누기 공격과 쓰러짐", () => {
    const { s } = createBattle(c, { deck: ["sangaji"], enemies: ["drifter"], seed: 1, commanderHp: 3 });
    expect(s.hand.length).toBe(1);
    summon(c, s, s.hand[0].uid);
    const u = s.field[0];
    u.pending = [{ v: 6 }];
    attack(c, s, u.uid, 0, "e0");
    expect(s.enemies[0].def).toBe(4);
    u.pending = [{ v: 4 }];
    attack(c, s, u.uid, 0, "e0");
    expect(s.phase).toBe("won");
  });
  it("굴린 수는 산판에 들어가고 지어서 공격한다", () => {
    const { s } = createBattle(c, { deck: ["sumstrike"], enemies: ["knight17"], seed: 1, commanderHp: 3 });
    s.board = [8, 6, 3].map((n, i) => ({ id: 100 + i, n, from: "ally" as const }));
    s.enemies[0].def = 17;
    const pay = payOptions(s, c.spells.sumstrike.cost).find((p) => p.length === 3)!;
    const r = playSpell(c, s, s.hand[0].uid, { pay, target: "e0" });
    expect(typeof r).not.toBe("string");
    expect(s.phase).toBe("won");
    expect([...s.hand, ...s.discard, ...s.draw].some((h) => h.id === "sumstrike")).toBe(false); // 소멸
  });
  it("기술은 AP를 쓰고 같은 유닛은 두 번 못 쓴다", () => {
    const { s } = createBattle(c, { deck: ["sangaji", "splitter"], enemies: ["giant"], seed: 2, commanderHp: 3 });
    for (const h of [...s.hand]) summon(c, s, h.uid);
    s.ap = 3;
    const u = s.field.find((x) => x.id === "splitter")!;
    u.pending = [{ v: 6 }];
    const r = useSkill(c, s, u.uid, { pay: [0], roll: [u.uid, 0], pick: 2 });
    expect(typeof r).not.toBe("string");
    expect(u.pending.map((p) => p.v)).toEqual([2, 3]);
    expect(s.ap).toBe(2);
    expect(useSkill(c, s, u.uid, { pay: [0], roll: [u.uid, 0], pick: 2 })).toBe("이 유닛은 이번 턴에 이미 기술을 사용함");
  });
  it("진영이 비면 지휘관을 친다", () => {
    const { s } = createBattle(c, { deck: [], enemies: ["drifter"], seed: 3, commanderHp: 3 });
    endTurn(c, s);
    expect(s.commander.hp).toBe(2);
  });
  it("맞힐 유닛이 없어도 진영에 유닛이 있으면 지휘관은 안전", () => {
    const { s } = createBattle(c, { deck: ["sangaji"], enemies: ["evensoldier"], seed: 3, commanderHp: 3 });
    summon(c, s, s.hand[0].uid);
    s.field[0].def = 9;
    endTurn(c, s);
    expect(s.commander.hp).toBe(3);
  });
});

describe("v4 출격 규칙", () => {
  const c = BASE;
  it("퇴각한 유닛은 그 턴에 다시 출격할 수 없다", () => {
    const { s } = createBattle(c, { deck: ["sangaji"], enemies: ["giant"], seed: 1, commanderHp: 3 });
    const uid = s.hand[0].uid;
    summon(c, s, uid);
    expect(retreat(c, s, s.field[0].uid)).toBeNull();
    expect(typeof summon(c, s, uid)).toBe("string");
    endTurn(c, s);
    if (s.hand.some((h) => h.uid === uid)) expect(typeof summon(c, s, uid)).not.toBe("string");
  });
  it("첫 패에는 유닛이 하나 이상", () => {
    const deck = ["sangaji", ...Array(12).fill("merge")];
    for (let seed = 1; seed <= 200; seed++) {
      const { s } = createBattle(c, { deck, enemies: ["drifter"], seed, commanderHp: 3 });
      expect(s.hand.some((h) => c.units[h.id])).toBe(true);
    }
  });
});

describe("v4 수 고정", () => {
  const c = BASE;
  it("고정된 수는 밀려나지 않고 적이 없애지 못한다", () => {
    const { s } = createBattle(c, { deck: ["pin"], enemies: ["mulknight"], seed: 1, commanderHp: 3 });
    s.board = [50, 1, 2].map((n, i) => ({ id: 200 + i, n, from: "ally" as const }));
    const r = playSpell(c, s, s.hand[0].uid, { pay: [1], x: 200 });
    expect(typeof r).not.toBe("string");
    expect(s.board.find((b) => b.n === 50)?.pin).toBe(true);
    endTurn(c, s); // 곱셈 기사: 가장 큰 수를 없앰 → 고정된 50은 남음
    expect(s.board.some((b) => b.n === 50)).toBe(true);
    for (let k = 0; k < 10; k++) place(c, s, 3, "ally", []);
    expect(s.board.some((b) => b.n === 50)).toBe(true);
  });
});

describe("v4 분노 주사위", () => {
  it("조건이 맞으면 평소 공격 뒤 분노 주사위로 한 번 더", async () => {
    const { rageReady } = await import("../src/core/v4/battle");
    const c = JSON.parse(JSON.stringify(BASE));
    c.enemies.drifter.rage = { when: { kind: "every", n: 1 }, dice: "12*k@1" };
    const { s } = createBattle(c, { deck: ["sangaji"], enemies: ["drifter"], seed: 1, commanderHp: 3 });
    expect(rageReady(c, s, s.enemies[0])).toBe(true);
    const ev = endTurn(c, s);
    expect(ev.some((e) => e.t === "rage")).toBe(true);
    // 진영이 비어 있으니 평소 공격 + 분노 = 지휘관 −2
    expect(s.commander.hp).toBe(1);
  });
  it("맞으면 분노: 이번 턴에 방어 수가 줄었을 때만", async () => {
    const { rageReady } = await import("../src/core/v4/battle");
    const c = JSON.parse(JSON.stringify(BASE));
    const { s } = createBattle(c, { deck: ["sangaji"], enemies: ["giant"], seed: 1, commanderHp: 3 });
    expect(rageReady(c, s, s.enemies[0])).toBe(false);
    s.enemies[0].def /= 2;
    expect(rageReady(c, s, s.enemies[0])).toBe(true);
  });
});

describe("v4 분노 주사위 풀", () => {
  it("진영의 유닛을 맞힐 수 있는 주사위를 고른다", async () => {
    const { rageDice, summon: sm, faces: fc } = await import("../src/core/v4/battle");
    const c = JSON.parse(JSON.stringify(BASE));
    c.ragePool = ["[4,8,16]", "[9,27]"];
    const { s } = createBattle(c, { deck: ["evenknight"], enemies: ["drifter"], seed: 1, commanderHp: 3 });
    sm(c, s, s.hand[0].uid); // 짝수 기사 방어 45 = 3²·5 → 짝수 면은 못 맞힘
    const d = rageDice(c, s, s.enemies[0])!;
    expect(fc(d).some((f: number) => 45 % f === 0)).toBe(true);
  });
});

describe("v4 구역 후보", () => {
  it("구역을 다 써 가도 후보가 나오고 정예는 많아야 1개", async () => {
    const { zoneOptions } = await import("../src/core/v4/run");
    const { createRng } = await import("../src/core/rng");
    const rng = createRng(3);
    for (let act = 1; act <= 3; act++) for (let i = 0; i < 300; i++) {
      const used = BASE.zones!.filter((z) => z.act === act && z.kind === "zone").slice(0, i % 4).map((z) => z.id);
      const o = zoneOptions(BASE, rng, act, used);
      expect(o.length).toBeGreaterThanOrEqual(2);
      expect(o.filter((z) => z.kind === "elite").length).toBeLessThanOrEqual(1);
      expect(new Set(o).size).toBe(o.length);
    }
  });
});

describe("v4 일격", () => {
  it("산가지 일격: 산판의 수 ±1로 공격, 턴당 1번, AP를 씀", async () => {
    const { useStrike } = await import("../src/core/v4/battle");
    const { s } = createBattle(BASE, { deck: ["sangaji"], enemies: ["ghost13"], seed: 1, commanderHp: 3 });
    summon(BASE, s, s.hand[0].uid);
    place(BASE, s, 12, "ally", []);
    const i = s.board.findIndex((b) => b.n === 12);
    s.ap = 5;
    const u = s.field[0];
    const r = useStrike(BASE, s, u.uid, { pay: [i], sign: 1, target: "e0" });
    expect(typeof r).not.toBe("string");
    expect(s.enemies.length).toBe(0);
    expect(s.ap).toBe(4);
  });
  it("분해공 일격: 합성수를 두 인수로 두 번 공격", async () => {
    const { useStrike } = await import("../src/core/v4/battle");
    const { s } = createBattle(BASE, { deck: ["splitter"], enemies: ["giant"], seed: 1, commanderHp: 3 });
    summon(BASE, s, s.hand[0].uid);
    place(BASE, s, 15, "ally", []);
    s.ap = 5;
    const r = useStrike(BASE, s, s.field[0].uid, { pay: [s.board.findIndex((b) => b.n === 15)], target: "e0" });
    expect(typeof r).not.toBe("string");
    expect(s.enemies[0].def).toBe(720 / 15);
    expect(useStrike(BASE, s, s.field[0].uid, { pay: [0], target: "e0" })).toBe("이 유닛은 이번 턴에 이미 일격을 사용함");
  });
});

import { expOf } from "../src/core/v4/battle";
describe("페르마 제왕 지수 상한", () => {
  it("expOf", () => { expect(expOf(15420, 257)).toBe(1); expect(expOf(15420 * 257 ** 4, 257)).toBe(5); expect(expOf(60, 257)).toBe(0); });
});
