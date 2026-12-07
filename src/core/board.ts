/**
 * 산판: 굴린 수가 쌓이는 판. 계열 판정, 칸 관리, 비용 지불 후보 찾기.
 * DOM 의존 없음.
 */
import { FIB_LIST, isCube, isFibonacci, isPow2, isPrime, isSquare, isTriangular } from "./numtheory";
import type { BattleEvent, BattleState, BoardNum, Combatant, Cost, GameContent, NumClass, Unit } from "./types";

export function inClass(cls: NumClass, n: number, from: BoardNum["from"] = "ally"): boolean {
  switch (cls) {
    case "any":
      return true;
    case "prime":
      return isPrime(n);
    case "composite":
      return n > 3 && !isPrime(n);
    case "even":
      return n % 2 === 0;
    case "odd":
      return n % 2 !== 0;
    case "square":
      return isSquare(n);
    case "triangular":
      return isTriangular(n);
    case "fibonacci":
      return isFibonacci(n);
    case "pow2":
      return isPow2(n);
    case "mersenne":
      return isPow2(n + 1);
    case "cube":
      return isCube(n);
    case "big":
      return n >= 10;
    case "enemy":
      return from === "enemy";
  }
}

/** 쓸 수 있는 (봉인되지 않은) 수의 인덱스 */
export function usable(s: BattleState): number[] {
  const out: number[] = [];
  s.board.forEach((b, i) => {
    if (!b.seal) out.push(i);
  });
  return out;
}

export function countClass(s: BattleState, cls: NumClass): number {
  return s.board.filter((b) => !b.seal && inClass(cls, b.n, b.from)).length;
}

/** 가장 긴 연속 정수 길이 */
export function longestRun(s: BattleState): number {
  const set = new Set(s.board.filter((b) => !b.seal).map((b) => b.n));
  let best = 0;
  for (const v of set) {
    if (set.has(v - 1)) continue;
    let k = 0;
    while (set.has(v + k)) k++;
    best = Math.max(best, k);
  }
  return best;
}

export function boardSize(c: GameContent, s: BattleState): number {
  let n = c.rules.boardSize + s.boardBonus;
  for (const e of s.enemies) n += c.enemies[e.enemyId]?.boardDelta ?? 0;
  return Math.max(3, n);
}

export const boardFull = (c: GameContent, s: BattleState) => s.board.length >= boardSize(c, s);

/** 생명이 가장 적은 아군 (같으면 왼쪽) */
export function lowestAlly(s: BattleState): Unit | undefined {
  let best: Unit | undefined;
  for (const u of s.field) if (u.hp > 0 && (!best || u.hp < best.hp)) best = u;
  return best;
}

/** i번째 수를 밀어낸다 (<밀려날 때> 효과 발동) */
function pushOutAt(c: GameContent, s: BattleState, i: number, events: BattleEvent[]) {
  const n = s.board[i].n;
  events.push({ type: "pushOut", n });
  s.board.splice(i, 1);
  (s.pushed ??= []).push(n);
  for (const u of s.field) {
    for (const id of u.effects) {
      const e = c.effects[id];
      if (e?.at !== "onPush") continue;
      const a = e.action;
      if (a.kind === "pushSquareArmor" && isSquare(n) && (u.pushFx ?? 0) < a.cap) {
        const t = lowestAlly(s);
        if (!t) continue;
        t.status.armor++;
        u.pushFx = (u.pushFx ?? 0) + 1;
        events.push({ type: "turnEndFx", unit: u.uid, effect: id });
      }
    }
  }
}

/** 칸이 줄었으면 오래된 수부터 밀어낸다 */
export function fitBoard(c: GameContent, s: BattleState, events: BattleEvent[]) {
  const size = boardSize(c, s);
  while (s.board.length > size) {
    let i = s.board.findIndex((b) => !b.pin);
    if (i < 0) i = 0;
    pushOutAt(c, s, i, events);
  }
}

/** 수 하나를 놓는다. 가득 차면 가장 오래된 (고정 안 된) 수가 밀려난다 */
export function place(c: GameContent, s: BattleState, n: number, from: BoardNum["from"], events: BattleEvent[]): boolean {
  if (!Number.isInteger(n) || n < 1 || n > c.rules.maxNum) return false;
  const size = boardSize(c, s);
  while (s.board.length >= size) {
    const i = s.board.findIndex((b) => !b.pin);
    if (i < 0) return false; // 모두 고정
    pushOutAt(c, s, i, events);
  }
  s.board.push({ n, from });
  events.push({ type: "place", n, from });
  return true;
}

export const nums = (s: BattleState) => s.board.map((b) => b.n);

/** 인덱스들을 산판에서 지운다 */
export function removeAt(s: BattleState, idx: number[]) {
  const set = new Set(idx);
  s.board = s.board.filter((_, i) => !set.has(i));
}

/* ---------------- 비용 ---------------- */

const MAX_CANDIDATES = 80;

function combos(arr: number[], k: number, out: number[][], limit = MAX_CANDIDATES) {
  const cur: number[] = [];
  const rec = (start: number) => {
    if (out.length >= limit) return;
    if (cur.length === k) {
      out.push([...cur]);
      return;
    }
    for (let i = start; i < arr.length; i++) {
      cur.push(arr[i]);
      rec(i + 1);
      cur.pop();
    }
  };
  rec(0);
}

/** 비용을 낼 수 있는 인덱스 조합 후보. 앞쪽이 기본 선택 (오래된 수 우선) */
export function payCandidates(s: BattleState, cost: Cost, target?: Combatant | null): number[][] {
  const B = s.board;
  const idx = usable(s);
  const out: number[][] = [];
  switch (cost.kind) {
    case "free":
      return [[]];
    case "class":
    case "targetDivisor":
    case "divisorOf": {
      const ok = (n: number, from: BoardNum["from"]) =>
        cost.kind === "class" ? inClass(cost.cls, n, from) : cost.kind === "divisorOf" ? cost.n % n === 0 : !!target && target.def % n === 0;
      const el = idx.filter((i) => {
        const b = B[i];
        return ok(b.n, b.from) && (cost.min === undefined || b.n >= cost.min) && (cost.kind !== "class" || cost.max === undefined || b.n <= cost.max);
      });
      const all: number[][] = [];
      combos(el, cost.count, all, 400);
      for (const c of all) {
        if (cost.kind === "class" && cost.distinct && new Set(c.map((i) => B[i].n)).size !== c.length) continue;
        out.push(c);
        if (out.length >= MAX_CANDIDATES) break;
      }
      return out;
    }
    case "pair":
      for (let a = 0; a < idx.length; a++)
        for (let b = a + 1; b < idx.length; b++) if (B[idx[a]].n === B[idx[b]].n) out.push([idx[a], idx[b]]);
      return out;
    case "twin":
      for (let a = 0; a < idx.length; a++)
        for (let b = a + 1; b < idx.length; b++) {
          const x = B[idx[a]].n, y = B[idx[b]].n;
          if (Math.abs(x - y) === 2 && isPrime(x) && isPrime(y)) out.push([idx[a], idx[b]]);
        }
      return out;
    case "run":
    case "fibRun": {
      // 값 → 가장 오래된 인덱스
      const first = new Map<number, number>();
      for (const i of idx) if (!first.has(B[i].n)) first.set(B[i].n, i);
      const starts = cost.kind === "run" ? [...first.keys()].sort((a, b) => a - b) : FIB_LIST;
      for (let si = 0; si < starts.length; si++) {
        const seq: number[] = [];
        for (let k = 0; k < cost.len; k++) seq.push(cost.kind === "run" ? starts[si] + k : FIB_LIST[si + k]);
        if (seq.every((v) => v !== undefined && first.has(v))) out.push(seq.map((v) => first.get(v)!));
      }
      return out;
    }
    case "sum": {
      for (let k = 1; k <= idx.length && !out.length; k++) {
        const all: number[][] = [];
        combos(idx, k, all, 600);
        const ok = all.filter((c) => c.reduce((t, i) => t + B[i].n, 0) >= cost.min);
        ok.sort((a, b) => a.reduce((t, i) => t + B[i].n, 0) - b.reduce((t, i) => t + B[i].n, 0));
        out.push(...ok.slice(0, MAX_CANDIDATES));
      }
      return out;
    }
    case "all":
      return idx.length >= cost.min ? [idx] : [];
    case "upTo": {
      // 많이 지우는 조합부터 (UI는 탭한 수만 정확히 지정)
      for (let k = Math.min(cost.count, idx.length); k >= 1; k--) combos(idx, k, out, 400);
      return out;
    }
  }
}

export function canPay(s: BattleState, cost: Cost, target?: Combatant | null): boolean {
  return payCandidates(s, cost, target).length > 0;
}

/* ---------------- 연산 도우미 ---------------- */

/** 짝수 n을 두 소수의 합으로 (가장 작은 소수부터) */
export function goldbachSplit(n: number): [number, number] | null {
  if (n < 4 || n % 2) return null;
  for (let p = 2; p <= n / 2; p++) if (isPrime(p) && isPrime(n - p)) return [p, n - p];
  return null;
}

export const fibIndex = (n: number) => FIB_LIST.indexOf(n);

export const CLASS_NAME: Record<NumClass, string> = {
  any: "아무 수", prime: "소수", composite: "합성수", even: "짝수", odd: "홀수", square: "제곱수", triangular: "삼각수",
  fibonacci: "피보나치 수", pow2: "2의 거듭제곱", mersenne: "메르센 수", cube: "세제곱수", big: "10 이상", enemy: "적의 수",
};

/** 비용 표기 (짧은 글). 기호를 외우지 않아도 읽히게 */
export function costLabel(cost: Cost): string {
  switch (cost.kind) {
    case "free":
      return "무료";
    case "class": {
      const name = CLASS_NAME[cost.cls];
      if (cost.cls === "any" && cost.max === 1) return cost.count > 1 ? `1 ${cost.count}개` : "1";
      const lo = cost.min !== undefined && cost.min > 1;
      const rng = cost.max !== undefined ? (lo ? `(${cost.min}~${cost.max})` : `(${cost.max} 이하)`) : lo ? `(${cost.min} 이상)` : "";
      return `${cost.distinct ? "서로 다른 " : ""}${name}${rng}${cost.count > 1 ? ` ${cost.count}개` : ""}`;
    }
    case "pair":
      return "같은 수 2개";
    case "twin":
      return "쌍둥이 소수 쌍";
    case "run":
      return `연속한 수 ${cost.len}개`;
    case "fibRun":
      return cost.len === 2 ? "이웃한 피보나치 2개" : `연속 피보나치 ${cost.len}개`;
    case "targetDivisor":
      return `대상의 약수${cost.min ? `(${cost.min} 이상)` : ""}${cost.count > 1 ? ` ${cost.count}개` : ""}`;
    case "divisorOf":
      return `${cost.n}의 약수${cost.min ? `(${cost.min} 이상)` : ""}${cost.count > 1 ? ` ${cost.count}개` : ""}`;
    case "sum":
      return `합 ${cost.min} 이상`;
    case "all":
      return `산판 전부(${cost.min}개 이상)`;
    case "upTo":
      return `무료 · 고른 수 최대 ${cost.count}개`;
  }
}

/** 비용 설명 (문장). 표기와 같다 */
export const costText = costLabel;
