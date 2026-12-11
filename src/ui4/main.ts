/**
 * v4 체험판 화면 (나누기 공격 + 식 주사위). 간이 원정: 3층 18전투, 전투 뒤 보상 3장 중 1장.
 * 저장 없음. 규칙은 src/core/v4, 로스터는 src/data/v4.
 */
import "./style.css";
import { enqueue, flush, remaining, snapshot } from "./fx";
import { sfx, unlockAudio } from "../ui/sfx";
import {
  attack, bossFam, costRange, createBattle, endTurn, enemyTarget, faces, needs, payOptions, playSpell, redraw, retreat, skillApCost, useFree, skillReady, summon, useSkill,
} from "../core/v4/battle";
import { planAttacks } from "../core/v4/plan";
import { FLOOR_PLAN, pickEncounter, rewardOptions, unitCostSum } from "../core/v4/run";
import { createRng, nextInt, type Rng } from "../core/rng";
import { primeFactors } from "../core/numtheory";
import { inFam, BUILD_FAMS, type BuildFam } from "../core/v4/nums";
import type { Castable, Choice, Cost, V4Event, V4State } from "../core/v4/types";
import { BASE } from "../data/v4";

const c = BASE;
const app = document.getElementById("app")!;
const HP = 3;

// ── 원정 상태 ──
interface Run { rng: Rng; deck: string[]; floor: number; step: number; hp: number; command: number; won: number }
let run: Run;
let s: V4State;
let log: string[] = [];
let selRoll: [string, number] | null = null;
type Cast = { k: Castable; name: string; spellUid?: number; unitUid?: string; free?: boolean; ch: Choice; pay: number[]; payDone: boolean };
let cast: Cast | null = null;
let rewards: string[] = [];
let encName = "";

function newRun() {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  run = { rng: createRng(seed), deck: [...c.starter], floor: 1, step: 0, hp: HP, command: c.rules.commandStart, won: 0 };
  startBattle();
}

function startBattle() {
  const kind = FLOOR_PLAN[run.step];
  const enc = pickEncounter(c, run.rng, run.floor, kind);
  encName = `${run.floor}층 ${run.step + 1}/${FLOOR_PLAN.length}${kind === "elite" ? " · 정예" : kind === "boss" ? (run.floor === 3 ? " · 보스" : " · 층 끝") : ""}`;
  const r = createBattle(c, { deck: run.deck, enemies: enc.enemies, seed: nextInt(run.rng, 1e9), commanderHp: run.hp });
  s = r.s;
  log = [];
  addLog(r.ev);
  selRoll = null;
  cast = null;
  render();
}

function afterBattle() {
  run.hp = s.commander.hp;
  if (s.phase === "lost") return renderEnd(false);
  run.won++;
  const kind = FLOOR_PLAN[run.step];
  if (kind === "elite") run.command += 1;
  if (kind === "boss") run.command += 3;
  if (run.floor === 3 && kind === "boss") return renderEnd(true);
  rewards = rewardOptions(c, run.rng);
  renderReward();
}

function nextStep() {
  run.step++;
  if (run.step >= FLOOR_PLAN.length) {
    run.step = 0;
    run.floor++;
    run.hp = Math.min(HP, run.hp + Math.ceil((HP - run.hp) / 2));
  }
  startBattle();
}

// ── 표기 ──
const SUP: Record<string, string> = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
function fac(n: number): string {
  if (n < 4) return "";
  const f = primeFactors(n);
  if (f.length === 1) return "소수";
  const m = new Map<number, number>();
  for (const p of f) m.set(p, (m.get(p) ?? 0) + 1);
  return [...m].map(([p, e]) => p + (e > 1 ? String(e).split("").map((d) => SUP[d]).join("") : "")).join("·");
}
const FAM: Record<string, string> = {
  any: "아무 수", odd: "홀수", even: "짝수", prime: "소수", composite: "합성수", nonprime: "소수 아닌 수", square: "제곱수", tri: "삼각수",
  fib: "피보나치 수", pow2: "2ⁿ", lucas: "루카스 수", cube: "세제곱수", one: "1", enemy: "적이 굴린 수",
};
const BF: Record<BuildFam, string> = { square: "제곱수", tri: "삼각수", fib: "피보나치", pow2: "2ⁿ", prime: "소수" };
function costText(k: Cost | null): string {
  if (!k) return "비용 없음";
  if (k.rule === "allNonPrime") return "소수 아닌 수 전부";
  if (k.rule === "run3") return "연속한 수 3개";
  if (k.rule === "twin") return "쌍둥이 소수 2개";
  const [lo, hi] = costRange(k);
  const cnt = lo === hi ? `${lo}개` : lo <= 1 ? `최대 ${hi}개` : `${lo}~${hi}개`;
  if (k.fam === "one") return `1을 ${cnt}`;
  const rng = k.min !== undefined || k.max !== undefined ? `(${k.min ?? 1}~${k.max ?? ""})` : "";
  return `${FAM[k.fam]}${rng} ${cnt}${k.rule === "zeck" ? " (이웃하지 않게)" : ""}`;
}
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const uname = (uid: string) => {
  const u = s.field.find((x) => x.uid === uid);
  if (u) return c.units[u.id].name;
  const e = s.enemies.find((x) => x.uid === uid);
  if (e) return c.enemies[e.id].name;
  if (uid === "free") return c.rules.freeCast?.name ?? "기본 행동";
  return uid.startsWith("e") ? "적" : uid.startsWith("skill:") ? c.units[uid.slice(6)]?.name ?? "기술" : c.spells[uid]?.name ?? "아군";
};
function addLog(ev: V4Event[]) {
  enqueue(ev);
  for (const e of ev) {
    let t = "";
    switch (e.t) {
      case "roll": t = `🎲 ${uname(e.uid)} ${e.v}`; break;
      case "hit": t = `${uname(e.src)} ${e.v}로 ${uname(e.target)} 나눔 → ${e.def}`; break;
      case "miss": if (!e.src.startsWith("u")) t = `${uname(e.src)} ${e.v} 빗나감`; break;
      case "kill": t = `✖ 쓰러짐`; break;
      case "commander": t = `지휘관 −${e.dmg}`; break;
      case "blocked": t = `방패가 ${e.v}를 막음`; break;
      case "heal": t = `방어 수 → ${e.def}`; break;
      case "info": t = e.text; break;
      case "burn": if (e.by?.startsWith("e")) t = `${uname(e.by)}가 ${e.n}을 태움`; break;
    }
    if (t) log.push(t);
  }
  log = log.slice(-30);
}

let toastT = 0;
function toast(t: string) {
  sfx("deny");
  const el = document.getElementById("toast")!;
  el.textContent = t;
  el.classList.add("on");
  clearTimeout(toastT);
  toastT = window.setTimeout(() => el.classList.remove("on"), 1600);
}

// ── 주문·기술 진행 ──
type Step = "pay" | "x" | "fam" | "roll" | "sign" | "pick" | "enemy" | "ally";
function curStep(): Step | null {
  if (!cast) return null;
  const n = needs(cast.k);
  const ch = cast.ch;
  if (cast.k.cost && !cast.payDone) return "pay";
  if (n.x && ch.x === undefined) return "x";
  if (n.fam && !ch.fam) return "fam";
  if (n.roll && !ch.roll) return "roll";
  if (n.sign && !ch.sign) return "sign";
  if (n.pick && !ch.pick) return "pick";
  if (n.enemy && !ch.target) return "enemy";
  if (n.ally && !ch.target) return "ally";
  return null;
}
function payValid(): boolean {
  if (!cast) return false;
  const opts = payOptions(s, cast.k.cost, 3000);
  return opts.some((o) => o.length === cast!.pay.length && o.every((i) => cast!.pay.includes(i)));
}
function payPossible(i: number): boolean {
  if (!cast) return false;
  const want = [...cast.pay, i];
  return payOptions(s, cast.k.cost, 3000).some((o) => want.every((j) => o.includes(j)));
}
function startCast(k: Castable, name: string, from: { spellUid?: number; unitUid?: string; free?: boolean }) {
  if (k.cost && !payOptions(s, k.cost, 1).length) return toast("산판에 낼 수가 없어요: " + costText(k.cost));
  selRoll = null;
  cast = { k, name, ...from, ch: {}, pay: [], payDone: !k.cost };
  if (k.cost?.rule === "allNonPrime") cast.pay = payOptions(s, k.cost)[0];
  advance();
}
function advance() {
  if (!cast) return render();
  const st = curStep();
  if (st === "pay" && cast.k.cost) {
    const [lo, hi] = costRange(cast.k.cost);
    if (lo === hi && cast.pay.length === lo && payValid()) cast.payDone = true;
  }
  if (curStep() === null) return finishCast();
  render();
}
function finishCast() {
  if (!cast) return;
  const ch: Choice = { ...cast.ch, pay: cast.pay };
  const cast0 = cast;
  const r = cast.free ? useFree(c, s, ch) : cast.spellUid !== undefined ? playSpell(c, s, cast.spellUid, ch) : useSkill(c, s, cast.unitUid!, ch);
  cast = null;
  if (typeof r === "string") toast(r);
  else { sfx(ch.target && s.field.some((u) => u.uid === ch.target) ? "skill" : cast0.unitUid ? "skill" : "spell"); addLog(r); }
  check();
}
function check() {
  if (s.phase !== "player") {
    render();
    const won = s.phase === "won";
    setTimeout(() => sfx(won ? "win" : "lose"), remaining());
    setTimeout(afterBattle, remaining() + 900);
    return;
  }
  render();
}

// ── 그리기 ──
function render() {
  const st = curStep();
  const apDots = Array.from({ length: c.rules.ap.max }, (_, i) => `<i class="${i < s.ap ? "on" : ""}"></i>`).join("");
  const rollV = selRoll ? s.field.find((u) => u.uid === selRoll![0])?.pending[selRoll[1]]?.v : undefined;
  let h = `<div class="bar"><span>${encName}</span><span>턴 ${s.turn}</span><span>지휘관 ♥${s.commander.hp}</span><span class="ap">AP${apDots}</span><button class="ghost" data-act="giveup" style="min-height:30px;font-size:11px;padding:2px 6px">포기</button></div>`;
  // 적
  h += `<div class="zl">적 진영</div><div class="row">`;
  for (const e of s.enemies) {
    const d = c.enemies[e.id];
    const t = enemyTarget(c, s, e);
    let cls = "";
    if (rollV !== undefined) cls = rollV > 1 && e.def % rollV === 0 ? "hit" : "dim";
    if (st === "enemy") cls = "can";
    const bf = bossFam(c, s, e);
    h += `<div class="box en ${cls}" data-e="${e.uid}"><div class="nm">${d.name}${d.tier === "elite" ? " (정예)" : d.tier === "boss" ? " (보스)" : ""}</div>
      <div class="def">${e.def}</div><div class="fac">${fac(e.def)}</div>
      <div class="sm">🎲 ${faces(d.dice).join(",")}</div>${d.text ? `<div class="sm">${esc(d.text)}</div>` : ""}
      ${bf ? `<div class="sm">이번 턴 끝: ${BF[bf]} 2개 태움</div>` : ""}
      <div class="aim">→ ${t ? c.units[t.id].name : s.field.length ? "맞힐 유닛 없음" : "지휘관"}</div></div>`;
  }
  h += `</div>`;
  // 산판
  h += `<div class="zl">산판 (${s.board.length}/${c.rules.boardSize}) · 빨강 = 적이 굴린 수</div><div class="board">`;
  for (let i = 0; i < c.rules.boardSize; i++) {
    const b = s.board[i];
    if (!b) { h += `<span></span>`; continue; }
    let cls = b.from;
    if (cast && cast.pay.includes(i)) cls += " pay";
    if (cast && cast.ch.x === b.id) cls += " x";
    if (st === "pay" && !cast!.pay.includes(i) && !payPossible(i)) cls += " no";
    if (st === "x" && cast!.pay.includes(i)) cls += " no";
    h += `<button class="${cls}" data-b="${i}">${b.n}</button>`;
  }
  h += `</div>`;
  // 아군
  h += `<div class="zl">내 진영</div><div class="row">`;
  for (const u of s.field) {
    const d = c.units[u.id];
    const ap = skillApCost(c, s);
    const ready = !skillReady(c, s, u);
    const tgt = st === "ally" ? "can" : "";
    h += `<div class="box ${tgt}" data-u="${u.uid}"><div class="nm">${d.name}</div><div class="def">${u.def}</div><div class="fac">${fac(u.def)}</div>
      <div class="sm">🎲 ${faces(d.dice).join(",")}</div><div class="rolls">`;
    u.pending.forEach((p, i) => {
      const sel = (selRoll && selRoll[0] === u.uid && selRoll[1] === i) || (cast?.ch.roll?.[0] === u.uid && cast.ch.roll[1] === i);
      h += `<button class="${sel ? "sel" : ""}" data-r="${u.uid}:${i}">${p.v}</button>`;
    });
    if (!u.pending.length) h += `<span class="sm">공격 끝</span>`;
    h += `</div><div class="ubtn"><button data-sk="${u.uid}" ${ready && !cast ? "" : "disabled"}>기술${ap !== null ? ` ${ap}AP` : ""}</button>
      <button class="ghost" data-ret="${u.uid}" ${u.attacked || cast ? "disabled" : ""}>퇴각</button></div>
      <div class="sm">${esc(d.skillText)}${d.passiveText ? `<br>· ${esc(d.passiveText)}` : ""}</div></div>`;
  }
  for (let i = s.field.length; i < c.rules.fieldSize; i++) h += `<div class="slot0">빈 칸 (패의 유닛을 눌러 출격)</div>`;
  h += `</div>`;
  // 패
  h += `<div class="zl">패 ${s.hand.length}장 · 덱 ${s.draw.length} · 버림 ${s.discard.length}</div><div class="hand">`;
  for (const card of s.hand) {
    const u = c.units[card.id];
    if (u) {
      const off = s.field.length >= c.rules.fieldSize || !!cast || !!s.deployed?.includes(card.uid);
      h += `<button class="card unit ${off ? "off" : ""}" data-h="${card.uid}"><b>${u.name}</b> <span class="sm">유닛 · ${u.fam}</span>
        <div class="t">🎲 ${faces(u.dice).join(",")} · 방어 ${card.def ?? u.def}</div><div class="t">${esc(u.skillText)}</div></button>`;
    } else {
      const sp = c.spells[card.id];
      const off = !!cast || (!!sp.cost && !payOptions(s, sp.cost, 1).length) || (sp.oncePerTurn && s.once.includes(sp.id));
      h += `<button class="card ${off ? "off" : ""}" data-h="${card.uid}"><b>${sp.name}</b> <span class="sm">${sp.role}</span>
        <div class="c">${costText(sp.cost)}</div><div class="t">${esc(sp.text)}</div></button>`;
    }
  }
  h += `</div>`;
  const fk = c.rules.freeCast;
  h += `<div class="acts${fk ? " four" : ""}"><button data-act="auto" ${cast ? "disabled" : ""}>자동 공격</button>
    ${fk ? `<button data-act="free" ${cast || s.once.includes("free") ? "disabled" : ""}>${fk.name}</button>` : ""}
    <button data-act="redraw" ${cast || s.ap < c.rules.ap.redraw ? "disabled" : ""}>패 돌리기 ${c.rules.ap.redraw}AP</button>
    <button class="red" data-act="end" ${cast ? "disabled" : ""}>턴 종료</button></div>`;
  h += `<div class="log">${log.slice(-8).map(esc).join("<br>") || "굴린 값(진영의 큰 숫자)을 누르고 적을 누르면 공격합니다."}</div>`;
  // 진행 안내
  if (cast) h += promptHTML(st);
  else if (selRoll) h += `<div class="prompt"><div class="in"><div class="q">${rollV}로 나눌 적을 고르세요 (초록 = 나눠떨어짐)</div><div class="opts"><button data-pc="cancel">취소</button></div></div></div>`;
  app.innerHTML = h;
  flush();
}

function promptHTML(st: Step | null): string {
  const k = cast!;
  let q = "", opts = "";
  switch (st) {
    case "pay": {
      const [lo, hi] = costRange(k.k.cost!);
      q = `태울 수: ${costText(k.k.cost)} (${k.pay.length}개 고름)`;
      if (lo !== hi || k.k.cost!.rule === "allNonPrime") opts += `<button data-pc="pay" ${payValid() ? "" : "disabled"}>확인</button>`;
      break;
    }
    case "x": q = "바꿀 산판의 수를 고르세요"; break;
    case "fam": {
      const b = s.board.find((x) => x.id === k.ch.x)!;
      q = `${b.n}을 어느 계열의 다음 항으로?`;
      opts += BUILD_FAMS.filter((f) => inFam(f, b.n)).map((f) => `<button data-fam="${f}">${BF[f]}</button>`).join("");
      break;
    }
    case "roll": q = "바꿀 굴린 값(진영의 큰 숫자)을 고르세요"; break;
    case "sign": q = "더할까요, 뺄까요?"; opts += `<button data-sign="1">+1</button><button data-sign="-1">−1</button>`; break;
    case "pick": {
      const u = s.field.find((x) => x.uid === k.ch.roll![0])!;
      const v = u.pending[k.ch.roll![1]].v;
      const ds = [];
      for (let d = 2; d < v; d++) if (v % d === 0) ds.push(d);
      const split = k.k.ops.some((o) => o.op === "rollSplit");
      q = split ? `${v}를 어떻게 쪼갤까요?` : `${v}를 어느 약수로?`;
      opts += (split ? ds.filter((d) => d * d <= v) : ds).map((d) => `<button data-pick="${d}">${split ? `${d}×${v / d}` : d}</button>`).join("") || "<span>쪼갤 수 없음</span>";
      break;
    }
    case "enemy": q = "공격할 적을 고르세요"; break;
    case "ally": q = "아군을 고르세요"; break;
  }
  return `<div class="prompt"><div class="in"><div class="q"><b>${esc(k.name)}</b> · ${q}</div><div class="opts">${opts}<button class="red" data-pc="cancel">취소</button></div></div></div>`;
}

// ── 입력 ──
app.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("button,[data-e],[data-u]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  unlockAudio();
  snapshot();
  const d = el.dataset;
  if (d.start !== undefined) return newRun();
  if (d.rw !== undefined) {
    if (d.rw) run.deck.push(d.rw);
    return nextStep();
  }
  if (!s || s.phase !== "player") return;
  const st = curStep();
  if (d.pc === "cancel") { cast = null; selRoll = null; return render(); }
  if (d.pc === "pay") { if (cast && payValid()) cast.payDone = true; return advance(); }
  if (d.fam && cast) { cast.ch.fam = d.fam as BuildFam; return advance(); }
  if (d.sign && cast) { cast.ch.sign = +d.sign as 1 | -1; return advance(); }
  if (d.pick && cast) { cast.ch.pick = +d.pick; return advance(); }
  if (d.b !== undefined && cast) {
    const i = +d.b;
    if (st === "pay") {
      if (cast.k.cost?.rule === "allNonPrime") return;
      if (cast.pay.includes(i)) cast.pay = cast.pay.filter((x) => x !== i);
      else if (payPossible(i)) cast.pay.push(i);
      return advance();
    }
    if (st === "x" && !cast.pay.includes(i)) { cast.ch.x = s.board[i].id; return advance(); }
    return;
  }
  if (d.r) {
    const [uid, pi] = d.r.split(":");
    if (cast && st === "roll") { cast.ch.roll = [uid, +pi]; return advance(); }
    if (cast) return;
    selRoll = selRoll && selRoll[0] === uid && selRoll[1] === +pi ? null : [uid, +pi];
    return render();
  }
  if (d.e) {
    if (cast && st === "enemy") { cast.ch.target = d.e; return advance(); }
    if (selRoll) {
      const r = attack(c, s, selRoll[0], selRoll[1], d.e);
      selRoll = null;
      if (typeof r === "string") toast(r); else addLog(r);
      return check();
    }
    return;
  }
  if (d.u && !d.sk && !d.ret && !d.r) {
    if (cast && st === "ally") { cast.ch.target = d.u; return advance(); }
    return;
  }
  if (d.sk) {
    const u = s.field.find((x) => x.uid === d.sk)!;
    return startCast(c.units[u.id].skill, c.units[u.id].name + " 기술", { unitUid: u.uid });
  }
  if (d.ret) {
    const r = retreat(c, s, d.ret);
    if (r) toast(r);
    return render();
  }
  if (d.h) {
    if (cast) return;
    const card = s.hand.find((h) => h.uid === +d.h!)!;
    if (c.units[card.id]) {
      const r = summon(c, s, card.uid);
      if (typeof r === "string") toast(r === "진영이 가득 참" ? "진영이 가득 찼어요. 유닛을 퇴각시키세요" : r);
      else { sfx("deploy"); addLog(r); }
      return render();
    }
    const sp = c.spells[card.id];
    if (sp.oncePerTurn && s.once.includes(sp.id)) return toast("턴당 1회");
    return startCast(sp, sp.name, { spellUid: card.uid });
  }
  if (d.act === "auto") {
    const plan = planAttacks(s);
    if (!plan.length) return toast("나눠떨어지는 공격이 없어요");
    for (const [uid, v, eid] of plan) {
      const u = s.field.find((x) => x.uid === uid);
      const pi = u ? u.pending.findIndex((p) => p.v === v) : -1;
      if (pi >= 0 && s.enemies.some((e) => e.uid === eid)) { const r = attack(c, s, uid, pi, eid); if (typeof r !== "string") addLog(r); }
    }
    return check();
  }
  if (d.act === "giveup") {
    if (!confirm("이번 원정을 포기할까요?")) return;
    s.phase = "lost";
    return renderEnd(false);
  }
  if (d.act === "free" && c.rules.freeCast) return startCast(c.rules.freeCast, c.rules.freeCast.name, { free: true });
  if (d.act === "redraw") {
    const r = redraw(c, s);
    if (typeof r === "string") toast(r); else addLog(r);
    return render();
  }
  if (d.act === "end") {
    selRoll = null;
    log.push(`── 적 턴 ──`);
    addLog(endTurn(c, s));
    if (s.phase === "player") log.push(`── 턴 ${s.turn} ──`);
    return check();
  }
});

// ── 다른 화면 ──
function cardDesc(id: string): string {
  const u = c.units[id];
  if (u) return `<b>${u.name}</b> <span class="sm">유닛 · ${u.fam} · 지휘력 ${u.cost}</span><div class="t">🎲 ${u.diceLabel} = ${faces(u.dice).join(",")} · 방어 ${u.def} (${fac(u.def)})</div><div class="t">기술: ${costText(u.skill.cost)} → ${esc(u.skillText.split("→").pop()!.trim())}</div>${u.passiveText ? `<div class="t">패시브: ${esc(u.passiveText)}</div>` : ""}`;
  const sp = c.spells[id];
  return `<b>${sp.name}</b> <span class="sm">주문 · ${sp.role}</span><div class="c">${costText(sp.cost)}</div><div class="t">${esc(sp.text)}</div>`;
}
function renderReward() {
  const used = unitCostSum(c, run.deck);
  let h = `<h2>승리! 카드 한 장을 고르세요</h2><p class="sm" style="text-align:center">지휘력 ${used}/${run.command} · 덱 ${run.deck.length}장 · 지휘관 ♥${run.hp}</p><div class="rw">`;
  for (const id of rewards) {
    const over = c.units[id] && used + c.units[id].cost > run.command;
    h += `<button class="card ${c.units[id] ? "unit" : ""}" data-rw="${id}" ${over ? "disabled" : ""}>${cardDesc(id)}${over ? `<div class="c">지휘력 부족</div>` : ""}</button>`;
  }
  h += `</div><button class="big ghost" data-rw="">건너뛰기</button>`;
  h += `<p class="sm">내 덱: ${run.deck.map((id) => c.units[id]?.name ?? c.spells[id]?.name).join(", ")}</p>`;
  app.innerHTML = h;
}
function renderEnd(win: boolean) {
  app.innerHTML = `<h1>${win ? "완주!" : "패배"}</h1><p style="text-align:center">${win ? "메르센 군주를 쓰러뜨렸습니다." : `${run.floor}층 ${run.step + 1}번째 전투에서 쓰러졌습니다.`}<br>이긴 전투 ${run.won} / 18</p>
    <button class="big" data-start>다시 하기</button>`;
}
function renderTitle() {
  app.innerHTML = `<h1>산가지결투</h1><p style="text-align:center" class="sm">v4 체험판 · 나누기 공격 + 식 주사위</p>
  <div class="box" style="margin:16px 4px"><p><b>규칙</b></p>
  <p>· 굴린 수가 적 방어 수의 <b>약수</b>면 명중하고, 방어 수를 그 수로 <b>나눕니다</b>. 방어 수가 1이 되면 쓰러집니다.</p>
  <p>· 턴 시작에 진영의 주사위를 모두 굴립니다. 굴린 수는 산판(8칸)에도 들어갑니다.</p>
  <p>· 굴린 값을 누르고 적을 누르면 공격. <b>자동 공격</b>은 가장 좋은 순서를 찾아 줍니다. 나누는 순서가 결과를 바꿉니다.</p>
  <p>· 주문과 기술은 산판의 수를 태워 냅니다. 기술은 AP도 씁니다 (턴마다 +1, 최대 3, 첫 기술 1AP·두 번째 2AP).</p>
  <p>· 13·17·127 같은 큰 소수는 주사위로 안 나와요. 산판의 수로 <b>지어서 공격</b>하세요. 시작 덱의 <b>산판 일격 1·2</b>(산판의 수 1개 / 2개의 합으로 공격)가 기본 공격 카드예요. 합치기로 큰 수를 만든 뒤 쓰면 좋아요.</p>
  <p>· 적이 맞힐 유닛이 없으면 아무 일도 없고, 진영이 비어 있으면 지휘관이 맞습니다 (♥${HP}).</p>
  <p>· 3층 18전투, 마지막은 메르센 군주(3048 = 127·24). 저장은 되지 않아요.</p></div>
  <button class="big" data-start>시작</button><div class="ver">빌드 ${typeof __BUILD__ === "string" ? __BUILD__ : ""}</div>`;
}
renderTitle();
