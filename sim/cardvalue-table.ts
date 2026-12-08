/** cardvalue.ts 출력(JSON 줄)을 모아 원정 봇이 쓰는 카드 가치표 sim/card-values.json 으로 만든다.
 * 값 = 그 카드 2장 점수 − 죽은 카드 2장 점수 (0보다 크면 덱 칸값 이상).
 * npx tsx sim/cardvalue-table.ts out0.jsonl out1.jsonl ... */
import { readFileSync, writeFileSync } from "fs";

const rows = process.argv.slice(2).flatMap((f) => readFileSync(f, "utf8").trim().split("\n").map((l) => JSON.parse(l)));
const dead = rows.find((r) => r.id === "dead_ctrl")?.score;
if (dead === undefined) throw new Error("죽은 카드 대조군이 없습니다");
const table: Record<string, number> = {};
for (const r of rows) if (!r.id.endsWith("_ctrl") && !r.id.endsWith("!")) table[r.id] = Math.round((r.score - dead) * 100) / 100;
writeFileSync(new URL("./card-values.json", import.meta.url), JSON.stringify(table, null, 1) + "\n");
console.log(`카드 ${Object.keys(table).length}장 → sim/card-values.json`);
