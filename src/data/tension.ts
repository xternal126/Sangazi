/**
 * 산판의 긴장 (기획서 12장) 가안 로스터. 현행 CONTENT에 옵션별로 덧붙인 GameContent를 만든다.
 * 시뮬 실험(sim/tension.ts)과 체험판 빌드(dist/sangaji-tension.html)에서 쓴다. 본편 데이터는 바꾸지 않는다.
 */
import type { CardDef, Cost, EffectDef, EnemyDef, GameContent, SkillDef, UnitCardDef } from "../core/types";
import { CONTENT } from "./index";

export interface TensionOpts {
  /** 유닛 기술: off / 모든 유닛 / 고급·희귀만 */
  skills: "off" | "all" | "rare";
  skillMode: "free" | "replace" | "one";
  /** 주문 비용 넓게 좁히기 (2차 실험) */
  narrowMore?: boolean;
  /** 새 유닛 4종 + 적금 (<턴 종료 시>) */
  turnEnd: boolean;
  /** 유클리드 + 되새김 (<밀려날 때>) */
  onPush: boolean;
  /** 새 적 3종 + FLOORS 추가 */
  enemies: boolean;
  /** 축약·공약수의 문 비용 좁히기 */
  narrow: boolean;
  boardSize: number;
  /** 기술 비용 배율 조정용: 수 하나짜리 기술 비용을 2개로 */
  hardSkills?: boolean;
}

export const BASE_OPTS: TensionOpts = { skills: "off", skillMode: "free", turnEnd: false, onPush: false, enemies: false, narrow: false, boardSize: 8 };
export const FULL_OPTS: TensionOpts = { skills: "all", skillMode: "free", turnEnd: true, onPush: true, enemies: true, narrow: true, boardSize: 8 };
/** 체험판에 쓰는 안 (P안: 진영 전체 기술 턴당 1회 + 주문 비용 좁히기) */
export const P_OPTS: TensionOpts = { ...FULL_OPTS, skillMode: "one", narrowMore: true };

/** 체험판 연습 전투용 덱: 기술·턴 종료·밀려날 때를 고루 만나는 구성 */
export const TENSION_TEST_DECK = ["sangaji", "jupan", "odd", "square", "factor", "mersenne", "brahma", "sanhak", "euclid", "pledge", "recall", "law"];

/** 기존 유닛 기술 가안 (12.3) */
export const SKILLS: Record<string, SkillDef> = {
  sangaji: { pay: { kind: "class", cls: "big", count: 1 }, target: "self", ops: [{ op: "dmgUp", n: 1 }], text: "이번 턴 이 유닛 피해 +1" },
  jupan: { pay: { kind: "pair" }, target: "none", ops: [{ op: "draw", n: 1 }], text: "1장 뽑기" },
  even: { pay: { kind: "class", cls: "even", count: 2 }, target: "self", ops: [{ op: "armor", n: 1 }], text: "이 유닛 보호막 +1" },
  odd: { pay: { kind: "class", cls: "odd", count: 2 }, target: "self", ops: [{ op: "bonusAttack" }], text: "이번 턴 이 유닛 공격 +1회" },
  square: { pay: { kind: "class", cls: "square", count: 1, min: 4 }, target: "self", ops: [{ op: "taunt" }, { op: "armor", n: 1 }], text: "이 유닛 도발 + 보호막 1" },
  surveyor: { pay: { kind: "class", cls: "triangular", count: 1 }, target: "self", ops: [{ op: "rollPlus", n: 1 }], text: "다음 공격 주사윗값 +1" },
  factor: { pay: { kind: "targetDivisor", count: 1, min: 2 }, target: "enemy", ops: [{ op: "damage", n: 1 }], text: "그 적에게 피해 1" },
  sieve: { pay: { kind: "class", cls: "prime", count: 1 }, target: "self", ops: [{ op: "transform", t: "minPrimeMultiple" }], text: "이번 턴 판정 변환: 최소 소인수의 배수면 명중" },
  fibo: { pay: { kind: "fibRun", len: 2 }, target: "none", ops: [{ op: "placeFibPair" }], text: "다음 두 항 추가" },
  power: { pay: { kind: "pair" }, target: "none", ops: [{ op: "placeSumPinned" }], text: "두 수의 합을 고정해서 추가" },
  twin: { pay: { kind: "class", cls: "prime", count: 1 }, target: "none", ops: [{ op: "placeTwins" }], text: "p−2, p+2 중 소수인 것 모두 추가" },
  perfect: { pay: { kind: "divisorOf", n: 28, count: 2 }, target: "none", ops: [{ op: "healLowest", n: 1 }], text: "생명이 가장 적은 아군 생명 +1" },
  gauss: { pay: { kind: "class", cls: "any", count: 1 }, target: "none", ops: [{ op: "placeRunExt" }], text: "n−1 또는 n+1 추가" },
  euler: { pay: { kind: "class", cls: "enemy", count: 2 }, target: "enemy", ops: [{ op: "poison", n: 1 }], text: "대상 적에게 독 +1" },
  mersenne: { pay: { kind: "class", cls: "mersenne", count: 1, min: 3 }, target: "none", ops: [{ op: "damageAll", n: 1 }], text: "모든 적에게 피해 1" },
  ramanujan: { pay: { kind: "class", cls: "any", count: 2, min: 2 }, target: "none", ops: [{ op: "placeProduct" }], text: "두 수의 곱 추가" },
};

const NEW_EFFECTS: EffectDef[] = [
  { id: "pin_draw", label: "고정 2+→1장 더", text: "산판에 고정된 수가 2개 이상이면 다음 턴 1장 더 뽑기", when: "any", at: "turnEnd", action: { kind: "resPinDraw", need: 2 } },
  { id: "sq_shot", label: "제곱수 3+→피해 1", text: "산판에 제곱수가 3개 이상이면 무작위 적에게 피해 1", when: "any", at: "turnEnd", action: { kind: "resSquareShot", need: 3, n: 1 } },
  { id: "empty_nova", label: "산판 3개 이하→전체 피해", text: "산판의 수가 3개 이하면 모든 적에게 피해 1", when: "any", at: "turnEnd", action: { kind: "resEmptyNova", max: 3, n: 1 } },
  { id: "prime_armor", label: "소수 4+→보호막", text: "산판에 소수가 4개 이상이면 생명이 가장 적은 아군 보호막 +1", when: "any", at: "turnEnd", action: { kind: "resPrimeArmor", need: 4 } },
  { id: "push_sq", label: "제곱수 밀려남→보호막", text: "제곱수가 밀려나면 생명이 가장 적은 아군 보호막 +1 (턴당 2회)", when: "any", at: "onPush", action: { kind: "pushSquareArmor", cap: 2 } },
];

const TURN_END_CARDS: CardDef[] = [
  {
    type: "unit", id: "sanhak", name: "산학자", cost: 2, rarity: 0, def: 44, die: "1d8", hp: 4, dmg: 1, effects: ["pin_draw"],
    skill: { pay: { kind: "class", cls: "any", count: 1 }, keep: true, target: "none", ops: [{ op: "pin" }], text: "고른 수를 고정" },
  },
  {
    type: "unit", id: "pyth", name: "피타고라스", cost: 3, rarity: 1, def: 25, die: "1d6", hp: 5, dmg: 1, effects: ["sq_shot"],
    skill: { pay: { kind: "class", cls: "any", count: 1, min: 2, max: 9 }, target: "none", ops: [{ op: "placeSquare" }], text: "연소한 수의 제곱 추가 (3→9)" },
  },
  {
    type: "unit", id: "brahma", name: "브라마굽타", cost: 3, rarity: 1, def: 22, die: "1d6", hp: 5, dmg: 1, effects: ["empty_nova"],
    skill: { pay: { kind: "class", cls: "any", count: 3 }, target: "none", ops: [{ op: "draw", n: 1 }], text: "1장 뽑기" },
  },
  {
    type: "unit", id: "fermat", name: "페르마", cost: 4, rarity: 2, def: 17, die: "1d4", hp: 6, dmg: 2, effects: ["prime_armor"],
    skill: { pay: { kind: "class", cls: "composite", count: 1 }, target: "none", ops: [{ op: "placeNextPrime" }], text: "연소한 수보다 큰 가장 작은 소수 추가 (8→11)" },
  },
  { type: "spell", id: "pledge", name: "적금", rarity: 1, target: "none", pay: { kind: "class", cls: "any", count: 3 }, keep: true, ops: [{ op: "pledge" }], text: "고른 수를 고정. 턴이 끝날 때 셋이 모두 남아 있으면 다음 턴 2장 더 뽑기" },
];

const PUSH_CARDS: CardDef[] = [
  {
    type: "unit", id: "euclid", name: "유클리드", cost: 3, rarity: 1, def: 27, die: "1d6", hp: 5, dmg: 1, effects: ["push_sq"],
    skill: { pay: { kind: "class", cls: "any", count: 2 }, target: "none", ops: [{ op: "placeGcd" }], text: "두 수의 최대공약수 추가 (12·18→6)" },
  },
  { type: "spell", id: "recall", name: "되새김", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 1, max: 5 }, ops: [{ op: "recall" }], text: "이번 턴에 밀려난 수 중 가장 큰 수를 다시 추가" },
];

const NEW_ENEMIES: EnemyDef[] = [
  { id: "f2_auditor", name: "감사관", def: 33, dice: ["1d8"], hp: 5, dmg: 1, effects: [], gimmick: "unpin", note: "<턴 종료 시> 가장 오른쪽 고정된 수의 고정을 품" },
  { id: "f3_cap99", name: "상한 99", def: 99, dice: ["1d10"], hp: 8, dmg: 2, effects: [], gimmick: "fullRage", note: "<패시브> 산판에 빈칸이 없으면 피해 +1" },
  { id: "f3_forget", name: "망각", def: 50, dice: ["1d8"], hp: 7, dmg: 2, effects: [], gimmick: "forget", note: "<턴 종료 시> 산판의 수가 6개 이상이면 오래된 수 2개 제거" },
];

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

export function buildContent(o: TensionOpts): GameContent {
  const c = clone(CONTENT);
  c.rules.boardSize = o.boardSize;
  c.rules.skillMode = o.skillMode;
  if (o.skills !== "off")
    for (const [id, sk] of Object.entries(SKILLS)) {
      const d = c.cards[id] as UnitCardDef;
      if (o.skills === "rare" && d.rarity === 0) continue;
      d.skill = clone(sk);
      if (o.hardSkills && d.skill.pay.kind === "class" && d.skill.pay.count === 1) d.skill.pay.count = 2;
    }
  const addCards = (xs: CardDef[]) => xs.forEach((d) => (c.cards[d.id] = clone(d)));
  for (const e of NEW_EFFECTS) c.effects[e.id] = e;
  if (o.turnEnd) {
    addCards(TURN_END_CARDS);
    if (o.skills === "off") for (const d of TURN_END_CARDS) delete (c.cards[d.id] as UnitCardDef).skill;
  }
  if (o.onPush) {
    addCards(PUSH_CARDS);
    if (o.skills === "off") delete (c.cards.euclid as UnitCardDef).skill;
  }
  if (o.enemies) {
    for (const e of NEW_ENEMIES) c.enemies[e.id] = e;
    c.floors[1].late.push(["f2_auditor", "f2_knight"]);
    c.floors[2].early.push(["f3_cap99", "f3_peano"]);
    c.floors[2].late.push(["f3_forget", "f3_ghost"]);
    c.floors[2].elite.push(["f3_cap99", "f3_forget"]);
  }
  if (o.narrow) {
    const ct = c.cards.contract;
    if (ct.type === "spell") ct.pay = { kind: "class", cls: "even", count: 2 };
    const g = c.cards.gcd_gate;
    if (g.type === "spell") g.pay = { kind: "class", cls: "prime", count: 2, distinct: true };
  }
  if (o.narrowMore) {
    const set = (id: string, pay: Cost) => {
      const d = c.cards[id];
      if (d.type === "spell") d.pay = pay;
    };
    set("double", { kind: "class", cls: "pow2", count: 1, min: 4 });
    set("add_die", { kind: "sum", min: 20 });
    set("squaring", { kind: "class", cls: "prime", count: 1, max: 31 });
    set("twice", { kind: "class", cls: "triangular", count: 1 });
    set("sum", { kind: "class", cls: "odd", count: 2 });
    set("key", { kind: "class", cls: "prime", count: 1 });
    set("bless", { kind: "class", cls: "prime", count: 2, distinct: true });
    set("expand", { kind: "class", cls: "odd", count: 3 });
    set("factorize", { kind: "class", cls: "composite", count: 1, min: 10 });
  }
  return c;
}
