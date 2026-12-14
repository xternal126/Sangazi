/** 주문 아이콘: 주문마다 다른 SVG (색은 역할별, 글꼴·이모지에 기대지 않음) */

/** 역할별 색 (카드 테두리·아이콘) */
export const ROLE_COLOR: Record<string, string> = { 짓기: "#e2b04a", "굴린 값": "#5fbf8f", 공격: "#e0503c", 방어: "#6fa8e0", 운영: "#b48be6" };

const T = (x: number, y: number, s: number, t: string, w = 900) =>
  `<text x="${x}" y="${y}" font-size="${s}" font-weight="${w}" text-anchor="middle" font-family="'Noto Serif KR',serif" fill="currentColor" stroke="none">${t}</text>`;

/** 40×40 안의 선 그림. stroke = currentColor */
const ICONS: Record<string, string> = {
  // 짓기
  merge: `<circle cx="10" cy="12" r="5"/><circle cx="10" cy="28" r="5"/><path d="M15 13 L24 19 M15 27 L24 21"/><circle cx="30" cy="20" r="7" fill="currentColor" fill-opacity=".25"/>${T(30, 24.5, 11, "+")}`,
  step: `<path d="M5 33 H14 V24 H23 V15 H32 V7"/><path d="M28 7 H32 V11"/>${T(13, 16, 10, "±1")}`,
  nextterm: `<circle cx="7" cy="27" r="2" fill="currentColor"/><circle cx="15" cy="24" r="3" fill="currentColor"/><circle cx="24" cy="19" r="4" fill="currentColor"/><circle cx="33" cy="12" r="5" fill-opacity=".2" fill="currentColor" stroke-dasharray="2 2"/><path d="M8 34 H32" opacity=".5"/>`,
  oddladder: `<path d="M12 4 V36 M28 4 V36 M12 10 H28 M12 20 H28 M12 30 H28"/>${T(20, 17.5, 7, "1")}${T(20, 27.5, 7, "3")}`,
  eightfold: `<path d="M14 5 H26 L35 14 V26 L26 35 H14 L5 26 V14 Z"/>${T(20, 24, 11, "8T")}`,
  ones: `<path d="M14 7 V33 M26 7 V33" stroke-width="4"/><path d="M8 20 H32" opacity=".35" stroke-dasharray="2 3"/>`,
  mirror: `<path d="M20 4 V36" stroke-dasharray="3 3"/><path d="M16 12 L7 20 L16 28 Z M24 12 L33 20 L24 28 Z" fill="currentColor" fill-opacity=".25"/>`,
  pin: `<path d="M14 6 H26 L24 16 L30 22 H10 L16 16 Z" fill="currentColor" fill-opacity=".25"/><path d="M20 22 V36"/>`,
  nextprime: `<path d="M20 4 L23.5 14.5 L34 15 L26 22 L29 33 L20 27 L11 33 L14 22 L6 15 L16.5 14.5 Z" fill="currentColor" fill-opacity=".2"/>${T(20, 24, 10, "p")}`,
  // 굴린 값
  double: `<rect x="5" y="9" width="14" height="14" rx="3"/><rect x="21" y="17" width="14" height="14" rx="3" fill="currentColor" fill-opacity=".25"/>${T(28, 28, 9, "×2")}`,
  reduce: `<rect x="9" y="5" width="22" height="13" rx="3"/><path d="M6 21 H34" stroke-width="2.5"/><path d="M16 33 L26 24"/>${T(20, 15, 9, "n")}`,
  squareatk: `<rect x="6" y="10" width="22" height="22"/><path d="M6 10 L12 4 H34 V26 L28 32 M28 10 L34 4" opacity=".55"/>${T(17, 26, 12, "x²")}`,
  // 공격
  lcmstrike: `<circle cx="15" cy="20" r="9"/><circle cx="25" cy="20" r="9"/><path d="M20 3 L18 12 L23 12 L20 22" stroke-width="2.4"/>`,
  sumstrike: `${T(20, 31, 30, "Σ")}<path d="M30 5 L35 2 M32 9 L37 9" opacity=".7"/>`,
  // 방어
  gcdshield: `<path d="M20 4 L33 9 V19 C33 28 27 33 20 36 C13 33 7 28 7 19 V9 Z" fill="currentColor" fill-opacity=".15"/><circle cx="17" cy="19" r="5"/><circle cx="23" cy="19" r="5"/>`,
  taunt: `<circle cx="20" cy="20" r="14"/><circle cx="20" cy="20" r="8"/><circle cx="20" cy="20" r="2.5" fill="currentColor"/><path d="M20 2 V8 M20 32 V38 M2 20 H8 M32 20 H38"/>`,
  eraser: `<path d="M6 26 L20 12 L32 24 L24 32 H12 Z" fill="currentColor" fill-opacity=".2"/><path d="M13 19 L25 31"/><path d="M24 34 H36" opacity=".6"/>`,
  heal: `<path d="M20 34 C8 25 4 19 4 13 C4 8 8 5 12 5 C16 5 19 8 20 11 C21 8 24 5 28 5 C32 5 36 8 36 13 C36 19 32 25 20 34 Z" fill="currentColor" fill-opacity=".2"/>${T(20, 25, 16, "×")}`,
  // 운영
  sievespell: `<path d="M4 10 H36 L30 26 H10 Z" fill="currentColor" fill-opacity=".15"/><path d="M10 16 H30 M13 21 H27 M14 10 V26 M20 10 V26 M26 10 V26" opacity=".6"/><circle cx="16" cy="32" r="1.8" fill="currentColor"/><circle cx="24" cy="34" r="1.8" fill="currentColor"/>`,
  gather: `<rect x="5" y="10" width="13" height="19" rx="2" transform="rotate(-14 11 20)"/><rect x="14" y="8" width="13" height="19" rx="2"/><rect x="22" y="10" width="13" height="19" rx="2" transform="rotate(14 28 20)" fill="currentColor" fill-opacity=".25"/>`,
  induction: `<rect x="7" y="13" width="6" height="20" rx="1" transform="rotate(-30 13 33)"/><rect x="18" y="13" width="6" height="20" rx="1" transform="rotate(-15 24 33)"/><rect x="28" y="13" width="6" height="20" rx="1" fill="currentColor" fill-opacity=".25"/><path d="M3 35 H37" opacity=".5"/>`,
};

const FALLBACK = `<path d="M20 5 L24 16 L35 20 L24 24 L20 35 L16 24 L5 20 L16 16 Z" fill="currentColor" fill-opacity=".2"/>`;

export function spellIcon(id: string, role: string, size = 34): string {
  return `<svg class="sico" viewBox="0 0 40 40" width="${size}" height="${size}" style="color:${ROLE_COLOR[role] ?? "#ccc"}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICONS[id] ?? FALLBACK}</svg>`;
}
