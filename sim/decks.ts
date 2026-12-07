/// <reference types="node" />
/**
 * 시너지 덱 실험: npx tsx sim/decks.ts [전투 수/구성=30] [출력=reports/decks.md]
 * 덱마다 2·3층 일반·정예·보스 구성과 전투해 승률·턴·지휘관 피해를 잰다.
 * "범용" = 시너지 주문을 범용 주문(배가·대수의 법칙·응수·비움·직관)으로 바꾼 같은 덱 → 시너지 기여.
 * 카드별: 손에 들었을 때 비용 가능률·사용률, 유닛 기술 비용 가능률·사용률.
 */
import { writeFileSync } from "node:fs";
import { createBattle, endTurn } from "../src/core/battle";
import type { CardInstance, UnitCardDef } from "../src/core/types";
import { buildContent, P_OPTS } from "../src/data/tension";
import { botTurn, countEvents, Metrics, newMetrics } from "./bot";

const C = buildContent(P_OPTS);
const N = +(process.argv[2] ?? 30);
const OUT = process.argv[3] ?? "reports/decks.md";
const MODE = process.argv[4] ?? "";

interface DeckDef {
  name: string;
  idea: string;
  units: string[];
  spells: string[];
  /** 시너지 주문 → 범용 주문으로 바꿀 목록 */
  synergy: string[];
}
const GENERIC = ["double", "law", "retort", "empty", "insight", "double", "law"];

export const DECKS: DeckDef[] = [
  {
    name: "A 하나(1)와 열쇠",
    idea: "1을 모아 반드시 명중. 콜라츠가 큰 수를 1로 떨어뜨리고, 1 두 개로 광역",
    units: ["monad", "monad", "collatz", "jupan", "sangaji"],
    spells: ["stroke", "stroke", "master_key", "master_key", "collatz_step", "taunt", "insight"],
    synergy: ["stroke", "stroke", "master_key", "master_key", "collatz_step"],
  },
  {
    name: "B 소수의 체",
    idea: "소수를 만들어 쌍둥이 마비·체 거르기·소수의 축복 연타",
    units: ["twin", "twinseek", "sieve", "fermat", "factor"],
    spells: ["sieve_all", "bless", "bless", "twin_star", "key", "gcd_gate", "taunt"],
    synergy: ["sieve_all", "bless", "bless", "twin_star", "key", "gcd_gate"],
  },
  {
    name: "C 빈 산판",
    idea: "수를 크게 태워 산판을 비우고 브라마굽타 턴 끝 피해·선승 드로",
    units: ["brahma", "brahma", "zen", "locksmith", "jupan", "sangaji"],
    spells: ["law", "law", "empty", "empty", "cleanup", "insight", "taunt"],
    synergy: ["law", "law", "empty", "empty", "cleanup"],
  },
  {
    name: "D 제곱 요새",
    idea: "제곱수로 보호막·도발, 피타고라스가 제곱수 3개 이상이면 턴 끝 피해",
    units: ["square", "square", "pyth", "euclid", "perfect", "even"],
    spells: ["sq_shield", "sq_shield", "squaring", "widen", "oath", "taunt", "double"],
    synergy: ["sq_shield", "sq_shield", "squaring", "widen", "oath"],
  },
  {
    name: "E 적의 수로 반격",
    idea: "적이 남긴 수(빨강)를 응수·되받아치기·오일러가 소비. 덧붙이기로 적 수를 늘림",
    units: ["riposte", "riposte", "euler", "factor", "even", "jupan"],
    spells: ["retort", "retort", "counter", "counter", "add_die", "taunt", "insight"],
    synergy: ["retort", "retort", "counter", "counter", "add_die"],
  },
  {
    name: "Z 기본기 (시너지 없음)",
    idea: "가치표 상위 유닛 + 범용 주문",
    units: ["gauss", "monad", "brahma", "fibo", "sanhak"],
    spells: ["taunt", "insight", "double", "double", "retort", "law", "empty"],
    synergy: [],
  },
];

const ENC: [string, string[]][] = [];
for (const f of [1, 2]) {
  const fl = C.floors[f];
  for (const k of ["late", "elite", "boss"] as const) fl[k].forEach((g, i) => ENC.push([`${f + 1}층 ${k}${i}`, g]));
}

function deckOf(units: string[], spells: string[]): CardInstance[] {
  return [...units, ...spells].map((id, i) => ({ uid: i + 1, id }));
}
const command = (d: DeckDef) => d.units.reduce((t, id) => t + (C.cards[id] as UnitCardDef).cost, 0);

interface Res {
  win: number;
  cleared: number;
  turns: number;
  hurt: number;
  m: Metrics;
}
/** 연전: 2·3층 구성 ${ENC.length}개를 지휘관 체력을 이어서 차례로. 지면 거기서 끝 */
function play(units: string[], spells: string[]): Res {
  const m = newMetrics();
  let win = 0, cleared = 0, turns = 0, hurt = 0, battles = 0;
  for (let i = 0; i < N; i++) {
    let hp = 10;
    let k = 0;
    for (const [, enemies] of ENC) {
      const { state: s } = createBattle(C, { deck: deckOf(units, spells), enemies, commander: { hp, maxHp: 10 }, seed: 31337 + i * 97 + k });
      while (s.phase === "player" && s.turn <= 40) {
        botTurn(C, s, undefined, m);
        if (s.phase !== "player") break;
        const r = endTurn(C, s);
        if (r.ok) countEvents(m, r.events, s);
      }
      battles++;
      turns += s.turn;
      hurt += hp - Math.max(0, s.commander.hp);
      hp = Math.max(0, s.commander.hp);
      if (s.phase !== "won") break;
      k++;
    }
    cleared += k;
    if (k === ENC.length) win++;
  }
  return { win: win / N, cleared: cleared / N, turns: turns / battles, hurt: hurt / battles, m };
}

const pc = (x: number) => Math.round(x * 100) + "%";
if (MODE === "double") {
  // 배가 검사: 시너지 덱의 시너지 주문 2장을 배가로 / 기본기 덱에서 배가를 직관으로
  const f = (x: Res) => `완주 ${pc(x.win)} 돌파 ${x.cleared.toFixed(1)} 턴 ${x.turns.toFixed(1)} 피해 ${x.hurt.toFixed(2)}`;
  for (const d of DECKS) {
    let k = 0;
    const sp = d.spells.map((id) => (d.synergy.includes(id) && k++ < 2 ? "double" : id));
    if (d.synergy.length) console.log(d.name, "+배가2:", f(play(d.units, sp)));
    else console.log(d.name, "배가 없이:", f(play(d.units, d.spells.map((id) => (id === "double" ? "insight" : id)))));
  }
  process.exit(0);
}
const nm = (id: string) => C.cards[id].name;
let md = `# 시너지 덱 실험 (sim/decks.ts)

체험판 로스터(재설계 적용, 강화 없음). 판단 봇.
**연전**: 2·3층 일반(late)·정예·보스 ${ENC.length}개 구성을 지휘관 ❤10을 이어 가며 차례로 싸움 (회복 없음) × ${N}회.
- 완주 = ${ENC.length}전을 모두 이긴 비율 · 돌파 = 쓰러지기 전 이긴 전투 수 평균 · 턴/피해 = 전투당 평균
- "범용"은 시너지 주문만 범용 주문(배가·대수의 법칙·응수·비움·직관)으로 바꾼 같은 덱
- "빈손"은 시너지 주문을 직관(무료 1장 뽑기, 소멸)으로 바꾼 같은 덱 = 그 주문들이 없는 것과 거의 같음

| 덱 | 지휘력 | 완주 | 돌파 | 턴/전 | 피해/전 | 범용: 완주 | 돌파 | 턴/전 | 피해/전 | 빈손: 완주 | 돌파 | 턴/전 | 피해/전 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
`;
const detail: string[] = [];
for (const d of DECKS) {
  const r = play(d.units, d.spells);
  let gen: Res | null = null, bare: Res | null = null;
  if (d.synergy.length) {
    let k = 0;
    const sp = d.spells.map((id) => (d.synergy.includes(id) ? GENERIC[k++ % GENERIC.length] : id));
    gen = play(d.units, sp);
    bare = play(d.units, d.spells.map((id) => (d.synergy.includes(id) ? "insight" : id)));
  }
  const f = (x: Res | null) => (x ? `${pc(x.win)} | ${x.cleared.toFixed(1)} | ${x.turns.toFixed(1)} | ${x.hurt.toFixed(2)}` : "- | - | - | -");
  md += `| ${d.name} | ${command(d)} | ${f(r)} | ${f(gen)} | ${f(bare)} |\n`;
  console.log(d.name, f(r), "//", f(gen), "//", f(bare));
  const lines = [...new Set(d.spells)].map((id) => {
    const s = r.m.spells[id];
    return s ? `${nm(id)} 비용 ${pc(s.pay / s.hand)} · 사용 ${pc(s.used / s.hand)}` : `${nm(id)} -`;
  });
  const ul = [...new Set(d.units)].map((id) => {
    const s = r.m.skills[id], u = r.m.units[id];
    const tr = u ? Object.entries(u.trig).map(([k, v]) => `${k.startsWith("board:") ? "산판" : C.effects[k]?.label ?? k} ${pc(v / Math.max(1, u.turns))}`).join(", ") : "";
    return `${nm(id)} 기술 비용 ${s ? pc(s.pay / s.field) : "-"} · 사용 ${s ? pc(s.used / s.field) : "-"}${u ? ` · 명중 ${pc(u.hits / Math.max(1, u.attacks))} · 패시브 ${tr || "없음"}` : ""}`;
  });
  detail.push(`### ${d.name}\n${d.idea}\n\n- 유닛: ${d.units.map(nm).join(", ")}\n- 주문: ${d.spells.map(nm).join(", ")}\n- 주문별 (손에 든 턴 기준): ${lines.join(" / ")}\n- 유닛별 (진영 턴 기준): ${ul.join(" / ")}\n`);
}
md += "\n" + detail.join("\n");
writeFileSync(OUT, md);
console.log(md);
