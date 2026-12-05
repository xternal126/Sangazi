import { describe, expect, it } from "vitest";
import { attack, endTurn, playCard } from "../src/core/battle";
import { boardSize, payCandidates, place } from "../src/core/board";
import type { BattleState, BoardNum } from "../src/core/types";
import { CONTENT } from "../src/data";
import { arena, fixedEnemy, fixedUnit, testContent } from "./helpers";

const C = CONTENT;
const ns = (s: BattleState) => s.board.map((b) => b.n);
const setBoard = (s: BattleState, vals: number[], from: BoardNum["from"] = "ally") => {
  s.board = vals.map((n) => ({ n, from }));
};
/** 손패에 주문을 넣고 uid를 돌려준다 */
const give = (s: BattleState, id: string) => {
  const uid = 500 + s.hand.length;
  s.hand.push({ uid, id });
  return uid;
};

describe("산판 칸", () => {
  it("가득 차면 가장 오래된 수가 밀려난다, 고정된 수는 남는다", () => {
    const s = arena(C, [], ["f1_even"]);
    for (let i = 1; i <= 8; i++) place(C, s, i, "ally", []);
    s.board[0].pin = true;
    place(C, s, 9, "ally", []);
    expect(ns(s)).toEqual([1, 3, 4, 5, 6, 7, 8, 9]);
  });
  it("범위 밖의 수는 놓이지 않는다", () => {
    const s = arena(C, [], ["f1_even"]);
    expect(place(C, s, 1000, "ally", [])).toBe(false);
    expect(place(C, s, 0, "ally", [])).toBe(false);
  });
  it("판 압착기가 살아 있는 동안 −1칸", () => {
    const s = arena(C, [], ["f2_press"]);
    expect(boardSize(C, s)).toBe(C.rules.boardSize - 1);
  });
});

describe("비용 후보", () => {
  const s = arena(C, [], ["f1_even"]);
  it("계열·쌍·연속·합", () => {
    setBoard(s, [4, 3, 5, 4, 8, 13]);
    expect(payCandidates(s, { kind: "class", cls: "prime", count: 2 }).length).toBe(3);
    expect(payCandidates(s, { kind: "class", cls: "prime", count: 3, distinct: true }).length).toBe(1);
    expect(payCandidates(s, { kind: "pair" })).toEqual([[0, 3]]);
    expect(payCandidates(s, { kind: "twin" })).toEqual([[1, 2]]);
    expect(payCandidates(s, { kind: "run", len: 3 })).toEqual([[1, 0, 2]]);
    expect(payCandidates(s, { kind: "fibRun", len: 3 })).toEqual([[1, 2, 4], [2, 4, 5]]);
    expect(payCandidates(s, { kind: "sum", min: 20 })[0].length).toBe(2);
    expect(payCandidates(s, { kind: "all", min: 7 })).toEqual([]);
  });
  it("봉인된 수는 낼 수 없다", () => {
    setBoard(s, [7]);
    s.board[0].seal = "e1";
    expect(payCandidates(s, { kind: "class", cls: "prime", count: 1 })).toEqual([]);
  });
});

describe("주문", () => {
  it("비용을 못 내면 쓸 수 없다", () => {
    const s = arena(C, ["sangaji"], ["f1_even"]);
    const uid = give(s, "bless");
    expect(playCard(C, s, uid, s.field[0].uid).ok).toBe(false);
    setBoard(s, [2, 3]);
    expect(playCard(C, s, uid, s.field[0].uid).ok).toBe(true);
    expect(s.board).toEqual([]);
    expect(s.field[0].effects).toContain("prime_extra");
  });
  it("배가: 낸 2의 거듭제곱만큼 (큰 수부터)", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [2, 8, 3]);
    playCard(C, s, give(s, "double"), s.enemies[0].uid);
    expect(s.enemies[0].def).toBe(96);
    expect(ns(s)).toEqual([2, 3]);
  });
  it("지불할 수를 고를 수 있다 (prefer)", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [2, 8, 3]);
    playCard(C, s, give(s, "double"), s.enemies[0].uid, { prefer: [0] });
    expect(s.enemies[0].def).toBe(24);
  });
  it("분해·두 배·덧셈·제곱", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [12]);
    playCard(C, s, give(s, "factorize"));
    expect(ns(s)).toEqual([2, 2, 3]);
    playCard(C, s, give(s, "twice"), undefined, { pay: [2] });
    expect(ns(s)).toEqual([2, 2, 6]);
    playCard(C, s, give(s, "sum"), undefined, { pay: [0, 2] });
    expect(ns(s)).toEqual([2, 8]);
    playCard(C, s, give(s, "squaring"), undefined, { pay: [1] });
    expect(ns(s)).toEqual([2, 64]);
  });
  it("산가지 묶음: 수는 남고 고정된다", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [5, 6, 7]);
    playCard(C, s, give(s, "bundle"));
    expect(s.board.map((b) => !!b.pin)).toEqual([true, true, false]);
  });
  it("열쇠 꺼내기: 다음 공격 합 = n, 1은 불가", () => {
    const c = testContent([], [fixedEnemy("t35", ["1d4"], { def: 35, hp: 9 })]);
    const s = arena(c, ["gauss"], ["t35"]);
    setBoard(s, [1]);
    const uid = give(s, "key");
    expect(playCard(c, s, uid, s.field[0].uid).ok).toBe(false);
    setBoard(s, [7, 1]);
    expect(playCard(c, s, uid, s.field[0].uid).ok).toBe(true);
    const r = attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(r.ok && r.events[0]).toMatchObject({ sum: 7, hit: true });
  });
  it("약분: 낸 수로 나눠떨어질 때만, 효과 없으면 소모되지 않음", () => {
    const s = arena(C, ["sangaji"], ["f1_even"]);
    setBoard(s, [7]);
    const uid = give(s, "reduce");
    expect(playCard(C, s, uid, s.field[0].uid).ok).toBe(false);
    expect(ns(s)).toEqual([7]);
    setBoard(s, [7, 12]);
    expect(playCard(C, s, uid, s.field[0].uid).ok).toBe(true);
    expect(s.field[0].def).toBe(5);
  });
  it("제곱 방패: 보호막 √n", () => {
    const s = arena(C, ["sangaji"], ["f1_even"]);
    setBoard(s, [9]);
    playCard(C, s, give(s, "sq_shield"), s.field[0].uid);
    expect(s.field[0].status.armor).toBe(3);
  });
  it("되받아치기: 적의 수만, 방어 수의 약수면 마비", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [6]);
    const uid = give(s, "counter");
    expect(playCard(C, s, uid, s.enemies[0].uid).ok).toBe(false);
    setBoard(s, [6], "enemy");
    expect(playCard(C, s, uid, s.enemies[0].uid).ok).toBe(true);
    expect(s.enemies[0].status.stunned).toBe(true);
  });
  it("체 거르기: 서로 다른 소수 셋, 모든 적 피해", () => {
    const s = arena(C, [], ["f1_even", "f1_sentry"]);
    setBoard(s, [2, 3, 3]);
    expect(playCard(C, s, give(s, "sieve_all")).ok).toBe(false);
    setBoard(s, [2, 3, 5]);
    expect(playCard(C, s, give(s, "sieve_all")).ok).toBe(true);
    expect(s.enemies.map((e) => e.hp)).toEqual([1, 2]);
    expect(s.enemies[1].status.stunned).toBe(true);
  });
  it("피보나치 나선: 피해 = 가장 작은 항 + 1, 쓰러뜨리면 승리", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [2, 3, 5]);
    playCard(C, s, give(s, "spiral"), s.enemies[0].uid);
    expect(s.phase).toBe("won");
  });
  it("정리: 전부 비우고 2장", () => {
    const s = arena(C, [], ["f1_even"]);
    s.drawPile = [{ uid: 1, id: "sangaji" }, { uid: 2, id: "sangaji" }];
    setBoard(s, [1, 2, 3, 4]);
    playCard(C, s, give(s, "cleanup"));
    expect(s.board).toEqual([]);
    expect(s.hand.length).toBe(2);
  });
});

describe("유닛 효과 (공급·변환·공명)", () => {
  const c = testContent([
    fixedUnit("dup5", "1d1+4", { effects: ["dup"] }),
    fixedUnit("fac6", "1d1+5", { effects: ["factor_roll"] }),
    fixedUnit("fib5", "1d1+4", { effects: ["fib_next"] }),
    fixedUnit("pow4", "1d1+3", { effects: ["pow_merge"] }),
    fixedUnit("twin5", "1d1+4", { effects: ["twin_place"] }),
    fixedUnit("run3", "1d1+2", { effects: ["gauss_run"], dmg: 1 }),
    fixedUnit("guard", "1d6", { effects: ["sq_guard"], def: 4, hp: 9 }),
    fixedUnit("sieve", "1d6", { effects: ["sieve_start"] }),
    fixedUnit("mers", "1d6", { effects: ["mersenne_start"] }),
  ], [fixedEnemy("big", ["1d1+3"], { def: 60, hp: 50, dmg: 2 })]);
  const atk = (s: BattleState) => attack(c, s, s.field[0].uid, s.enemies[0].uid);

  it("주판알: 이미 있는 수면 하나 더", () => {
    const s = arena(c, ["dup5"], ["big"]);
    atk(s);
    expect(ns(s)).toEqual([5]);
    endTurn(c, s);
    s.board = [{ n: 5, from: "ally" }];
    atk(s);
    expect(ns(s)).toEqual([5, 5, 5]);
  });
  it("소인수분해: 합성수 대신 소인수", () => {
    const s = arena(c, ["fac6"], ["big"]);
    atk(s);
    expect(ns(s)).toEqual([2, 3]);
  });
  it("피보나치: 이웃 항이면 다음 항", () => {
    const s = arena(c, ["fib5"], ["big"]);
    setBoard(s, [3]);
    atk(s);
    expect(ns(s)).toEqual([3, 5, 8]);
  });
  it("거듭제곱: 같은 수 둘을 합친다", () => {
    const s = arena(c, ["pow4"], ["big"]);
    setBoard(s, [8, 8]);
    atk(s);
    expect(ns(s)).toEqual([4, 16]);
  });
  it("쌍둥이: 소수의 짝", () => {
    const s = arena(c, ["twin5"], ["big"]);
    atk(s);
    expect(ns(s)).toEqual([5, 7]);
  });
  it("가우스: 연속 길이만큼 피해 +", () => {
    const s = arena(c, ["run3"], ["big"]);
    setBoard(s, [1, 2, 4]);
    const r = atk(s); // 3 → 1,2,3,4 연속 4
    expect(r.ok && r.events[0]).toMatchObject({ hit: true, damage: 4 });
  });
  it("제곱 방패병: 제곱수 2개 이상이면 받는 피해 −1", () => {
    const s = arena(c, ["guard"], ["big"]);
    setBoard(s, [9, 16]);
    endTurn(c, s); // big 합 4 → 방어 4 명중, 피해 2−1
    expect(s.field[0].hp).toBe(8);
  });
  it("턴 시작 효과: 분해, 2ⁿ−1", () => {
    const s = arena(c, ["sieve", "mers"], ["big"]);
    s.enemies[0].status.stunned = true;
    setBoard(s, [9, 16]);
    endTurn(c, s);
    expect(ns(s)).toEqual([15, 3, 3]);
  });
});

describe("적 기믹", () => {
  const c = testContent([fixedUnit("wall", "1d6", { def: 999, hp: 9 })], []);
  it("약수 도둑: 18의 약수를 먹고 생명 +1", () => {
    const s = arena(c, ["wall"], ["f1_thief"]);
    s.commander.hp = 99;
    setBoard(s, [5, 9]);
    endTurn(c, s);
    expect(ns(s)).not.toContain(9);
    expect(s.enemies[0].hp).toBe(5);
  });
  it("봉인술사: 가장 큰 수를 봉인, 쓰러지면 풀림", () => {
    const s = arena(testContent([fixedUnit("one", "1d1", { dmg: 99 })]), ["one"], ["f2_sealer"]);
    s.commander.hp = 99;
    setBoard(s, [30, 2]);
    const cc = testContent([fixedUnit("one", "1d1", { dmg: 99 })]);
    endTurn(cc, s);
    expect(s.board.find((b) => b.n === 30)?.seal).toBe(s.enemies[0].uid);
    attack(cc, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.board.some((b) => b.seal)).toBe(false);
  });
  it("페아노: 모든 수 +1", () => {
    const s = arena(c, ["wall"], ["f3_peano"]);
    s.commander.hp = 99;
    setBoard(s, [2, 3]);
    endTurn(c, s);
    expect(ns(s).slice(0, 2)).toEqual([3, 4]);
  });
  it("골드바흐: 가장 큰 짝수를 두 소수로", () => {
    const s = arena(c, ["wall"], ["f3_boss_g"]);
    s.commander.hp = 99;
    s.enemies[0].dice = ["1d1"];
    setBoard(s, [10]);
    endTurn(c, s);
    expect(ns(s)).toEqual([1, 3, 7]);
  });
  it("카마이클: 소수 p → 3p", () => {
    const s = arena(c, ["wall"], ["f2_boss_c"]);
    s.commander.hp = 99;
    s.enemies[0].dice = ["1d1"];
    setBoard(s, [7, 4]);
    endTurn(c, s);
    expect(ns(s)).toEqual([21, 4, 1]);
  });
});
