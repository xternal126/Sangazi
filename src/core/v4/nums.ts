/** v4 수 계열과 식 주사위. DOM·데이터 의존 없음. */
import { isPrime, isSquare, isTriangular, isFibonacci, isPow2, isCube, primeFactors } from "../numtheory";

export const FIB = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597];
export const LUCAS = [1, 3, 4, 7, 11, 18, 29, 47, 76, 123, 199, 322];
export const tri = (k: number) => (k * (k + 1)) / 2;
export const fib = (k: number) => FIB[k - 1];
export const lucas = (k: number) => LUCAS[k - 1];
export function nthPrime(k: number): number {
  let n = 1;
  while (k > 0) if (isPrime(++n)) k--;
  return n;
}
export function nextPrime(n: number): number {
  let p = n + 1;
  while (!isPrime(p)) p++;
  return p;
}
export const lcm = (a: number, b: number) => (a / gcd2(a, b)) * b;
function gcd2(a: number, b: number): number {
  while (b) [a, b] = [b, a % b];
  return a;
}
export const gcdAll = (a: number[]) => a.reduce((g, x) => gcd2(g, x), 0);

/** 수 계열 (비용 조건과 '다음 항'에 쓰임) */
export type Fam = "any" | "odd" | "even" | "prime" | "composite" | "nonprime" | "square" | "tri" | "fib" | "pow2" | "lucas" | "cube" | "one" | "enemy";
export const BUILD_FAMS = ["square", "tri", "fib", "pow2", "prime"] as const;
export type BuildFam = (typeof BUILD_FAMS)[number];

export function inFam(f: Fam, n: number, from: "ally" | "enemy" = "ally"): boolean {
  switch (f) {
    case "any": return true;
    case "odd": return n % 2 === 1;
    case "even": return n % 2 === 0;
    case "prime": return isPrime(n);
    case "composite": return n > 3 && !isPrime(n);
    case "nonprime": return !isPrime(n);
    case "square": return isSquare(n);
    case "tri": return isTriangular(n);
    case "fib": return isFibonacci(n);
    case "pow2": return n >= 2 && isPow2(n);
    case "lucas": return LUCAS.includes(n);
    case "cube": return isCube(n);
    case "one": return n === 1;
    case "enemy": return from === "enemy";
  }
}

/** 계열의 다음 항 (n이 그 계열이 아니면 null) */
export function nextTerm(f: BuildFam, n: number): number | null {
  if (!inFam(f, n)) return null;
  switch (f) {
    case "square": { const r = Math.round(Math.sqrt(n)); return (r + 1) ** 2; }
    case "tri": { let k = 1; while (tri(k) <= n) k++; return tri(k); }
    case "fib": { const i = FIB.indexOf(n); return FIB[i + 1] ?? null; }
    case "pow2": return n * 2;
    case "prime": return nextPrime(n);
  }
}

/** 루카스 수 L → (F(n−1), F(n+1)). 7 → 2, 5 / 18 → 5, 13 */
export function lucasSplit(n: number): [number, number] | null {
  if (n === 3) return [1, 2];
  for (let i = 0; i + 2 < FIB.length; i++) if (FIB[i] + FIB[i + 2] === n) return [FIB[i], FIB[i + 2]];
  return null;
}

/** 이웃하지 않은 피보나치 수들인가 (제켄도르프) */
export function zeckendorfOk(a: number[]): boolean {
  const idx = a.map((x) => FIB.indexOf(x));
  if (idx.some((i) => i < 0)) return false;
  idx.sort((x, y) => x - y);
  for (let i = 1; i < idx.length; i++) if (idx[i] - idx[i - 1] < 2) return false;
  return true;
}

export const largestPrime = (n: number) => { const f = primeFactors(n); return f.length ? f[f.length - 1] : 1; };

// ── 식 주사위 ──────────────────────────────────────────
// 문법: 정수, k(=1dN의 값), + - * / ^, 괄호, 함수 prime(k) fib(k) tri(k) lucas(k).
// 주사위는 "식 @ N" 꼴로 적는다. 예: "2*k @ 4" = 2×1d4 = {2,4,6,8}, "tri(k+1) @ 4" = 삼각[1d4+1].
const FUNCS: Record<string, (x: number) => number> = { prime: nthPrime, fib, tri, lucas };

export function evalExpr(src: string, k: number): number {
  let i = 0;
  const s = src.replace(/\s+/g, "");
  const peek = () => s[i];
  function atom(): number {
    if (peek() === "(") { i++; const v = add(); i++; return v; }
    if (peek() === "-") { i++; return -pow(); }
    const m = /^[a-z]+|^\d+/.exec(s.slice(i));
    if (!m) throw new Error(`식을 해석할 수 없음: ${src}`);
    i += m[0].length;
    if (/^\d/.test(m[0])) return +m[0];
    if (m[0] === "k") return k;
    const f = FUNCS[m[0]];
    if (!f) throw new Error(`알 수 없는 함수 ${m[0]}`);
    i++; const v = add(); i++;
    return f(v);
  }
  function pow(): number { const b = atom(); if (peek() === "^") { i++; return b ** pow(); } return b; }
  function mul(): number { let v = pow(); while (peek() === "*" || peek() === "/") { const o = s[i++]; const r = pow(); v = o === "*" ? v * r : v / r; } return v; }
  function add(): number { let v = mul(); while (peek() === "+" || peek() === "-") { const o = s[i++]; const r = mul(); v = o === "+" ? v + r : v - r; } return v; }
  const v = add();
  if (i !== s.length) throw new Error(`식을 해석할 수 없음: ${src}`);
  return v;
}

/** "식 @ N" → 면 목록 */
export function facesOf(dice: string): number[] {
  // 면을 직접 적은 주사위: "[4,6,8,9]"
  if (dice.startsWith("[")) return JSON.parse(dice) as number[];
  const [expr, n] = dice.split("@");
  const N = +n;
  if (!N) throw new Error(`주사위 표기 오류: ${dice}`);
  const out: number[] = [];
  for (let k = 1; k <= N; k++) out.push(evalExpr(expr, k));
  return out;
}
