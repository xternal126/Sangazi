/**
 * 전투 화면. core 상태를 그리고, 입력을 core 행동으로 넘기고, 돌려받은 이벤트로 연출한다.
 */
import { attack, canAttack, endTurn, enemyIntent, findEnemy, findUnit, playCard, retreat } from "../core/battle";
import { sumRange } from "../core/dice";
import { divisors } from "../core/numtheory";
import { hitProb, hittingSums } from "../core/judge";
import type { BattleCard, BattleEvent, BattleState, Combatant, Enemy, GameContent, Unit, UnitCardDef } from "../core/types";
import { popAt, sleep, stampAt, toast } from "./fx";
import { bitsHTML, emblemSVG, INK, RED, rodSVG } from "./svg";
import { effectChips, eventText, pct, RARITY } from "./text";

export interface BattleScreenOpts {
  content: GameContent;
  state: BattleState;
  title: string;
  initialEvents: BattleEvent[];
  onEnd: (s: BattleState) => void;
}

export function runBattleScreen(app: HTMLElement, ov: HTMLElement, o: BattleScreenOpts) {
  const c = o.content;
  const s = o.state;
  let sel: string | null = null; // 공격 준비 유닛
  let selCard: number | null = null; // 대상 고르는 중인 주문
  let busy = false;
  let last = "";
  const log: string[] = [];
  const names = new Map<string, string>();
  const defs = new Map<string, number>();

  const remember = () => {
    for (const x of [...s.field, ...s.enemies]) {
      names.set(x.uid, x.name);
      defs.set(x.uid, x.def);
    }
  };
  const name = (uid: string) => names.get(uid) ?? uid;
  const defOf = (uid: string) => String(defs.get(uid) ?? "?");
  const record = (evs: BattleEvent[]) => {
    remember();
    for (const ev of evs) {
      const t = eventText(c, ev, name, defOf);
      if (!t) continue;
      log.push(t);
      if (ev.type !== "turnStart") last = t;
    }
    while (log.length > 60) log.shift();
  };

  /* ---------- 그리기 ---------- */

  function unitHTML(u: Unit | Enemy, atk: Unit | null, spellTarget: "ally" | "enemy" | "none" | null): string {
    const isE = u.side === "enemy";
    let cls = "u " + (isE ? "e" : "p");
    if (!isE && sel === u.uid) cls += " sel";
    if (!isE && ((u as Unit).attacked || (u as Unit).dazed)) cls += " done";
    if (u.status.taunt) cls += " taunt";
    if (spellTarget ? (spellTarget === "ally") !== isE : isE && atk) cls += " tg";
    const defTxt = u.def !== u.baseDef ? `${u.def}<small>*</small>` : `${u.def}`;
    const st = u.status;
    const icons =
      (st.shield ? "🛡️" : "") + (st.taunt ? "🏹" : "") + (st.revive ? "💎" : "") + (st.transforms.length ? "✨" : "") +
      (st.poison > 0 ? `🩸${st.poison}` : "") + (st.stunned || (!isE && (u as Unit).dazed) ? "😵" : "") +
      (!isE && (u as Unit).extra ? `⟳${(u as Unit).extra}` : "");
    let below = "";
    if (isE) {
      const e = u as Enemy;
      const it = enemyIntent(s, e);
      if (it.kind === "stunned") below = `<div class="intent">😵 다음 턴 행동 불가</div>`;
      else if (it.kind === "commander") below = `<div class="intent">→ <b>지휘관 직격 -${e.dmg}</b></div>`;
      else below = `<div class="intent">→ ${name(it.target)} <b>${pct(it.prob)}</b> · 피해${e.dmg}</div>`;
      if (atk) {
        const p = hitProb(atk.dice, e.def, atk.status.transforms);
        const rg = sumRange(atk.dice);
        const dv = divisors(e.def);
        const extra = hittingSums(atk.dice, e.def, atk.status.transforms).filter((x) => e.def % x !== 0);
        below += `<div class="prob ${p === 0 ? "z" : ""}">명중 ${pct(p)}</div><div class="dv">${dv
          .map((d) => `<span class="${d >= rg.min && d <= rg.max ? "in" : ""}">${d}</span>`)
          .join("")}${extra.map((x) => `<span class="tr">${x}</span>`).join("")}</div>`;
      }
    } else {
      let risk = -1;
      for (const e of s.enemies) {
        const it = enemyIntent(s, e);
        if (it.kind === "unit" && it.target === u.uid) risk = Math.max(risk, it.prob);
      }
      below = `<div class="intent">${risk >= 0 ? `🎯 피격 위험 <b>${pct(risk)}</b>` : "안전"}</div>`;
    }
    const boss = isE && (u as Enemy).boss ? bitsHTML(u.baseDef) : "";
    return `<div class="${cls}" data-a="${isE ? "enemy" : "unit"}" data-uid="${u.uid}">
      <div class="wm">${emblemSVG(u.def, isE ? RED : INK)}</div>
      <div class="un">${u.name}</div>${boss}
      <div class="urow"><span><span class="defc">${defTxt}</span>${rodSVG(u.def)}</span><span class="dm">⚔${u.dmg}</span></div>
      ${hpBar(u)}
      <div class="chips">${u.dice.map((d) => `<span class="chip die">${d}</span>`).join("")}${effectChips(c, u.effects)}</div>
      <div class="ico">${icons}</div>${below}</div>`;
  }

  const hpBar = (u: Combatant) =>
    `<div class="hpb"><i style="width:${Math.max(0, (u.hp / u.maxHp) * 100)}%"></i><span>${Math.max(0, u.hp)}/${u.maxHp}</span></div>`;

  function cardHTML(k: BattleCard, extraCls = ""): string {
    const d = c.cards[k.id];
    const na = s.ep < d.cost ? " na" : "";
    const selc = selCard === k.uid ? " sel" : "";
    if (d.type === "unit") {
      const ud = d as UnitCardDef;
      const die = k.unit ? k.unit.dice[0] : k.die ?? ud.die;
      const rg = sumRange([die]);
      const hp = k.unit ? `${k.unit.hp}/${k.unit.maxHp}` : `${ud.hp}`;
      return `<div class="cc unit${na}${selc} ${extraCls}" data-a="hand" data-card="${k.uid}">
        <div class="cost">${d.cost}</div><div class="rar">${RARITY[d.rarity]}</div>
        <div class="wm">${emblemSVG(ud.def, INK)}</div>
        <div class="cn">${d.name}</div>
        <div class="urow"><span><span class="defc">${ud.def}</span></span><span class="st">❤${hp} ⚔${ud.dmg}</span></div>
        <div class="chips"><span class="chip die">${die}</span>${effectChips(c, ud.effects)}</div>
        <div class="rng">합 ${rg.min}~${rg.max} ${rodSVG(ud.def)}</div></div>`;
    }
    const tg = { ally: "→ 아군", enemy: "→ 적", none: "즉시" }[d.target];
    return `<div class="cc spell t-${d.target}${na}${selc} ${extraCls}" data-a="hand" data-card="${k.uid}">
      <div class="cost">${d.cost}</div><div class="rar">${RARITY[d.rarity]}</div>
      <div class="cn">${d.name}</div><div class="tg">${tg}${d.exhaust ? " · 소멸" : ""}</div><div class="tx">${d.text}</div></div>`;
  }

  function render() {
    remember();
    const handEl = app.querySelector(".hand");
    const sx = handEl ? handEl.scrollLeft : 0;
    const atk = sel ? findUnit(s, sel) ?? null : null;
    const sc = selCard != null ? s.hand.find((k) => k.uid === selCard) : undefined;
    const scDef = sc ? c.cards[sc.id] : undefined;
    const spellTarget = scDef && scDef.type === "spell" ? scDef.target : null;
    let hint: string;
    if (s.phase !== "player") hint = "전투 종료";
    else if (busy) hint = "…";
    else if (scDef) hint = `${scDef.name}: ${spellTarget === "ally" ? "아군" : "적"} 유닛을 탭하세요`;
    else if (atk) hint = `${atk.name} 공격 태세 — 적을 탭 (${c.rules.attackCost}EP) · 초록 약수가 사정거리 안`;
    else hint = "손패 유닛을 내거나, 내 유닛을 탭해 공격 준비";
    const pips = "●".repeat(Math.max(0, Math.min(s.ep, s.epMax))) + "○".repeat(Math.max(0, s.epMax - s.ep)) + (s.ep > s.epMax ? ` +${s.ep - s.epMax}` : "");
    const empties = Math.max(0, c.rules.fieldSize - s.field.length);
    app.innerHTML = `
    <div class="bar"><span data-uid="cmd">지휘관 ❤ ${Math.max(0, s.commander.hp)}/${s.commander.maxHp}</span><span>${o.title} · ${s.turn}턴</span><button class="ghost" data-a="menu">메뉴</button></div>
    <div class="zl">적 진영</div>
    <div class="field">${s.enemies.map((e) => unitHTML(e, atk, spellTarget)).join("")}</div>
    <div class="mid"><div class="ep">EP ${pips}</div><div class="hint">${hint}</div><div class="last">${last || "&nbsp;"}</div></div>
    <div class="zl">내 진영 (${s.field.length}/${c.rules.fieldSize})</div>
    <div class="field">${s.field.map((u) => unitHTML(u, atk, spellTarget)).join("")}${'<div class="slot0">빈 칸</div>'.repeat(empties)}</div>
    <div class="hand">${s.hand.map((k) => cardHTML(k)).join("") || '<span class="hint">손패 없음</span>'}</div>
    <div class="btns">
      <button data-a="retreat" ${atk && s.ep >= c.rules.retreatCost && !busy ? "" : "disabled"}>퇴각 ${c.rules.retreatCost}EP</button>
      <button data-a="cancel" class="ghost" ${atk || sc ? "" : "disabled"}>취소</button>
      <button data-a="pile" class="ghost">덱${s.drawPile.length}·버림${s.discard.length}</button>
      <button data-a="endturn" class="end" ${busy || s.phase !== "player" ? "disabled" : ""}>턴 종료</button>
    </div>
    <div class="log">${log.slice(-5).map((l) => `<div>${l}</div>`).join("")}</div>`;
    const h2 = app.querySelector(".hand");
    if (h2) h2.scrollLeft = sx;
  }

  /* ---------- 연출 ---------- */

  /** 이미 그려진 (행동 전) 화면 위에 이벤트를 차례로 보여준 뒤 최종 상태를 다시 그린다 */
  async function play(events: BattleEvent[], slow: boolean) {
    busy = true;
    remember(); // 소환 등 새로 생긴 유닛 이름 (파괴된 유닛은 이전 렌더에서 기억됨)
    const hp = new Map<string, [number, number]>();
    app.querySelectorAll<HTMLElement>("[data-uid]").forEach((el) => {
      const m = /(-?\d+)\/(\d+)/.exec(el.querySelector(".hpb span")?.textContent ?? "");
      if (m) hp.set(el.dataset.uid!, [+m[1], +m[2]]);
    });
    const setHp = (uid: string, v: number) => {
      const cur = hp.get(uid);
      const el = app.querySelector(`[data-uid="${uid}"]`);
      if (!cur || !el) return;
      cur[0] = Math.max(0, v);
      const i = el.querySelector<HTMLElement>(".hpb i");
      const sp = el.querySelector(".hpb span");
      if (i) i.style.width = (cur[0] / cur[1]) * 100 + "%";
      if (sp) sp.textContent = `${cur[0]}/${cur[1]}`;
    };
    const lastEl = () => app.querySelector(".last");
    let cmdHp = +(/❤ (-?\d+)/.exec(app.querySelector('[data-uid="cmd"]')?.textContent ?? "")?.[1] ?? 0);
    for (const ev of events) {
      const t = eventText(c, ev, name, defOf);
      if (t && ev.type !== "turnStart" && lastEl()) lastEl()!.innerHTML = t;
      switch (ev.type) {
        case "attack":
          if (ev.hit) {
            popAt(ev.target, `-${ev.damage}`, "hit");
            stampAt(ev.target);
            const cur = hp.get(ev.target);
            if (cur) setHp(ev.target, ev.revived ? 1 : cur[0] - ev.damage);
          } else popAt(ev.target, ev.shielded ? "🛡️" : "✕", "miss");
          await sleep(slow ? 900 : 380);
          break;
        case "commanderHit": {
          cmdHp -= ev.damage;
          const el = app.querySelector('[data-uid="cmd"]');
          if (el) el.textContent = `지휘관 ❤ ${Math.max(0, cmdHp)}/${s.commander.maxHp}`;
          popAt("cmd", `-${ev.damage}`, "hit");
          await sleep(800);
          break;
        }
        case "poisonTick": {
          popAt(ev.target, "🩸-1", "hit");
          const cur = hp.get(ev.target);
          if (cur) setHp(ev.target, cur[0] - 1);
          await sleep(500);
          break;
        }
        case "stunSkip":
          popAt(ev.target, "😵", "miss");
          await sleep(600);
          break;
        case "destroyed":
          app.querySelector(`[data-uid="${ev.target}"]`)?.classList.add("dead");
          await sleep(420);
          break;
        default:
          break;
      }
    }
    record(events);
    busy = false;
    render();
    if (s.phase !== "player") {
      await sleep(700);
      o.onEnd(s);
    }
  }

  /* ---------- 입력 ---------- */

  function showPile() {
    const sec = (t: string, arr: BattleCard[]) =>
      `<div class="zl">${t} (${arr.length})</div><div class="grid">${arr.map((k) => cardHTML(k)).join("") || '<span class="hint">없음</span>'}</div>`;
    const sorted = [...s.drawPile].sort((a, b) => a.id.localeCompare(b.id));
    ov.innerHTML = `<div class="box"><h2>더미</h2>${sec("뽑을 덱 (순서 비공개)", sorted)}${sec("버림", s.discard)}${sec("소멸·파괴", s.exhaust)}
      <h2>전투 기록</h2><div class="log">${log.slice(-30).map((l) => `<div>${l}</div>`).join("")}</div>
      <button class="big ghost" data-a="closeOv">닫기</button></div>`;
    ov.style.display = "block";
    ov.querySelectorAll("[data-a=hand]").forEach((el) => el.removeAttribute("data-a"));
  }

  const act: Record<string, (el: HTMLElement) => void> = {
    hand(el) {
      const uid = +el.dataset.card!;
      const k = s.hand.find((x) => x.uid === uid);
      if (!k) return;
      const d = c.cards[k.id];
      if (selCard === uid) {
        selCard = null;
        return render();
      }
      if (s.ep < d.cost) return toast(`EP 부족 (필요 ${d.cost})`);
      if (d.type === "unit" || d.target === "none") {
        const r = playCard(c, s, uid);
        if (!r.ok) return toast(r.reason);
        sel = null;
        selCard = null;
        record(r.events);
        return render();
      }
      if (d.target === "ally" && !s.field.length) return toast("진영에 유닛이 없습니다");
      selCard = uid;
      sel = null;
      render();
    },
    unit(el) {
      const uid = el.dataset.uid!;
      const u = findUnit(s, uid);
      if (!u) return;
      if (selCard != null) return castOn(uid, "ally");
      if (sel === uid) {
        sel = null;
        return render();
      }
      if (u.dazed) return toast("마비 상태 — 이번 턴 공격 불가");
      if (u.attacked) return toast("이번 턴 이미 공격했습니다");
      if (!canAttack(c, s, u)) return toast(`EP 부족 (공격 ${c.rules.attackCost}EP)`);
      sel = uid;
      render();
    },
    enemy(el) {
      const uid = el.dataset.uid!;
      if (!findEnemy(s, uid)) return;
      if (selCard != null) return castOn(uid, "enemy");
      if (!sel) return toast("먼저 내 유닛을 탭해 공격을 준비하세요");
      const attacker = sel;
      const r = attack(c, s, attacker, uid);
      if (!r.ok) return toast(r.reason);
      const u = findUnit(s, attacker);
      if (!u || !canAttack(c, s, u)) sel = null;
      void play(r.events, false);
    },
    retreat() {
      if (!sel) return;
      const r = retreat(c, s, sel);
      if (!r.ok) return toast(r.reason);
      sel = null;
      record(r.events);
      render();
    },
    cancel() {
      sel = null;
      selCard = null;
      render();
    },
    pile: showPile,
    closeOv() {
      ov.style.display = "none";
      ov.innerHTML = "";
    },
    endturn() {
      sel = null;
      selCard = null;
      // 손패를 비운 화면에서 적 턴을 보여준다
      const r = endTurn(c, s);
      if (!r.ok) return toast(r.reason);
      void play(r.events, true);
    },
    menu() {
      if (confirm("전투를 포기하고 타이틀로 돌아갈까요?")) {
        s.phase = "lost";
        o.onEnd(s);
      }
    },
  };

  function castOn(uid: string, side: "ally" | "enemy") {
    const k = s.hand.find((x) => x.uid === selCard);
    if (!k) return;
    const d = c.cards[k.id];
    if (d.type !== "spell" || d.target !== side) return toast(side === "ally" ? "적 유닛을 탭하세요" : "아군 유닛을 탭하세요");
    const r = playCard(c, s, k.uid, uid);
    if (!r.ok) return toast(r.reason);
    selCard = null;
    record(r.events);
    render();
    popAt(uid, "✦", "good");
  }

  const onClick = (e: Event) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!el || (el as HTMLButtonElement).disabled) return;
    const a = el.dataset.a!;
    if (busy && a !== "closeOv") return;
    act[a]?.(el);
  };
  app.onclick = onClick;
  ov.onclick = onClick;

  record(o.initialEvents);
  render();
}
