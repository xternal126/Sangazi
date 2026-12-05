import type { BattleEvent, EffectDef, GameContent } from "../core/types";

export const pct = (p: number) => Math.round(p * 100) + "%";

export function fxClass(e: EffectDef): string {
  switch (e.action.kind) {
    case "extraAttack":
    case "bonusDamage":
      return "fx-atk";
    case "gainEp":
      return "fx-ep";
    case "heal":
      return "fx-heal";
    default:
      return "fx-deb";
  }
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
      if (ev.shielded) t += "🛡️ 방패로 무효";
      else if (ev.hit) t += `<b class="hitc">명중 -${ev.damage}</b>`;
      else t += "빗나감";
      const fx = ev.triggered.map((id) => c.effects[id]?.label).filter(Boolean);
      if (fx.length) t += ` <small>(${fx.join(", ")})</small>`;
      if (ev.revived) t += " 💎버팀";
      if (ev.killed) t += " 💀";
      if (ev.extraAttack && !ev.killed) t += " ⟳추가 공격";
      return t;
    }
    case "commanderHit":
      return `<b>${name(ev.attacker)}</b> → 진영을 우회해 지휘관 직격 <b class="hitc">-${ev.damage}</b>`;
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
    case "turnStart":
      return `── ${ev.turn}턴 ──`;
    case "won":
      return "🏆 승리!";
    case "lost":
      return "💀 지휘관이 쓰러졌습니다";
    case "draw":
      return null;
  }
}
