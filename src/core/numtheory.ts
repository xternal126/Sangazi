/** 정수론 유틸. 모두 순수 함수. */

export function isPrime(n: number): boolean {
  if (n < 2 || !Number.isInteger(n)) return false;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
  return true;
}

export function isSquare(n: number): boolean {
  if (n <= 0) return false;
  const r = Math.round(Math.sqrt(n));
  return r * r === n;
}

export function gcd(a: number, b: number): number {
  a = Math.abs(a);
  b = Math.abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

/** 최소 소인수. n<2면 n 그대로. */
export function minPrimeFactor(n: number): number {
  if (n < 2) return n;
  for (let d = 2; d * d <= n; d++) if (n % d === 0) return d;
  return n;
}

export function divisors(n: number): number[] {
  const lo: number[] = [];
  const hi: number[] = [];
  for (let d = 1; d * d <= n; d++) {
    if (n % d === 0) {
      lo.push(d);
      if (d * d !== n) hi.unshift(n / d);
    }
  }
  return [...lo, ...hi];
}

/** 피보나치 수 (1은 한 번만) */
export function isCube(n: number): boolean {
  if (n < 1) return false;
  const r = Math.round(Math.cbrt(n));
  return r * r * r === n;
}

export function collatzStep(n: number): number {
  return n % 2 === 0 ? n / 2 : 3 * n + 1;
}

export const FIB_LIST = [1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987];
const FIB = new Set(FIB_LIST);
export function isFibonacci(n: number): boolean {
  return FIB.has(n);
}

export function isTriangular(n: number): boolean {
  if (n < 1) return false;
  const k = Math.round((Math.sqrt(8 * n + 1) - 1) / 2);
  return (k * (k + 1)) / 2 === n;
}

/** n보다 큰 다음 삼각수 */
export function nextTriangular(n: number): number {
  let k = 1;
  while ((k * (k + 1)) / 2 <= n) k++;
  return (k * (k + 1)) / 2;
}

export function isPow2(n: number): boolean {
  return n >= 1 && Number.isInteger(n) && (n & (n - 1)) === 0;
}

/** 소인수분해 (중복 포함, 오름차순). n<2면 [] */
export function primeFactors(n: number): number[] {
  const out: number[] = [];
  for (let d = 2; d * d <= n; d++)
    while (n % d === 0) {
      out.push(d);
      n /= d;
    }
  if (n > 1) out.push(n);
  return out;
}

/** 두 자리 이상 수의 자리 뒤집기 (10 → 1) */
export function reverseDigits(n: number): number {
  return +String(n).split("").reverse().join("");
}
