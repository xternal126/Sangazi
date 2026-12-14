import { requiresHit } from "../core/effects";
import type { BattleEvent, EffectDef, GameContent } from "../core/types";

export const pct = (p: number) => Math.round(p * 100) + "%";

/** 발동 시점 태그 */
export function effectTag(e: EffectDef): string {
  if (e.at === "passive") return "패시브";
  if (e.at === "turnStart") return "턴 시작 시";
  if (e.at === "turnEnd") return "턴 종료 시";
  if (e.at === "onPush") return "밀려날 때";
  return requiresHit(e) ? "적중 시" : "공격 시";
}

const TAG_CLASS: Record<string, string> = { 패시브: "t-pas", "공격 시": "t-atk", "적중 시": "t-hit", "턴 시작 시": "t-start", "턴 종료 시": "t-end", "밀려날 때": "t-push", 기술: "t-skill" };

/** 발동 시점 색 클래스 */
export function fxClass(e: EffectDef): string {
  return TAG_CLASS[effectTag(e)];
}

/** 설명 글의 <태그>를 색 표시로 바꾸고 나머지 '<'는 이스케이프 */
export function richText(t: string): string {
  return t
    .replace(/</g, "&lt;")
    .replace(/&lt;(패시브|공격 시|적중 시|턴 시작 시|턴 종료 시|밀려날 때|기술)>/g, (_, k: string) => `<b class="tag ${TAG_CLASS[k]}">${k}</b>`);
}

export function effectChips(c: GameContent, ids: string[]): string {
  return ids
    .map((id) => c.effects[id])
    .filter(Boolean)
    .map((e) => `<span class="chip ${fxClass(e)}">${e.label}</span>`)
    .join("");
}

export const RARITY = ["", "◆", "◆◆"];

/** 이벤트 한 줄 설명. 해당 없음이면 null */
export function eventText(c: GameContent, ev: BattleEvent, name: (uid: string) => string, defOf: (uid: string) => string): string | null {
  switch (ev.type) {
    case "attack": {
      const faces = `[${ev.faces.join(",")}]`;
      let t = `<b>${name(ev.attacker)}</b> 🎲${faces}=<b>${ev.sum}</b> → ${name(ev.target)}(${defOf(ev.target)}): `;
      if (ev.hit) t += `<b class="hitc">명중 -${ev.damage}</b>` + (ev.absorbed ? ` 🛡️${ev.absorbed}` : "");
      else t += "빗나감";
      const fx = ev.triggered.map((id) => c.effects[id]?.label).filter(Boolean);
      if (fx.length) t += ` <small>(${fx.join(", ")})</small>`;
      if (ev.revived) t += " 💎버팀";
      if (ev.killed) t += " 💀";
      if (ev.extraAttack && !ev.killed) t += " ⟳추가 공격";
      return t;
    }
    case "enemySkill":
      return `🔥 <b>${name(ev.enemy)}</b> 기술: ${ev.paid.join("·")} 연소 → ${ev.text.replace(/^.*→\s*/, "")}`;
    case "rage":
      return `😡 <b>${name(ev.enemy)}</b> 분노! ${ev.text}`;
    case "commanderHit":
      if (ev.skill) return `🔥 <b>${name(ev.attacker)}</b> → 지휘관 <b class="hitc">-${ev.damage}</b>`;
      return `<b>${name(ev.attacker)}</b> 🎲${ev.sum} → ${ev.charge ? "⚡돌격! " : ""}지휘관 직격 <b class="hitc">-${ev.damage}</b>`;
    case "spellHit":
      return `✦ ${name(ev.target)} <b class="hitc">-${ev.damage}</b>${ev.killed ? " 💀" : ""}`;
    case "place":
    case "pushOut":
      return null;
    case "board":
      return boardText(c, ev, name);
    case "poisonTick":
      return `🩸 ${name(ev.target)} 독 -1${ev.killed ? " 💀" : ""}`;
    case "stunSkip":
      return `😵 ${name(ev.target)} 마비로 행동 불가`;
    case "destroyed":
      return null;
    case "summon":
      return `👑 ${name(ev.enemy)} 소환!`;
    case "deploy":
      return `<b>${name(ev.unit)}</b> 출격`;
    case "retreat":
      return `<b>${name(ev.unit)}</b> 퇴각 (HP·강화 유지, 턴 종료 시 버림)`;
    case "spell":
      return `✦ <b>${c.cards[ev.cardId].name}</b>${ev.target ? " → " + name(ev.target) : ""}`;
    case "skill":
      return `⚙ <b>${name(ev.unit)}</b> 기술${ev.target && ev.target !== ev.unit ? " → " + name(ev.target) : ""}`;
    case "turnEndFx":
      return `✧ <b>${name(ev.unit)}</b>: ${c.effects[ev.effect]?.label ?? ""}`;
    case "pledge":
      return ev.kept ? "💰 적금 유지: 다음 턴 2장 더" : "💰 적금 깨짐";
    case "turnStart":
      return `── ${ev.turn}턴 ──`;
    case "won":
      return "🏆 승리!";
    case "lost":
      return "💀 지휘관이 쓰러졌습니다";
    case "draw":
      return null;
    case "ap":
      return `⚡ AP +${ev.n}`;
    case "redraw":
      return `🔄 패 돌리기: ${ev.returned}장 되돌리고 ${ev.count}장 뽑음`;
  }
}

const L = (a: number[]) => a.join("·");

function boardText(c: GameContent, ev: Extract<BattleEvent, { type: "board" }>, name: (uid: string) => string): string | null {
  const who = c.cards[ev.who]?.name ?? name(ev.who);
  switch (ev.what) {
    case "pay":
      return null;
    case "factor":
      return `🧮 ${who}: ${L(ev.before)} → ${L(ev.after)} 분해`;
    case "merge":
      return `🧮 ${who}: ${L(ev.before)} → ${L(ev.after)} 합침`;
    case "split":
      return `🧮 ${who}: ${L(ev.before)} → ${L(ev.after)} 쪼갬`;
    case "eat":
      return `🧮 ${who}: ${L(ev.before)} 먹음`;
    case "dec":
      return `🧮 ${who}: ${L(ev.before)} → ${L(ev.after)}`;
    case "seal":
      return `🔒 ${who}: ${L(ev.before)} 봉인`;
    case "unseal":
      return `🔓 봉인 풀림: ${L(ev.after)}`;
    case "unpair":
      return `🧮 ${who}: ${L(ev.before)} 쌍을 깨뜨림`;
    case "shuffle":
      return `🧮 ${who}: 산판을 섞음`;
    case "succ":
      return `🧮 ${who}: 모든 수 +1`;
    case "carmichael":
      return `🧮 ${who}: 소수 ${L(ev.before)} → ${L(ev.after)}`;
    case "goldbach":
      return `🧮 ${who}: ${L(ev.before)} → ${L(ev.after)}`;
    case "unpin":
      return `📌 ${who}: ${L(ev.before)} 고정 풀림`;
    case "forget":
      return `🧮 ${who}: ${L(ev.before)} 지움`;
    case "pin":
    case "full":
      return null;
  }
}

/** 카드용 효과 설명 줄 */
export function effectLines(c: GameContent, ids: string[]): string {
  return ids
    .map((id) => c.effects[id])
    .filter(Boolean)
    .map((e) => `<div class="fxl ${fxClass(e)}"><b class="tag ${fxClass(e)}">${effectTag(e)}</b> ${richText(e.text)}</div>`)
    .join("");
}
