import { place } from "./board";
import { stepFace } from "./dice";
import { divisors, isPrime, isSquare, primeFactors, reverseDigits } from "./numtheory";
import type { BattleEvent, BattleState, Combatant, Enemy, GameContent, SpellOp, Unit } from "./types";

/** 각 작업이 맞는 대상 진영 (방향의 대칭 원칙) */
export const OP_SIDE: Record<SpellOp["op"], "ally" | "enemy" | "none"> = {
  placeFactors: "none",
  placeDouble: "none",
  placeSum: "none",
  placeSquare: "none",
  placeReverse: "none",
  placeN: "none",
  pin: "none",
  boardPlus: "none",
  draw: "none",
  damageAll: "none",
  shrinkDie: "ally",
  transform: "ally",
  taunt: "ally",
  revive: "ally",
  grantEffect: "ally",
  bonusAttack: "ally",
  setKey: "ally",
  divideDef: "ally",
  armorSqrt: "ally",
  growDie: "enemy",
  addDie: "enemy",
  multiplyDef: "enemy",
  damage: "enemy",
  stunIfDivides: "enemy",
};

/** 주문 하나를 쓸 때의 맥락 */
export interface SpellCtx {
  /** 낸 수 */
  paid: number[];
  /** 낸 수의 산판 인덱스 (keep 비용일 때 고정 등에 씀) */
  paidIdx: number[];
  events: BattleEvent[];
  /** 데미지 처리 (battle이 넘겨줌: 파괴·승패 처리 포함) */
  hurt: (e: Enemy, n: number) => void;
}

/**
 * 작업을 적용한다. 효과가 없으면 아무것도 바꾸지 않고 이유를 돌려준다.
 * dry=true면 판정만 한다. 드로우는 battle에서 처리.
 */
export function applyOp(c: GameContent, s: BattleState, op: SpellOp, t: Combatant | null, ctx: SpellCtx, dry: boolean): string | null {
  const R = c.rules;
  const x = ctx.paid[0];
  const fit = (v: number) => Number.isInteger(v) && v >= 1 && v <= R.maxNum;
  const put = (vs: number[]) => {
    if (!dry) for (const v of vs) place(c, s, v, "ally", ctx.events);
  };
  switch (op.op) {
    case "draw":
      return null;
    case "placeFactors": {
      if (x === undefined || x < 4 || isPrime(x)) return "합성수가 필요합니다";
      put(primeFactors(x));
      return null;
    }
    case "placeDouble":
      if (x === undefined || !fit(2 * x)) return "더 키울 수 없습니다";
      put([2 * x]);
      return null;
    case "placeSum": {
      const v = ctx.paid.reduce((a, b) => a + b, 0);
      if (!fit(v)) return "더 키울 수 없습니다";
      put([v]);
      return null;
    }
    case "placeSquare":
      if (x === undefined || x < 2 || !fit(x * x)) return "제곱할 수 없습니다";
      put([x * x]);
      return null;
    case "placeReverse": {
      if (x === undefined || x < 10) return "두 자리 수가 필요합니다";
      const r = reverseDigits(x);
      if (r === x) return "뒤집어도 같습니다";
      put([r]);
      return null;
    }
    case "placeN":
      put(Array(op.count).fill(op.n));
      return null;
    case "pin":
      if (ctx.paidIdx.every((i) => s.board[i]?.pin)) return "이미 고정됨";
      if (!dry) for (const i of ctx.paidIdx) if (s.board[i]) s.board[i].pin = true;
      return null;
    case "boardPlus":
      if (!dry) s.boardBonus++;
      return null;
    case "damageAll":
      if (!s.enemies.length) return "적이 없습니다";
      if (!dry)
        for (const e of [...s.enemies]) {
          if (op.stunPrime && isPrime(e.def)) e.status.stunned = true;
          ctx.hurt(e, op.n);
        }
      return null;
  }
  if (!t) return "대상이 필요합니다";
  const u = t as Unit;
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
    case "multiplyDef": {
      const f = op.factor ?? x;
      if (!f || f < 2) return "2 이상이 필요합니다";
      if (t.def * f > R.maxDef) return "더 키울 수 없습니다";
      if (!dry) t.def *= f;
      return null;
    }
    case "divideDef":
      if (!x || x < 2 || x >= t.def || t.def % x) return `${t.def}의 약수가 아닙니다`;
      if (!dry) t.def /= x;
      return null;
    case "armorSqrt":
      if (!x || !isSquare(x)) return "제곱수가 필요합니다";
      if (!dry) t.status.armor += Math.round(Math.sqrt(x));
      return null;
    case "transform":
      if (t.status.transforms.includes(op.t)) return "이미 적용됨";
      if (!dry) t.status.transforms.push(op.t);
      return null;
    case "taunt":
    case "revive":
      if (t.status[op.op]) return "이미 적용됨";
      if (!dry) t.status[op.op] = true;
      return null;
    case "grantEffect":
      if (t.effects.includes(op.effect)) return "이미 가진 효과";
      if (!dry) t.effects.push(op.effect);
      return null;
    case "bonusAttack":
      if (u.dazed) return "마비 상태";
      if (!dry) u.bonus++;
      return null;
    case "setKey":
      if (!x || x < 2) return "1은 열쇠로 쓸 수 없습니다";
      if (u.dazed) return "마비 상태";
      if (!dry) t.status.key = x;
      return null;
    case "damage": {
      const n = op.n + (op.addMinPaid ? Math.min(...ctx.paid) : 0);
      if (!dry) ctx.hurt(t as Enemy, n);
      return null;
    }
    case "stunIfDivides":
      if (!x || !divisors(t.def).includes(x)) return `${x}은 ${t.def}의 약수가 아닙니다`;
      if (t.status.stunned) return "이미 마비";
      if (!dry) t.status.stunned = true;
      return null;
  }
  return null;
}
