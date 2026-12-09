/// <reference types="node" />
/** 측정한 카드 가치표로 보상 고르기 (sim/v4/values-<set>.json). 없으면 기본 휴리스틱 */
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { heuristicPicker, unitCostSum, type Picker } from "./run";

const DIR = fileURLToPath(new URL(".", import.meta.url));
export const TAKE_MIN = +(process.env.TAKE_MIN ?? 0.2);

export function valuePicker(set: string): Picker {
  const f = `${DIR}values-${set}.json`;
  if (!existsSync(f)) return heuristicPicker;
  const V: Record<string, number> = JSON.parse(readFileSync(f, "utf8"));
  return (c, deck, opts, floor, rng, command) => {
    let best: string | null = null;
    let bv = TAKE_MIN;
    for (const id of opts) {
      if (c.units[id] && unitCostSum(c, deck) + c.units[id].cost > command) continue;
      const v = V[id] ?? 0;
      if (v > bv) { bv = v; best = id; }
    }
    return best ?? (Object.keys(V).length ? null : heuristicPicker(c, deck, opts, floor, rng, command));
  };
}
