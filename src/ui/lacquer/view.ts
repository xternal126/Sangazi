/** 새 UI 공용 그림: 자물쇠(방어 수), 작은 카드(손패), 큰 카드(보상·상점·살펴보기), 갈림길 */
import { costLabel } from "../../core/board";
import { sumRange } from "../../core/dice";
import type { GameContent, NodeType, Unit, UnitCardDef } from "../../core/types";
import { emblemSVG } from "../svg";
import { effectLines, fxClass, RARITY, richText } from "../text";

export const GOLD = "#e2b04a";
export const RED = "#e0503c";

/** 방어 수: 약수 문양 위에 큰 숫자 */
export function lockHTML(n: number, col: string, mod = false): string {
  return `<div class="lock">${emblemSVG(n, col)}<div class="n${String(n).length >= 3 ? " long" : ""}${mod ? " mod" : ""}">${n}</div></div>`;
}

const DOT: Record<string, string> = { "t-pas": "#5fbf8f", "t-atk": "#e2b04a", "t-hit": "#e0503c", "t-start": "#b48be6", "t-end": "#6fa8e0", "t-push": "#c79a6b" };
const GLYPH = { ally: "◈", enemy: "✷", none: "算" };
const TARGET = { ally: "→ 아군", enemy: "→ 적", none: "즉시" };

/** 카드 한 장: 개조한 주사위(die)나, 퇴각해 돌아온 유닛(unit)의 상태를 들고 있을 수 있다 */
export interface CardRef {
  id: string;
  die?: string;
  unit?: Unit;
}
const dieOf = (k: CardRef, d: UnitCardDef) => (k.unit ? k.unit.dice[0] : (k.die ?? d.die));
const dieHTML = (die: string, base: string) => `<span class="die${die !== base ? " mod" : ""}">${die}</span>`;

/** 손패용 작은 카드 */
export function miniCard(c: GameContent, k: CardRef, cls = "", attrs = ""): string {
  const d = c.cards[k.id];
  if (!d) return "";
  if (d.type === "unit") {
    const ud = d as UnitCardDef;
    const dots = ud.effects.map((id) => c.effects[id]).filter(Boolean).map((e) => `<i style="background:${DOT[fxClass(e)] ?? "#888"}"></i>`).join("") + (ud.skill ? `<i style="background:#6f8fe6;border-radius:2px"></i>` : "");
    return `<div class="mc unit ${cls}"${attrs}><div class="cost">${d.cost}</div><div class="rar">${RARITY[d.rarity]}</div>
      ${lockHTML(ud.def, GOLD)}<div class="nm${d.level ? " up" : ""}">${d.name}</div>
      <div class="st">${dieHTML(dieOf(k, ud), ud.die)}❤${k.unit ? `${k.unit.hp}/${k.unit.maxHp}` : ud.hp} ⚔${ud.dmg}</div><div class="dots">${dots}</div></div>`;
  }
  const free = d.pay.kind === "free";
  return `<div class="mc spell t-${d.target} ${cls}"${attrs}><div class="rar">${RARITY[d.rarity]}</div><div class="kind">주문 ${TARGET[d.target]}</div>
    <div class="glyph">${GLYPH[d.target]}</div><div class="nm${d.level ? " up" : ""}">${d.name}</div>
    <div class="pay${free ? " free" : ""}">${free ? "무료" : costLabel(d.pay)}</div></div>`;
}

/** 큰 카드: 모든 글을 읽을 수 있게. attrs가 있으면 버튼 */
export function fullCard(c: GameContent, k: CardRef, cls = "", attrs = "", extra = ""): string {
  const d = c.cards[k.id];
  const tag = attrs ? "button" : "div";
  if (!d) return "";
  if (d.type === "unit") {
    const ud = d as UnitCardDef;
    const dd = dieOf(k, ud);
    const rg = sumRange([dd]);
    return `<${tag} class="fc unit ${cls}"${attrs}><div class="cost">${d.cost}</div>
      <div class="l">${lockHTML(ud.def, GOLD)}${dieHTML(dd, ud.die)}<span style="font-size:10px;color:var(--soft)">합 ${rg.min}~${rg.max}</span></div>
      <div class="r"><div class="ttl">${d.name}<span class="rar">${RARITY[d.rarity]}</span></div>
      <div class="meta">유닛 · 방어 <b>${ud.def}</b> · ❤<b>${k.unit ? `${k.unit.hp}/${k.unit.maxHp}` : ud.hp}</b> · ⚔<b>${ud.dmg}</b></div>
      ${effectLines(c, ud.effects)}${ud.skill ? `<div class="fxl"><b class="tag t-skill">기술</b> <b>${ud.skill.keep ? "고르기" : "연소"}: ${costLabel(ud.skill.pay)}</b> → ${richText(ud.skill.text)}</div>` : ""}${extra}</div></${tag}>`;
  }
  const free = d.pay.kind === "free";
  return `<${tag} class="fc spell t-${d.target} ${cls}"${attrs}>
    <div class="l"><div class="glyph">${GLYPH[d.target]}</div><span style="font-size:11px;color:var(--soft)">${TARGET[d.target]}</span></div>
    <div class="r"><div class="ttl">${d.name}<span class="rar">${RARITY[d.rarity]}</span></div>
    <div class="meta"><span class="payline${free ? " free" : ""}">${free ? "비용 없음" : (d.keep ? "고르기: " : "연소: ") + costLabel(d.pay)}</span>${d.exhaust ? " · 소멸" : ""}</div>
    <div class="tx">${richText(d.text)}</div>${extra}</div></${tag}>`;
}

/** 산가지 그림: 가로·세로 막대가 떨어져 쌓인다 (타이틀) */
export function rodsArt(): string {
  const rods: string[] = [];
  [40, 62, 84, 106].forEach((x, i) => rods.push(`<line x1="${x}" y1="40" x2="${x}" y2="120" style="animation-delay:${0.1 + i * 0.12}s"/>`));
  rods.push(`<line class="r" x1="28" y1="30" x2="118" y2="30" style="animation-delay:.65s"/>`);
  [60, 85, 110].forEach((y, i) => rods.push(`<line x1="140" y1="${y}" x2="185" y2="${y}" style="animation-delay:${0.8 + i * 0.12}s"/>`));
  return `<svg class="rodsart" viewBox="0 0 200 150">${rods.join("")}</svg>`;
}

const DOOR: Record<NodeType, { ic: string; name: string }> = {
  battle: { ic: "⚔", name: "전투" },
  elite: { ic: "☠", name: "정예" },
  boss: { ic: "👑", name: "보스" },
  rest: { ic: "🔥", name: "휴식" },
  shop: { ic: "💰", name: "상점" },
};

/** 갈림길 한 칸: 지도에서 갈 수 있는 곳을 크게. no는 지도 칸의 번호와 같다 */
export function doorHTML(c: GameContent, type: NodeType, enemies: string[] | null, no: number, attrs: string): string {
  const m = DOOR[type];
  const g = c.run.commandGain;
  let body: string;
  if (type === "rest") body = `<div class="rw">지휘관 <b>회복</b> 또는 카드 손보기</div>`;
  else if (type === "shop") body = `<div class="rw">카드 구입 · 제거 · 개조</div>`;
  else {
    const ems = (enemies ?? []).map((id) => `<span class="em">${lockHTML(c.enemies[id].def, RED)}${c.enemies[id].name}</span>`).join("");
    const rw = type === "elite" ? `보상: <b>고급·희귀 카드</b> 확률 높음 · 지휘력 +${g.elite}` : type === "boss" ? `보상: <b>고급·희귀 카드</b> · 지휘력 +${g.boss}` : "보상: 카드 1장 · 골드";
    body = `<div class="ems">${ems}</div><div class="rw">${rw}</div>`;
  }
  return `<button class="door ${type}"${attrs}><span class="ic">${m.ic}<small>${m.name}</small></span><span class="bd"><span class="ttl">${
    enemies ? enemies.map((id) => c.enemies[id].def).join(" · ") : type === "rest" ? "모닥불" : "장터"
  }</span>${body}</span><span class="no">${no}</span></button>`;
}
