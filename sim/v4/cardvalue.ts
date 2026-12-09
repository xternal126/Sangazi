/// <reference types="node" />
/**
 * v4 카드 가치: 시작 덱 + 그 카드 2장 vs 죽은 카드 2장. 점수 = 이긴 전투 + 완주 3.
 * npx tsx sim/v4/cardvalue.ts [set=base] [원정=300] [생명=3] [picker] → sim/v4/values-<set>.json, reports/v4-values-<set>.md
 */
import { writeFileSync } from "node:fs";
import { contentOf, runPar } from "./par";

const SET = process.argv[2] ?? "base";
const RUNS = +(process.argv[3] ?? 300);
const HP = +(process.argv[4] ?? 3);
const PICK = process.argv[5] ?? "heuristic";
const c = contentOf(SET);
const ids = (process.env.IDS?.split(",") ?? [...Object.keys(c.units), ...Object.keys(c.spells)]).filter((x) => x !== "dead_ctrl");

const score = async (extra: string[]) => {
  const logs = await runPar({ set: SET, from: 0, to: RUNS, hp: HP, extra, picker: PICK });
  return { sc: logs.reduce((a, r) => a + r.battlesWon + (r.won ? 3 : 0), 0) / RUNS, win: logs.filter((r) => r.won).length / RUNS };
};

async function main() {
const t0 = Date.now();
const dead = await score(["dead_ctrl", "dead_ctrl"]);
const none = await score([]);
const rows: { id: string; v: number; win: number }[] = [];
for (const id of ids) {
  const r = await score([id, id]);
  rows.push({ id, v: r.sc - dead.sc, win: r.win });
  console.error(id, (r.sc - dead.sc).toFixed(2));
}
rows.sort((a, b) => b.v - a.v);
const name = (id: string) => c.units[id]?.name ?? c.spells[id]?.name ?? id;
const kind = (id: string) => (c.units[id] ? `유닛 ${c.units[id].fam} ${c.units[id].cost}` : `주문 ${c.spells[id].role}`);
const L = [`# v4 카드 가치 (${SET === "adj" ? "조정안" : "기준안"}, 원정 ${RUNS}회, 생명 ${HP}, 보상 ${PICK})`, "",
  `2장 넣은 점수 − 죽은 카드 2장 점수. 점수 = 이긴 전투 수 + 완주 3. 죽은 카드 ${dead.sc.toFixed(2)} (완주 ${(dead.win * 100).toFixed(0)}%), 아무것도 안 넣음 ${none.sc.toFixed(2)} (${(none.win * 100).toFixed(0)}%).`, "",
  "| 카드 | 종류 | 가치 | 완주 |", "| --- | --- | --- | --- |",
  ...rows.map((r) => `| ${name(r.id)} | ${kind(r.id)} | ${r.v >= 0 ? "+" : ""}${r.v.toFixed(2)} | ${(r.win * 100).toFixed(0)}% |`),
  "", `(${((Date.now() - t0) / 60000).toFixed(1)}분)`];
writeFileSync(new URL(`../../reports/v4-values-${SET}.md`, import.meta.url), L.join("\n") + "\n");
if (!process.env.IDS) writeFileSync(new URL(`./values-${SET}.json`, import.meta.url), JSON.stringify(Object.fromEntries(rows.map((r) => [r.id, +r.v.toFixed(3)])), null, 1));
console.log(L.join("\n"));
}
main();
