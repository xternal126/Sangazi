import { countClass, fibIndex, longestRun, place } from "./board";
import { stepFace } from "./dice";
import { collatzStep, divisors, FIB_LIST, gcd, isPrime, isSquare, primeFactors, reverseDigits } from "./numtheory";
import type { BattleEvent, BattleState, Combatant, Enemy, GameContent, PerClass, SpellOp, Unit } from "./types";

/** 계열 보너스 (산판에 남은 그 계열 수 개수, 최대 cap) */
export const perBonus = (s: BattleState, per?: PerClass) => (per ? Math.min(per.cap, countClass(s, per.cls)) : 0);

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
  gainAp: "none",
  erase: "none",
  damageAll: "none",
  placeFibPair: "none",
  placeSumPinned: "none",
  placeTwins: "none",
  placeRunExt: "none",
  placeProduct: "none",
  placeGcd: "none",
  placeNextPrime: "none",
  placeCube: "none",
  placeCollatz: "none",
  placeQuot: "none",
  placeHalves: "none",
  placeNeighborPrimes: "none",
  keyOne: "ally",
  healLowest: "none",
  pledge: "none",
  recall: "none",
  armor: "ally",
  armorGcd: "ally",
  dmgUp: "ally",
  rollPlus: "ally",
  poison: "enemy",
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
  stun: "enemy",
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
    case "erase":
      return null;
    case "gainAp": {
      if (!R.ap) return "AP 규칙이 없습니다";
      const now = s.ap ?? 0;
      if (now >= R.ap.max) return "AP가 가득 찼습니다";
      if (!dry) {
        const n = Math.min(op.n, R.ap.max - now);
        s.ap = now + n;
        ctx.events.push({ type: "ap", n });
      }
      return null;
    }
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
    case "placeFibPair": {
      const [i, j] = ctx.paid.map(fibIndex).sort((a, b) => a - b);
      if (i === undefined || j === undefined || i < 0 || j - i !== 1) return "이웃한 피보나치 수가 필요합니다";
      const next = [FIB_LIST[j + 1], FIB_LIST[j + 2]].filter((v) => v !== undefined && fit(v));
      if (!next.length) return "더 키울 수 없습니다";
      put(next);
      return null;
    }
    case "placeSumPinned": {
      const v = ctx.paid.reduce((a, b) => a + b, 0);
      if (!fit(v)) return "더 키울 수 없습니다";
      if (!dry) {
        place(c, s, v, "ally", ctx.events);
        const b = s.board[s.board.length - 1];
        if (b && b.n === v) b.pin = true;
      }
      return null;
    }
    case "placeTwins": {
      if (x === undefined || !isPrime(x)) return "소수가 필요합니다";
      const vs = [x - 2, x + 2].filter((v) => isPrime(v) && fit(v));
      if (!vs.length) return "쌍둥이 짝이 없습니다";
      put(vs);
      return null;
    }
    case "placeRunExt": {
      if (x === undefined) return "수가 필요합니다";
      const cands = [x + 1, x - 1].filter(fit);
      if (!cands.length) return "더 바꿀 수 없습니다";
      let best = cands[0];
      let bl = -1;
      for (const v of cands) {
        s.board.push({ n: v, from: "ally" });
        const l = longestRun(s);
        s.board.pop();
        if (l > bl) [bl, best] = [l, v];
      }
      put([best]);
      return null;
    }
    case "placeProduct": {
      const v = ctx.paid.reduce((a, b) => a * b, 1);
      if (!fit(v)) return "999를 넘습니다";
      put([v]);
      return null;
    }
    case "placeGcd": {
      if (ctx.paid.length < 2) return "수 2개가 필요합니다";
      put([gcd(ctx.paid[0], ctx.paid[1])]);
      return null;
    }
    case "placeNextPrime": {
      if (x === undefined) return "수가 필요합니다";
      let p = x + 1;
      while (!isPrime(p)) p++;
      if (!fit(p)) return "999를 넘습니다";
      put([p]);
      return null;
    }
    case "placeCube":
      if (x === undefined || x < 2 || !fit(x * x * x)) return "세제곱할 수 없습니다";
      put([x * x * x]);
      return null;
    case "placeCollatz": {
      if (x === undefined || x < 2) return "2 이상이 필요합니다";
      const v = collatzStep(x);
      if (!fit(v)) return "999를 넘습니다";
      put([v]);
      return null;
    }
    case "placeQuot": {
      if (ctx.paid.length < 2) return "수 2개가 필요합니다";
      const [a, b] = [Math.max(...ctx.paid), Math.min(...ctx.paid)];
      if (b < 2 || a % b) return "나누어떨어지지 않습니다";
      put([a / b]);
      return null;
    }
    case "placeHalves":
      if (x === undefined || x < 2 || x % 2) return "짝수가 필요합니다";
      put([x / 2, x / 2]);
      return null;
    case "placeNeighborPrimes": {
      if (x === undefined) return "수가 필요합니다";
      const vs = [x - 1, x + 1].filter((v) => isPrime(v) && fit(v));
      if (!vs.length) return "이웃한 소수가 없습니다";
      put(vs);
      return null;
    }
    case "healLowest": {
      const t = [...s.field].filter((u) => u.hp < u.maxHp).sort((a, b) => a.hp - b.hp)[0];
      if (!t) return "다친 아군이 없습니다";
      if (!dry) t.hp = Math.min(t.maxHp, t.hp + op.n);
      return null;
    }
    case "pledge": {
      if (ctx.paidIdx.length === 0) return "수가 필요합니다";
      if (ctx.paidIdx.some((i) => s.board[i]?.pledge !== undefined)) return "이미 적금한 수";
      if (!dry) {
        const id = (s.pledges ?? []).reduce((m, p) => Math.max(m, p.id), 0) + 1;
        (s.pledges ??= []).push({ id, need: ctx.paidIdx.length });
        for (const i of ctx.paidIdx) if (s.board[i]) Object.assign(s.board[i], { pin: true, pledge: id });
      }
      return null;
    }
    case "recall": {
      const ps = s.pushed ?? [];
      if (!ps.length) return "이번 턴 밀려난 수가 없습니다";
      const v = Math.max(...ps);
      if (!dry) {
        ps.splice(ps.indexOf(v), 1);
        place(c, s, v, "ally", ctx.events);
      }
      return null;
    }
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
    case "armor":
      if (!dry) t.status.armor += op.n + perBonus(s, op.per);
      return null;
    case "armorGcd": {
      if (ctx.paid.length < 2) return "수 2개가 필요합니다";
      if (!dry) t.status.armor += Math.min(op.cap, gcd(ctx.paid[0], ctx.paid[1]));
      return null;
    }
    case "dmgUp":
      if (!dry) u.dmgUp = (u.dmgUp ?? 0) + op.n + perBonus(s, op.per);
      return null;
    case "rollPlus":
      if (t.status.key) return "열쇠가 이미 있습니다";
      if (!dry) t.status.rollPlus = (t.status.rollPlus ?? 0) + op.n;
      return null;
    case "poison":
      if (t.status.poison >= c.rules.poisonCap) return "독이 최대입니다";
      if (!dry) t.status.poison = Math.min(c.rules.poisonCap, t.status.poison + op.n);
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
    case "keyOne":
      if (u.dazed) return "마비 상태";
      if (t.status.key === 1) return "이미 열쇠가 있습니다";
      if (!dry) t.status.key = 1;
      return null;
    case "damage": {
      const n = op.n + (op.addMinPaid ? Math.min(...ctx.paid) : 0) + perBonus(s, op.per);
      if (!dry) ctx.hurt(t as Enemy, n);
      return null;
    }
    case "stun":
      if (t.status.stunned) return "이미 마비";
      if (!dry) t.status.stunned = true;
      return null;
    case "stunIfDivides":
      if (!x || !divisors(t.def).includes(x)) return `${x}은 ${t.def}의 약수가 아닙니다`;
      if (t.status.stunned) return "이미 마비";
      if (!dry) t.status.stunned = true;
      return null;
  }
  return null;
}
