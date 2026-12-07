import { describe, expect, it } from "vitest";
import { playCard, useSkill } from "../src/core/battle";
import { createRng } from "../src/core/rng";
import { newRun, restUpgrade, rollCards, shopUpgrade, upgradeTo } from "../src/core/run";
import { loadRun, serializeRun } from "../src/core/save";
import type { BattleState, UnitCardDef } from "../src/core/types";
import { validateContent } from "../src/core/validate";
import { buildContent, P_OPTS } from "../src/data/tension";
import { UPGRADES } from "../src/data/upgrades";
import { arena } from "./helpers";

const C = buildContent(P_OPTS);
const setBoard = (s: BattleState, vals: number[]) => {
  s.board = vals.map((n) => ({ n, from: "ally" as const }));
};

describe("고유 강화 로스터", () => {
  it("검사 통과, 5코스트는 강화 없음, 나머지는 모두 1~2단계", () => {
    expect(validateContent(C)).toEqual([]);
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
  it("고르기 기술: 가우스+는 원래 수를 남긴다", () => {
    const s = arena(C, ["gauss+"], ["f1_even"]);
    setBoard(s, [5]);
    expect(useSkill(C, s, "u100", undefined, { pay: [0] }).ok).toBe(true);
    expect(s.board.map((b) => b.n)[0]).toBe(5);
    expect(s.board.length).toBe(2);
  });
  it("2단계: 짝수 기사++는 짝수 1개로 보호막 2, 생명 6", () => {
    expect((C.cards["even++"] as UnitCardDef).hp).toBe(6);
    const s = arena(C, ["even++"], ["f1_even"]);
    setBoard(s, [4]);
    expect(useSkill(C, s, "u100").ok).toBe(true);
    expect(s.field[0].status.armor).toBe(2);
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
