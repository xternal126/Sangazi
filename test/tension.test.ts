import { describe, expect, it } from "vitest";
import { attack, chargeBroken, chargeIn, endTurn, enemyIntent, playCard, redraw, startPlayerTurn, useSkill } from "../src/core/battle";
import { payCandidates, place } from "../src/core/board";
import type { BattleState } from "../src/core/types";
import { buildContent, FULL_OPTS } from "../sim/tension-content";
import { arena } from "./helpers";

const C = buildContent(FULL_OPTS);
const ns = (s: BattleState) => s.board.map((b) => b.n);
const setBoard = (s: BattleState, vals: number[], from: "ally" | "enemy" = "ally") => {
  s.board = vals.map((n) => ({ n, from }));
};
const give = (s: BattleState, id: string) => {
  const uid = 500 + s.hand.length;
  s.hand.push({ uid, id });
  return uid;
};

describe("새 비용", () => {
  it("대상 약수·n의 약수·메르센 수", () => {
    const s = arena(C, [], ["f1_even"]);
    setBoard(s, [4, 5, 6, 7, 14, 15]);
    expect(payCandidates(s, { kind: "targetDivisor", count: 1, min: 2 }, s.enemies[0]).map((x) => x[0])).toEqual([0, 2]);
    expect(payCandidates(s, { kind: "divisorOf", n: 28, count: 2 })).toEqual([[0, 3], [0, 4], [3, 4]]);
    expect(payCandidates(s, { kind: "class", cls: "mersenne", count: 1, min: 3 })).toEqual([[3], [5]]);
  });
});

describe("유닛 기술", () => {
  it("턴당 1회, 공격과 별개 (free)", () => {
    const s = arena(C, ["sangaji"], ["f1_even"]);
    setBoard(s, [12, 15]);
    expect(useSkill(C, s, "u100").ok).toBe(true);
    expect(ns(s)).toEqual([12]); // 가장 큰 10 이상 연소
    expect(s.field[0].dmgUp).toBe(1);
    expect(useSkill(C, s, "u100").ok).toBe(false);
    expect(attack(C, s, "u100", s.enemies[0].uid).ok).toBe(true);
  });
  it("replace 모드: 기술을 쓰면 그 턴 공격 불가", () => {
    const c = buildContent({ ...FULL_OPTS, skillMode: "replace" });
    const s = arena(c, ["sangaji"], ["f1_even"]);
    setBoard(s, [12]);
    expect(useSkill(c, s, "u100").ok).toBe(true);
    expect(attack(c, s, "u100", s.enemies[0].uid).ok).toBe(false);
  });
  it("소인수분해: 대상의 약수를 연소해 피해 1", () => {
    const s = arena(C, ["factor"], ["f1_even"]);
    setBoard(s, [5, 4]);
    const hp = s.enemies[0].hp;
    expect(useSkill(C, s, "u100", s.enemies[0].uid).ok).toBe(true);
    expect(s.enemies[0].hp).toBe(hp - 1);
    expect(ns(s)).toEqual([5]);
  });
  it("효과가 없으면 쓰이지 않는다 (라마누잔 곱이 999 초과)", () => {
    const s = arena(C, ["ramanujan"], ["f1_even"]);
    setBoard(s, [100, 200]);
    expect(useSkill(C, s, "u100").ok).toBe(false);
    expect(s.field[0].skillUsed).toBeFalsy();
  });
  it("측량사: 다음 공격 주사윗값 +1이 산판에 들어간다", () => {
    const s = arena(C, ["surveyor"], ["f1_even"]);
    setBoard(s, [6]);
    useSkill(C, s, "u100");
    attack(C, s, "u100", s.enemies[0].uid);
    const ev = s.board[s.board.length - 1].n;
    expect(ev).toBeGreaterThanOrEqual(2);
    expect(s.field[0].status.rollPlus).toBeUndefined();
  });
});

describe("턴 종료 공명과 적금", () => {
  it("브라마굽타: 산판 3개 이하면 모든 적 피해 1", () => {
    const s = arena(C, ["brahma"], ["f1_even", "f1_odd"]);
    setBoard(s, [1, 2]);
    endTurn(C, s);
    expect(s.enemies.map((e) => e.hp)).toEqual([2, 2]);
  });
  it("적금: 셋이 남으면 다음 턴 2장 더", () => {
    const s = arena(C, [], ["f1_even"]);
    s.drawPile = Array.from({ length: 10 }, (_, i) => ({ uid: 900 + i, id: "insight" }));
    setBoard(s, [3, 4, 5]);
    expect(playCard(C, s, give(s, "pledge")).ok).toBe(true);
    expect(s.board.every((b) => b.pin)).toBe(true);
    endTurn(C, s);
    expect(s.hand.length).toBe(C.rules.drawPerTurn + 2);
  });
});

describe("밀려날 때", () => {
  it("유클리드: 제곱수가 밀려나면 보호막 +1, 되새김으로 되찾기", () => {
    const s = arena(C, ["euclid"], ["f1_even"]);
    for (const n of [9, 2, 3, 5, 6, 7, 8, 10]) place(C, s, n, "ally", []);
    place(C, s, 11, "ally", []);
    expect(s.field[0].status.armor).toBe(1);
    setBoard(s, [...ns(s).slice(1), 4]);
    expect(playCard(C, s, give(s, "recall")).ok).toBe(true);
    expect(ns(s)).toContain(9);
  });
});

describe("새 적", () => {
  it("망각: 6개 이상이면 오래된 수 2개 제거", () => {
    const s = arena(C, [], ["f3_forget"]);
    s.enemies[0].status.stunned = false;
    setBoard(s, [1, 2, 3, 4, 5, 6]);
    endTurn(C, s);
    expect(ns(s).slice(0, 2)).not.toEqual([1, 2]);
  });
});

describe("새 유닛 기술", () => {
  it("유클리드: 두 수의 최대공약수, 페르마: 다음 소수, 산학자: 고정 (연소 안 함)", () => {
    const s = arena(C, ["euclid", "fermat", "sanhak"], ["f1_even"]);
    setBoard(s, [12, 18]);
    expect(useSkill(C, s, "u100", undefined, { pay: [0, 1] }).ok).toBe(true);
    expect(ns(s)).toEqual([6]);
    s.field[0].skillUsed = false;
    setBoard(s, [8]);
    expect(useSkill(C, s, "u101").ok).toBe(true);
    expect(ns(s)).toEqual([11]);
    setBoard(s, [5]);
    expect(useSkill(C, s, "u102").ok).toBe(true);
    expect(s.board[0]).toMatchObject({ n: 5, pin: true });
  });
});

describe("확장 카드", () => {
  const X = buildContent({ ...FULL_OPTS, moreCards: true });
  it("나눗셈·콜라츠 한 걸음·세제곱 주문", () => {
    const s = arena(X, [], ["f1_even"]);
    setBoard(s, [12, 3]);
    expect(playCard(X, s, give(s, "division")).ok).toBe(true);
    expect(ns(s)).toEqual([4]);
    setBoard(s, [5]);
    expect(playCard(X, s, give(s, "collatz_step")).ok).toBe(true);
    expect(ns(s)).toEqual([16]);
    setBoard(s, [3]);
    expect(playCard(X, s, give(s, "cubing")).ok).toBe(true);
    expect(ns(s)).toEqual([27]);
  });
  it("모나드 기술: 1을 연소해 다음 공격 반드시 명중", () => {
    const s = arena(X, ["monad"], ["f1_sentry"]);
    setBoard(s, [1, 7]);
    expect(useSkill(X, s, "u100").ok).toBe(true);
    expect(ns(s)).toEqual([7]);
    const hp = s.enemies[0].hp;
    attack(X, s, "u100", s.enemies[0].uid);
    expect(s.enemies[0].hp).toBe(hp - 2);
  });
  it("콜라츠: 턴 시작에 가장 큰 수를 한 걸음", () => {
    const s = arena(X, ["collatz"], ["f1_even"]);
    s.enemies[0].status.stunned = true;
    setBoard(s, [3, 16]);
    endTurn(X, s);
    expect(ns(s)).toContain(8);
  });
});

describe("돌격", () => {
  const X = buildContent({ ...FULL_OPTS, enemyBuff: { charge: "all", every: 2 } });
  it("주기마다 도발을 무시하고 지휘관 직격, 생명을 깎으면 저지", () => {
    const s = arena(X, ["even"], ["f1_sentry"]);
    const e = s.enemies[0];
    expect(chargeIn(s, e)).toBe(1);
    expect(enemyIntent(s, e).kind).toBe("unit");
    endTurn(X, s);
    expect(chargeIn(s, e)).toBe(0);
    s.field[0].status.taunt = true;
    expect(enemyIntent(s, e)).toMatchObject({ kind: "commander", charge: true });
    e.hp -= 1;
    expect(chargeBroken(e)).toBe(true);
    expect(enemyIntent(s, e).kind).toBe("unit");
    const hp = s.commander.hp;
    e.hp += 1;
    endTurn(X, s);
    expect(s.commander.hp).toBe(hp - e.dmg);
  });
});

describe("AP", () => {
  const c = buildContent(FULL_OPTS);
  c.rules.ap = { max: 3, gain: 1, skill: [1, 2], redraw: 2 };
  c.rules.redraw = 4;
  it("첫 턴 0, 턴마다 1씩 최대 3", () => {
    const s = arena(c, ["sangaji"], ["f1_even"]);
    expect(s.ap).toBe(0);
    for (const want of [1, 2, 3, 3]) {
      startPlayerTurn(c, s, []);
      expect(s.ap).toBe(want);
    }
  });
  it("기술 1번째 1AP, 2번째 2AP, 같은 유닛은 한 번", () => {
    const s = arena(c, ["sangaji", "sangaji"], ["f1_even"]);
    s.ap = 3;
    setBoard(s, [12, 15, 18]);
    expect(useSkill(c, s, "u100").ok).toBe(true);
    expect(s.ap).toBe(2);
    expect(useSkill(c, s, "u100").ok).toBe(false);
    expect(useSkill(c, s, "u101").ok).toBe(true);
    expect(s.ap).toBe(0);
  });
  it("패 돌리기 2AP: 손패를 덱에 섞고 4장", () => {
    const s = arena(c, [], ["f1_even"]);
    s.drawPile = Array.from({ length: 8 }, (_, i) => ({ uid: 300 + i, id: "twice" }));
    give(s, "twice");
    s.ap = 1;
    expect(redraw(c, s).ok).toBe(false);
    s.ap = 2;
    const r = redraw(c, s);
    expect(r.ok).toBe(true);
    expect(s.hand.length).toBe(4);
    expect(s.drawPile.length).toBe(5);
    expect(s.ap).toBe(0);
    expect(redraw(c, s).ok).toBe(false);
  });
});
