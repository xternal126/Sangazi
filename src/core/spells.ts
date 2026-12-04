import { stepFace } from "./dice";
import { isPrime, minPrimeFactor } from "./numtheory";
import type { Combatant, GameContent, SpellOp } from "./types";

/** 각 작업이 맞는 대상 진영 (방향의 대칭 원칙) */
export const OP_SIDE: Record<SpellOp["op"], "ally" | "enemy" | "none"> = {
  shrinkDie: "ally",
  growDie: "enemy",
  addDie: "enemy",
  multiplyDef: "enemy",
  reduceDef: "ally",
  transform: "ally",
  shield: "ally",
  taunt: "ally",
  revive: "ally",
  grantEffect: "ally",
  draw: "none",
};

/**
 * 작업을 적용한다. 효과가 없으면(한계치 등) 아무것도 바꾸지 않고 이유를 돌려준다.
 * dry=true면 판정만 한다.
 */
export function applyOp(c: GameContent, op: SpellOp, t: Combatant | null, dry: boolean): string | null {
  const R = c.rules;
  if (op.op === "draw") return null; // 드로우는 battle에서 처리
  if (!t) return "대상이 필요합니다";
  switch (op.op) {
    case "shrinkDie":
    case "growDie": {
      const before = t.dice[0];
      const after = stepFace(before, op.op === "shrinkDie" ? -1 : 1, R.minFace, R.maxFace);
      if (after === before) return "더 바꿀 수 없습니다";
      if (!dry) t.dice[0] = after;
      return null;
    }
    case "addDie":
      if (t.dice.length >= R.maxEnemyDice) return `주사위는 ${R.maxEnemyDice}개까지`;
      if (!dry) t.dice.push(op.die);
      return null;
    case "multiplyDef":
      if (t.def * op.factor > R.maxDef) return "더 키울 수 없습니다";
      if (!dry) t.def *= op.factor;
      return null;
    case "reduceDef":
      if (t.def < 2 || isPrime(t.def)) return "소수는 약분할 수 없습니다";
      if (!dry) t.def /= minPrimeFactor(t.def);
      return null;
    case "transform":
      if (t.status.transforms.includes(op.t)) return "이미 적용됨";
      if (!dry) t.status.transforms.push(op.t);
      return null;
    case "shield":
    case "taunt":
    case "revive":
      if (t.status[op.op]) return "이미 적용됨";
      if (!dry) t.status[op.op] = true;
      return null;
    case "grantEffect":
      if (t.effects.includes(op.effect)) return "이미 가진 효과";
      if (!dry) t.effects.push(op.effect);
      return null;
  }
}
