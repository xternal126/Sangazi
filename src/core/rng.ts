/** 시드 고정 난수 (mulberry32). 상태는 숫자 하나라 저장·복원이 쉽다. */
export interface Rng {
  state: number;
  /** 정해 둔 주사위 눈 (튜토리얼용). 있으면 주사위를 굴릴 때 앞에서부터 쓴다 */
  dice?: number[];
}

export function createRng(seed: number): Rng {
  return { state: seed >>> 0 };
}

/** [0, 1) 실수 */
export function nextFloat(r: Rng): number {
  r.state = (r.state + 0x6d2b79f5) >>> 0;
  let t = r.state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/** 0 이상 n 미만 정수 */
export function nextInt(r: Rng, n: number): number {
  return Math.floor(nextFloat(r) * n);
}

export function pick<T>(r: Rng, a: readonly T[]): T {
  return a[nextInt(r, a.length)];
}

export function shuffle<T>(r: Rng, a: readonly T[]): T[] {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = nextInt(r, i + 1);
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}
