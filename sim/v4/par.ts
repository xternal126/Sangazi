/// <reference types="node" />
/** 원정을 여러 프로세스로 나눠 돌린다. worker: node … par.ts worker <json> */
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { BASE, adjusted } from "../../src/data/v4";
import { withLevels } from "../../src/data/v4/levels";
import { withRules } from "../../src/data/v4/axioms";
import type { V4Content } from "../../src/core/v4/types";
import { heuristicPicker, simRun, type RunLog, type Picker } from "./run";
import { valuePicker } from "./picker";

export interface Job { set: string; from: number; to: number; hp: number; extra?: string[]; picker?: string; patch?: string; upgrade?: "zone" | "elite" | "none"; diff?: string; axioms?: string[]; short?: { ups: number; startUps: number; command: number; picks?: number }; relics?: string[]; earnRelics?: boolean }

export function contentOf(set: string): V4Content {
  const c = set === "adj" ? adjusted() : set === "upg" ? withLevels(BASE) : JSON.parse(JSON.stringify(BASE));
  // 죽은 카드 대조군
  c.spells.dead_ctrl = { id: "dead_ctrl", name: "죽은 카드", role: "대조", cost: { fam: "any", count: 99 }, ops: [{ op: "draw", n: 0 }], text: "낼 수 없음" };
  return c;
}

export type Slim = Pick<RunLog, "won" | "battlesWon" | "floor" | "deck" | "battles">;

export function runJob(j: Job): Slim[] {
  let c = contentOf(j.set);
  if (j.patch) Function("c", j.patch)(c);
  if (j.diff || j.axioms) c = withRules(c, j.diff ?? "easy", j.axioms ?? []);
  const picker: Picker = j.picker === "value" ? valuePicker(j.set) : heuristicPicker;
  const metrics = { actions: {}, redraws: 0 };
  const out: Slim[] = [];
  for (let i = j.from; i < j.to; i++) {
    const r = simRun(c, i + 1, { hp: j.hp, extra: j.extra, picker, metrics, upgrade: j.upgrade, short: j.short, relics: j.relics, earnRelics: j.earnRelics });
    out.push({ won: r.won, battlesWon: r.battlesWon, floor: r.floor, deck: r.deck, battles: r.battles });
  }
  return out;
}

const SELF = fileURLToPath(import.meta.url);
const P = +(process.env.PAR ?? 4);

export async function runPar(j: Job): Promise<Slim[]> {
  const n = j.to - j.from;
  const parts: Job[] = [];
  for (let k = 0; k < P; k++) {
    const a = j.from + Math.floor((n * k) / P), b = j.from + Math.floor((n * (k + 1)) / P);
    if (b > a) parts.push({ ...j, from: a, to: b });
  }
  const res = await Promise.all(parts.map((p) => new Promise<Slim[]>((ok, bad) => {
    const ch = spawn(process.execPath, [...process.execArgv, SELF, "worker", JSON.stringify(p)], { stdio: ["ignore", "pipe", "inherit"] });
    let buf = "";
    ch.stdout.on("data", (d) => (buf += d));
    ch.on("close", (code) => (code === 0 ? ok(JSON.parse(buf)) : bad(new Error("worker " + code))));
  })));
  return res.flat();
}

if (process.argv[2] === "worker") process.stdout.write(JSON.stringify(runJob(JSON.parse(process.argv[3]))));
