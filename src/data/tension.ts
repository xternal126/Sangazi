/**
 * 산판의 긴장 (기획서 12장) 가안 로스터. 현행 CONTENT에 옵션별로 덧붙인 GameContent를 만든다.
 * 시뮬 실험(sim/tension.ts)과 체험판 빌드(dist/sangaji-tension.html)에서 쓴다. 본편 데이터는 바꾸지 않는다.
 */
import type { CardDef, Cost, EffectDef, EnemyDef, EnemyRage, EnemySkill, GameContent, SkillDef, SpellCardDef, UnitCardDef } from "../core/types";
import { CONTENT } from "./index";
import { FAMILY_UPGRADES, REWORK_UPGRADES, UpPatch, UPGRADES } from "./upgrades";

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
  /** 확장 유닛 8종 + 주문 6종 */
  moreCards?: boolean;
  /** 기술 비용 배율 조정용: 수 하나짜리 기술 비용을 2개로 */
  hardSkills?: boolean;
  /** 적 강화: 생명 배율(2층 이상), 피해 +(3층), 돌격 대상·주기 */
  /** 유닛 컨셉 재설계 (docs/units.md) */
  rework?: boolean;
  /** 카드 고유 강화 (src/data/upgrades.ts) */
  upgrades?: boolean;
  /** 적 패턴: 수를 연소하는 적 기술 + 분노 (applyPatterns) */
  patterns?: boolean;
  /** 수 계열 개편: 계열 유닛 기술·계열 주문이 산판의 같은 계열 수 개수만큼 강해짐 (docs/units.md) */
  family?: boolean;
  /** 지우개(무료, 수 최대 n개 지움): off=빼기, pool=보상에만, start=시작 덱에 1장 */
  eraser?: { mode: "off" | "pool" | "start"; n?: number };
  enemyBuff?: { hp?: number; dmg3?: number; charge?: "boss" | "strong" | "all"; every?: number };
  /** AP 시스템 (applyAp): 기술·패 돌리기에 AP, 잘 안 쓰이던 기술에 AP +1, AP 주문 */
  ap?: boolean;
}

export const BASE_OPTS: TensionOpts = { skills: "off", skillMode: "free", turnEnd: false, onPush: false, enemies: false, narrow: false, boardSize: 8 };
export const FULL_OPTS: TensionOpts = { skills: "all", skillMode: "free", turnEnd: true, onPush: true, enemies: true, narrow: true, boardSize: 8 };
/** 체험판에 쓰는 안 (P안: 진영 전체 기술 턴당 1회 + 주문 비용 좁히기) */
export const P_OPTS: TensionOpts = { ...FULL_OPTS, skillMode: "one", ap: true, narrowMore: true, moreCards: true, rework: true, upgrades: true, family: true, patterns: true, eraser: { mode: "pool", n: 3 }, enemyBuff: { charge: "strong", every: 5 } };

/** 체험판 연습 전투용 덱: 기술·턴 종료·밀려날 때를 고루 만나는 구성 */
export const TENSION_TEST_DECK = ["sangaji", "jupan", "odd", "square", "factor", "mersenne", "brahma", "sanhak", "euclid", "pledge", "recall", "law"];

/** 기존 유닛 기술 가안 (12.3) */
export const SKILLS: Record<string, SkillDef> = {
  sangaji: { pay: { kind: "class", cls: "big", count: 1 }, target: "self", ops: [{ op: "dmgUp", n: 1 }], text: "이번 턴 이 유닛 피해 +1" },
  jupan: { pay: { kind: "pair" }, target: "none", ops: [{ op: "draw", n: 1 }], text: "1장 뽑기" },
  even: { pay: { kind: "class", cls: "even", count: 2 }, target: "self", ops: [{ op: "armor", n: 1 }], text: "이 유닛 보호막 +1" },
  odd: { pay: { kind: "class", cls: "odd", count: 2 }, target: "self", ops: [{ op: "bonusAttack" }], text: "이번 턴 이 유닛 공격 +1회" },
  square: { pay: { kind: "class", cls: "square", count: 1, min: 4 }, target: "self", ops: [{ op: "taunt" }, { op: "armor", n: 2 }], text: "이 유닛 도발 + 보호막 2" },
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

/* ---------- 확장: 유닛 8종 + 주문 6종 ---------- */

const MORE_EFFECTS: EffectDef[] = [
  { id: "enemy_res", label: "적의 수 2+→피해+1", text: "산판에 적의 수가 2개 이상이면 피해 +1", when: "any", action: { kind: "resClassDamage", cls: "enemy", need: 2, n: 1 } },
  { id: "div_quot", label: "나눠떨어지면 몫", text: "굴리기 전 산판 맨 오른쪽 수가 주사윗값(2 이상)으로 나누어떨어지면 그 몫 추가 (12, 3→4)", when: "any", action: { kind: "placeQuotient" } },
  { id: "twin_mid", label: "4·6→양옆 소수", text: "주사윗값의 양옆(±1)이 모두 소수면 둘 다 추가 (6→5·7)", when: "even", action: { kind: "placeTwinMid" } },
  { id: "cube_roll", label: "2·3→세제곱", text: "주사윗값이 2나 3이면 그 세제곱 추가 (2→8, 3→27)", when: "any", action: { kind: "placeCubeRoll" } },
  { id: "few_draw", label: "산판 3개 이하→1장 더", text: "산판의 수가 3개 이하면 이번 턴 1장 더 뽑기", when: "any", at: "turnStart", action: { kind: "startDrawIfFew", max: 3 } },
  { id: "one_more", label: "1→1 하나 더", text: "주사윗값이 1이면 1을 하나 더 추가", when: "any", action: { kind: "placeOneIfOne" } },
  { id: "key_dmg", label: "열쇠 공격 피해+1", text: "열쇠로 정한 주사윗값으로 공격하면 피해 +1", when: "any", at: "passive", action: { kind: "keyDamage", n: 1 } },
  { id: "collatz_start", label: "턴 시작: 콜라츠", text: "산판의 가장 큰 수 n을 그 자리에서 짝수면 n÷2, 홀수면 3n+1로 바꿈 (결과 999 이하)", when: "any", at: "turnStart", action: { kind: "startCollatz" } },
];

const MORE_CARDS: CardDef[] = [
  {
    type: "unit", id: "riposte", name: "응수자", cost: 2, rarity: 0, def: 48, die: "1d8", hp: 4, dmg: 1, effects: ["enemy_res"],
    skill: { pay: { kind: "class", cls: "enemy", count: 1 }, target: "self", ops: [{ op: "armor", n: 1 }], text: "이 유닛 보호막 +1" },
  },
  {
    type: "unit", id: "divider", name: "나눗셈 서기", cost: 2, rarity: 0, def: 42, die: "1d8", hp: 4, dmg: 1, effects: ["div_quot"],
    skill: { pay: { kind: "class", cls: "even", count: 1, min: 2 }, target: "none", ops: [{ op: "placeHalves" }], text: "연소한 수의 절반을 2개 추가 (10→5·5)" },
  },
  {
    type: "unit", id: "twinseek", name: "쌍둥이 탐색자", cost: 2, rarity: 0, def: 40, die: "1d8", hp: 4, dmg: 1, effects: ["twin_mid"],
    skill: { pay: { kind: "class", cls: "even", count: 1 }, target: "none", ops: [{ op: "placeNeighborPrimes" }], text: "연소한 수 ±1 중 소수인 것 모두 추가 (12→11·13)" },
  },
  {
    type: "unit", id: "cube", name: "입방체", cost: 3, rarity: 1, def: 27, die: "1d6", hp: 5, dmg: 1, effects: ["cube_roll"],
    skill: { pay: { kind: "class", cls: "cube", count: 2 }, target: "self", ops: [{ op: "dmgUp", n: 2 }], text: "이번 턴 이 유닛 피해 +2" },
  },
  {
    type: "unit", id: "zen", name: "공(空)의 선승", cost: 3, rarity: 1, def: 33, die: "1d6", hp: 5, dmg: 1, effects: ["few_draw"],
    skill: { pay: { kind: "class", cls: "any", count: 4 }, target: "none", ops: [{ op: "damageAll", n: 1 }], text: "모든 적에게 피해 1" },
  },
  {
    type: "unit", id: "monad", name: "모나드", cost: 4, rarity: 2, def: 37, die: "1d4", hp: 6, dmg: 2, effects: ["one_more"],
    skill: { pay: { kind: "class", cls: "any", count: 1, max: 1 }, target: "self", ops: [{ op: "keyOne" }], text: "이 유닛 다음 공격의 주사윗값을 1로 (반드시 명중)" },
  },
  {
    type: "unit", id: "locksmith", name: "자물쇠장이", cost: 4, rarity: 2, def: 41, die: "1d4", hp: 6, dmg: 2, effects: ["key_dmg"],
    skill: { pay: { kind: "class", cls: "any", count: 1, min: 2 }, target: "self", ops: [{ op: "setKey" }], text: "이 유닛 다음 공격의 주사윗값을 연소한 수로 정함 (산판에 추가 안 함)" },
  },
  {
    type: "unit", id: "collatz", name: "콜라츠", cost: 5, rarity: 2, def: 97, die: "1d4", hp: 8, dmg: 3, effects: ["collatz_start"],
    skill: { pay: { kind: "class", cls: "any", count: 1, max: 1 }, target: "none", ops: [{ op: "damageAll", n: 1 }], text: "모든 적에게 피해 1" },
  },
  { type: "spell", id: "cubing", name: "세제곱", rarity: 1, target: "none", pay: { kind: "class", cls: "any", count: 1, min: 2, max: 9 }, ops: [{ op: "placeCube" }], text: "연소한 수의 세제곱을 추가 (2→8, 3→27)" },
  { type: "spell", id: "collatz_step", name: "콜라츠 한 걸음", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 1, min: 2 }, ops: [{ op: "placeCollatz" }], text: "연소한 수가 짝수면 ÷2, 홀수면 ×3+1을 추가 (6→3, 5→16)" },
  { type: "spell", id: "division", name: "나눗셈", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 2, min: 2 }, ops: [{ op: "placeQuot" }], text: "연소한 두 수 중 큰 수 ÷ 작은 수를 추가 (나누어떨어질 때만, 12·3→4)" },
  { type: "spell", id: "retort", name: "응수", rarity: 0, target: "enemy", pay: { kind: "class", cls: "enemy", count: 2 }, ops: [{ op: "damage", n: 2 }], text: "적 하나에게 피해 2" },
  { type: "spell", id: "master_key", name: "만능 열쇠", rarity: 2, target: "ally", pay: { kind: "class", cls: "any", count: 1, max: 1 }, ops: [{ op: "keyOne" }], text: "아군 하나의 다음 공격 주사윗값을 1로 (반드시 명중)" },
  { type: "spell", id: "empty", name: "비움", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 3 }, ops: [{ op: "draw", n: 1 }], text: "1장 뽑기" },
  { type: "spell", id: "eraser", name: "지우개", rarity: 0, target: "none", pay: { kind: "upTo", count: 3 }, ops: [{ op: "erase" }], text: "산판의 수를 최대 3개 골라 지움 (수를 먼저 탭해 고르기). 적 기술 막기용" },
];

const NEW_ENEMIES: EnemyDef[] = [
  { id: "f2_auditor", name: "감사관", def: 33, dice: ["1d8"], hp: 5, dmg: 1, effects: [], gimmick: "unpin", note: "<턴 종료 시> 가장 오른쪽 고정된 수의 고정을 품" },
  { id: "f3_cap99", name: "상한 99", def: 99, dice: ["1d10"], hp: 8, dmg: 2, effects: [], gimmick: "fullRage", note: "<패시브> 산판에 빈칸이 없으면 피해 +1" },
  { id: "f3_forget", name: "망각", def: 50, dice: ["1d8"], hp: 7, dmg: 2, effects: [], gimmick: "forget", note: "<턴 종료 시> 산판의 수가 6개 이상이면 오래된 수 2개 제거" },
];

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));

/** 강화판 카드를 만들어 넣는다: id·이름 뒤에 + (단계 수만큼) */
export function addUpgrades(c: GameContent, table: Record<string, UpPatch[]>) {
  for (const [id, patches] of Object.entries(table)) {
    let prev = c.cards[id];
    if (!prev) continue;
    const baseName = prev.name;
    patches.forEach((p, i) => {
      const plus = "+".repeat(i + 1);
      const d = clone(prev) as CardDef & Record<string, unknown>;
      const { skill, exhaust, ...rest } = p;
      Object.assign(d, rest, { id: id + plus, name: baseName + plus, base: id, level: i + 1 });
      delete d.up;
      if (exhaust === false) delete d.exhaust;
      else if (exhaust) d.exhaust = true;
      if (skill && d.type === "unit" && d.skill) d.skill = { ...d.skill, ...clone(skill) };
      prev.up = d.id;
      c.cards[d.id] = d;
      prev = d;
    });
  }
}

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
  for (const e of [...NEW_EFFECTS, ...MORE_EFFECTS]) c.effects[e.id] = e;
  if (o.moreCards) {
    addCards(MORE_CARDS);
    if (o.skills === "off") for (const d of MORE_CARDS) if (d.type === "unit") delete (c.cards[d.id] as UnitCardDef).skill;
  }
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
  if (o.enemyBuff) {
    const b = o.enemyBuff;
    const floorOf = (id: string) => +(id.match(/^f(\d)/)?.[1] ?? 1);
    for (const e of Object.values(c.enemies)) {
      const f = floorOf(e.id);
      if (b.hp && f >= 2) e.hp = Math.round(e.hp * b.hp);
      if (b.dmg3 && f >= 3) e.dmg += b.dmg3;
      const strong = e.boss || e.dmg >= 2;
      if (b.charge === "all" || (b.charge === "boss" && e.boss) || (b.charge === "strong" && strong)) {
        e.charge = b.every ?? 3;
        const t = `<돌격> ${e.charge}턴마다 도발을 무시하고 지휘관 직격. 그 턴에 이 적의 생명을 깎거나 마비시키면 저지`;
        e.note = e.note ? `${e.note} · ${t}` : t;
      }
    }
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
  if (o.rework) applyRework(c);
  if (o.family) applyFamily(c);
  if (o.patterns) applyPatterns(c);
  if (c.cards.eraser) {
    const er = o.eraser ?? { mode: "off" };
    if (er.mode === "off") delete c.cards.eraser;
    else {
      const d = c.cards.eraser as SpellCardDef;
      const n = er.n ?? 3;
      d.pay = { kind: "upTo", count: n };
      d.text = `산판의 수를 최대 ${n}개 골라 지움 (수를 먼저 탭해 고르기). 적 기술 막기용`;
      if (er.mode === "start") c.run = { ...c.run, starterDeck: [...c.run.starterDeck, "eraser"] };
    }
  }
  // 강화는 비용 조정이 끝난 뒤에 만든다 (강화판이 조정된 원본을 이어받게)
  if (o.upgrades) addUpgrades(c, { ...UPGRADES, ...(o.rework ? REWORK_UPGRADES : {}), ...(o.family ? FAMILY_UPGRADES : {}) });
  if (o.ap) applyAp(c, !!o.upgrades);
  return c;
}

/* ---------------- 유닛 컨셉 재설계 (docs/units.md) ----------------
 * 원칙: 패시브가 만드는 수를 기술이 소비해 실제 이득(피해·보호막·드로·마비)으로 바꾼다.
 * 가치는 sim/unitvalue.ts 로 잰다 (기준선 대비 85~115%를 목표). */
export function applyRework(c: GameContent) {
  const unit = (id: string) => c.cards[id] as UnitCardDef;
  const skill = (id: string, sk: Partial<SkillDef>) => {
    const u = unit(id);
    u.skill = { ...u.skill!, ...sk };
  };
  // 산가지: 기본 막대. 생명 +1, 기술은 6 이상이면 됨
  unit("sangaji").hp = 4;
  skill("sangaji", { pay: { kind: "class", cls: "any", count: 1, min: 6 } });
  // 산학자: 고정해 두고 다음 계산을 준비 → 고정하면 1장
  skill("sanhak", { ops: [{ op: "pin" }, { op: "draw", n: 1 }], text: "고른 수를 고정. 1장 뽑기" });
  // 짝수 기사: 초반 탱커. 기술 비용 짝수 3개 (강화로 2개 → 자동 도발)
  skill("even", { pay: { kind: "class", cls: "even", count: 3 } });
  // 홀수 궁수: 홀수 공명 상한 +3 → +2
  c.effects.odd_res = { ...c.effects.odd_res, text: "주사윗값이 홀수면 피해 + 산판의 홀수 개수 (방금 추가한 수 포함, 최대 +2)", action: { kind: "resOddDamage", cap: 2 } };
  // 측량사: 삼각수를 모아 쏜다
  skill("surveyor", { pay: { kind: "class", cls: "triangular", count: 2 }, target: "enemy", ops: [{ op: "damage", n: 1 }], text: "대상 적에게 피해 1" });
  // 나눗셈 서기: 몫을 모아 계산을 끝낸다 → 드로
  skill("divider", { pay: { kind: "class", cls: "even", count: 1, min: 2 }, ops: [{ op: "draw", n: 1 }], text: "1장 뽑기" });
  // 쌍둥이 탐색자: 쌍둥이 소수를 찾아내 한 번 더
  unit("twinseek").hp = 5;
  skill("twinseek", { pay: { kind: "twin" }, target: "self", ops: [{ op: "bonusAttack" }, { op: "dmgUp", n: 1 }], text: "이번 턴 이 유닛 공격 +1회, 피해 +1" });
  // 쌍둥이: 쌍둥이 소수로 묶어 둔다 → 마비
  unit("twin").hp = 6;
  skill("twin", { pay: { kind: "twin" }, target: "enemy", ops: [{ op: "stun" }, { op: "damage", n: 2 }], text: "대상 적 마비, 피해 2" });
  // 소인수분해: 약수를 찾아 정확히 찌른다 → 피해 2
  unit("factor").dmg = 2;
  skill("factor", { ops: [{ op: "damage", n: 2 }], text: "그 적에게 피해 2" });
  // 피보나치: 나선을 쌓아 찌른다
  skill("fibo", { target: "enemy", ops: [{ op: "damage", n: 2 }], text: "대상 적에게 피해 2" });
  // 거듭제곱: 2의 거듭제곱을 모아 연타
  skill("power", { pay: { kind: "class", cls: "pow2", count: 1, min: 2 }, target: "self", ops: [{ op: "bonusAttack" }, { op: "dmgUp", n: 1 }], text: "이번 턴 이 유닛 공격 +1회, 피해 +1" });
  // 유클리드: 최대공약수로 방벽을 세운다
  skill("euclid", { ops: [{ op: "armorGcd", cap: 3 }], target: "self", text: "두 수의 최대공약수만큼 이 유닛 보호막 (최대 3)" });
  // 에라토스테네스: 체로 걸러 묶는다 → 마비
  skill("sieve", { pay: { kind: "class", cls: "prime", count: 3, distinct: true }, target: "enemy", ops: [{ op: "damage", n: 2 }], text: "대상 적에게 피해 2" });
  // 입방체: 세제곱수 하나로 강타
  skill("cube", { pay: { kind: "class", cls: "cube", count: 1 } });
  // 공의 선승: 광역 대신 한 명. 비움은 그대로
  skill("zen", { pay: { kind: "class", cls: "any", count: 3 }, target: "enemy", ops: [{ op: "damage", n: 1 }], text: "대상 적에게 피해 1" });
  // 브라마굽타: 빈 산판의 일격은 무작위 적 하나에게
  c.effects.empty_nova = { ...c.effects.empty_nova, label: "산판 3개 이하→피해", text: "산판의 수가 3개 이하면 무작위 적 하나에게 피해 1", action: { kind: "resEmptyNova", max: 3, n: 1, single: true } };
  // 자물쇠장이: 열쇠 피해 +1 패시브 제거 (기술만으로 충분히 강함)
  unit("locksmith").effects = [];
  // 메르센: 광역 기술 비용 메르센 수 2개
  skill("mersenne", { pay: { kind: "class", cls: "mersenne", count: 2, min: 3 } });
  // 콜라츠: 1로 떨어진 수를 모아 광역 → 1 두 개
  skill("collatz", { pay: { kind: "class", cls: "any", count: 2, max: 1 } });
  // 라마누잔: 직관의 천재 → 곱을 만들고 1장, 피해 3
  unit("ramanujan").dmg = 3;
  skill("ramanujan", { ops: [{ op: "placeProduct" }, { op: "draw", n: 1 }], text: "두 수의 곱 추가, 1장 뽑기" });
}

/* ---------------- 수 계열 개편 (reports/decks-family.md) ----------------
 * 계열 수를 만드는 건 쉬운데 그 수를 이득으로 바꾸는 카드가 없었다.
 * → 계열 유닛 기술과 계열 주문에 "산판에 남은 같은 계열 수 개수만큼 +" (per) 를 붙여, 계열 수를 모을수록 강해지게.
 * 넓은 계열(짝수·홀수·피보나치·소수)은 최대 +1~2, 좁은 계열(삼각수·제곱수·세제곱)은 최대 +2. */
export function applyFamily(c: GameContent) {
  const unit = (id: string) => c.cards[id] as UnitCardDef;
  const skill = (id: string, sk: Partial<SkillDef>) => {
    const u = unit(id);
    u.skill = { ...u.skill!, ...sk };
  };
  const spell = (id: string, p: Partial<SpellCardDef>) => Object.assign(c.cards[id], p);
  // ── 유닛: 계열과 강하게 엮인 것 → 강화
  skill("even", { ops: [{ op: "armor", n: 1 }, { op: "dmgUp", n: 0, per: { cls: "even", cap: 2 } }], text: "이 유닛 보호막 +1, 이번 턴 피해 + 산판의 짝수 개수 (최대 +2)" });
  skill("odd", { ops: [{ op: "bonusAttack" }, { op: "dmgUp", n: 0, per: { cls: "odd", cap: 1 } }], text: "이번 턴 이 유닛 공격 +1회, 산판에 홀수가 남아 있으면 피해 +1" });
  skill("surveyor", { ops: [{ op: "damage", n: 1, per: { cls: "triangular", cap: 2 } }], text: "대상 적에게 피해 1 + 산판의 삼각수 개수 (최대 +2)" });
  skill("fibo", { ops: [{ op: "damage", n: 2, per: { cls: "fibonacci", cap: 1 } }], text: "대상 적에게 피해 2, 산판에 피보나치 수가 남아 있으면 +1" });
  skill("pyth", { target: "enemy", ops: [{ op: "placeSquare" }, { op: "damage", n: 0, per: { cls: "square", cap: 2 } }], text: "연소한 수의 제곱 추가 (3→9), 대상 적에게 피해 = 산판의 제곱수 개수 (최대 2)" });
  skill("cube", { ops: [{ op: "dmgUp", n: 2, per: { cls: "cube", cap: 1 } }], text: "이번 턴 이 유닛 피해 +2, 산판에 세제곱수가 남아 있으면 +1" });
  // ── 유닛: 조합 경직 완화 (서로 다른 소수 3개 → 2개, 체 거르기와 덜 겹치게)
  skill("sieve", { pay: { kind: "class", cls: "prime", count: 2, distinct: true } });
  // ── 주문: 계열 덱 마무리·지원
  spell("sum", { target: "enemy", ops: [{ op: "placeSum" }, { op: "damage", n: 1, per: { cls: "odd", cap: 2 } }], text: "연소한 두 홀수의 합을 추가, 적 하나에게 피해 1 + 산판의 홀수 개수 (최대 +2)" });
  spell("twice", { target: "enemy", ops: [{ op: "placeDouble" }, { op: "damage", n: 1, per: { cls: "triangular", cap: 2 } }], text: "연소한 수의 두 배를 추가, 적 하나에게 피해 1 + 산판의 삼각수 개수 (최대 +2)" });
  spell("division", { target: "enemy", pay: { kind: "class", cls: "even", count: 2, min: 2 }, ops: [{ op: "placeQuot" }, { op: "damage", n: 0, per: { cls: "even", cap: 2 } }], text: "연소한 두 짝수 중 큰 수 ÷ 작은 수를 추가 (나누어떨어질 때만, 12·4→3), 적 하나에게 피해 = 산판의 짝수 개수 (최대 2)" });
  spell("squaring", { target: "enemy", ops: [{ op: "placeSquare" }, { op: "damage", n: 0, per: { cls: "square", cap: 2 } }], text: "연소한 소수의 제곱을 추가 (3→9), 적 하나에게 피해 = 산판의 제곱수 개수 (최대 2)" });
  spell("cubing", { target: "enemy", ops: [{ op: "placeCube" }, { op: "damage", n: 0, per: { cls: "cube", cap: 2 } }], text: "연소한 수의 세제곱을 추가 (2→8, 3→27), 적 하나에게 피해 = 산판의 세제곱수 개수 (최대 2)" });
  spell("widen", { pay: { kind: "class", cls: "square", count: 1 }, ops: [{ op: "boardPlus" }, { op: "draw", n: 1 }], text: "이번 전투 동안 산판 +1칸. 1장 뽑기" });
  spell("spiral", { pay: { kind: "fibRun", len: 2 } });
  spell("factorize", { pay: { kind: "class", cls: "composite", count: 1, min: 8 }, ops: [{ op: "placeFactors" }, { op: "draw", n: 1 }], text: "연소한 수의 소인수들을 추가 (12→2·2·3). 1장 뽑기" });
}

/* ---------------- 적 패턴 (생명을 늘리지 않고 행동을 다양하게) ----------------
 * 기술: 적 턴 시작에 산판에서 조건에 맞는 수를 연소해 발동 → 플레이어가 그 수를 먼저 써 버리면 막힘.
 * 분노: 생명이 절반 이하가 되면 (적 턴 시작에) 한 번 돌입. 피해 +, 공격 횟수 +, 방어 수가 바뀜 등. */
export function applyPatterns(c: GameContent) {
  const sk = (id: string, x: EnemySkill) => c.enemies[id] && (c.enemies[id].skill = x);
  const rg = (id: string, x: EnemyRage) => c.enemies[id] && (c.enemies[id].rage = x);
  const half = 0.5;
  // 1층: 하나씩 배우기
  sk("f1_shield", { pay: { kind: "class", cls: "square", count: 1 }, acts: [{ act: "armor", n: 1 }], text: "제곱수 1개 → 보호막 +1" });
  rg("f1_sentry", { at: half, dmg: 1, text: "피해 +1" });
  rg("f1_boss", { at: half, attacks: 1, text: "매 턴 두 번 공격" });
  sk("f1_even", { pay: { kind: "class", cls: "even", count: 2, min: 4 }, acts: [{ act: "dmgUp", n: 1 }], cd: 3, text: "4 이상 짝수 2개 → 이번 턴 피해 +1" });
  rg("f1_odd", { at: half, dmg: 1, text: "피해 +1" });
  rg("f1_noise", { at: half, dmg: 1, text: "피해 +1" });
  sk("f1_boss", { pay: { kind: "class", cls: "mersenne", count: 1, min: 3 }, acts: [{ act: "dmgUp", n: 1 }], cd: 3, text: "메르센 수(3 이상) 1개 → 이번 턴 피해 +1" });
  // 2층
  rg("f2_knight", { at: half, attacks: 1, text: "매 턴 두 번 공격" });
  sk("f2_witch", { pay: { kind: "class", cls: "odd", count: 2 }, acts: [{ act: "hitUnits", n: 1 }], cd: 3, text: "홀수 2개 → 진영 유닛 모두 피해 1" });
  sk("f2_press", { pay: { kind: "class", cls: "any", count: 2, min: 5 }, acts: [{ act: "hitUnits", n: 1 }], cd: 3, text: "5 이상인 수 2개 → 진영 유닛 모두 피해 1" });
  sk("f2_auditor", { pay: { kind: "class", cls: "any", count: 1, min: 6 }, acts: [{ act: "hitCommander", n: 1 }], text: "6 이상인 수 1개 → 지휘관 피해 1" });
  rg("f2_sealer", { at: half, dmg: 1, text: "피해 +1" });
  rg("f2_shuffler", { at: half, def: 31, text: "방어 수 30 → 31 (소수)" });
  sk("f2_boss_c", { pay: { kind: "class", cls: "prime", count: 2, distinct: true }, acts: [{ act: "allArmor", n: 1 }], text: "서로 다른 소수 2개 → 모든 적 보호막 +1" });
  rg("f2_boss_c", { at: half, dmg: 1, text: "피해 +1" });
  rg("f2_boss_p", { at: half, attacks: 1, text: "매 턴 두 번 공격" });
  // 3층
  sk("f3_knight", { pay: { kind: "class", cls: "prime", count: 2, distinct: true }, acts: [{ act: "armor", n: 1 }, { act: "dmgUp", n: 1 }], text: "서로 다른 소수 2개 → 보호막 +1, 이번 턴 피해 +1" });
  rg("f3_peano", { at: half, attacks: 1, text: "매 턴 두 번 공격" });
  sk("f3_forget", { pay: { kind: "class", cls: "any", count: 2 }, acts: [{ act: "dmgUp", n: 1 }], text: "수 2개 → 이번 턴 피해 +1" });
  sk("f3_hcn", { pay: { kind: "divisorOf", n: 120, count: 3, min: 2 }, acts: [{ act: "heal", n: 2 }], cd: 3, text: "120의 약수(2 이상) 3개 → 생명 +2" });
  rg("f3_ghost", { at: half, def: 223, dmg: 1, text: "방어 수 221 → 223 (소수), 피해 +1" });
  sk("f3_cap99", { pay: { kind: "class", cls: "any", count: 1, min: 7 }, acts: [{ act: "dmgUp", n: 1 }], text: "7 이상인 수 1개 → 이번 턴 피해 +1" });
  sk("f3_boss_g", { pay: { kind: "class", cls: "even", count: 2, min: 4 }, acts: [{ act: "allArmor", n: 1 }], text: "4 이상 짝수 2개 → 모든 적 보호막 +1" });
  rg("f3_boss_g", { at: half, dmg: 1, text: "피해 +1" });
  sk("f3_boss_m", { pay: { kind: "class", cls: "mersenne", count: 2, min: 3 }, acts: [{ act: "hitUnits", n: 1 }], cd: 3, text: "메르센 수(3 이상) 2개 → 진영 유닛 모두 피해 1" });
  rg("f3_boss_m", { at: half, attacks: 1, text: "매 턴 두 번 공격" });
}

/* ---------------- AP 시스템 (12.8) ----------------
 * AP: 첫 턴 0, 턴마다 +1, 최대 3, 전투마다 초기화. 기술 1번째 1AP·2번째 2AP(다른 유닛), 패 돌리기 2AP(손패를 덱에 섞고 6장).
 * 사용률이 낮던 기술(어려움, 낼 수 있을 때 쓴 비율 20% 미만)에 AP +1 → 첫 기술로 쓰면 AP가 줄지 않는다.
 * AP 주문은 산판의 수를 넉넉히 태운다 (비움: 아무 수 3개 → 1장과 비슷한 무게). */
export const AP_SKILL_UNITS = ["perfect", "euler", "fermat", "divider", "euclid", "sanhak"];

export const AP_CARDS: SpellCardDef[] = [
  { type: "spell", id: "breath", name: "숨 고르기", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 3 }, ops: [{ op: "gainAp", n: 2 }], text: "AP +2" },
  { type: "spell", id: "focus", name: "몰입", rarity: 1, target: "none", pay: { kind: "sum", min: 30 }, ops: [{ op: "gainAp", n: 2 }, { op: "draw", n: 1 }], text: "AP +2, 1장 뽑기" },
  { type: "spell", id: "steady", name: "차근차근", rarity: 1, target: "none", pay: { kind: "run", len: 3 }, ops: [{ op: "gainAp", n: 1 }, { op: "draw", n: 1 }], text: "AP +1, 1장 뽑기" },
];

/** AP 주문 강화: 비용은 그대로 두고 뽑기를 더한다 */
export const AP_UPGRADES: Record<string, UpPatch[]> = {
  breath: [{ ops: [{ op: "gainAp", n: 2 }, { op: "draw", n: 1 }], text: "AP +2, 1장 뽑기" }],
  focus: [{ ops: [{ op: "gainAp", n: 3 }, { op: "draw", n: 1 }], text: "AP +3, 1장 뽑기" }],
  steady: [{ ops: [{ op: "gainAp", n: 1 }, { op: "draw", n: 2 }], text: "AP +1, 2장 뽑기" }],
};

export function applyAp(c: GameContent, upgrades = true) {
  c.rules.ap = { max: 3, gain: 1, skill: [1, 2], redraw: 2 };
  c.rules.redraw = 6;
  for (const d of AP_CARDS) c.cards[d.id] = clone(d);
  if (upgrades) addUpgrades(c, AP_UPGRADES);
  // 강화판까지 (강화가 ops를 통째로 바꿔도 AP +1이 남게 마지막에)
  for (const d of Object.values(c.cards)) {
    if (d.type !== "unit" || !d.skill || !AP_SKILL_UNITS.includes(d.base ?? d.id)) continue;
    if (d.skill.ops.some((o) => o.op === "gainAp")) continue;
    d.skill = { ...d.skill, ops: [...d.skill.ops, { op: "gainAp", n: 1 }], text: d.skill.text + ". AP +1" };
  }
}
