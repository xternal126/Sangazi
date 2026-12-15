/** 굴린 값의 대상·순서 추천 (전수 탐색). 봇과 화면의 '자동 공격'이 같이 쓴다. */
import type { V4Content, V4State } from "./types";

export const KILL_BONUS = 3;
export const enemyScore = (defs: number[]) => defs.reduce((a, d) => a + (d > 1 ? Math.log2(d) + KILL_BONUS : 0), 0);

/** [유닛 uid, 값, 적 uid] 순서 목록 */
/** c를 주면 작은 수 면역(minDiv)도 따진다 */
export function planAttacks(s: V4State, c?: V4Content): [string, number, string][] {
  const vals: { u: string; v: number }[] = [];
  for (const u of s.field) for (const p of u.pending) if (p.v > 1) vals.push({ u: u.uid, v: p.v });
  const defs = s.enemies.map((e) => e.def);
  const mins = s.enemies.map((e) => c?.enemies[e.id]?.minDiv ?? 0);
  let best = { sc: -Infinity, seq: [] as [number, number][] };
  const used = vals.map(() => false);
  const seq: [number, number][] = [];
  let nodes = 0;
  const rec = () => {
    if (++nodes > 50000) return;
    const sc = -enemyScore(defs);
    if (sc > best.sc + 1e-9) best = { sc, seq: [...seq] };
    for (let i = 0; i < vals.length; i++) {
      if (used[i]) continue;
      for (let j = 0; j < defs.length; j++) {
        if (defs[j] <= 1 || defs[j] % vals[i].v || vals[i].v < mins[j]) continue;
        used[i] = true; defs[j] /= vals[i].v; seq.push([i, j]);
        rec();
        seq.pop(); defs[j] *= vals[i].v; used[i] = false;
      }
    }
  };
  rec();
  return best.seq.map(([i, j]) => [vals[i].u, vals[i].v, s.enemies[j].uid]);
}
