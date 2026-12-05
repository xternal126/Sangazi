/** 숫자에서 나오는 그림 (v3 emblemSVG·rodSVG 기반) */
import { divisors } from "../core/numtheory";

export const INK = "#232019";
export const RED = "#7c2029";
export const SEAL = "#a6303c";

const cache = new Map<string, string>();

/** 약수 문양: 약수를 원 둘레에 찍고 나눠떨어지는 관계끼리 잇는다 */
export function emblemSVG(n: number, col: string): string {
  const k = `e${n}${col}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const ds = n <= 100000 ? divisors(n) : [1, n];
  const c = 50, r = 36;
  const pt = (i: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / ds.length;
    return [(c + r * Math.cos(a)).toFixed(1), (c + r * Math.sin(a)).toFixed(1)];
  };
  let g = `<circle cx="50" cy="50" r="45" fill="none" stroke="${col}" stroke-width="1" opacity=".4"/>`;
  for (let i = 0; i < ds.length; i++)
    for (let j = i + 1; j < ds.length; j++)
      if (ds[j] % ds[i] === 0) {
        const [x1, y1] = pt(i), [x2, y2] = pt(j);
        g += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${col}" stroke-width=".9" opacity=".6"/>`;
      }
  const rr = ds.length > 12 ? 2.2 : ds.length > 8 ? 2.8 : 3.8;
  ds.forEach((_, i) => {
    const [x, y] = pt(i);
    g += `<circle cx="${x}" cy="${y}" r="${rr}" fill="${col}"/>`;
  });
  const out = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">${g}</svg>`;
  cache.set(k, out);
  return out;
}

/** 산가지 표기(보조): 일·백의 자리는 세로, 십·천의 자리는 가로 */
export function rodSVG(n: number, col: string = SEAL): string {
  const k = `r${n}${col}`;
  const hit = cache.get(k);
  if (hit) return hit;
  const str = String(n), h = 12, w = 7.5;
  let x = 0, g = "";
  [...str].forEach((ch, i) => {
    const d = +ch, pos = str.length - 1 - i, vert = pos % 2 === 0, kk = d > 5 ? d - 5 : d;
    if (d === 0) g += `<circle cx="${x + w / 2}" cy="${h / 2}" r="2.2" fill="none" stroke="${col}" stroke-width="1"/>`;
    else if (vert) {
      const gap = w / (kk + 1);
      for (let j = 1; j <= kk; j++) g += `<line x1="${x + gap * j}" y1="${d > 5 ? h * 0.32 : 0}" x2="${x + gap * j}" y2="${h}" stroke="${col}" stroke-width="1.3"/>`;
      if (d > 5) g += `<line x1="${x + 0.5}" y1="${h * 0.12}" x2="${x + w - 0.5}" y2="${h * 0.12}" stroke="${col}" stroke-width="1.3"/>`;
    } else {
      const gap = h / (kk + 1);
      for (let j = 1; j <= kk; j++) g += `<line x1="${x + (d > 5 ? w * 0.35 : 0)}" y1="${gap * j}" x2="${x + w}" y2="${gap * j}" stroke="${col}" stroke-width="1.3"/>`;
      if (d > 5) g += `<line x1="${x + w * 0.15}" y1="1" x2="${x + w * 0.15}" y2="${h - 1}" stroke="${col}" stroke-width="1.3"/>`;
    }
    x += w + 2.5;
  });
  const W = x - 2.5;
  const out = `<svg class="rods" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}">${g}</svg>`;
  cache.set(k, out);
  return out;
}

/** 보스 장식: 방어 수의 이진 표기 (31 = 11111 → 점 5개) */
export function bitsHTML(n: number): string {
  return `<div class="bits">${[...n.toString(2)].map((b) => `<i class="${b === "1" ? "on" : ""}"></i>`).join("")}</div>`;
}
