import { describe, expect, it } from "vitest";
import { distribution, roll, stepFace, sumRange } from "../src/core/dice";
import { divisorsInRange, hitProb, hittingSums, judge, Transform } from "../src/core/judge";
import { createRng } from "../src/core/rng";

describe("약수 판정", () => {
  it("합이 방어 수의 약수면 명중", () => {
    expect(judge(3, 12)).toBe(true);
    expect(judge(5, 12)).toBe(false);
    expect(judge(31, 31)).toBe(true);
    expect(judge(0, 12)).toBe(false);
    expect(judge(-2, 12)).toBe(false);
  });
  it("방어 수가 크다고 단단한 게 아니다: 약수가 많을수록 쉽다", () => {
    expect(hitProb(["1d12"], 60)).toBeGreaterThan(hitProb(["1d12"], 7));
    expect(hitProb(["1d4"], 12)).toBe(1);
  });
  it("작은 주사위가 강하다", () => {
    for (const def of [7, 13, 30, 31, 60]) expect(hitProb(["1d4"], def)).toBeGreaterThanOrEqual(hitProb(["1d20"], def));
  });
  it("정확한 확률", () => {
    expect(hitProb(["1d6"], 7)).toBeCloseTo(1 / 6);
    expect(hitProb(["1d6"], 12)).toBeCloseTo(5 / 6);
    expect(hitProb(["2d6"], 12)).toBeCloseTo((1 + 2 + 3 + 5 + 1) / 36); // 2,3,4,6,12
  });
  it("사정거리 안 약수", () => {
    expect(divisorsInRange(["1d8"], 36)).toEqual([1, 2, 3, 4, 6]);
    expect(divisorsInRange(["2d6"], 36)).toEqual([2, 3, 4, 6, 9, 12]);
  });
});

describe("1의 만능열쇠", () => {
  it("주사위 하나는 어떤 방어 수든 최소 1/면 확률로 명중", () => {
    for (const f of [4, 6, 8, 12, 20])
      for (const def of [2, 7, 31, 97, 127, 1000]) expect(hitProb([`1d${f}`], def)).toBeGreaterThanOrEqual(1 / f - 1e-12);
  });
  it("주사위가 둘 이상이면 1을 잃는다: 작은 소수를 못 맞힘", () => {
    expect(hitProb(["1d4", "1d4"], 31)).toBe(0);
    expect(hitProb(["1d6", "1d4"], 13)).toBe(0);
    expect(sumRange(["1d4", "1d4"]).min).toBe(2);
  });
});

describe("판정 변환은 명중 집합을 넓히기만 한다", () => {
  const all: Transform[][] = [["minPrimeMultiple"], ["notCoprime"], ["minPrimeMultiple", "notCoprime"]];
  it("모든 합·방어 수에 대해 기본 명중 ⊆ 변환 명중", () => {
    for (const ts of all)
      for (let def = 1; def <= 300; def++)
        for (let sum = -2; sum <= 60; sum++) if (judge(sum, def)) expect(judge(sum, def, ts)).toBe(true);
  });
  it("확률도 줄지 않는다", () => {
    for (const ts of all)
      for (const dice of [["1d4"], ["1d6"], ["1d12"], ["2d6"]])
        for (let def = 1; def <= 120; def++) expect(hitProb(dice, def, ts)).toBeGreaterThanOrEqual(hitProb(dice, def) - 1e-12);
  });
  it("실제로 넓힌다", () => {
    // 1d12 vs 25: 기본은 1,5 / 최소 소인수(5)의 배수로 10 추가
    expect(hittingSums(["1d12"], 25, ["minPrimeMultiple"])).toEqual([1, 5, 10]);
    expect(hittingSums(["1d6"], 12, ["notCoprime"])).toEqual([1, 2, 3, 4, 6]);
    expect(hitProb(["1d12"], 9, ["notCoprime"])).toBeGreaterThan(hitProb(["1d12"], 9));
  });
});

describe("주사위", () => {
  it("분포 합 = 전체 경우의 수", () => {
    const d = distribution(["2d6", "1d4+1"]);
    expect(d.total).toBe(144);
    expect(Math.min(...d.weights.keys())).toBe(4);
  });
  it("면 단계 변경과 한계", () => {
    expect(stepFace("1d8", -1)).toBe("1d6");
    expect(stepFace("1d4", -1)).toBe("1d4"); // 하한 d4
    expect(stepFace("1d4", -1, 2)).toBe("1d3");
    expect(stepFace("1d20", 1)).toBe("1d20");
    expect(stepFace("1d6+1", 1)).toBe("1d8+1");
  });
  it("시드가 같으면 같은 굴림", () => {
    const a = createRng(42), b = createRng(42);
    const ra = Array.from({ length: 20 }, () => roll(["1d20"], a).sum);
    const rb = Array.from({ length: 20 }, () => roll(["1d20"], b).sum);
    expect(ra).toEqual(rb);
    expect(new Set(ra).size).toBeGreaterThan(5);
  });
});
