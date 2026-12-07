/// <reference types="node" />
/**
 * 유닛 가치 판정: npx tsx sim/unitvalue.ts [안=cur] [원정 수=80] [출력=reports/unit-value.md]
 *
 * 모든 값은 "적에게 준 피해로 환산한 점수"(피해 환산)로 맞춘다.
 *  - 명중  P_hit  = 적 방어 수(등장 빈도 가중)를 이 유닛 주사위가 뚫을 확률
 *  - 회피  1−P_hurt, P_hurt = 적 주사위(등장 빈도 가중)가 이 유닛 방어 수를 뚫을 확률
 *  - 수명  min(L, 생명 / (노림당 기대 피해 × 2))  (L = 전투 길이 기준 5턴, 매 턴 적 둘에게 노림을 받는다고 가정)
 *  - 턴당 기여 = 공격(P_hit×피해) + 기술(비용 가능률 × 1회 효과 × 기술 몫 0.5) + 패시브(실측 발동률 × 1회 효과)
 *  - 가치 = 턴당 기여 × 수명 + 흡수(0.5 × min(생명, 노림당 기대 피해 × L))
 *  - 가성비 = 가치 ÷ 코스트, 기준선 = b×(코스트+1) (+1은 카드 한 장 몫), 편차 = 가치 ÷ 기준선
 *  - 강화 효율 = 면▼ 1회 / 고유 강화 끝까지 했을 때 가치 증가율
 * 기술 비용 가능률: 그 유닛이 진영에 있던 턴의 산판 표본에서 비용을 낼 수 있던 비율 (강화판 비용도 같은 표본으로 잼).
 * 패시브 발동률: 판단 봇 원정(보통 난이도) 실측.
 */
import { writeFileSync } from "node:fs";
import { stepFace } from "../src/core/dice";
import { hitProb } from "../src/core/judge";
import { canPay } from "../src/core/board";
import type { BattleState, Combatant, Cost, EffectDef, GameContent, SkillDef, SpellOp, UnitCardDef } from "../src/core/types";
import { buildContent, P_OPTS, TensionOpts } from "../src/data/tension";
import { BoardSample, Metrics, newMetrics } from "./bot";
import { simRun } from "./expedition";

export const VALUE_VARIANTS: Record<string, TensionOpts> = {
  old: { ...P_OPTS, rework: false },
  cur: P_OPTS,
};

const L = 5; // 기준 전투 길이 (턴)
const FOCUS = 2; // 노림당한 유닛에게 한 턴에 들어오는 공격 수 (적 2명이 같은 대상을 노림)
const ENEMIES_AVG = 1.8; // 광역 효과가 닿는 평균 적 수
const SKILL_SHARE = 0.5; // 기술은 진영 전체 턴당 1회 → 한 유닛 몫
const BURN = 0.1; // 수 하나를 연소하는 기회비용
const BOARD = 0.15; // 산판에 수를 놓거나 바꾸는 효과 한 번의 가치 (주문 비용 공급)
const DRAW = 0.6;
const ARMOR = 0.6;
const STUN = 0.8;

/* ---------------- 적 등장 빈도 ---------------- */

export interface Foe {
  def: number;
  dice: string[];
  dmg: number;
  w: number;
}
export function foes(c: GameContent): Foe[] {
  const w = new Map<string, number>();
  const add = (id: string, x: number) => w.set(id, (w.get(id) ?? 0) + x);
  const share = { early: 0.3, late: 0.4, elite: 0.15, boss: 0.15 } as const;
  for (const f of c.floors)
    for (const k of ["early", "late", "elite", "boss"] as const) {
      const groups = f[k];
      for (const g of groups)
        for (const id of g) {
          add(id, share[k] / groups.length);
          const sm = c.enemies[id].summon;
          if (sm) add(sm.enemy, (share[k] / groups.length) * 0.5);
        }
    }
  return [...w].map(([id, x]) => ({ def: c.enemies[id].def, dice: c.enemies[id].dice, dmg: c.enemies[id].dmg, w: x }));
}
const wavg = (fs: Foe[], f: (x: Foe) => number) => fs.reduce((t, x) => t + x.w * f(x), 0) / fs.reduce((t, x) => t + x.w, 0);

/* ---------------- 효과 1회의 가치 ---------------- */

function burnCount(p: Cost): number {
  switch (p.kind) {
    case "free": return 0;
    case "class": case "targetDivisor": case "divisorOf": return p.count;
    case "pair": case "twin": return 2;
    case "run": case "fibRun": return p.len;
    case "sum": return Math.ceil(p.min / 8);
    case "all": return p.min;
    case "upTo": return p.count;
    default: return 1;
  }
}

function opValue(op: SpellOp, u: UnitCardDef, pHit: number, fs: Foe[]): number {
  switch (op.op) {
    case "damage": return op.n;
    case "damageAll": return op.n * ENEMIES_AVG;
    case "poison": return op.n * 0.8;
    case "armor": return op.n * ARMOR;
    case "armorGcd": return 1.5 * ARMOR;
    case "stun": return STUN;
    case "taunt": return 0.3;
    case "dmgUp": return op.n * pHit;
    case "bonusAttack": return pHit * u.dmg;
    case "keyOne": case "setKey": return (1 - pHit) * u.dmg + (u.effects.includes("key_dmg") ? 1 : 0);
    case "rollPlus": return 0.1;
    case "draw": return op.n * DRAW;
    case "healLowest": return op.n * ARMOR;
    case "transform": return (wavg(fs, (x) => hitProb([u.die], x.def, [op.t])) - pHit) * u.dmg;
    case "pin": return BOARD;
    default: return op.op.startsWith("place") ? BOARD * 1.5 : BOARD;
  }
}

/** 이 유닛이 있던 턴의 산판 표본에서 기술 비용을 낼 수 있던 비율 (턴 시작 또는 끝) */
export function payRate(sk: SkillDef, samples: BoardSample[]): number {
  if (!samples.length) return 0.5;
  const can = (board: BoardSample["start"], defs: number[]) => {
    const st = { board } as unknown as BattleState;
    if (sk.pay.kind === "targetDivisor") return defs.some((d) => canPay(st, sk.pay, { def: d } as unknown as Combatant));
    return canPay(st, sk.pay);
  };
  return samples.filter((x) => can(x.start, x.defs) || can(x.end, x.defs)).length / samples.length;
}

/** 계열 보너스(per) 어림: 상한의 절반만큼 (산판에 그 계열 수가 남아 있을 때가 많지 않음) */
const perValue = (op: SpellOp, pHit: number) => ("per" in op && op.per ? op.per.cap * 0.5 * (op.op === "dmgUp" ? pHit : op.op === "armor" ? ARMOR : 1) : 0);
export function skillValue(sk: SkillDef, u: UnitCardDef, pHit: number, fs: Foe[]): number {
  const gain = sk.ops.reduce((t, op) => t + opValue(op, u, pHit, fs) + perValue(op, pHit), 0);
  return gain - (sk.keep ? 0 : burnCount(sk.pay) * BURN);
}

function effectValue(e: EffectDef, u: UnitCardDef, pHit: number): number {
  const a = e.action;
  switch (a.kind) {
    case "extraAttack": return pHit * u.dmg;
    case "bonusDamage": return a.n;
    case "stun": case "resPrimeStun": return STUN;
    case "poison": return a.n * 0.8;
    case "heal": case "eatDivisor": return ARMOR;
    case "eatEnemyPoison": return 0.8 + BOARD;
    case "resOddDamage": return 1.5;
    case "resRunDamage": return 1;
    case "resClassDamage": return a.n;
    case "startDrawIfFew": case "resPinDraw": return DRAW;
    case "resSquareShot": return a.n;
    case "resEmptyNova": return a.single ? a.n : a.n * ENEMIES_AVG;
    case "resPrimeArmor": case "pushSquareArmor": return ARMOR;
    case "resSquareGuard": case "keyDamage": return 0; // 따로 셈 (방어 / 기술)
    default: return BOARD; // 산판에 수를 놓거나 바꾸는 효과
  }
}

/* ---------------- 유닛 하나 ---------------- */

export interface UnitValue {
  id: string;
  name: string;
  cost: number;
  stat: number;
  pHit: number;
  evade: number;
  life: number;
  atk: number;
  skill: number;
  skillPay: number;
  passive: number;
  absorb: number;
  value: number;
  perCost: number;
  dieUp: number;
  upUp: number;
}

export function unitValue(c: GameContent, id: string, m: Metrics | null, fs: Foe[], die?: string): UnitValue {
  const u = c.cards[id] as UnitCardDef;
  const d = die ?? u.die;
  const pHit = wavg(fs, (x) => hitProb([d], x.def));
  const pHurt = wavg(fs, (x) => hitProb(x.dice, u.def));
  let dIn = wavg(fs, (x) => hitProb(x.dice, u.def) * x.dmg);
  if (u.effects.includes("sq_guard")) dIn *= 0.7; // 제곱수 2개 이상일 때 피해 −1 (대략 30% 경감)
  const life = Math.min(L, u.hp / Math.max(dIn * FOCUS, 0.05));
  const atk = pHit * u.dmg;
  const base = id.replace(/\+*$/, "");
  const skillPay = u.skill ? payRate(u.skill, m?.boards[base] ?? []) : 0;
  const skill = u.skill ? Math.max(0, skillValue(u.skill, u, pHit, fs)) * skillPay * SKILL_SHARE : 0;
  // 패시브: 실측 발동률 × 1회 가치 (원본 id 기준으로 셈)
  const st = m?.units[base];
  let passive = 0;
  if (st && st.turns) {
    for (const eid of u.effects) {
      const e = c.effects[eid];
      let n = st.trig[eid] ?? 0;
      if (e.at === "turnStart" && !n) n = Object.entries(st.trig).filter(([k]) => k.startsWith("board:")).reduce((t, [, v]) => t + v, 0);
      passive += (n / st.turns) * effectValue(e, u, pHit);
    }
  }
  const absorb = 0.5 * Math.min(u.hp, dIn * L);
  const value = (atk + skill + passive) * life + absorb;
  return {
    id, name: u.name, cost: u.cost, stat: u.dmg + u.hp, pHit, evade: 1 - pHurt, life, atk, skill, skillPay, passive, absorb, value,
    perCost: value / u.cost, dieUp: 0, upUp: 0,
  };
}

export function allValues(c: GameContent, m: Metrics | null): UnitValue[] {
  const fs = foes(c);
  const out: UnitValue[] = [];
  for (const d of Object.values(c.cards)) {
    if (d.type !== "unit" || d.base) continue;
    const v = unitValue(c, d.id, m, fs);
    const down = stepFace(d.die, -1, c.rules.minFace, c.rules.maxFace);
    v.dieUp = down === d.die ? 0 : unitValue(c, d.id, m, fs, down).value / v.value - 1;
    let top = d.id;
    while (c.cards[top].up) top = c.cards[top].up!;
    v.upUp = top === d.id ? 0 : unitValue(c, top, m, fs).value / v.value - 1;
    out.push(v);
  }
  return out;
}

/**
 * 기준선: 가치 = b × (코스트 + 1). +1은 카드 한 장이 손패·출격 칸을 차지하는 몫
 * (그래서 1코스트가 2코스트의 절반이 아니라 2/3를 기대받는다)
 */
export function fitLine(vs: UnitValue[]): { a: number; b: number } {
  const b = vs.reduce((t, v) => t + v.value * (v.cost + 1), 0) / vs.reduce((t, v) => t + (v.cost + 1) ** 2, 0);
  return { a: b, b };
}

export function runMetrics(c: GameContent, runs: number): Metrics {
  const m = newMetrics();
  for (let i = 0; i < runs; i++) simRun(c, 9100 + i, "smart", 0, "normal", m);
  return m;
}

const f1 = (x: number) => x.toFixed(1), f2 = (x: number) => x.toFixed(2), pc = (x: number) => Math.round(x * 100) + "%";

export function table(vs: UnitValue[], title: string): string {
  const { b } = fitLine(vs);
  const rows = [...vs].sort((x, y) => x.cost - y.cost || y.value - x.value).map((v) => {
    const fit = b * (v.cost + 1);
    const dev = v.value / fit;
    const mark = dev > 1.25 ? " ▲" : dev < 0.8 ? " ▼" : "";
    return `| ${v.name} | ${v.cost} | ${v.stat} | ${pc(v.pHit)} | ${pc(v.evade)} | ${f1(v.life)} | ${f2(v.atk)} | ${f2(v.skill)} (${pc(v.skillPay)}) | ${f2(v.passive)} | ${f1(v.absorb)} | **${f1(v.value)}** | ${f1(v.perCost)} | ${pc(dev)}${mark} | ${v.dieUp ? "+" + pc(v.dieUp) : "-"} | ${v.upUp ? "+" + pc(v.upUp) : "-"} |`;
  });
  return `### ${title}

기준선: 가치 ≈ ${f1(b)}×(코스트+1) · 편차 ▲ 125% 초과(너무 셈) / ▼ 80% 미만(너무 약함)

| 유닛 | 코 | 스탯 | 명중 | 회피 | 수명 | 공격/턴 | 기술/턴 (비용 가능) | 패시브/턴 | 흡수 | 가치 | 가성비 | 편차 | 면▼ | 고유강화 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
${rows.join("\n")}
`;
}

if (process.argv[1]?.endsWith("unitvalue.ts")) {
  const name = process.argv[2] ?? "cur";
  const runs = +(process.argv[3] ?? 80);
  const outFile = process.argv[4] ?? "reports/unit-value.md";
  const c = buildContent(VALUE_VARIANTS[name]);
  const t0 = Date.now();
  const m = runMetrics(c, runs);
  const vs = allValues(c, m);
  const md = table(vs, `안 ${name} · 원정 ${runs}회 실측`);
  writeFileSync(outFile, md);
  console.log(md);
  console.log(`(${((Date.now() - t0) / 1000).toFixed(0)}초)`);
}
