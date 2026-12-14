/** 실험판 공용 그림: 자물쇠(방어 수), 작은 카드(손패), 큰 카드(보상·살펴보기) */
import { costLabel } from "../core/board";
import { sumRange } from "../core/dice";
import type { GameContent, UnitCardDef } from "../core/types";
import { emblemSVG } from "../ui/svg";
import { effectLines, fxClass, RARITY, richText } from "../ui/text";

export const GOLD = "#e2b04a";
export const RED = "#e0503c";

/** 방어 수: 약수 문양 위에 큰 숫자 */
export function lockHTML(n: number, col: string, mod = false): string {
  return `<div class="lock">${emblemSVG(n, col)}<div class="n${String(n).length >= 3 ? " long" : ""}${mod ? " mod" : ""}">${n}</div></div>`;
}

const DOT: Record<string, string> = { "t-pas": "#5fbf8f", "t-atk": "#e2b04a", "t-hit": "#e0503c", "t-start": "#b48be6", "t-end": "#6fa8e0", "t-push": "#c79a6b" };
const GLYPH = { ally: "◈", enemy: "✷", none: "算" };
const TARGET = { ally: "→ 아군", enemy: "→ 적", none: "즉시" };

/** 손패용 작은 카드 */
export function miniCard(c: GameContent, k: { id: string; die?: string }, cls = "", attrs = ""): string {
  const d = c.cards[k.id];
  if (!d) return "";
  if (d.type === "unit") {
    const ud = d as UnitCardDef;
    const die = k.die ?? ud.die;
    const dots = ud.effects.map((id) => c.effects[id]).filter(Boolean).map((e) => `<i style="background:${DOT[fxClass(e)] ?? "#888"}"></i>`).join("") + (ud.skill ? `<i style="background:#6f8fe6;border-radius:2px"></i>` : "");
    return `<div class="mc unit ${cls}"${attrs}><div class="cost">${d.cost}</div><div class="rar">${RARITY[d.rarity]}</div>
      ${lockHTML(ud.def, GOLD)}<div class="nm${d.level ? " up" : ""}">${d.name}</div>
      <div class="st"><span class="die">${die}</span>❤${ud.hp} 💥${ud.dmg}</div><div class="dots">${dots}</div></div>`;
  }
  const free = d.pay.kind === "free";
  return `<div class="mc spell t-${d.target} ${cls}"${attrs}><div class="rar">${RARITY[d.rarity]}</div><div class="kind">주문 ${TARGET[d.target]}</div>
    <div class="glyph">${GLYPH[d.target]}</div><div class="nm${d.level ? " up" : ""}">${d.name}</div>
    <div class="pay${free ? " free" : ""}">${free ? "무료" : costLabel(d.pay)}</div></div>`;
}

/** 큰 카드: 모든 글을 읽을 수 있게 */
export function fullCard(c: GameContent, id: string, cls = "", attrs = "", die?: string): string {
  const d = c.cards[id];
  if (!d) return "";
  if (d.type === "unit") {
    const ud = d as UnitCardDef;
    const dd = die ?? ud.die;
    const rg = sumRange([dd]);
    return `<button class="fc unit ${cls}"${attrs}><div class="cost">${d.cost}</div>
      <div class="l">${lockHTML(ud.def, GOLD)}<span class="die">${dd}</span><span style="font-size:10px;color:var(--soft)">합 ${rg.min}~${rg.max}</span></div>
      <div class="r"><div class="ttl">${d.name}<span class="rar">${RARITY[d.rarity]}</span></div>
      <div class="meta">유닛 · 방어 <b>${ud.def}</b> · ❤<b>${ud.hp}</b> · ⚔<b>${ud.dmg}</b></div>
      ${effectLines(c, ud.effects)}${ud.skill ? `<div class="fxl"><b class="tag t-skill">기술</b> <b>${ud.skill.keep ? "고르기" : "연소"}: ${costLabel(ud.skill.pay)}</b> → ${richText(ud.skill.text)}</div>` : ""}</div></button>`;
  }
  const free = d.pay.kind === "free";
  return `<button class="fc spell t-${d.target} ${cls}"${attrs}>
    <div class="l"><div class="glyph">${GLYPH[d.target]}</div><span style="font-size:11px;color:var(--soft)">${TARGET[d.target]}</span></div>
    <div class="r"><div class="ttl">${d.name}<span class="rar">${RARITY[d.rarity]}</span></div>
    <div class="meta"><span class="payline${free ? " free" : ""}">${free ? "비용 없음" : (d.keep ? "고르기: " : "연소: ") + costLabel(d.pay)}</span>${d.exhaust ? " · 소멸" : ""}</div>
    <div class="tx">${richText(d.text)}</div></div></button>`;
}
