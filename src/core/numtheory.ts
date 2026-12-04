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

const FIB = new Set([1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144]);
export function isFibonacci(n: number): boolean {
  return FIB.has(n);
}
