/** 카드 한 장 그리기 (손패·보상·상점·덱·도감 공용) */
import { costLabel } from "../core/board";
import { sumRange } from "../core/dice";
import type { GameContent, Unit, UnitCardDef } from "../core/types";
import { emblemSVG, INK, rodSVG } from "./svg";
import { effectLines, RARITY, richText } from "./text";

export interface CardViewOpts {
  cls?: string;
  attrs?: string;
  extra?: string;
}

export function cardHTML(c: GameContent, k: { id: string; die?: string; unit?: Unit }, o: CardViewOpts = {}): string {
  const d = c.cards[k.id];
  if (!d) return "";
  const attrs = o.attrs ?? "";
  if (d.type === "unit") {
    const ud = d as UnitCardDef;
    const die = k.unit ? k.unit.dice[0] : k.die ?? ud.die;
    const modded = die !== ud.die;
    const rg = sumRange([die]);
    const hp = k.unit ? `${k.unit.hp}/${k.unit.maxHp}` : `${ud.hp}`;
    return `<div class="cc unit ${o.cls ?? ""}"${attrs}>
      <div class="cost">${d.cost}</div><div class="rar">${RARITY[d.rarity]}</div>
      <div class="wm">${emblemSVG(ud.def, INK)}</div>
      <div class="cn${d.level ? " up" : ""}">${d.name}</div>
      <div class="urow"><span><span class="defc">${ud.def}</span></span><span class="st">❤${hp} ⚔${ud.dmg}</span></div>
      <div class="chips"><span class="chip die${modded ? " mod" : ""}">${die}${modded ? " ✚" : ""}</span></div>${effectLines(c, ud.effects)}${ud.skill ? `<div class="fxl t-skill"><b class="tag t-skill">기술</b> <b>${ud.skill.keep ? "고르기" : "연소"}: ${costLabel(ud.skill.pay)}</b> → ${richText(ud.skill.text)}</div>` : ""}
      <div class="rng">합 ${rg.min}~${rg.max} ${rodSVG(ud.def)}</div>${o.extra ?? ""}</div>`;
  }
  const tg = { ally: "→ 아군", enemy: "→ 적", none: "즉시" }[d.target];
  const free = d.pay.kind === "free";
  return `<div class="cc spell t-${d.target} ${o.cls ?? ""}"${attrs}>
    <div class="rar">${RARITY[d.rarity]}</div>
    <div class="cn${d.level ? " up" : ""}">${d.name}</div><div class="pay${free ? " free" : ""}">${free ? "비용 없음" : (d.keep ? "고르기: " : "연소: ") + costLabel(d.pay)}</div><div class="tg">${tg}${d.exhaust ? " · 소멸" : ""}</div><div class="tx">${richText(d.text)}</div>${o.extra ?? ""}</div>`;
}

/** 덱 정렬: 유닛 먼저, 코스트 순 */
export function sortCards<T extends { id: string }>(c: GameContent, arr: T[]): T[] {
  return [...arr].sort((a, b) => {
    const A = c.cards[a.id], B = c.cards[b.id];
    return (A.type === B.type ? 0 : A.type === "unit" ? -1 : 1) || (A.type === "unit" && B.type === "unit" ? A.cost - B.cost : 0) || A.name.localeCompare(B.name);
  });
}
