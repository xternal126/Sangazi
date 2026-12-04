import { describe, expect, it } from "vitest";
import { divisors, gcd, isPrime, isSquare, minPrimeFactor } from "../src/core/numtheory";

describe("정수론 유틸", () => {
  it("소수", () => {
    expect([1, 2, 3, 4, 5, 9, 31, 91, 97].map(isPrime)).toEqual([false, true, true, false, true, false, true, false, true]);
  });
  it("제곱수", () => {
    expect([0, 1, 2, 4, 8, 9, 49, 50].map(isSquare)).toEqual([false, true, false, true, false, true, true, false]);
  });
  it("약수 (오름차순)", () => {
    expect(divisors(12)).toEqual([1, 2, 3, 4, 6, 12]);
    expect(divisors(31)).toEqual([1, 31]);
    expect(divisors(36)).toEqual([1, 2, 3, 4, 6, 9, 12, 18, 36]);
    expect(divisors(220).length).toBe(12);
  });
  it("gcd·최소 소인수", () => {
    expect(gcd(12, 18)).toBe(6);
    expect(gcd(7, 9)).toBe(1);
    expect(minPrimeFactor(91)).toBe(7);
    expect(minPrimeFactor(31)).toBe(31);
  });
});
