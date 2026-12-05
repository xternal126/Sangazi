import { describe, expect, it } from "vitest";
import { attack, createBattle, endTurn, enemyIntent, playCard, retreat } from "../src/core/battle";
import { validateContent } from "../src/core/validate";
import type { BattleState, CardInstance } from "../src/core/types";
import { CONTENT, FLOORS, STARTER_DECK } from "../src/data";
const ENCOUNTERS = FLOORS[0];
import { arena, fixedEnemy, fixedUnit, testContent } from "./helpers";

const deckOf = (ids: string[]): CardInstance[] => ids.map((id, i) => ({ uid: i + 1, id }));

describe("로스터 검사", () => {
  it("임시 로스터가 설계 원칙 검사를 통과", () => {
    expect(validateContent(CONTENT)).toEqual([]);
  });
  it("대상 방향이 틀린 주문을 잡아낸다", () => {
    const bad = testContent([{ type: "spell", id: "bad", name: "bad", cost: 1, rarity: 0, target: "ally", ops: [{ op: "growDie" }], text: "" }]);
    expect(validateContent(bad).length).toBe(1);
  });
});

describe("전투 시작과 턴", () => {
  it("EP는 3부터 1씩 늘어 6에서 멈춘다, 매 턴 5장", () => {
    const { state: s } = createBattle(CONTENT, { deck: deckOf(STARTER_DECK), enemies: ["prime7"], commander: { hp: 99, maxHp: 99 }, seed: 3 });
    expect(s.ep).toBe(3);
    expect(s.hand.length).toBe(5);
    const eps = [s.epMax];
    for (let i = 0; i < 5 && s.phase === "player"; i++) {
      endTurn(CONTENT, s);
      eps.push(s.epMax);
      expect(s.hand.length).toBe(5);
    }
    expect(eps).toEqual([3, 4, 5, 6, 6, 6]);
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

  it("출격은 코스트, 진영은 3칸", () => {
    const { state: s } = createBattle(c, { deck: deckOf(["natural", "natural", "natural", "natural", "natural"]), enemies: ["t12"], commander: { hp: 30, maxHp: 30 }, seed: 1 });
    s.ep = 10;
    const uids = s.hand.map((k) => k.uid);
    for (let i = 0; i < 3; i++) expect(playCard(c, s, uids[i]).ok).toBe(true);
    expect(s.ep).toBe(7);
    expect(playCard(c, s, uids[3]).ok).toBe(false);
  });
  it("명중하면 피해, 빗나가면 그대로, 공격은 1EP", () => {
    const s = arena(c, ["u2", "u5"], ["t12"]);
    const e = s.enemies[0];
    const r1 = attack(c, s, s.field[1].uid, e.uid); // 5는 12의 약수 아님
    expect(r1.ok && r1.events[0]).toMatchObject({ hit: false, sum: 5 });
    const r2 = attack(c, s, s.field[0].uid, e.uid); // 2는 약수
    expect(r2.ok && r2.events[0]).toMatchObject({ hit: true, damage: 1 });
    expect(e.hp).toBe(9);
    expect(s.ep).toBe(1);
  });
  it("소수→추가 공격은 최대 2회까지", () => {
    const s = arena(c, ["u2"], ["t12"]);
    s.ep = 10;
    const u = s.field[0];
    let n = 0;
    while (attack(c, s, u.uid, s.enemies[0].uid).ok) n++;
    expect(n).toBe(3);
    expect(u.attacked).toBe(true);
  });
  it("퇴각한 유닛은 HP를 들고 손패로 돌아온다", () => {
    const s = arena(c, ["u5"], ["t12"]);
    const u = s.field[0];
    u.hp = 2;
    expect(retreat(c, s, u.uid).ok).toBe(true);
    expect(s.field.length).toBe(0);
    const card = s.hand.find((k) => k.uid === u.cardUid)!;
    playCard(c, s, card.uid);
    expect(s.field[0].hp).toBe(2);
  });
});

describe("적의 의도와 행동", () => {
  const c = testContent(
    [fixedUnit("easy", "1d6", { def: 12 }), fixedUnit("hard", "1d6", { def: 7 }), fixedUnit("lock", "1d6", { def: 13 })],
    [fixedEnemy("e4", ["1d4"], { def: 999 }), fixedEnemy("e22", ["1d1+1", "1d1+1"], { def: 999, dmg: 3 })],
  );
  it("가장 맞히기 쉬운 유닛을 노린다", () => {
    const s = arena(c, ["hard", "easy"], ["e4"]);
    const it = enemyIntent(s, s.enemies[0]);
    expect(it).toMatchObject({ kind: "unit", target: s.field[1].uid, prob: 1 });
  });
  it("도발이 있으면 그 유닛만 노린다", () => {
    const s = arena(c, ["hard", "easy"], ["e4"]);
    s.field[0].status.taunt = true;
    expect(enemyIntent(s, s.enemies[0])).toMatchObject({ kind: "unit", target: s.field[0].uid });
  });
  it("맞힐 유닛이 없거나 진영이 비면 지휘관 직격", () => {
    const s = arena(c, ["lock"], ["e22"]); // 합 4는 13의 약수 아님
    expect(enemyIntent(s, s.enemies[0]).kind).toBe("commander");
    endTurn(c, s);
    expect(s.commander.hp).toBe(27);
    const s2 = arena(c, [], ["e4"]);
    endTurn(c, s2);
    expect(s2.commander.hp).toBe(29);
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
    [fixedEnemy("dummy", ["1d1"], { def: 12, hp: 10 }), fixedEnemy("sq_atk", ["1d1+3"], { def: 999 })],
  );
  it("마비: 다음 적 행동을 건너뛴다", () => {
    const s = arena(c, ["stunner"], ["dummy"]);
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.enemies[0].status.stunned).toBe(true);
    const r = endTurn(c, s);
    expect(r.ok && r.events.some((e) => e.type === "stunSkip")).toBe(true);
    expect(s.enemies[0].status.stunned).toBe(false);
  });
  it("독: 적 턴 시작마다 1 피해", () => {
    const s = arena(c, ["poisoner"], ["dummy"]);
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.enemies[0]).toMatchObject({ hp: 9, status: { poison: 2 } });
    endTurn(c, s);
    expect(s.enemies[0]).toMatchObject({ hp: 8, status: { poison: 1 } });
  });
  it("제곱 방패: 합이 제곱수면 1회 무효", () => {
    const s = arena(c, ["sq"], ["sq_atk"]); // 합 4, 방어 4
    s.field[0].status.shield = true;
    const r = endTurn(c, s);
    const atk = r.ok ? r.events.filter((e) => e.type === "attack") : [];
    expect(atk[0]).toMatchObject({ hit: false, shielded: true });
    expect(s.field[0].status.shield).toBe(false);
  });
  it("치명상 버티기", () => {
    const s = arena(c, ["sq"], ["sq_atk"]);
    s.field[0].hp = 1;
    s.field[0].status.revive = true;
    endTurn(c, s);
    expect(s.field[0].hp).toBe(1);
  });
});

describe("주문", () => {
  const spellIds = ["contract", "double", "reduce", "taunt", "expand", "add_die", "gcd_gate", "insight"];
  const setup = (seed = 1) => {
    const { state: s } = createBattle(CONTENT, { deck: deckOf(spellIds), enemies: ["prime7"], commander: { hp: 30, maxHp: 30 }, seed });
    s.hand = spellIds.map((id, i) => ({ uid: 50 + i, id }));
    s.ep = 20;
    s.field.push(...arena(CONTENT, ["natural", "dirichlet"], []).field);
    return s;
  };
  const uidOf = (id: string) => 50 + spellIds.indexOf(id);

  it("축약: 주사위 축소, d4에서는 효과가 없어 소모되지 않음", () => {
    const s = setup();
    expect(playCard(CONTENT, s, uidOf("contract"), s.field[0].uid).ok).toBe(true);
    expect(s.field[0].dice).toEqual(["1d10"]);
    const s2 = setup();
    const ep = s2.ep;
    const r = playCard(CONTENT, s2, uidOf("contract"), s2.field[1].uid); // 디리클레 d4
    expect(r.ok).toBe(false);
    expect(s2.ep).toBe(ep);
    expect(s2.hand.some((k) => k.id === "contract")).toBe(true);
  });
  it("배가는 적 방어 수 ×2, 아군 대상 불가", () => {
    const s = setup();
    expect(playCard(CONTENT, s, uidOf("double"), s.field[0].uid).ok).toBe(false);
    expect(playCard(CONTENT, s, uidOf("double"), s.enemies[0].uid).ok).toBe(true);
    expect(s.enemies[0].def).toBe(14);
  });
  it("약분은 합성수만, 소수에는 쓸 수 없음", () => {
    const s = setup();
    expect(playCard(CONTENT, s, uidOf("reduce"), s.field[1].uid).ok).toBe(false); // 23
    expect(playCard(CONTENT, s, uidOf("reduce"), s.field[0].uid).ok).toBe(true); // 48 → 24
    expect(s.field[0].def).toBe(24);
  });
  it("덧셈: 적이 1의 열쇠를 잃는다", () => {
    const s = setup();
    playCard(CONTENT, s, uidOf("add_die"), s.enemies[0].uid);
    expect(s.enemies[0].dice).toEqual(["1d4", "1d4"]);
  });
  it("판정 변환은 이번 턴만", () => {
    const s = setup();
    playCard(CONTENT, s, uidOf("gcd_gate"), s.field[0].uid);
    expect(s.field[0].status.transforms).toEqual(["notCoprime"]);
    endTurn(CONTENT, s);
    if (s.field[0]) expect(s.field[0].status.transforms).toEqual([]);
  });
  it("직관: 1장 뽑고 소멸", () => {
    const s = setup();
    s.drawPile = [{ uid: 900, id: "natural" }];
    const n = s.hand.length;
    expect(playCard(CONTENT, s, uidOf("insight")).ok).toBe(true);
    expect(s.hand.length).toBe(n);
    expect(s.exhaust.some((k) => k.id === "insight")).toBe(true);
  });
});

describe("보스 소환과 승리", () => {
  it("메르센 31은 3턴마다 짝수병을 소환", () => {
    const s = arena(CONTENT, [], ["mersenne31"]);
    s.commander.hp = 999;
    for (let i = 0; i < 3; i++) endTurn(CONTENT, s);
    expect(s.enemies.map((e) => e.enemyId)).toEqual(["mersenne31", "even_soldier"]);
  });
  it("적을 모두 쓰러뜨리면 승리", () => {
    const c = testContent([fixedUnit("one", "1d1", { dmg: 99 })], [fixedEnemy("weak", ["1d4"], { def: 7 })]);
    const s = arena(c, ["one"], ["weak"]);
    attack(c, s, s.field[0].uid, s.enemies[0].uid);
    expect(s.phase).toBe("won");
  });
});

/** 테스트용 간단 봇: 출격하고 가장 확률 높은 공격을 반복 */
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
