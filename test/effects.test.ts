import { describe, expect, it } from "vitest";
import { conditionHolds, conditionProb, triggerProb } from "../src/core/effects";
import type { UnitCardDef } from "../src/core/types";
import { CONTENT } from "../src/data";

const E = CONTENT.effects;

describe("눈의 성질 조건", () => {
  it("조건 판정", () => {
    expect(conditionHolds("prime", 2, 6)).toBe(true);
    expect(conditionHolds("prime", 1, 6)).toBe(false);
    expect(conditionHolds("even", 4, 6)).toBe(true);
    expect(conditionHolds("square", 4, 6)).toBe(true);
    expect(conditionHolds("square", 1, 6)).toBe(true);
    expect(conditionHolds("high", 5, 6)).toBe(true); // 6×0.75=4.5 초과
    expect(conditionHolds("high", 4, 6)).toBe(false);
    expect(conditionHolds("fibonacci", 8, 12)).toBe(true);
  });
  it("조건 확률", () => {
    expect(conditionProb("prime", ["1d6"])).toBeCloseTo(3 / 6);
    expect(conditionProb("high", ["1d4"])).toBeCloseTo(1 / 4);
    expect(conditionProb("square", ["1d6"])).toBeCloseTo(2 / 6);
  });
});

describe("효과 발동", () => {
  it("대상에 거는 효과(마비)는 명중이 필요", () => {
    // 1d4 vs 7: 명중은 1뿐, 1은 소수 아님 → 마비 0%
    expect(triggerProb(E.prime_stun, ["1d4"], 7)).toBe(0);
    // 1d4 vs 6: 명중 1,2,3 중 소수 2,3 → 50%
    expect(triggerProb(E.prime_stun, ["1d4"], 6)).toBeCloseTo(0.5);
  });
  it("명중 무관 효과는 빗나가도 발동", () => {
    expect(triggerProb(E.prime_extra, ["1d6"], 7)).toBeCloseTo(0.5);
    expect(triggerProb(E.even_two, ["1d8"], 7)).toBeCloseTo(0.5);
  });
  it("공명 피해는 명중이 필요", () => {
    expect(triggerProb(E.odd_res, ["1d6"], 7)).toBeCloseTo(1 / 6); // 1만 명중·홀수
  });
  it("임시 로스터 유닛 효과의 조건 발동률이 20% 이상", () => {
    for (const c of Object.values(CONTENT.cards)) {
      if (c.type !== "unit") continue;
      for (const id of (c as UnitCardDef).effects) {
        if (E[id].at) continue; // 턴 시작·상시 효과
        const p = conditionProb(E[id].when, [c.die]);
        expect(p, `${c.name} ${id}`).toBeGreaterThanOrEqual(0.2);
      }
    }
  });
});
