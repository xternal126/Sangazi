import { describe, expect, it } from "vitest";
import { attack, createBattle, endTurn, enemyIntent, playCard, retreat } from "../src/core/battle";
import { validateContent } from "../src/core/validate";
import type { BattleState, CardInstance } from "../src/core/types";
import { CONTENT, FLOORS, STARTER_DECK } from "../src/data";
const ENCOUNTERS = FLOORS[0];
import { arena, fixedEnemy, fixedUnit, testContent } from "./helpers";

const deckOf = (ids: string[]): CardInstance[] => ids.map((id, i) => ({ uid: i + 1, id }));

describe("로스터 검사", () => {
  it("로스터가 설계 원칙 검사를 통과", () => {
    expect(validateContent(CONTENT)).toEqual([]);
  });
  it("대상 방향이 틀린 주문을 잡아낸다", () => {
    const bad = testContent([{ type: "spell", id: "bad", name: "bad", rarity: 0, target: "ally", pay: { kind: "free" }, ops: [{ op: "growDie" }], text: "" }]);
    expect(validateContent(bad).length).toBe(1);
  });
});

describe("전투 시작과 턴", () => {
  it("매 턴 5장, 산판은 비어서 시작", () => {
    const { state: s } = createBattle(CONTENT, { deck: deckOf(STARTER_DECK), enemies: ["f1_sentry"], commander: { hp: 99, maxHp: 99 }, seed: 3 });
    expect(s.hand.length).toBe(5);
    expect(s.board).toEqual([]);
    endTurn(CONTENT, s);
    expect(s.hand.length).toBe(5);
  });
  it("같은 시드면 같은 전투 (재현 가능)", () => {
    const run = (seed: number) => {
      const { state: s } = createBattle(CONTENT, { deck: deckOf(STARTER_DECK), enemies: ENCOUNTERS.early[0], commander: { hp: 30, maxHp: 30 }, seed });
      simpleBot(s);
      return JSON.stringify(s);
    };
    expect(run(7)).toBe(run(7));
    expect(run(7)).not.toBe(run(8));
  });
  it("상태는 JSON으로 저장·복원해도 이어서 진행된다", () => {
    const { state: s } = createBattle(CONTENT, { deck: deckOf(STARTER_DECK), enemies: ENCOUNTERS.early[1], commander: { hp: 30, maxHp: 30 }, seed: 11 });
    endTurn(CONTENT, s);
    const copy = JSON.parse(JSON.stringify(s)) as BattleState;
    simpleBot(s);
    simpleBot(copy);
    expect(JSON.stringify(copy)).toBe(JSON.stringify(s));
  });
});

describe("출격·공격·퇴각", () => {
  const c = testContent([fixedUnit("u2", "1d1+1", { effects: ["prime_extra"] }), fixedUnit("u5", "1d1+4")], [fixedEnemy("t12", ["1d1+4"], { def: 12, hp: 10 })]);

  it("출격은 비용 없이 진영 3칸까지", () => {
    const { state: s } = createBattle(c, { deck: deckOf(["sangaji", "sangaji", "sangaji", "sangaji", "sangaji"]), enemies: ["t12"], commander: { hp: 30, maxHp: 30 }, seed: 1 });
    const uids = s.hand.map((k) => k.uid);
    for (let i = 0; i < 3; i++) expect(playCard(c, s, uids[i]).ok).toBe(true);
    expect(playCard(c, s, uids[3]).ok).toBe(false);
  });
  it("명중하면 피해, 빗나가도 굴린 수는 산판에 놓인다", () => {
    const s = arena(c, ["u2", "u5"], ["t12"]);
    const e = s.enemies[0];
    const r1 = attack(c, s, s.field[1].uid, e.uid); // 5는 12의 약수 아님
    expect(r1.ok && r1.events[0]).toMatchObject({ hit: false, sum: 5 });
    const r2 = attack(c, s, s.field[0].uid, e.uid); // 2는 약수
    expect(r2.ok && r2.events[0]).toMatchObject({ hit: true, damage: 1 });
    expect(e.hp).toBe(9);
    expect(s.board.map((b) => b.n)).toEqual([5, 2]);
  });
  it("유닛마다 턴당 1번, 소수→추가 공격은 최대 2회", () => {
    const s = arena(c, ["u2", "u5"], ["t12"]);
    let n = 0;
    while (attack(c, s, s.field[0].uid, s.enemies[0].uid).ok) n++;
    expect(n).toBe(3);
    expect(attack(c, s, s.field[1].uid, s.enemies[0].uid).ok).toBe(true);
    expect(attack(c, s, s.field[1].uid, s.enemies[0].uid).ok).toBe(false);
  });
  it("퇴각은 공격 대신, HP를 들고 손패로", () => {
    const s = arena(c, ["u5", "u5"], ["t12"]);
    const u = s.field[0];
    u.hp = 2;
    expect(retreat(c, s, u.uid).ok).toBe(true);
    expect(s.field.length).toBe(1);
    const card = s.hand.find((k) => k.uid === u.cardUid)!;
    playCard(c, s, card.uid);
    expect(s.field[1].hp).toBe(2);
    expect(attack(c, s, s.field[1].uid, s.enemies[0].uid).ok).toBe(false); // 이번 턴 공격은 썼음
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(retreat(c, s, s.field[0].uid).ok).toBe(false); // 공격한 유닛은 퇴각 불가
  });
});

describe("적의 의도와 행동", () => {
  const c = testContent(
    [fixedUnit("easy", "1d6", { def: 12 }), fixedUnit("hard", "1d6", { def: 7 }), fixedUnit("lock", "1d6", { def: 13 })],
    [fixedEnemy("e4", ["1d4"], { def: 999 }), fixedEnemy("e22", ["1d1+1", "1d1+1"], { def: 999, dmg: 3 })],
  );
  it("가장 맞히기 쉬운 유닛을 노린다", () => {
    const s = arena(c, ["hard", "easy"], ["e4"]);
    expect(enemyIntent(s, s.enemies[0])).toMatchObject({ kind: "unit", target: s.field[1].uid, prob: 1 });
  });
  it("도발이 있으면 그 유닛만 노린다", () => {
    const s = arena(c, ["hard", "easy"], ["e4"]);
    s.field[0].status.taunt = true;
    expect(enemyIntent(s, s.enemies[0])).toMatchObject({ kind: "unit", target: s.field[0].uid });
  });
  it("맞힐 유닛이 없으면 지휘관 직격, 굴린 수는 적의 수로 놓인다", () => {
    const s = arena(c, ["lock"], ["e22"]); // 합 4는 13의 약수 아님
    expect(enemyIntent(s, s.enemies[0]).kind).toBe("commander");
    endTurn(c, s);
    expect(s.commander.hp).toBe(27);
    expect(s.board).toEqual([{ n: 4, from: "enemy" }]);
  });
  it("지휘관이 쓰러지면 패배", () => {
    const s = arena(c, [], ["e22"]);
    s.commander.hp = 3;
    endTurn(c, s);
    expect(s.phase).toBe("lost");
  });
});

describe("상태 효과", () => {
  const c = testContent(
    [fixedUnit("stunner", "1d1+1", { effects: ["prime_stun"], def: 13 }), fixedUnit("poisoner", "1d1", { effects: ["hit_poison"], def: 13 }), fixedUnit("sq", "1d6", { def: 4 })],
    [fixedEnemy("dummy", ["1d1"], { def: 12, hp: 10 }), fixedEnemy("sq_atk", ["1d1+3"], { def: 999, dmg: 3 })],
  );
  it("마비: 다음 적 행동을 건너뛴다", () => {
    const s = arena(c, ["stunner"], ["dummy"]);
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.enemies[0].status.stunned).toBe(true);
    const r = endTurn(c, s);
    expect(r.ok && r.events.some((e) => e.type === "stunSkip")).toBe(true);
  });
  it("독: 적 턴 시작마다 1 피해", () => {
    const s = arena(c, ["poisoner"], ["dummy"]);
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.enemies[0]).toMatchObject({ hp: 9, status: { poison: 2 } });
    endTurn(c, s);
    expect(s.enemies[0]).toMatchObject({ hp: 8, status: { poison: 1 } });
  });
  it("보호막이 피해를 먼저 흡수", () => {
    const s = arena(c, ["sq"], ["sq_atk"]);
    s.field[0].status.armor = 2;
    endTurn(c, s);
    expect(s.field[0]).toMatchObject({ hp: 4, status: { armor: 0 } });
  });
  it("치명상 버티기", () => {
    const s = arena(c, ["sq"], ["sq_atk"]);
    s.field[0].hp = 1;
    s.field[0].status.revive = true;
    endTurn(c, s);
    expect(s.field[0].hp).toBe(1);
  });
});

describe("보스 소환과 승리", () => {
  it("1층 보스는 3턴마다 졸개를 소환", () => {
    const s = arena(CONTENT, [], ["f1_boss"]);
    s.commander.hp = 999;
    for (let i = 0; i < 3; i++) endTurn(CONTENT, s);
    expect(s.enemies.map((e) => e.enemyId)).toEqual(["f1_boss", "f1_minion"]);
  });
  it("적을 모두 쓰러뜨리면 승리", () => {
    const c = testContent([fixedUnit("one", "1d1", { dmg: 99 })], [fixedEnemy("weak", ["1d4"], { def: 7 })]);
    const s = arena(c, ["one"], ["weak"]);
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.phase).toBe("won");
  });
});

/** 테스트용 간단 봇: 출격하고 공격을 반복 */
function simpleBot(s: BattleState) {
  for (let t = 0; t < 40 && s.phase === "player"; t++) {
    for (const k of [...s.hand]) if (CONTENT.cards[k.id].type === "unit") playCard(CONTENT, s, k.uid);
    for (const u of [...s.field]) {
      while (s.phase === "player" && s.enemies.length && s.field.includes(u)) {
        if (!attack(CONTENT, s, u.uid, s.enemies[0].uid).ok) break;
      }
    }
    if (s.phase === "player") endTurn(CONTENT, s);
  }
}

describe("첫 손패", () => {
  it("덱에 유닛이 있으면 첫 손패에 유닛이 항상 1장 이상", () => {
    const ids = ["sangaji", ...Array(11).fill("insight")];
    for (let seed = 1; seed <= 40; seed++) {
      const { state: s } = createBattle(CONTENT, { deck: deckOf(ids), enemies: ["f1_even"], commander: { hp: 30, maxHp: 30 }, seed });
      expect(s.hand.some((k) => k.id === "sangaji")).toBe(true);
      expect(s.hand.length + s.drawPile.length).toBe(12);
    }
  });
});
