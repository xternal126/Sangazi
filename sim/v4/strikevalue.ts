/// <reference types="node" />
/**
 * 일격 가치: 같은 규칙에서 유닛의 일격을 막았을 때(AP 99)와 비교. 점수 = 이긴 전투 + 완주 3, 일반·정예 평균 턴.
 * npx tsx sim/v4/strikevalue.ts [원정=200] [생명=3] [변형 패치 JS(선택)] → reports/v4-strike.md
 */
import { writeFileSync } from "node:fs";
import { runPar } from "./par";

const RUNS = +(process.argv[2] ?? 200);
const HP = +(process.argv[3] ?? 3);
const BASEPATCH = process.argv[4] ?? process.env.PATCH ?? "";
const OUT = process.env.OUT ?? "reports/v4-strike.md";
const off = (...ids: string[]) => ids.map((id) => `c.units.${id}.strikeAp = 99;`).join("");
const VARIANTS: Record<string, string> = {
  "기준": "",
  "산가지 일격 없음": off("sangaji"),
  "분해공 일격 없음": off("splitter"),
  "주판알 일격 없음": off("abacus"),
  "시작 유닛 일격 모두 없음": off("sangaji", "splitter", "abacus"),
  "모든 유닛 일격 없음": "for (const u of Object.values(c.units)) u.strikeAp = 99;",
};

async function main() {
  const L = [`# 일격 가치 (원정 ${RUNS}, 생명 ${HP})${BASEPATCH ? " — 변형 적용" : ""}`, "",
    "점수 = 이긴 전투 + 완주 3. 차이 = 기준 − 그 일격을 막은 점수 (클수록 그 일격이 값짐).", "",
    "| 규칙 | 점수 | 차이 | 완주 | 일반 턴 | 정예 턴 |", "| --- | --- | --- | --- | --- | --- |"];
  let base = 0;
  for (const [name, patch] of Object.entries(VARIANTS)) {
    const logs = await runPar({ set: "base", from: 0, to: RUNS, hp: HP, picker: "heuristic", patch: BASEPATCH + patch });
    const sc = logs.reduce((a, r) => a + r.battlesWon + (r.won ? 3 : 0), 0) / RUNS;
    if (!patch) base = sc;
    const bs = logs.flatMap((r) => r.battles);
    const t = (k: string) => { const x = bs.filter((b) => b.kind === k && b.won); return (x.reduce((a, b) => a + b.turns, 0) / Math.max(1, x.length)).toFixed(1); };
    L.push(`| ${name} | ${sc.toFixed(2)} | ${patch ? (base - sc >= 0 ? "+" : "") + (base - sc).toFixed(2) : "-"} | ${((logs.filter((r) => r.won).length / RUNS) * 100).toFixed(0)}% | ${t("normal")} | ${t("elite")} |`);
    console.error(L[L.length - 1]);
  }
  writeFileSync(OUT, L.join("\n") + "\n");
}
main();
