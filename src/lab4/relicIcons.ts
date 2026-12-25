/** 유물 기호: 24×24 선 그림 SVG. 색은 등급 (일반 상아·희귀 보라·우두머리 금) */
import { RELIC, type RelicTier } from "../data/v4/relics";

export const TIER_COLOR: Record<RelicTier, string> = { common: "#d8c79a", rare: "#b48cf0", boss: "#e2b04a" };
export const TIER_NAME: Record<RelicTier, string> = { common: "일반", rare: "희귀", boss: "우두머리" };

const T = (x: number, y: number, t: string, sz = 8) => `<text x="${x}" y="${y}" font-size="${sz}" font-weight="700" text-anchor="middle" fill="currentColor" stroke="none" font-family="sans-serif">${t}</text>`;
const ART: Record<string, string> = {
  abacusbox: `<rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="9" cy="14.5" r="2" fill="currentColor"/><circle cx="15" cy="14.5" r="2" fill="currentColor"/>`,
  brush: `<path d="M18 3 9 12"/><path d="M9 12c-3 0-5 2-5 5 0 2-1 3-1 3s4 0 6-2c2-2 2-4 0-6z" fill="currentColor" fill-opacity=".35"/>`,
  wideboard: `<rect x="2" y="8" width="20" height="8" rx="1.5"/><path d="M7 8v8M12 8v8M17 8v8"/><path d="M2 4h4M2 4l2-1.5M2 4l2 1.5M22 4h-4M22 4l-2-1.5M22 4l-2 1.5"/>`,
  nail: `<path d="M6 4h12"/><path d="M10 4v3h4V4"/><path d="M12 7v13"/><path d="M10.5 18 12 21l1.5-3"/>`,
  evenscale: `<path d="M12 3v17M7 20h10M4 7h16"/><path d="M4 7 2 13h4zM20 7l-2 6h4z"/>${T(4, 17.5, "2", 6)}${T(20, 17.5, "2", 6)}`,
  sieve: `<circle cx="12" cy="12" r="9"/><circle cx="9" cy="9" r="1" fill="currentColor"/><circle cx="15" cy="9" r="1" fill="currentColor"/><circle cx="9" cy="15" r="1" fill="currentColor"/><circle cx="15" cy="15" r="1" fill="currentColor"/><circle cx="12" cy="12" r="1" fill="currentColor"/>`,
  pouch: `<circle cx="12" cy="12" r="8.5"/><rect x="9.5" y="9.5" width="5" height="5"/>`,
  herb: `<path d="M5 20C5 11 11 5 20 4c-1 9-7 15-15 16z" fill="currentColor" fill-opacity=".3"/><path d="M5 20 14 11"/>`,
  mersenne: `<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z"/><path d="M5 19a2 2 0 0 1 2-2h12"/>${T(12, 13, "−1", 8)}`,
  fermat: `<path d="M5 3h12a2 2 0 0 1 2 2v16H7a2 2 0 0 1-2-2z"/><path d="M5 19a2 2 0 0 1 2-2h12"/>${T(12, 13, "+1", 8)}`,
  famstamp: `<rect x="5" y="5" width="14" height="14" rx="2"/><path d="M8 9h8M8 12h8M8 15h8"/>`,
  primecell: `<rect x="4" y="4" width="16" height="16" rx="2"/>${T(12, 16, "p", 12)}`,
  squareruler: `<path d="M4 4v16h16v-5H9V4z"/><path d="M4 8h2M4 12h2M13 20v-2M17 20v-2"/>`,
  twinmirror: `<circle cx="9" cy="12" r="6"/><circle cx="15" cy="12" r="6"/>`,
  goldabacus: `<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18"/><circle cx="8" cy="6" r="1.6" fill="currentColor"/><circle cx="16" cy="12" r="1.6" fill="currentColor"/><circle cx="11" cy="18" r="1.6" fill="currentColor"/>`,
  infiniteboard: `<path d="M12 12c-2-3-4-4.5-6-4.5a4.5 4.5 0 0 0 0 9c2 0 4-1.5 6-4.5s4-4.5 6-4.5a4.5 4.5 0 0 1 0 9c-2 0-4-1.5-6-4.5z"/>`,
  fourth: `<rect x="3" y="3" width="8" height="8"/><rect x="13" y="3" width="8" height="8"/><rect x="3" y="13" width="8" height="8"/><rect x="13" y="13" width="8" height="8" fill="currentColor" fill-opacity=".45"/>`,
  gausspencil: `<path d="M16 3l5 5L9 20l-6 1 1-6z"/><path d="M14 5l5 5"/>`,
  crown: `<path d="M3 18h18L19 7l-4 5-3-7-3 7-4-5z" fill="currentColor" fill-opacity=".3"/><path d="M3 21h18"/>`,
};

export function relicSVG(id: string, size = 24): string {
  const r = RELIC[id];
  const col = r ? TIER_COLOR[r.tier] : "#888";
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" style="color:${col}">${ART[id] ?? T(12, 16, "?", 12)}</svg>`;
}
