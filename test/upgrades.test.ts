import { describe, expect, it } from "vitest";
import { endTurn, playCard, useSkill } from "../src/core/battle";
import { createRng } from "../src/core/rng";
import { newRun, restUpgrade, rollCards, shopUpgrade, upgradeTo } from "../src/core/run";
import { loadRun, serializeRun } from "../src/core/save";
import type { BattleState } from "../src/core/types";
import { validateContent } from "../src/core/validate";
import { buildContent, P_OPTS } from "../src/data/tension";
import { UPGRADES } from "../src/data/upgrades";
import { arena } from "./helpers";

// 강화 효과 시험은 AP 없이 (첫 턴 AP 0이라 기술을 못 씀). 로스터 검사는 AP 포함 전체로.
const FULL = buildContent(P_OPTS);
const C = { ...FULL, rules: { ...FULL.rules, ap: undefined } };
const setBoard = (s: BattleState, vals: number[]) => {
  s.board = vals.map((n) => ({ n, from: "ally" as const }));
};

describe("고유 강화 로스터", () => {
  it("검사 통과, 5코스트는 강화 없음, 나머지는 모두 1~2단계", () => {
    expect(validateContent(FULL)).toEqual([]);
    for (const d of Object.values(C.cards)) {
      if (d.base) continue;
      const five = d.type === "unit" && d.cost === 5;
      expect(!!d.up, d.id).toBe(!five);
      expect(UPGRADES[d.id]?.length ?? 0, d.id).toBeLessThanOrEqual(2);
    }
  });
  it("강화판은 이름에 +, 원본과 내용이 다르다", () => {
    for (const d of Object.values(C.cards)) {
      if (!d.base) continue;
      expect(d.name.endsWith("+")).toBe(true);
      const prev = C.cards[d.id.slice(0, -1)];
      const strip = (x: object) => JSON.stringify({ ...x, id: 0, name: 0, up: 0, base: 0, level: 0 });
      expect(strip(d), d.id).not.toEqual(strip(prev));
    }
  });
  it("강화판은 보상·상점에 나오지 않는다", () => {
    const rng = createRng(5);
    for (let i = 0; i < 50; i++) for (const id of rollCards(C, rng, 3, "shop")) expect(C.cards[id].base).toBeUndefined();
  });
});

describe("강화 효과", () => {
  it("도발+: 보호막 1도", () => {
    const s = arena(C, ["even"], ["f1_even"]);
    s.hand.push({ uid: 900, id: "taunt+" });
    expect(playCard(C, s, 900, s.field[0].uid).ok).toBe(true);
    expect(s.field[0].status.armor).toBe(1);
  });
  it("고르기 기술: 페르마+는 원래 수를 남긴다", () => {
    const s = arena(C, ["fermat+"], ["f1_even"]);
    setBoard(s, [8]);
    expect(useSkill(C, s, "u100", undefined, { pay: [0] }).ok).toBe(true);
    expect(s.board.map((b) => b.n)).toEqual([8, 11]);
  });
  it("짝수 기사: 짝수 3개 → 강화 2개 → 2단계는 도발까지", () => {
    const s = arena(C, ["even"], ["f1_even"]);
    setBoard(s, [4, 6]);
    expect(useSkill(C, s, "u100").ok).toBe(false);
    const t = arena(C, ["even++"], ["f1_even"]);
    setBoard(t, [4, 6]);
    expect(useSkill(C, t, "u100").ok).toBe(true);
    expect(t.field[0].status).toMatchObject({ armor: 1, taunt: true });
  });
  it("소멸 해제: 정리++는 소멸하지 않음", () => {
    expect(C.cards["cleanup+"].type === "spell" && C.cards["cleanup+"].exhaust).toBe(true);
    expect(C.cards["cleanup++"].type === "spell" && C.cards["cleanup++"].exhaust).toBeFalsy();
  });
});

describe("원정에서 강화", () => {
  it("휴식·상점 강화, 저장 뒤에도 유지, 없어진 단계는 낮은 단계로", () => {
    const run = newRun(C, 1, "normal");
    const k = run.deck.find((x) => x.id === "taunt")!;
    run.screen = "rest";
    expect(restUpgrade(C, run, k.uid).ok).toBe(true);
    expect(k.id).toBe("taunt+");
    expect(upgradeTo(C, k)).toBeNull();
    run.screen = "shop";
    run.shop = { items: [], removed: false, modded: false };
    run.gold = 100;
    const j = run.deck.find((x) => x.id === "jupan")!;
    expect(shopUpgrade(C, run, j.uid).ok).toBe(true);
    expect(run.gold).toBe(50);
    expect(shopUpgrade(C, run, k.uid).ok).toBe(false);
    const back = loadRun(C, serializeRun(run))!;
    expect(back.deck.some((x) => x.id === "jupan+")).toBe(true);
    const sang = back.deck.find((x) => x.id === "sangaji")!;
    sang.id = "sangaji+++";
    const again = loadRun(C, serializeRun(back))!;
    expect(again.deck.some((x) => x.id === "sangaji++")).toBe(true);
  });
});

describe("유닛 재설계", () => {
  it("쌍둥이: 쌍둥이 소수 쌍으로 마비와 피해 2", () => {
    const s = arena(C, ["twin"], ["f1_even"]);
    setBoard(s, [5, 7]);
    const hp = s.enemies[0].hp;
    expect(useSkill(C, s, "u100", s.enemies[0].uid).ok).toBe(true);
    expect(s.enemies[0].status.stunned).toBe(true);
    expect(s.enemies[0].hp).toBe(hp - 2);
  });
  it("유클리드: 최대공약수만큼 보호막 (최대 3)", () => {
    const s = arena(C, ["euclid"], ["f1_even"]);
    setBoard(s, [12, 18]);
    expect(useSkill(C, s, "u100", undefined, { pay: [0, 1] }).ok).toBe(true);
    expect(s.field[0].status.armor).toBe(3);
  });
  it("브라마굽타: 산판 3개 이하면 적 하나에게만 피해", () => {
    const s = arena(C, ["brahma"], ["f1_even", "f1_odd"]);
    setBoard(s, [1, 2]);
    endTurn(C, s);
    expect(s.enemies.map((e) => e.hp).reduce((a, b) => a + b)).toBe(5);
  });
});

describe("수 계열 개편", () => {
  it("측량사: 피해 1 + 남은 삼각수 개수 (최대 +2)", () => {
    const s = arena(C, ["surveyor"], ["f1_even"]);
    s.enemies[0].hp = 20;
    setBoard(s, [3, 6, 10, 15, 21]);
    expect(useSkill(C, s, "u100", s.enemies[0].uid, { pay: [0, 1] }).ok).toBe(true);
    expect(s.enemies[0].hp).toBe(20 - 3);
  });
  it("덧셈: 남은 홀수가 없으면 피해 1, 합(짝수)을 놓음", () => {
    const s = arena(C, ["even"], ["f1_even"]);
    s.enemies[0].hp = 20;
    setBoard(s, [3, 5]);
    s.hand.push({ uid: 900, id: "sum" });
    expect(playCard(C, s, 900, s.enemies[0].uid).ok).toBe(true);
    expect(s.enemies[0].hp).toBe(19);
    expect(s.board.map((b) => b.n)).toEqual([8]);
  });
  it("쌍둥이 탐색자 기술이 실제로 공격 +1회", () => {
    const s = arena(C, ["twinseek"], ["f1_even"]);
    setBoard(s, [5, 7]);
    expect(useSkill(C, s, "u100").ok).toBe(true);
    expect(s.field[0].bonus).toBe(1);
  });
});

describe("적 패턴", () => {
  it("소수 기사: 서로 다른 소수 2개를 연소해 보호막·피해 +, 다음 턴은 쉼", () => {
    const s = arena(C, ["even"], ["f3_knight"]);
    s.field[0].hp = 50;
    s.field[0].maxHp = 50;
    setBoard(s, [3, 5, 8]);
    const r = endTurn(C, s);
    expect(r.ok && r.events.some((e) => e.type === "enemySkill")).toBe(true);
    expect(s.board.map((b) => b.n)).not.toContain(3);
    expect(s.enemies[0].dmg).toBe(C.enemies.f3_knight.dmg); // 피해 +는 그 턴만
    setBoard(s, [3, 5]);
    const r2 = endTurn(C, s);
    expect(r2.ok && r2.events.some((e) => e.type === "enemySkill")).toBe(false);
  });
  it("지우개: 고른 수만 지우고, 최대 개수를 넘지 않음", () => {
    const CE = buildContent({ ...P_OPTS, eraser: { mode: "pool", n: 3 } });
    const s = arena(CE, ["even"], ["f3_knight"]);
    setBoard(s, [3, 5, 8, 9]);
    s.hand.push({ uid: 999, id: "eraser" });
    expect(playCard(CE, s, 999, undefined, { pay: [0, 1, 2, 3] }).ok).toBe(false);
    const r = playCard(CE, s, 999, undefined, { prefer: [0, 1] });
    expect(r.ok).toBe(true);
    expect(s.board.map((b) => b.n)).toEqual([8, 9]);
    const r2 = endTurn(CE, s);
    expect(r2.ok && r2.events.some((e) => e.type === "enemySkill")).toBe(false);
  });
  it("수를 먼저 써 버리면 기술이 막힌다", () => {
    const s = arena(C, ["even"], ["f3_knight"]);
    setBoard(s, [4, 8]);
    const r = endTurn(C, s);
    expect(r.ok && r.events.some((e) => e.type === "enemySkill")).toBe(false);
  });
  it("분노: 생명 절반 이하면 적 턴에 돌입, 방어 수가 바뀜", () => {
    const s = arena(C, ["even"], ["f3_ghost"]);
    const e = s.enemies[0];
    e.hp = Math.floor(e.maxHp / 2);
    const r = endTurn(C, s);
    expect(r.ok && r.events.some((x) => x.type === "rage")).toBe(true);
    expect(e.def).toBe(223);
    expect(e.raged).toBe(true);
  });
  it("분노 두 번 공격", () => {
    const s = arena(C, ["even", "even"], ["f2_knight"]);
    for (const u of s.field) (u.def = 1), (u.hp = u.maxHp = 50);
    s.enemies[0].hp = 1;
    const r = endTurn(C, s);
    expect(r.ok && r.events.filter((x) => x.type === "attack" || x.type === "commanderHit").length).toBe(2);
  });
});
