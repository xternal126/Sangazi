/// <reference types="node" />
/**
 * tension.ts 결과(JSON 파일들)를 표로: npx tsx sim/tension-report.ts <폴더> [자세히 볼 변형]
 */
import { readdirSync, readFileSync } from "node:fs";
import { CONTENT } from "../src/data";
import { buildContent, FULL_OPTS } from "./tension-content";

const dir = process.argv[2];
const focus = process.argv[3];
const rows = readdirSync(dir)
  .filter((f) => f.endsWith(".json") && readFileSync(`${dir}/${f}`, "utf8").trim())
  .map((f) => JSON.parse(readFileSync(`${dir}/${f}`, "utf8")))
  .sort((a, b) => a.name.localeCompare(b.name));

const pct = (x: number) => `${Math.round(x * 100)}%`;
type Rec = Record<string, { hand?: number; field?: number; pay: number; used: number }>;
/** 주문별 지불 가능률의 분포: 40% 미만 / 40~70% / 70% 초과 (손패 10턴 이상인 카드만) */
function band(sp: Rec) {
  const rs = Object.values(sp).filter((r) => (r.hand ?? 0) >= 10 && r.pay < (r.hand ?? 0) + 1).map((r) => r.pay / r.hand!);
  const lo = rs.filter((r) => r < 0.4).length, hi = rs.filter((r) => r > 0.7).length;
  return `${lo}/${rs.length - lo - hi}/${hi}`;
}
function skillRate(sk: Rec) {
  let f = 0, u = 0, p = 0;
  for (const r of Object.values(sk)) {
    f += r.field ?? 0;
    u += r.used;
    p += r.pay;
  }
  return f ? `${pct(u / f)} (가능 ${pct(p / f)})` : "-";
}
console.log("| 안 | smart | random | 지옥 | 점유율 | 밀려남/턴 | 기술 사용률 | 주문 지불가능률 <40/40~70/>70 |");
console.log("|---|---|---|---|---|---|---|---|");
for (const r of rows)
  console.log(`| ${r.name} | ${pct(r.smart)} | ${pct(r.random)} | ${pct(r.hell)} | ${pct(r.occ)} | ${r.pushPerTurn.toFixed(2)} | ${skillRate(r.skills)} | ${band(r.spells)} |`);

if (focus) {
  const r = rows.find((x) => x.name === focus);
  const c = buildContent(r?.opts ?? FULL_OPTS);
  console.log(`\n### ${focus} 주문별\n\n| 주문 | 손패 턴 | 지불 가능 | 사용/손패 |\n|---|---|---|---|`);
  for (const [id, s] of Object.entries(r.spells as Rec).sort((a, b) => b[1].pay / b[1].hand! - a[1].pay / a[1].hand!))
    if (s.hand! >= 10) console.log(`| ${c.cards[id]?.name ?? CONTENT.cards[id]?.name ?? id} | ${s.hand} | ${pct(s.pay / s.hand!)} | ${pct(s.used / s.hand!)} |`);
  console.log(`\n### ${focus} 기술별\n\n| 유닛 | 진영 턴 | 지불 가능 | 사용 |\n|---|---|---|---|`);
  for (const [id, s] of Object.entries(r.skills as Rec).sort((a, b) => b[1].used / b[1].field! - a[1].used / a[1].field!))
    console.log(`| ${c.cards[id]?.name ?? id} | ${s.field} | ${pct(s.pay / s.field!)} | ${pct(s.used / s.field!)} |`);
}
