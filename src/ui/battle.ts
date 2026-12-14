/**
 * 전투 화면. core 상태를 그리고, 입력을 core 행동으로 넘기고, 돌려받은 이벤트로 연출한다.
 */
import {
  attack, canAttack, Castable, chargeBroken, chargeIn, choosePayment, endTurn, enemyIntent, enemySkillPay, rageDue, findEnemy, findUnit, playCard, redraw, redrawReady, retreat, skillApCost, skillCastable, skillReady, skillTarget, unitSkill, useSkill,
} from "../core/battle";
import { boardSize, canPay, CLASS_NAME, costText, inClass, payCandidates } from "../core/board";
import { sumRange } from "../core/dice";
import { divisors } from "../core/numtheory";
import { hitProb, hittingSums } from "../core/judge";
import type { BattleCard, BattleEvent, BattleState, Combatant, Enemy, GameContent, NumClass, Unit } from "../core/types";
import { cardHTML as cardView, sortCards } from "./cardview";
import { hurtFlash, popAt, sleep, stampAt, toast } from "./fx";
import { setSound, sfx, soundOn } from "./sfx";
import { bitsHTML, emblemSVG, INK, RED, rodSVG } from "./svg";
import { effectChips, eventText, pct, richText } from "./text";

export interface BattleScreenOpts {
  content: GameContent;
  state: BattleState;
  title: string;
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
  let selCard: number | null = null; // 대상 고르는 중인 주문
  let selSkill: string | null = null; // 기술 쓰는 중인 유닛
  let prefer: number[] = []; // 지불에 꼭 쓸 산판 인덱스
  const hasSkills = Object.values(c.cards).some((d) => d.type === "unit" && d.skill);
  let busy = false;
  let armRedraw = false; // 패 돌리기 확인 대기 (한 번 더 누르면 실행)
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
      (st.armor ? `🛡️${st.armor}` : "") + (st.key ? `🔑${st.key}` : "") + (!isE && (u as Unit).bonus ? `+${(u as Unit).bonus}⚔` : "") + (st.taunt ? "🏹" : "") + (st.revive ? "💎" : "") + (st.transforms.length ? "✨" : "") +
      (st.poison > 0 ? `🩸${st.poison}` : "") + (st.stunned || (!isE && (u as Unit).dazed) ? "😵" : "") +
      (!isE && (u as Unit).extra ? `⟳${(u as Unit).extra}` : "");
    let below = "";
    if (isE) {
      const e = u as Enemy;
      const it = enemyIntent(s, e);
      const note = c.enemies[e.enemyId]?.note;
      if (note) below += `<div class="gm">${richText(note)}</div>`;
      if (it.kind === "stunned") below += `<div class="intent">😵 다음 턴 행동 불가</div>`;
      else if (it.kind === "commander" && it.charge) below += `<div class="intent charge">⚡ <b>돌격! 지휘관 -${e.dmg}</b> · 이번 턴 생명을 깎으면 저지</div>`;
      else if (it.kind === "commander") below += `<div class="intent">→ <b>지휘관 직격 -${e.dmg}</b></div>`;
      else below += `<div class="intent">→ ${name(it.target)} <b>${pct(it.prob)}</b> · 피해${e.dmg}</div>`;
      const ci = chargeIn(s, e);
      if (ci === 0 && chargeBroken(e) && !e.status.stunned) below += `<div class="intent">✋ 돌격 저지됨</div>`;
      else if (ci !== null && ci > 0) below += `<div class="intent dim">⚡ 돌격까지 ${ci}턴 (${e.charge}턴마다)</div>`;
      const ed = c.enemies[e.enemyId];
      if (ed?.skill) {
        const pay = enemySkillPay(c, s, e);
        if (pay) below += `<div class="intent skill">🔥 <b>기술 준비</b>: ${ed.skill.text} · 막으려면 먼저 쓰기: ${pay.map((i) => s.board[i].n).join("·")}</div>`;
        else below += `<div class="intent dim">🔥 ${ed.skill.text}${(e.skillCd ?? 0) > 1 ? " (다음 턴 쉼)" : ""}</div>`;
      }
      if (ed?.rage) {
        if (e.raged) below += `<div class="intent rage">😡 분노: ${ed.rage.text}</div>`;
        else if (rageDue(c, e)) below += `<div class="intent rage">😡 <b>다음 적 턴 분노</b>: ${ed.rage.text}</div>`;
        else below += `<div class="intent dim">😡 생명 ${Math.floor(e.maxHp * ed.rage.at)} 이하면 분노: ${ed.rage.text}</div>`;
      }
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
      <div class="chips">${u.dice.map((d) => `<span class="chip die">${d}</span>`).join("")}${effectChips(c, u.effects)}${!isE && unitSkill(c, u as Unit) ? `<span class="chip t-skill${(u as Unit).skillUsed ? " used" : ""}">⚙${costText(unitSkill(c, u as Unit)!.pay)}→${unitSkill(c, u as Unit)!.text}</span>` : ""}</div>
      <div class="ico">${icons}</div>${below}</div>`;
  }

  const hpBar = (u: Combatant) =>
    `<div class="hpb"><i style="width:${Math.max(0, (u.hp / u.maxHp) * 100)}%"></i><span>${Math.max(0, u.hp)}/${u.maxHp}</span></div>`;

  function cardHTML(k: BattleCard): string {
    const d = c.cards[k.id];
    const na = d.type === "unit" ? s.field.length >= c.rules.fieldSize : d.pay.kind !== "free" && !canPay(s, d.pay);
    const cls = (na ? " na" : "") + (selCard === k.uid ? " sel" : "");
    return cardView(c, k, { cls, attrs: ` data-a="hand" data-card="${k.uid}"` });
  }

  /** 지불 미리보기: prefer를 포함하는 첫 후보 */
  function previewPay(d: Castable, target?: Combatant | null): number[] {
    if (d.pay.kind === "upTo") return prefer;
    const cands = payCandidates(s, d.pay, target);
    if (d.pay.kind === "class" && d.pay.count === 1) cands.sort((a, b) => s.board[b[0]].n - s.board[a[0]].n);
    return cands.find((x) => prefer.every((i) => x.includes(i))) ?? [];
  }

  function boardHTML(payIdx: number[]): string {
    const size = boardSize(c, s);
    const cells = s.board.map((b, i) => {
      const cls = "bn" + (b.from === "enemy" ? " en" : "") + (b.pin ? " pin" : "") + (b.seal ? " seal" : "") + (payIdx.includes(i) ? " pay" : "") + (prefer.includes(i) ? " pref" : "");
      return `<div class="${cls}" data-a="bnum" data-i="${i}">${b.n}${b.pin ? "<i>📌</i>" : ""}${b.seal ? "<i>🔒</i>" : ""}</div>`;
    });
    for (let i = s.board.length; i < size; i++) cells.push('<div class="bn empty"></div>');
    return `<div class="zl">산판 (${s.board.length}/${size}) <small>왼쪽이 오래된 수 · 빨강은 적의 수</small></div><div class="board" style="grid-template-columns:repeat(${Math.max(size, s.board.length)},1fr)">${cells.join("")}</div>`;
  }

  function render() {
    remember();
    const handEl = app.querySelector(".hand");
    const sx = handEl ? handEl.scrollLeft : 0;
    const atk = sel ? findUnit(s, sel) ?? null : null;
    const skillU = selSkill ? findUnit(s, selSkill) ?? null : null;
    const skillD = skillU && unitSkill(c, skillU) ? skillCastable(unitSkill(c, skillU)!) : null;
    const sc = selCard != null ? s.hand.find((k) => k.uid === selCard) : undefined;
    const scDef = sc ? c.cards[sc.id] : undefined;
    const skU0 = selSkill ? findUnit(s, selSkill) : undefined;
    const spellTarget = scDef && scDef.type === "spell" ? scDef.target : skU0 && unitSkill(c, skU0)?.target === "enemy" ? "enemy" : null;
    let hint: string;
    if (s.phase !== "player") hint = "전투 종료";
    else if (busy) hint = "…";
    else if (scDef && scDef.type === "spell")
      hint = `${scDef.name} (${costText(scDef.pay)}): ${spellTarget === "none" ? "카드를 한 번 더 탭하면 사용" : (spellTarget === "ally" ? "아군" : "적") + " 유닛을 탭"} · 산판 수를 탭해 연소할 수 바꾸기`;
    else if (skillU && skillD) {
      const sk = unitSkill(c, skillU)!;
      hint = `${skillU.name} 기술 (${sk.keep ? "고르기" : "연소"}: ${costText(sk.pay)}) → ${sk.text}: ${sk.target === "enemy" ? "적 유닛을 탭" : "기술 버튼을 한 번 더 누르면 사용"} · 산판 수를 탭해 연소할 수 바꾸기`;
    } else if (atk) hint = `${atk.name} 공격 태세 — 적을 탭 · 초록 약수가 사정거리 안${unitSkill(c, atk) ? " · 기술 버튼으로 기술" : ""}`;
    else hint = "유닛을 내고, 내 유닛을 탭해 공격 → 주사윗값이 산판에 추가됨";
    const payIdx = scDef && scDef.type === "spell" ? previewPay(scDef) : skillU && skillD && unitSkill(c, skillU)!.target === "self" ? previewPay(skillD, skillU) : skillD && skillD.target === "none" ? previewPay(skillD) : [];
    const skBtn = atk && unitSkill(c, atk) ? skillReady(c, s, atk) : "없음";
    const ap = c.rules.ap;
    const apCost = ap ? skillApCost(c, s) : null;
    const apHTML = ap ? ` <span class="ap" data-uid="ap">⚡AP ${"●".repeat(s.ap ?? 0)}${"○".repeat(Math.max(0, ap.max - (s.ap ?? 0)))}</span>` : "";
    const rdOn = !!c.rules.redraw;
    if (armRedraw && !busy) hint = `🔄 패 돌리기 (${ap ? ap.redraw + "AP" : "이번 턴 기술 대신"}): 손패 ${s.hand.length}장을 덱에 섞고 ${c.rules.redraw}장 뽑기 — 한 번 더 누르면 실행`;
    const empties = Math.max(0, c.rules.fieldSize - s.field.length);
    app.innerHTML = `
    <div class="bar"><span data-uid="cmd">지휘관 ❤ ${Math.max(0, s.commander.hp)}/${s.commander.maxHp}</span><span>${o.title} · ${s.turn}턴</span><span><button class="ghost snd" data-a="sound">${soundOn() ? "🔊" : "🔇"}</button> <button class="ghost" data-a="menu">메뉴</button></span></div>
    <div class="zl">적 진영</div>
    <div class="field${s.enemies.length === 1 ? " one" : ""}">${s.enemies.map((e) => unitHTML(e, atk, spellTarget)).join("")}</div>
    <div class="mid">${boardHTML(payIdx)}<div class="hint">${hint}</div><div class="last">${last || "&nbsp;"}</div></div>
    <div class="zl">내 진영 (${s.field.length}/${c.rules.fieldSize})${apHTML}</div>
    <div class="field">${s.field.map((u) => unitHTML(u, atk, spellTarget)).join("")}${'<div class="slot0">빈 칸</div>'.repeat(empties)}</div>
    <div class="hand">${s.hand.map((k) => cardHTML(k)).join("") || '<span class="hint">손패 없음</span>'}</div>
    <div class="btns${hasSkills ? (rdOn ? " six" : " five") : ""}">
      ${hasSkills ? `<button data-a="skill" class="skill" ${atk && !skBtn && !busy ? "" : "disabled"}>${selSkill && selSkill === sel ? "기술 사용" : "기술"}${apCost != null ? `<small>${apCost}AP</small>` : ""}</button>` : ""}
      ${rdOn ? `<button data-a="redraw" class="redraw${armRedraw ? " armed" : ""}" ${!redrawReady(c, s) && !busy ? "" : "disabled"}>${armRedraw ? "돌리기!" : "패 돌리기"}${ap ? `<small>${ap.redraw}AP</small>` : ""}</button>` : ""}
      <button data-a="retreat" ${atk && !atk.attacked && !busy ? "" : "disabled"}>퇴각</button>
      <button data-a="cancel" class="ghost" ${atk || sc || selSkill || armRedraw ? "" : "disabled"}>취소</button>
      <button data-a="pile" class="ghost">덱${s.drawPile.length}·버림${s.discard.length}</button>
      <button data-a="endturn" class="end" ${busy || s.phase !== "player" ? "disabled" : ""}>턴 종료</button>
    </div>
    ${log.length ? `<div class="log">${log.slice(-5).map((l) => `<div>${l}</div>`).join("")}</div>` : ""}`;
    const h2 = app.querySelector(".hand");
    if (h2) h2.scrollLeft = sx;
    drawArrows();
    o.onChange?.();
    o.afterRender?.();
  }

  /** 적 의도: 적 카드에서 노리는 대상까지 점선 화살표 */
  function drawArrows() {
    app.querySelector("svg.arrows")?.remove();
    if (s.phase !== "player") return;
    const base = app.getBoundingClientRect();
    const rect = (el: Element) => {
      const r = el.getBoundingClientRect();
      return { x: r.left - base.left, y: r.top - base.top, w: r.width, h: r.height };
    };
    const hits = new Map<string, number>();
    const paths: string[] = [];
    for (const e of s.enemies) {
      const it = enemyIntent(s, e);
      if (it.kind === "stunned") continue;
      const from = app.querySelector(`.u.e[data-uid="${e.uid}"]`);
      const tid = it.kind === "unit" ? it.target : "cmd";
      const to = app.querySelector(it.kind === "unit" ? `.u.p[data-uid="${tid}"]` : '[data-uid="cmd"]');
      if (!from || !to) continue;
      const k = hits.get(tid) ?? 0;
      hits.set(tid, k + 1);
      const a = rect(from), b = rect(to);
      const off = (k % 2 ? -1 : 1) * Math.ceil(k / 2) * 12;
      let x1: number, y1: number, x2: number, y2: number;
      if (it.kind === "unit") {
        x1 = a.x + a.w / 2; y1 = a.y + a.h - 4;
        x2 = b.x + b.w / 2 + off; y2 = b.y + 2;
      } else {
        x1 = a.x + a.w / 2; y1 = a.y + 4;
        x2 = b.x + b.w / 2 + off; y2 = b.y + b.h - 2;
      }
      const bend = (x2 - x1) * 0.25 + (it.kind === "unit" ? 0 : 40);
      const cx = (x1 + x2) / 2 - bend, cy = (y1 + y2) / 2;
      paths.push(`<path d="M${x1.toFixed(1)},${y1.toFixed(1)} Q${cx.toFixed(1)},${cy.toFixed(1)} ${x2.toFixed(1)},${y2.toFixed(1)}" class="${it.kind === "unit" ? "" : "cmd"}" marker-end="url(#ah)"/>`);
    }
    if (!paths.length) return;
    app.insertAdjacentHTML(
      "beforeend",
      `<svg class="arrows" width="${base.width}" height="${app.scrollHeight}"><defs><marker id="ah" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${RED}"/></marker></defs>${paths.join("")}</svg>`,
    );
  }

  /* ---------- 연출 ---------- */

  /** 이미 그려진 (행동 전) 화면 위에 이벤트를 차례로 보여준 뒤 최종 상태를 다시 그린다 */
  async function play(events: BattleEvent[], slow: boolean) {
    busy = true;
    o.onChange?.(); // 결과를 먼저 저장 (연출 중에 닫아도 다시 굴릴 수 없게)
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
          sfx("roll");
          await sleep(slow ? 220 : 150);
          sfx(ev.hit ? "hit" : "miss");
          if (ev.hit) {
            popAt(ev.target, `-${ev.damage}`, "hit");
            stampAt(ev.target);
            const cur = hp.get(ev.target);
            if (cur) setHp(ev.target, ev.revived ? 1 : cur[0] - ev.damage);
          } else popAt(ev.target, "✕", "miss");
          await sleep(slow ? 900 : 380);
          break;
        case "spellHit": {
          sfx("hit");
          popAt(ev.target, `-${ev.damage}`, "hit");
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
          const el = app.querySelector('[data-uid="cmd"]');
          if (el) el.textContent = `지휘관 ❤ ${Math.max(0, cmdHp)}/${s.commander.maxHp}`;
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
          await sleep(700);
          break;
        case "stunSkip":
          popAt(ev.target, "😵", "miss");
          await sleep(600);
          break;
        case "turnStart":
          sfx("turn");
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
      o.onEnd(s);
    }
  }

  /* ---------- 입력 ---------- */

  function showPile() {
    const sec = (t: string, arr: BattleCard[]) =>
      `<div class="zl">${t} (${arr.length})</div><div class="grid">${arr.map((k) => cardHTML(k)).join("") || '<span class="hint">없음</span>'}</div>`;
    const sorted = sortCards(c, s.drawPile);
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
        if (d.type === "spell" && d.target === "none") return castOn(undefined, "none");
        selCard = null;
        prefer = [];
        return render();
      }
      if (d.type === "spell" && d.pay.kind !== "free" && !canPay(s, d.pay)) return toast(`산판에 낼 수가 없습니다 (${costText(d.pay)})`);
      selSkill = null;
      if (d.type === "unit") {
        const r = playCard(c, s, uid);
        if (!r.ok) return toast(r.reason);
        sfx("deploy");
        sel = null;
        selCard = null;
        record(r.events);
        return render();
      }
      if (d.target === "ally" && !s.field.length) return toast("진영에 유닛이 없습니다");
      selCard = uid;
      prefer = [];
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
        selSkill = null;
        prefer = [];
        return render();
      }
      selSkill = null;
      prefer = [];
      if (u.dazed) return toast("마비 상태 — 이번 턴 공격 불가");
      if (!canAttack(c, s, u) && (!unitSkill(c, u) || skillReady(c, s, u))) return toast(u.attacked ? "이번 턴 이미 공격했습니다" : "공격할 수 없습니다");
      sel = uid;
      render();
    },
    enemy(el) {
      const uid = el.dataset.uid!;
      if (!findEnemy(s, uid)) return;
      if (selCard != null) return castOn(uid, "enemy");
      if (selSkill) return castSkill(uid);
      if (!sel) return toast("먼저 내 유닛을 탭해 공격을 준비하세요");
      const attacker = sel;
      const au = findUnit(s, attacker);
      if (au && !canAttack(c, s, au)) return toast(au.attacked ? "이번 턴 이미 공격했습니다" : "공격할 수 없습니다");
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
          // 한 개짜리 비용이면 바꿔 끼우기
          if (pc.some((x) => x.includes(i))) prefer = [i];
          else return toast(`${b.n}은(는) 이 비용에 쓸 수 없습니다 (${costText(d.pay)})`);
        } else prefer = next;
      }
      render();
    },
    skill() {
      if (!sel) return;
      const u = findUnit(s, sel);
      if (!u) return;
      const why = skillReady(c, s, u);
      if (why) return toast(why);
      const sk = unitSkill(c, u)!;
      if (selSkill === sel && sk.target !== "enemy") return castSkill(undefined);
      if (selSkill === sel) return toast("적 유닛을 탭하세요");
      const payable = sk.target === "enemy" ? s.enemies.some((e) => canPay(s, sk.pay, e)) : canPay(s, sk.pay, sk.target === "self" ? u : null);
      if (!payable) return toast(`산판에 낼 수가 없습니다 (연소: ${costText(sk.pay)})`);
      selSkill = sel;
      selCard = null;
      prefer = [];
      render();
    },
    redraw() {
      if (!armRedraw) {
        const why = redrawReady(c, s);
        if (why) return toast(why);
        armRedraw = true;
        return render();
      }
      void doRedraw();
    },
    cancel() {
      armRedraw = false;
      selSkill = null;
      sel = null;
      selCard = null;
      prefer = [];
      render();
    },
    pile: showPile,
    closeOv() {
      ov.style.display = "none";
      ov.innerHTML = "";
    },
    endturn() {
      selSkill = null;
      sel = null;
      selCard = null;
      prefer = [];
      // 손패를 비운 화면에서 적 턴을 보여준다
      const r = endTurn(c, s);
      if (!r.ok) return toast(r.reason);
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
    if (d.target !== side) return toast(d.target === "none" ? "카드를 한 번 더 탭하면 사용" : d.target === "enemy" ? "적 유닛을 탭하세요" : "아군 유닛을 탭하세요");
    const tgt = uid ? (findUnit(s, uid) ?? findEnemy(s, uid) ?? null) : null;
    if (d.pay.kind === "upTo" && !prefer.length) return toast(`지울 수를 먼저 탭하세요 (최대 ${d.pay.count}개)`);
    const pay = choosePayment(c, s, d, tgt, { prefer });
    const r = playCard(c, s, k.uid, uid, { prefer });
    if (!r.ok) return toast(r.reason);
    selCard = null;
    prefer = [];
    // 연소: 낸 수가 주황으로 타오른 뒤 까맣게 사라짐
    if (typeof pay !== "string" && pay.idx.length && !d.keep) {
      busy = true;
      app.querySelector(".hint")!.textContent = `✦ ${d.name}`;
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

  async function doRedraw() {
    armRedraw = false;
    selSkill = null;
    sel = null;
    selCard = null;
    prefer = [];
    const r = redraw(c, s);
    if (!r.ok) return toast(r.reason);
    sfx("skill");
    record(r.events);
    render();
    popAt("ap", "🔄", "good");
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
    selSkill = null;
    prefer = [];
    if (!canAttack(c, s, u)) sel = null;
    if (typeof pay !== "string" && pay.idx.length) {
      busy = true;
      app.querySelector(".hint")!.textContent = `⚙ ${u.name} 기술`;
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
    if (a !== "redraw" && armRedraw) armRedraw = false;
    act[a]?.(el);
  };
  window.onresize = () => drawArrows();
  app.onclick = onClick;
  ov.onclick = onClick;

  record(o.initialEvents);
  render();
}
