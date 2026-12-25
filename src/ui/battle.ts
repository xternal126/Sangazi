/**
 * 전투 화면. 규칙은 core 그대로, 보이는 방식만 새로 짠다.
 * - 진영 타일은 숫자(방어 수)·생명·의도만 크게. 자세한 글은 아래 '살펴보기' 칸에.
 * - 손패는 작은 카드. 탭하면 살펴보기 칸에 전문과 행동 버튼이 뜬다.
 * - 위쪽 줄에 이번 적 차례의 지휘관 예상 피해를 늘 보여준다.
 */
import {
  attack, canAttack, Castable, chargeBroken, chargeIn, choosePayment, endTurn, enemyIntent, enemySkillPay, rageDue, findEnemy, findUnit, playCard, redraw, redrawReady, retreat,
  skillApCost, skillCastable, skillReady, skillTarget, unitSkill, useSkill,
} from "../core/battle";
import { boardSize, canPay, CLASS_NAME, costLabel, costText, inClass, payCandidates } from "../core/board";
import { sumRange } from "../core/dice";
import { divisors } from "../core/numtheory";
import { hitProb, hittingSums } from "../core/judge";
import type { BattleCard, BattleEvent, BattleState, BoardNum, Combatant, Enemy, GameContent, NumClass, Unit } from "../core/types";
import { sortCards } from "./cardview";
import { hurtFlash, popAt, sleep, stampAt, toast } from "./fx";
import { setSound, sfx, soundOn } from "./sfx";
import { effectLines, eventText, pct, richText } from "./text";
import { fullCard, GOLD, lockHTML, miniCard, RED } from "./view";

export interface BattleScreenOpts {
  content: GameContent;
  state: BattleState;
  title: string;
  /** 정예·보스면 띠와 테두리 */
  kind?: "battle" | "elite" | "boss";
  initialEvents: BattleEvent[];
  onEnd: (s: BattleState) => void;
  /** 메뉴 버튼 */
  onMenu: () => void;
  /** 화면이 다시 그려질 때마다 (저장용) */
  onChange?: () => void;
  /** 튜토리얼: 이 입력을 받을지 (false면 무시) */
  allow?: (a: string, el: HTMLElement) => boolean;
  /** 튜토리얼: 화면을 다 그린 뒤 */
  afterRender?: () => void;
}

export function runBattleScreen(app: HTMLElement, ov: HTMLElement, o: BattleScreenOpts) {
  const c = o.content;
  const s = o.state;
  let sel: string | null = null; // 공격 준비 유닛
  let selCard: number | null = null; // 고른 손패
  let selSkill: string | null = null; // 기술 쓰는 중인 유닛
  let inspect: string | null = null; // 살펴보는 유닛·적
  let prefer: number[] = [];
  let busy = false;
  let armRedraw = false; // 패 돌리기 확인 대기 (살펴보기 칸의 버튼으로 실행)
  let last = "";
  const log: string[] = [];
  const names = new Map<string, string>();
  const defs = new Map<string, number>();
  const seen = new WeakSet<BoardNum>();
  let firstRender = true;

  document.body.className = o.kind && o.kind !== "battle" ? o.kind : "";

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
  const clearSel = () => {
    sel = null;
    selCard = null;
    selSkill = null;
    inspect = null;
    armRedraw = false;
    prefer = [];
  };

  /* ---------- 위협 ---------- */

  function threat() {
    let cmd = 0;
    const lines: string[] = [];
    for (const e of s.enemies) {
      const it = enemyIntent(s, e);
      if (it.kind === "stunned") lines.push(`<li><span>${e.name}</span><span>😵 행동 불가</span></li>`);
      else if (it.kind === "commander") {
        cmd += e.dmg;
        lines.push(`<li><span>${e.name}</span><b>${it.charge ? "⚡돌격 " : ""}지휘관 -${e.dmg}</b></li>`);
      } else lines.push(`<li><span>${e.name}</span><span>→ ${name(it.target)} ${pct(it.prob)} · 피해 ${e.dmg}</span></li>`);
    }
    return { cmd, lines, lethal: cmd >= s.commander.hp && cmd > 0 };
  }

  /* ---------- 타일 ---------- */

  function tileHTML(u: Unit | Enemy, atk: Unit | null, spellTarget: "ally" | "enemy" | "none" | null): string {
    const isE = u.side === "enemy";
    let cls = "t " + (isE ? "e" : "p");
    if (isE && (u as Enemy).boss) cls += " boss";
    if (!isE && sel === u.uid) cls += " sel";
    if (!isE && ((u as Unit).attacked || (u as Unit).dazed)) cls += " done";
    if (u.status.taunt) cls += " taunt";
    if (inspect === u.uid) cls += " insp";
    if (spellTarget ? (spellTarget === "ally") !== isE : isE && atk) cls += " tg";
    const st = u.status;
    const icons =
      (st.armor ? `<b>🛡${st.armor}</b>` : "") + (st.key ? `<b>🔑${st.key}</b>` : "") + (!isE && (u as Unit).bonus ? `<b>+${(u as Unit).bonus}⚔</b>` : "") + (st.taunt ? "<b>🏹</b>" : "") +
      (st.revive ? "<b>💎</b>" : "") + (st.transforms.length ? "<b>✨</b>" : "") + (st.poison > 0 ? `<b>🩸${st.poison}</b>` : "") +
      (st.stunned || (!isE && (u as Unit).dazed) ? "<b>😵</b>" : "") + (!isE && (u as Unit).extra ? `<b>⟳${(u as Unit).extra}</b>` : "");
    let extra = "";
    let bottom = "";
    if (isE) {
      const e = u as Enemy;
      const ed = c.enemies[e.enemyId];
      const ci = chargeIn(s, e);
      if (ci !== null && ci > 0) extra += `<b style="color:#ff9d8c">⚡${ci}</b>`;
      if (ed?.skill) extra += enemySkillPay(c, s, e) ? `<b style="color:#ffb35a">🔥!</b>` : `<b style="opacity:.5">🔥</b>`;
      if (ed?.rage) extra += e.raged ? "<b>😡</b>" : rageDue(c, e) ? `<b style="color:#ff9d8c">😡!</b>` : "";
      if (ed?.note) extra += `<b style="opacity:.6">ⓘ</b>`;
      if (atk) {
        const p = hitProb(atk.dice, e.def, atk.status.transforms);
        const rg = sumRange(atk.dice);
        const dv = divisors(e.def);
        const tr = hittingSums(atk.dice, e.def, atk.status.transforms).filter((x) => e.def % x !== 0);
        bottom = `<div class="hitp${p === 0 ? " z" : ""}"><b>${pct(p)}</b><div class="dv">${dv
          .filter((d) => dv.length <= 8 || (d >= rg.min && d <= rg.max) || d === 1)
          .map((d) => `<span class="${d >= rg.min && d <= rg.max ? "in" : ""}">${d}</span>`)
          .join("")}${tr.map((x) => `<span class="tr">${x}</span>`).join("")}</div></div>`;
      } else {
        const it = enemyIntent(s, e);
        if (it.kind === "stunned") bottom = `<div class="intent stun">😵 행동 불가</div>`;
        else if (it.kind === "commander" && it.charge) bottom = `<div class="intent charge">⚡ 돌격 지휘관 -${e.dmg}</div>`;
        else if (it.kind === "commander") bottom = `<div class="intent cmd">▼ 지휘관 -${e.dmg}</div>`;
        else bottom = `<div class="intent unit">▼ ${name(it.target)} <span class="pct">${pct(it.prob)}</span></div>`;
        if (ci === 0 && chargeBroken(e) && !e.status.stunned) extra += `<b style="color:var(--jade)">✋</b>`;
      }
    } else {
      let risk = -1;
      for (const e of s.enemies) {
        const it = enemyIntent(s, e);
        if (it.kind === "unit" && it.target === u.uid) risk = Math.max(risk, it.prob);
      }
      const sk = unitSkill(c, u as Unit);
      if (sk) extra += (u as Unit).skillUsed ? `<b style="opacity:.4">⚙</b>` : `<b style="color:var(--blue)">⚙</b>`;
      bottom = risk >= 0 ? `<div class="intent risk">🎯 피격 <span class="pct">${pct(risk)}</span></div>` : `<div class="intent safe">안전</div>`;
    }
    const mod = u.def !== u.baseDef;
    return `<div class="${cls}" data-a="${isE ? "enemy" : "unit"}" data-uid="${u.uid}">
      <div class="nm">${u.name}</div>
      <div class="corner">${u.dice.map((d) => `<span class="die">${d}</span>`).join("")}<span class="dmg">⚔${u.dmg}</span></div>
      ${lockHTML(u.def, isE ? RED : GOLD, mod)}
      <div class="hpb"><i style="width:${Math.max(0, (u.hp / u.maxHp) * 100)}%"></i><span>${Math.max(0, u.hp)}/${u.maxHp}</span></div>
      <div class="icons">${icons}${extra}</div>${bottom}</div>`;
  }

  /* ---------- 산판 ---------- */

  function previewPay(d: Castable, target?: Combatant | null): number[] {
    if (d.pay.kind === "upTo") return prefer;
    const cands = payCandidates(s, d.pay, target);
    if (d.pay.kind === "class" && d.pay.count === 1) cands.sort((a, b) => s.board[b[0]].n - s.board[a[0]].n);
    return cands.find((x) => prefer.every((i) => x.includes(i))) ?? [];
  }

  function boardHTML(payIdx: number[]): string {
    const size = boardSize(c, s);
    const cells = s.board.map((b, i) => {
      const fresh = !seen.has(b) && !firstRender;
      seen.add(b);
      const cls = "bn" + (b.from === "enemy" ? " en" : "") + (b.pin ? " pin" : "") + (b.seal ? " seal" : "") + (payIdx.includes(i) ? " pay" : "") + (prefer.includes(i) ? " pref" : "") + (fresh ? " new" : "");
      return `<div class="${cls}" data-a="bnum" data-i="${i}">${b.n}${b.pin ? "<i>📌</i>" : ""}${b.seal ? "<i>🔒</i>" : ""}</div>`;
    });
    for (let i = s.board.length; i < size; i++) cells.push('<div class="bn empty"></div>');
    return `<div class="rail"><span class="lbl">산판 ${s.board.length}/${size} <small>← 오래된 수 · 붉은 수는 적이 놓음</small></span>
      <div class="board" style="grid-template-columns:repeat(${Math.max(size, s.board.length)},1fr)">${cells.join("")}</div></div>`;
  }

  /* ---------- 살펴보기 ---------- */

  function unitDetail(u: Unit | Enemy): string {
    const isE = u.side === "enemy";
    const dv = divisors(u.def);
    const rg = sumRange(u.dice);
    let h = `<h3>${u.name}<span class="sub">방어 ${u.def}${u.def !== u.baseDef ? `(원래 ${u.baseDef})` : ""} · 주사위 ${u.dice.join("+")} (합 ${rg.min}~${rg.max}) · ⚔${u.dmg} · ❤${Math.max(0, u.hp)}/${u.maxHp}</span></h3>`;
    h += `<div class="hint">약수 ${dv.length <= 16 ? dv.join(" · ") : dv.slice(0, 16).join(" · ") + " …"} <b>(${dv.length}개)</b></div>`;
    h += effectLines(c, u.effects);
    if (isE) {
      const e = u as Enemy;
      const ed = c.enemies[e.enemyId];
      if (ed?.note) h += `<div class="fxl gm">ⓘ ${richText(ed.note)}</div>`;
      if (ed?.skill) {
        const pay = enemySkillPay(c, s, e);
        h += `<div class="fxl">🔥 <b>기술</b> ${ed.skill.text}${pay ? ` · <b class="hitc">이번 적 차례 발동</b> (막으려면 ${pay.map((i) => s.board[i].n).join("·")}을 먼저 쓰기)` : ""}</div>`;
      }
      if (ed?.rage) h += `<div class="fxl">😡 <b>분노</b> 생명 ${Math.floor(e.maxHp * ed.rage.at)} 이하: ${ed.rage.text}${e.raged ? " (분노 중)" : rageDue(c, e) ? ' · <b class="hitc">다음 적 차례</b>' : ""}</div>`;
      const ci = chargeIn(s, e);
      if (ci !== null) h += `<div class="fxl">⚡ <b>돌격</b> ${e.charge}턴마다 도발 무시하고 지휘관 직격 · ${ci === 0 ? (chargeBroken(e) ? "저지됨" : "이번 차례! 이번 턴에 생명을 깎으면 저지") : `${ci}턴 뒤`}</div>`;
    } else {
      const sk = unitSkill(c, u as Unit);
      if (sk) h += `<div class="fxl"><b class="tag t-skill">기술</b> <b>${sk.keep ? "고르기" : "연소"}: ${costLabel(sk.pay)}</b> → ${richText(sk.text)}${(u as Unit).skillUsed ? " (이번 턴 사용함)" : ""}</div>`;
    }
    return h;
  }

  function inspectorHTML(atk: Unit | null): string {
    if (s.phase !== "player") return `<div class="insp-p"><div class="hint">전투 종료</div></div>`;
    if (busy) return `<div class="insp-p"><div class="hint">…</div></div>`;
    if (armRedraw)
      return `<div class="insp-p card"><h3>🔄 패 돌리기<span class="sub">${c.rules.ap ? c.rules.ap.redraw + "AP" : "이번 턴 기술 대신"}</span></h3><div class="fxl">손패 ${s.hand.length}장을 덱에 섞고 ${c.rules.redraw}장 뽑기</div>
        <div class="row"><button class="pri" data-a="redraw">돌리기</button><button class="ghost" data-a="cancel">취소</button></div></div>`;
    const sc = selCard != null ? s.hand.find((k) => k.uid === selCard) : undefined;
    if (sc) {
      const d = c.cards[sc.id];
      const body = fullCard(c, sc, "flat");
      let row = "";
      if (d.type === "unit") {
        const full = s.field.length >= c.rules.fieldSize;
        row = `<button class="pri" data-a="deploy" ${full ? "disabled" : ""}>${full ? "진영이 가득 참" : "출격"}</button>`;
      } else if (d.target === "none") row = `<button class="pri" data-a="castNone">사용</button>`;
      else row = `<span class="hint" style="flex:2;align-self:center">${d.target === "ally" ? "<b>아군</b>" : "<b>적</b>"} 유닛을 탭 · 산판 수를 탭해 낼 수 바꾸기</span>`;
      return `<div class="insp-p ${d.type === "unit" ? "card" : "spell"}">${body}<div class="row">${row}<button class="ghost" data-a="cancel">취소</button></div></div>`;
    }
    const sku = selSkill ? findUnit(s, selSkill) : undefined;
    if (sku) {
      const sk = unitSkill(c, sku)!;
      return `<div class="insp-p spell"><h3>⚙ ${sku.name} 기술<span class="sub">${sk.keep ? "고르기" : "연소"}: ${costLabel(sk.pay)}</span></h3><div class="fxl">${richText(sk.text)}</div>
        <div class="row">${sk.target === "enemy" ? `<span class="hint" style="flex:2;align-self:center"><b>적</b> 유닛을 탭</span>` : `<button class="pri" data-a="skill">기술 사용</button>`}<button class="ghost" data-a="cancel">취소</button></div></div>`;
    }
    if (atk) {
      const sk = unitSkill(c, atk);
      const why = sk ? skillReady(c, s, atk) : "없음";
      return `<div class="insp-p card">${unitDetail(atk)}<div class="hint" style="margin-top:3px"><b>적을 탭해 공격</b> · 초록 약수가 주사위 합 범위 안</div>
        <div class="row">${sk ? `<button data-a="skill" ${why ? "disabled" : ""} style="border-color:var(--blue2)">⚙ 기술${skillApCost(c, s) != null ? ` <small>${skillApCost(c, s)}AP</small>` : ""}</button>` : ""}<button data-a="retreat" ${atk.attacked ? "disabled" : ""}>퇴각</button><button class="ghost" data-a="cancel">취소</button></div></div>`;
    }
    const iu = inspect ? (findEnemy(s, inspect) ?? findUnit(s, inspect)) : undefined;
    if (iu) return `<div class="insp-p ${iu.side === "enemy" ? "enemy" : "card"}">${unitDetail(iu)}<div class="row"><button class="ghost" data-a="cancel">닫기</button></div></div>`;
    const t = threat();
    return `<div class="insp-p"><div class="hint">다음 적 차례 · 적을 탭하면 자세히</div><ul class="threatlist">${t.lines.join("")}</ul>
      <div class="hint" style="margin-top:4px">카드를 골라 <b>출격</b> · 내 유닛을 탭해 <b>공격</b></div></div>`;
  }

  /* ---------- 그리기 ---------- */

  function render() {
    remember();
    const handEl = app.querySelector(".hand");
    const sx = handEl ? handEl.scrollLeft : 0;
    const atk = sel ? (findUnit(s, sel) ?? null) : null;
    const skillU = selSkill ? (findUnit(s, selSkill) ?? null) : null;
    const skillD = skillU && unitSkill(c, skillU) ? skillCastable(unitSkill(c, skillU)!) : null;
    const sc = selCard != null ? s.hand.find((k) => k.uid === selCard) : undefined;
    const scDef = sc ? c.cards[sc.id] : undefined;
    const spellTarget = scDef && scDef.type === "spell" ? scDef.target : skillU && unitSkill(c, skillU)?.target === "enemy" ? "enemy" : null;
    const payIdx =
      scDef && scDef.type === "spell" ? previewPay(scDef) : skillU && skillD && unitSkill(c, skillU)!.target === "self" ? previewPay(skillD, skillU) : skillD && skillD.target === "none" ? previewPay(skillD) : [];
    const t = threat();
    const ap = c.rules.ap;
    const apHTML = ap ? `<span class="ap" data-uid="ap">⚡AP ${"●".repeat(s.ap ?? 0)}${"○".repeat(Math.max(0, ap.max - (s.ap ?? 0)))}</span>` : "";
    const empties = Math.max(0, c.rules.fieldSize - s.field.length);
    const hand = s.hand
      .map((k) => {
        const d = c.cards[k.id];
        const na = d.type === "unit" ? s.field.length >= c.rules.fieldSize : d.pay.kind !== "free" && !canPay(s, d.pay);
        return miniCard(c, k, (na ? "na" : "") + (selCard === k.uid ? " sel" : ""), ` data-a="hand" data-card="${k.uid}"`);
      })
      .join("");
    const banner = o.kind === "elite" ? `<div class="banner elite">精銳 · 정 예</div>` : o.kind === "boss" ? `<div class="banner boss">首 · 보 스</div>` : "";
    app.innerHTML = `
    <div class="hud"><span class="hp" data-uid="cmd"><span class="heart">❤</span><span class="cmdhp">${Math.max(0, s.commander.hp)}</span><small>/${s.commander.maxHp}</small></span>
      <span class="threat${t.cmd ? (t.lethal ? " lethal" : "") : " zero"}">${t.cmd ? `${t.lethal ? "☠ 치명 " : "예상 "}-${t.cmd}` : "직격 없음"}</span>
      <span class="mid"><b>${s.turn}턴</b>${o.title}</span>
      <button class="ghost" data-a="sound">${soundOn() ? "🔊" : "🔇"}</button><button class="ghost" data-a="menu">☰</button></div>
    ${banner}
    <div class="zone en">적 진영</div>
    <div class="field${s.enemies.length === 1 ? " one" : ""}">${s.enemies.map((e) => tileHTML(e, atk, spellTarget)).join("")}</div>
    ${boardHTML(payIdx)}
    <div class="last">${last || "&nbsp;"}</div>
    <div class="zone me">내 진영 ${s.field.length}/${c.rules.fieldSize}${apHTML}</div>
    <div class="field">${s.field.map((u) => tileHTML(u, atk, spellTarget)).join("")}${'<div class="slot">빈 칸</div>'.repeat(empties)}</div>
    ${inspectorHTML(atk)}
    <div class="hand">${hand || '<span class="hint">손패 없음</span>'}</div>
    <div class="foot"><button class="ghost" data-a="pile">더미 ${s.drawPile.length}·${s.discard.length}</button>
      ${c.rules.redraw ? `<button data-a="redraw" ${!redrawReady(c, s) && !busy ? "" : "disabled"}>패 돌리기${ap ? `<small>${ap.redraw}AP</small>` : ""}</button>` : ""}
      <button class="dan grow" data-a="endturn" ${busy || s.phase !== "player" ? "disabled" : ""}>턴 종료</button></div>`;
    firstRender = false;
    const h2 = app.querySelector(".hand");
    if (h2) h2.scrollLeft = sx;
    drawArrows();
    o.onChange?.();
    if (!busy) o.afterRender?.();
  }

  /** 적 의도: 적 타일에서 노리는 대상까지 점선 화살표 */
  function drawArrows() {
    app.querySelector("svg.arrows")?.remove();
    if (s.phase !== "player" || sel || selCard != null || selSkill || armRedraw) return;
    const base = app.getBoundingClientRect();
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    };
    const hits = new Map<string, number>();
    const paths: string[] = [];
    for (const e of s.enemies) {
      const it = enemyIntent(s, e);
      if (it.kind !== "unit") continue; // 지휘관을 노리는 적은 타일 아래 붉은 띠로 충분
      const from = app.querySelector(`.t.e[data-uid="${e.uid}"]`);
      const tid = it.kind === "unit" ? it.target : "cmd";
      const to = app.querySelector(it.kind === "unit" ? `.t.p[data-uid="${tid}"]` : '[data-uid="cmd"]');
      if (!from || !to) continue;
      const k = hits.get(tid) ?? 0;
      hits.set(tid, k + 1);
      const a = rect(from), b = rect(to);
      const off = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 10;
      let x1: number, y1: number, x2: number, y2: number;
      if (it.kind === "unit") {
        x1 = a.x + a.w / 2; y1 = a.y + a.h - 2;
        x2 = b.x + b.w / 2 + off; y2 = b.y + 2;
      } else {
        x1 = a.x + a.w / 2; y1 = a.y + 2;
        x2 = b.x + b.w + 4 + off; y2 = b.y + b.h / 2;
      }
      const bend = (x2 - x1) * 0.25 + (it.kind === "unit" ? 0 : 30);
      const cx = (x1 + x2) / 2 - bend, cy = (y1 + y2) / 2;
      paths.push(`<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" class="${it.kind === "unit" ? "" : "cmd"}" marker-end="url(#ah)"/>`);
    }
    if (!paths.length) return;
    app.insertAdjacentHTML(
      "beforeend",
      `<svg class="arrows" width="${base.width}" height="${app.scrollHeight}"><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${RED}"/></marker></defs>${paths.join("")}</svg>`,
    );
  }

  /* ---------- 연출 ---------- */

  function banner(text: string, side: "en" | "me") {
    const d = document.createElement("div");
    d.className = "turnban " + side;
    d.textContent = text;
    document.body.appendChild(d);
    setTimeout(() => d.remove(), 1150);
  }
  function shake(uid: string) {
    const el = app.querySelector(`[data-uid="${uid}"]`);
    if (!el) return;
    el.classList.remove("shake");
    void (el as HTMLElement).offsetWidth;
    el.classList.add("shake");
  }

  async function play(events: BattleEvent[], slow: boolean) {
    busy = true;
    o.onChange?.(); // 결과를 먼저 저장 (연출 중에 닫아도 다시 굴릴 수 없게)
    remember();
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
    let cmdHp = +(app.querySelector(".cmdhp")?.textContent ?? 0);
    for (const ev of events) {
      const t = eventText(c, ev, name, defOf);
      if (t && ev.type !== "turnStart" && lastEl()) lastEl()!.innerHTML = t;
      switch (ev.type) {
        case "attack":
          sfx("roll");
          await sleep(slow ? 220 : 150);
          sfx(ev.hit ? "hit" : "miss");
          if (ev.hit) {
            popAt(ev.target, `-${ev.damage}`, "hit");
            stampAt(ev.target);
            shake(ev.target);
            const cur = hp.get(ev.target);
            if (cur) setHp(ev.target, ev.revived ? 1 : cur[0] - ev.damage);
          } else popAt(ev.target, "✕", "miss");
          await sleep(slow ? 900 : 380);
          break;
        case "spellHit": {
          sfx("hit");
          popAt(ev.target, `-${ev.damage}`, "hit");
          shake(ev.target);
          const cur = hp.get(ev.target);
          if (cur) setHp(ev.target, cur[0] - ev.damage);
          await sleep(500);
          break;
        }
        case "commanderHit": {
          sfx("roll");
          await sleep(200);
          sfx("hurt");
          hurtFlash(ev.damage);
          cmdHp -= ev.damage;
          const el = app.querySelector(".cmdhp");
          if (el) el.textContent = String(Math.max(0, cmdHp));
          shake("cmd");
          popAt("cmd", `-${ev.damage}`, "hit");
          await sleep(800);
          break;
        }
        case "poisonTick": {
          sfx("miss");
          popAt(ev.target, "🩸-1", "hit");
          const cur = hp.get(ev.target);
          if (cur) setHp(ev.target, cur[0] - 1);
          await sleep(500);
          break;
        }
        case "enemySkill":
          sfx("turn");
          popAt(ev.enemy, "🔥", "miss");
          await sleep(700);
          break;
        case "rage":
          sfx("hurt");
          popAt(ev.enemy, "😡", "hit");
          shake(ev.enemy);
          await sleep(700);
          break;
        case "stunSkip":
          popAt(ev.target, "😵", "miss");
          await sleep(600);
          break;
        case "turnStart":
          sfx("turn");
          if (slow && s.phase === "player") banner("나의 차례", "me");
          break;
        case "destroyed":
          sfx("kill");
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
      sfx(s.phase === "won" ? "win" : "lose");
      await sleep(700);
      document.body.className = "";
      o.onEnd(s);
    }
  }

  /* ---------- 입력 ---------- */

  function showPile() {
    const sec = (t: string, arr: BattleCard[]) => `<div class="zone">${t} ${arr.length}</div><div class="pilegrid">${arr.map((k) => miniCard(c, k)).join("") || '<span class="hint">없음</span>'}</div>`;
    ov.innerHTML = `<div class="box"><h2>더미</h2>${sec("뽑을 덱 (순서 비공개)", sortCards(c, s.drawPile))}${sec("버림", s.discard)}${sec("소멸·파괴", s.exhaust)}
      <h2>전투 기록</h2><div class="log">${log.slice(-30).map((l) => `<div>${l}</div>`).join("")}</div>
      <button class="wide ghost" data-a="closeOv">닫기</button></div>`;
    ov.style.display = "block";
  }

  function deploy(uid: number) {
    const r = playCard(c, s, uid);
    if (!r.ok) return toast(r.reason);
    sfx("deploy");
    clearSel();
    record(r.events);
    render();
    const nu = s.field[s.field.length - 1];
    if (nu) popAt(nu.uid, "출격", "good");
  }

  const act: Record<string, (el: HTMLElement) => void> = {
    hand(el) {
      const uid = +el.dataset.card!;
      const k = s.hand.find((x) => x.uid === uid);
      if (!k) return;
      const d = c.cards[k.id];
      if (selCard === uid) {
        // 두 번 탭: 바로 실행
        if (d.type === "unit") return deploy(uid);
        if (d.target === "none") return castOn(undefined, "none");
        return;
      }
      if (d.type === "spell" && d.target === "ally" && !s.field.length) toast("진영에 유닛이 없습니다");
      clearSel();
      selCard = uid;
      render();
    },
    deploy() {
      if (selCard != null) deploy(selCard);
    },
    castNone() {
      void castOn(undefined, "none");
    },
    unit(el) {
      const uid = el.dataset.uid!;
      const u = findUnit(s, uid);
      if (!u) return;
      if (selCard != null && c.cards[s.hand.find((k) => k.uid === selCard)?.id ?? ""]?.type === "spell") return void castOn(uid, "ally");
      if (selSkill && unitSkill(c, findUnit(s, selSkill)!)?.target === "self") return;
      if (sel === uid) {
        clearSel();
        return render();
      }
      clearSel();
      if (u.dazed || (!canAttack(c, s, u) && (!unitSkill(c, u) || skillReady(c, s, u)))) {
        inspect = uid; // 행동할 수 없는 유닛은 살펴보기만
        return render();
      }
      sel = uid;
      render();
    },
    enemy(el) {
      const uid = el.dataset.uid!;
      if (!findEnemy(s, uid)) return;
      if (selCard != null) {
        const d = c.cards[s.hand.find((k) => k.uid === selCard)?.id ?? ""];
        if (d?.type === "spell") return void castOn(uid, "enemy");
      }
      if (selSkill) return void castSkill(uid);
      if (!sel) {
        clearSel();
        inspect = inspect === uid ? null : uid;
        return render();
      }
      const au = findUnit(s, sel);
      if (au && !canAttack(c, s, au)) return toast(au.attacked ? "이번 턴 이미 공격했습니다" : "공격할 수 없습니다");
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
      clearSel();
      record(r.events);
      render();
    },
    bnum(el) {
      const i = +el.dataset.i!;
      const b = s.board[i];
      if (!b) return;
      const k = selCard != null ? s.hand.find((x) => x.uid === selCard) : undefined;
      const kd = k ? c.cards[k.id] : undefined;
      const su = selSkill ? findUnit(s, selSkill) : undefined;
      const d: Castable | undefined = kd && kd.type === "spell" ? kd : su && unitSkill(c, su) ? skillCastable(unitSkill(c, su)!) : undefined;
      const tg = su && unitSkill(c, su)!.target === "self" ? su : undefined;
      if (!d) {
        const cls = (Object.keys(CLASS_NAME) as NumClass[]).filter((x) => x !== "any" && inClass(x, b.n, b.from)).map((x) => CLASS_NAME[x]);
        return toast(`${b.n}: ${cls.join(", ") || "특별한 계열 없음"}${b.seal ? " · 봉인됨" : ""}${b.pin ? " · 고정" : ""}`);
      }
      if (b.seal) return toast("봉인된 수는 낼 수 없습니다");
      if (prefer.includes(i)) prefer = prefer.filter((x) => x !== i);
      else if (d.pay.kind === "upTo" && prefer.length >= d.pay.count) return toast(`최대 ${d.pay.count}개까지 고를 수 있습니다`);
      else {
        const next = [...prefer, i];
        const pc = d.pay.kind === "targetDivisor" ? s.enemies.flatMap((e) => payCandidates(s, d.pay, e)) : payCandidates(s, d.pay, tg);
        if (!pc.some((x) => next.every((j) => x.includes(j)))) {
          if (pc.some((x) => x.includes(i))) prefer = [i];
          else return toast(`${b.n}은(는) 이 비용에 쓸 수 없습니다 (${costText(d.pay)})`);
        } else prefer = next;
      }
      render();
    },
    skill() {
      const uid = selSkill ?? sel;
      if (!uid) return;
      const u = findUnit(s, uid);
      if (!u) return;
      const sk = unitSkill(c, u)!;
      if (selSkill === uid) {
        if (sk.target !== "enemy") return void castSkill(undefined);
        return toast("적 유닛을 탭하세요");
      }
      const why = skillReady(c, s, u);
      if (why) return toast(why);
      const payable = sk.target === "enemy" ? s.enemies.some((e) => canPay(s, sk.pay, e)) : canPay(s, sk.pay, sk.target === "self" ? u : null);
      if (!payable) return toast(`산판에 낼 수가 없습니다 (연소: ${costText(sk.pay)})`);
      clearSel();
      sel = uid;
      selSkill = uid;
      render();
    },
    redraw() {
      const why = redrawReady(c, s);
      if (why) return toast(why);
      if (!armRedraw) {
        clearSel();
        armRedraw = true;
        return render();
      }
      clearSel();
      const r = redraw(c, s);
      if (!r.ok) return toast(r.reason);
      sfx("skill");
      record(r.events);
      render();
      popAt("ap", "🔄", "good");
    },
    cancel() {
      clearSel();
      render();
    },
    pile: showPile,
    closeOv() {
      ov.style.display = "none";
      ov.innerHTML = "";
    },
    async endturn() {
      clearSel();
      busy = true;
      render(); // 적 차례 전 모습을 그려 둔 채로 결과를 차례로 보여준다
      const r = endTurn(c, s);
      if (!r.ok) {
        busy = false;
        render();
        return toast(r.reason);
      }
      o.onChange?.();
      banner("적의 차례", "en");
      await sleep(900);
      void play(r.events, true);
    },
    sound(el) {
      setSound(!soundOn());
      el.textContent = soundOn() ? "🔊" : "🔇";
      sfx("tap");
    },
    menu() {
      o.onMenu();
    },
  };

  async function castOn(uid: string | undefined, side: "ally" | "enemy" | "none") {
    const k = s.hand.find((x) => x.uid === selCard);
    if (!k) return;
    const d = c.cards[k.id];
    if (d.type !== "spell") return;
    if (d.target !== side) return toast(d.target === "none" ? "사용 버튼을 누르세요" : d.target === "enemy" ? "적 유닛을 탭하세요" : "아군 유닛을 탭하세요");
    const tgt = uid ? (findUnit(s, uid) ?? findEnemy(s, uid) ?? null) : null;
    if (d.pay.kind === "upTo" && !prefer.length) return toast(`지울 수를 먼저 탭하세요 (최대 ${d.pay.count}개)`);
    const pay = choosePayment(c, s, d, tgt, { prefer });
    const r = playCard(c, s, k.uid, uid, { prefer });
    if (!r.ok) return toast(r.reason);
    o.onChange?.();
    clearSel();
    if (typeof pay !== "string" && pay.idx.length && !d.keep) {
      busy = true;
      for (const i of pay.idx) app.querySelector(`.bn[data-i="${i}"]`)?.classList.add("burn");
      sfx("burn");
      await sleep(750);
      busy = false;
    }
    sfx("spell");
    if (r.events.some((e) => e.type === "spellHit" || e.type === "won")) return void play(r.events, false);
    record(r.events);
    render();
    if (uid) popAt(uid, "✦", "good");
  }

  async function castSkill(target: string | undefined) {
    const u = selSkill ? findUnit(s, selSkill) : undefined;
    if (!u) return;
    const sk = unitSkill(c, u)!;
    const tgt = skillTarget(c, s, u, target);
    if (typeof tgt === "string") return toast(tgt);
    const pay = choosePayment(c, s, skillCastable(sk), tgt, { prefer });
    const r = useSkill(c, s, u.uid, target, { prefer });
    if (!r.ok) return toast(r.reason);
    o.onChange?.();
    const keepSel = canAttack(c, s, u) ? u.uid : null;
    clearSel();
    sel = keepSel;
    if (typeof pay !== "string" && pay.idx.length) {
      busy = true;
      for (const i of pay.idx) app.querySelector(`.bn[data-i="${i}"]`)?.classList.add("burn");
      sfx("burn");
      await sleep(750);
      busy = false;
    }
    sfx("skill");
    if (r.events.some((e) => e.type === "spellHit" || e.type === "won")) return void play(r.events, false);
    record(r.events);
    render();
    popAt(target ?? u.uid, "⚙", "good");
  }

  const onClick = (e: Event) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!el || (el as HTMLButtonElement).disabled) return;
    const a = el.dataset.a!;
    if (busy && a !== "closeOv") return;
    if (o.allow && !["closeOv", "sound", "menu", "pile"].includes(a) && !o.allow(a, el)) return toast("안내를 따라 해 보세요");
    void act[a]?.(el);
  };
  window.onresize = () => drawArrows();
  app.onclick = onClick;
  ov.onclick = onClick;

  record(o.initialEvents);
  render();
}
