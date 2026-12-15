import { describe, expect, it } from "vitest";
import { BASE } from "../src/data/v4";
import { withLevels } from "../src/data/v4/levels";
import { createBattle, endTurn, summon } from "../src/core/v4/battle";

describe("토끼 사육사 패시브: 턴 끝에 이웃 피보나치 두 개가 있으면 다음 항", () => {
  const c = withLevels(BASE);
  const run = (id: string, nums: number[]) => {
    const { s } = createBattle(c, { deck: [id], enemies: ["giant"], seed: 3, commanderHp: 99 });
    summon(c, s, s.hand[0].uid);
    s.board = nums.map((n, i) => ({ id: 100 + i, n, from: "ally" as const }));
    s.nextId = 200;
    const ev = endTurn(c, s);
    const cut = ev.findIndex((e) => e.t === "eroll"); // 적 굴림 전(= 턴 끝 패시브)만 본다
    return ev.slice(0, cut < 0 ? ev.length : cut).filter((e) => e.t === "add").map((e) => (e as { n?: number }).n);
  };
  it("2, 3 → 5", () => expect(run("rabbit", [2, 3])).toContain(5));
  it("1, 2 → 3", () => expect(run("rabbit", [1, 2])).toContain(3));
  it("5, 8 (사이에 다른 수) → 13", () => expect(run("rabbit", [5, 4, 8])).toContain(13));
  it("강화한 토끼도 발동", () => { expect(run("rabbit+1", [2, 3])).toContain(5); expect(run("rabbit+2", [2, 3])).toContain(5); });
  it("이웃 아닌 두 수(2, 5)는 발동 안 함", () => expect(run("rabbit", [2, 5])).not.toContain(8));
});
