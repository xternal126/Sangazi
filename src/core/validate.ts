import { parseDie } from "./dice";
import { OP_SIDE } from "./spells";
import type { GameContent } from "./types";

/** 로스터가 설계 원칙을 어기지 않는지 검사. 문제 목록을 돌려준다. */
export function validateContent(c: GameContent): string[] {
  const out: string[] = [];
  for (const [id, d] of Object.entries(c.cards)) {
    if (d.id !== id) out.push(`${id}: id 불일치`);
    if (d.type === "unit") {
      const p = parseDie(d.die);
      if (p.count !== 1) out.push(`${id}: 유닛은 주사위 1개`);
      if (d.effects.length > 2) out.push(`${id}: 효과는 2개까지`);
      for (const e of d.effects) if (!c.effects[e]) out.push(`${id}: 없는 효과 ${e}`);
      if (d.skill) {
        const tg = d.skill.target === "self" ? "ally" : d.skill.target;
        for (const op of d.skill.ops) {
          const side = OP_SIDE[op.op];
          if (op.op !== "draw" && side !== tg && side !== "none") out.push(`${id}: 기술 ${op.op}는 ${side} 대상 작업인데 기술 대상은 ${d.skill.target}`);
        }
      }
    } else {
      for (const op of d.ops) {
        const side = OP_SIDE[op.op];
        if (side !== d.target && side !== "none") out.push(`${id}: ${op.op}는 ${side} 대상 작업인데 카드 대상은 ${d.target}`);
        if (op.op === "grantEffect" && !c.effects[op.effect]) out.push(`${id}: 없는 효과 ${op.effect}`);
      }
    }
  }
  for (const [id, e] of Object.entries(c.enemies)) {
    for (const s of e.dice) parseDie(s);
    for (const x of e.effects) if (!c.effects[x]) out.push(`${id}: 없는 효과 ${x}`);
    if (e.boss && !e.note) out.push(`${id}: 보스 기믹 설명(note) 없음`);
    if (e.summon && !c.enemies[e.summon.enemy]) out.push(`${id}: 없는 소환 대상`);
  }
  return out;
}
