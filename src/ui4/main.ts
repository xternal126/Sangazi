/**
 * v4 체험판 화면 (나누기 공격 + 식 주사위). 원정: 3막 × [구역, 정예 구역, 구역, 보스], 전투 뒤 보상 3장 중 1장.
 * 저장 없음. 규칙은 src/core/v4, 로스터는 src/data/v4.
 */
import "./style.css";
import { enqueue, flush, remaining, snapshot } from "./fx";
import { DECK_MAX, DECK_MIN, PACK_PRICE, PACK_SIZE, RARITY_NAME, deckProblem, emptyRecord, loadMeta, openPack, rarity, saveMeta, scoreOf, total, type RunRecord } from "./meta";
import { sfx, unlockAudio } from "../ui/sfx";
import {
  attack, bossFam, builtValue, costRange, createBattle, endTurn, enemyTarget, rageReady, rageDice, rageText, faces, needs, payOptions, playSpell, redraw, retreat, useFree, skillReady, strikeReady, useStrike, summon, useSkill,
} from "../core/v4/battle";
import { planAttacks } from "../core/v4/plan";
import { ACT_PLAN, ACTS, PICKS_START, pickEncounter, rewardOptions, unitCostSum, zoneOptions } from "../core/v4/run";
import { createRng, nextInt, type Rng } from "../core/rng";
import { primeFactors } from "../core/numtheory";
import { inFam, BUILD_FAMS, type BuildFam } from "../core/v4/nums";
import type { Castable, Choice, Cost, V4Event, V4State } from "../core/v4/types";
import { BASE } from "../data/v4";

const c = BASE;
const app = document.getElementById("app")!;
const HP = 3;

// ── 원정 상태 ──
/** floor = 막, step = ACT_PLAN 안의 자리 */
interface Run {
  rng: Rng; deck: string[]; floor: number; step: number; hp: number; command: number; won: number;
  /** 보스 러시: 시작 막 */ rush?: number;
  /** 남은 구역 선택권 */ picks: number; /** 간 구역 */ used: string[];
  /** 지금 구역과 그 안의 전투 번호 */ zone?: string; zb: number;
  /** 고르는 중인 구역 후보 */ zoneOpts?: string[];
  /** 점수용 기록 */ rec?: RunRecord;
}
let meta = loadMeta(c);
let run: Run;
let s: V4State;
let log: string[] = [];
let selRoll: [string, number] | null = null;
type Cast = { k: Castable; name: string; spellUid?: number; unitUid?: string; free?: boolean; strike?: boolean; ch: Choice; pay: number[]; payDone: boolean };
let cast: Cast | null = null;
let rewards: string[] = [];
let encName = "";
/** 적 턴 연출 중: 입력을 막고, 끝나면 다시 그린다 */
let locked = false;
let mineBanner = false;

function newRun() {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  meta = loadMeta(c);
  run = { rec: emptyRecord(), rng: createRng(seed), deck: [...meta.deck], floor: 1, step: 0, hp: HP, command: c.rules.commandStart, won: 0, picks: PICKS_START, used: [], zb: 0 };
  enterSlot();
}
const zoneOf = (id?: string) => c.zones!.find((z) => z.id === id);
const slotOf = () => ACT_PLAN[run.step];

/** 막 안의 다음 자리로: 보스면 바로 전투, 아니면 구역 후보 고르기 */
function enterSlot() {
  const slot = slotOf();
  run.zone = undefined;
  run.zb = 0;
  if (slot === "boss") return startBattle();
  run.zoneOpts = zoneOptions(c, run.rng, run.floor, run.used).map((z) => z.id);
  renderZonePick();
}
function chooseZone(id: string) {
  const opts = run.zoneOpts ?? [];
  if (id) { if (run.picks <= 0) return; run.picks--; }
  else id = opts[nextInt(run.rng, opts.length)];
  run.zone = id;
  run.used.push(id);
  run.zoneOpts = undefined;
  run.zb = 0;
  startBattle();
}

function startBattle() {
  const z = zoneOf(run.zone);
  const enemies = z ? z.encounters[run.zb] : pickEncounter(c, run.rng, run.floor, "boss").enemies;
  encName = run.rush ? `보스 러시 ${run.floor - run.rush + 1}/${ACTS + 1 - run.rush} · ${run.floor}막 보스`
    : z ? `${run.floor}막 · ${z.kind === "elite" ? "⚔ " : ""}${z.name}${z.encounters.length > 1 ? ` ${run.zb + 1}/${z.encounters.length}` : ""}`
    : `${run.floor}막 · 보스`;
  const r = createBattle(c, { deck: run.deck, enemies, seed: nextInt(run.rng, 1e9), commanderHp: run.hp });
  s = r.s;
  log = [];
  addLog(r.ev);
  selRoll = null;
  cast = null;
  render();
}

function afterBattle() {
  if (!run.rush) {
    const r = (run.rec ??= emptyRecord());
    r.battles++;
    r.turns += s.turn;
    r.unitsLost += s.stats.unitsLost ?? 0;
    r.damage += Math.max(0, run.hp - s.commander.hp);
    r.kills += (s.enemyStart ?? 0) - s.enemies.length;
    if (s.phase === "won") {
      if (zoneOf(run.zone)?.kind === "elite") r.elites++;
      if (slotOf() === "boss") r.bosses++;
    }
  }
  run.hp = s.commander.hp;
  if (s.phase === "lost") return run.rush ? renderRushEnd(false) : renderEnd(false);
  run.won++;
  if (run.rush) return run.floor === ACTS ? renderRushEnd(true) : renderRushNext();
  const slot = slotOf();
  if (zoneOf(run.zone)?.kind === "elite") { run.command += 1; run.picks += 1; }
  if (slot === "boss") run.command += 3;
  if (run.floor === ACTS && slot === "boss") return renderEnd(true);
  rewards = rewardOptions(c, run.rng);
  renderReward();
}

function nextStep() {
  const z = zoneOf(run.zone);
  if (z && run.zb + 1 < z.encounters.length) { run.zb++; return startBattle(); }
  run.step++;
  if (run.step >= ACT_PLAN.length) {
    run.step = 0;
    run.floor++;
    run.hp = Math.min(HP, run.hp + Math.ceil((HP - run.hp) / 2));
  }
  enterSlot();
}

function renderZonePick() {
  const opts = (run.zoneOpts ?? []).map((id) => zoneOf(id)!);
  const enemyLine = (enc: string[]) => enc.map((id) => `${c.enemies[id].name} ${c.enemies[id].def}`).join(" + ");
  let h = `<h2>${run.floor}막 · 다음 구역을 고르세요 (${run.step + 1}/${ACT_PLAN.length - 1})</h2>
  <div class="dkbar">선택권 <b>${run.picks}</b>회 남음 · ⚔정예를 이기면 +1 · 지휘관 ♥${run.hp}</div>
  <p class="sm" style="text-align:center">${run.picks > 0 ? "고르면 선택권 1회를 써요. 아끼려면 맨 아래 '무작위로 가기'." : "선택권이 없어요. 셋 중 하나로 무작위로 가요."}<br>⚔정예 구역: 강한 중간 보스 1전투 · 이기면 선택권 +1, 지휘력 +1</p><div class="rw">`;
  for (const z of opts) {
    const elite = z.kind === "elite";
    h += `<button class="card zone ${elite ? "elite" : ""}" data-zone="${z.id}" ${run.picks > 0 ? "" : "disabled"}>
      <b>${elite ? "⚔ 정예 · " : ""}${z.name}</b> <span class="sm">${z.encounters.length}전투</span>
      <div class="t">${esc(z.text)}</div>
      ${z.encounters.map((e, i) => `<div class="t">${i + 1}. ${enemyLine(e)}</div>`).join("")}</button>`;
  }
  h += `</div><button class="big ${run.picks > 0 ? "ghost" : ""}" data-zone="">무작위로 가기${run.picks > 0 ? " (선택권 아낌)" : ""}</button>`;
  app.innerHTML = h;
  scrollTo(0, 0);
  saveRun("zone");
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
  any: "아무", odd: "홀수", even: "짝수", prime: "소수", composite: "합성수", nonprime: "소수 아닌 수", square: "제곱수", tri: "삼각수",
  fib: "피보나치 수", pow2: "2ⁿ", lucas: "루카스 수", cube: "세제곱수", one: "1", enemy: "적이 굴린 수",
};
const BF: Record<BuildFam, string> = { square: "제곱수", tri: "삼각수", fib: "피보나치", pow2: "2ⁿ", prime: "소수" };
function costText(k: Cost | null): string {
  if (!k) return "비용 없음";
  if (k.rule === "allNonPrime") return "산판의 소수 아닌 수 전부";
  if (k.rule === "run3") return "산판의 연속한 수 3개";
  if (k.rule === "twin") return "산판의 쌍둥이 소수 2개";
  const [lo, hi] = costRange(k);
  const cnt = lo === hi ? `${lo}개` : lo <= 1 ? `최대 ${hi}개` : `${lo}~${hi}개`;
  if (k.fam === "one") return `산판의 1을 ${cnt}`;
  const rng = k.min !== undefined || k.max !== undefined ? ` (${k.min ?? 1}~${k.max ?? ""})` : "";
  return `산판의 ${k.fam === "any" ? "" : FAM[k.fam] + " "}수${rng} ${cnt}${k.rule === "zeck" ? " (이웃하지 않게)" : ""}`;
}
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/태워/g, "써서").replace(/태움/g, "없앰").replace(/태우는/g, "없애는");
const uname = (uid: string) => {
  const u = s.field.find((x) => x.uid === uid);
  if (u) return c.units[u.id].name;
  const e = s.enemies.find((x) => x.uid === uid);
  if (e) return c.enemies[e.id].name;
  if (uid === "free") return c.rules.freeCast?.name ?? "기본 행동";
  return uid.startsWith("e") ? "적" : uid.startsWith("skill:") ? c.units[uid.slice(6)]?.name ?? "기술" : uid.startsWith("strike:") ? (c.units[uid.slice(7)]?.name ?? "") + " 일격" : c.spells[uid]?.name ?? "아군";
};
function addLog(ev: V4Event[], fx = true) {
  if (fx) enqueue(ev);
  for (const e of ev) {
    let t = "";
    switch (e.t) {
      case "roll": t = `🎲 ${uname(e.uid)} ${e.v}`; break;
      case "hit": t = e.v < 0 ? `${uname(e.src)} ${uname(e.target)}에서 ${-e.v} 뺌 → ${e.def}` : `${uname(e.src)} ${e.v}로 ${uname(e.target)} 나눔 → ${e.def}`; break;
      case "miss": if (!e.src.startsWith("u")) t = `${uname(e.src)} ${e.v} 빗나감`; break;
      case "kill": t = `✖ 쓰러짐`; break;
      case "commander": t = `지휘관 −${e.dmg}`; break;
      case "blocked": t = `방패가 ${e.v}를 막음`; break;
      case "heal": t = `방어 수 → ${e.def}`; break;
      case "info": t = e.text; break;
      case "eroll": t = `🎲 ${uname(e.src)} ${e.rage ? "분노 주사위 " : ""}${e.v}`; break;
      case "rage": t = `🔥 ${uname(e.src)} 분노 — 분노 주사위를 굴림`; break;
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
  if (n.sign && ch.sign === undefined) return "sign";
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
function startCast(k: Castable, name: string, from: { spellUid?: number; unitUid?: string; free?: boolean; strike?: boolean }) {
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
  const r = cast.free ? useFree(c, s, ch) : cast.spellUid !== undefined ? playSpell(c, s, cast.spellUid, ch) : cast.strike ? useStrike(c, s, cast.unitUid!, ch) : useSkill(c, s, cast.unitUid!, ch);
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

/** 지금 할 일 한 줄 */
function hint(): string {
  const units = s.hand.filter((h) => c.units[h.id] && !s.deployed?.includes(h.uid));
  if (!s.field.length) return units.length ? "① 아래 <b>패</b>에서 파란 테두리의 <b>유닛 카드</b>를 눌러 출격하세요." : "진영이 비었어요. 다음 턴에 유닛을 뽑을 때까지 버티세요 (<b>턴 종료</b>).";
  const vals = s.field.flatMap((u) => u.pending.map((p) => p.v));
  const can = vals.some((v) => v > 1 && s.enemies.some((e) => e.def % v === 0));
  if (can) return "② 내 유닛의 <b>네모 숫자</b>(이번 턴에 굴린 수)를 누르고 <b>적</b>을 누르세요. 적 숫자가 그 수로 나눠떨어지면 나눠져요. <b>자동 공격</b>을 눌러도 돼요.";
  if (s.field.length < c.rules.fieldSize && units.length) return "빈 칸이 있어요. 패의 <b>유닛 카드</b>를 눌러 더 출격할 수 있어요.";
  return "굴린 수로는 더 나눌 수 없어요. 유닛의 <b>일격</b>(산판의 수를 바꿔 공격, AP 사용)이나 주문을 쓰거나, <b>턴 종료</b>를 누르세요.";
}

/** 지금 고른 공격 값 (굴린 수 선택 중이거나, 공격 주문의 대상 고르는 중) */
function attackValue(): number | undefined {
  if (selRoll) return s.field.find((u) => u.uid === selRoll![0])?.pending[selRoll[1]]?.v;
  if (cast && curStep() === "enemy") {
    const op = cast.k.ops.find((o) => o.op === "atk");
    if (op && op.op === "atk") return builtValue(op.f, cast.pay.map((i) => s.board[i].n), cast.ch.sign ?? 0);
  }
  return undefined;
}

// ── 그리기 ──
function render() {
  const st = curStep();
  const apDots = Array.from({ length: c.rules.ap.max }, (_, i) => `<i class="${i < s.ap ? "on" : ""}"></i>`).join("");
  const rollV = selRoll ? s.field.find((u) => u.uid === selRoll![0])?.pending[selRoll[1]]?.v : undefined;
  const av = attackValue();
  let h = `<div class="bar"><span>${encName}</span><span>턴 ${s.turn}</span><span>지휘관 ♥${s.commander.hp}</span><span class="ap">AP${apDots}</span><button class="ghost mini" data-act="help">?</button><button class="ghost mini" data-act="giveup">포기</button></div>`;
  if (!cast && !selRoll) h += `<div class="hint">${hint()}</div>`;
  // 적
  h += `<div class="zl">적 진영</div><div class="row">`;
  for (const e of s.enemies) {
    const d = c.enemies[e.id];
    const t = enemyTarget(c, s, e);
    let cls = "";
    let pv = "";
    if (av !== undefined) {
      const ok = av > 1 && e.def % av === 0;
      cls = ok ? "hit" : "dim";
      pv = `<div class="pv ${ok ? "ok" : "no"}">${ok ? `÷${av} → ${e.def / av}${e.def / av === 1 ? " 처치!" : ""}` : `${av}로 안 나눠짐`}</div>`;
    } else if (st === "enemy") cls = "can";
    const bf = bossFam(c, s, e);
    const rg = rageReady(c, s, e);
    if (rg) cls += " raging";
    h += `<div class="box en ${cls}" data-e="${e.uid}"><div class="nm">${d.name}${d.tier === "elite" ? " (정예)" : d.tier === "boss" ? " (보스)" : ""}</div>
      <div class="def">${e.def}</div><div class="fac">${fac(e.def) ? "= " + fac(e.def) : ""}</div>${pv}
      <div class="sm">주사위 ${faces(d.dice).join("·")}</div><div class="rl">적이 굴린 수</div><div class="erl">${e.rolled?.length ? e.rolled.map((v, i) => `<span class="edie${i ? " rage" : ""}">${i ? "🔥" : ""}${v}</span>`).join("") : `<span class="edie none">?</span>`}</div>${d.text ? `<div class="sm">${esc(d.text)}</div>` : ""}
      ${d.rage ? `<div class="sm rg">${rageText(d.rage)}</div>` : ""}${rg ? `<div class="rgon">🔥 이번 턴 끝에 분노<br>${faces(rageDice(c, s, e) ?? "[1]").join("·")}</div>` : ""}
      ${bf ? `<div class="sm">이번 턴 끝: 산판의 ${BF[bf]} 2개를 없앰</div>` : ""}
      <div class="aim">🎯 ${t ? c.units[t.id].name + " 노림" : s.field.length ? "맞힐 유닛 없음" : "지휘관 노림"}</div></div>`;
  }
  h += `</div>`;
  // 산판
  h += `<div class="zl">산판 ${s.board.length}/${c.rules.boardSize} <span class="zs">굴린 수가 쌓이는 곳 · 주문·기술의 재료 · 빨강은 적이 굴린 수 · 📌 고정</span></div><div class="board">`;
  for (let i = 0; i < c.rules.boardSize; i++) {
    const b = s.board[i];
    if (!b) { h += `<span></span>`; continue; }
    let cls = b.from;
    if (cast && cast.pay.includes(i)) cls += " pay";
    if (cast && cast.ch.x === b.id) cls += " x";
    if (st === "pay" && !cast!.pay.includes(i) && !payPossible(i)) cls += " no";
    if (st === "x" && cast!.pay.includes(i)) cls += " no";
    if (b.pin) cls += " pinned";
    h += `<button class="${cls}" data-b="${i}">${b.n}</button>`;
  }
  h += `</div>`;
  // 아군
  h += `<div class="zl">내 진영</div><div class="row">`;
  for (const u of s.field) {
    const d = c.units[u.id];
    const sready = !strikeReady(c, s, u);
    const kready = !!d.skill && !skillReady(c, s, u);
    const tgt = st === "ally" ? "can" : "";
    h += `<div class="box ${tgt}" data-u="${u.uid}"><div class="nm">${d.name}</div><div class="def">${u.def}</div><div class="fac">${fac(u.def) ? "= " + fac(u.def) : ""}</div>
      <div class="sm">주사위 ${faces(d.dice).join("·")}</div><div class="rl">${u.pending.length ? "굴린 수 (눌러서 공격)" : ""}</div><div class="rolls">`;
    u.pending.forEach((p, i) => {
      const sel = (selRoll && selRoll[0] === u.uid && selRoll[1] === i) || (cast?.ch.roll?.[0] === u.uid && cast.ch.roll[1] === i);
      h += `<button class="${sel ? "sel" : ""}" data-r="${u.uid}:${i}">${p.v}</button>`;
    });
    if (!u.pending.length) h += `<span class="sm">이번 턴 공격 끝</span>`;
    h += `</div><div class="ubtn"><button class="red" data-st="${u.uid}" ${sready && !cast ? "" : "disabled"}>일격 AP${d.strikeAp}</button>${d.skill ? `<button data-sk="${u.uid}" ${kready && !cast ? "" : "disabled"}>기술 AP${d.skillAp ?? 1}</button>` : ""}
      <button class="ghost" data-ret="${u.uid}" ${u.attacked || cast ? "disabled" : ""}>퇴각</button></div>
      <div class="sm"><b>일격</b>: ${esc(skillDesc(d.strike.cost, d.strikeText))}${d.skill ? `<br>기술: ${esc(skillDesc(d.skill.cost, d.skillText!))}` : ""}${d.passiveText ? `<br>항상: ${esc(d.passiveText)}` : ""}</div></div>`;
  }
  for (let i = s.field.length; i < c.rules.fieldSize; i++) h += `<div class="slot0">빈 칸<br>패의 유닛 카드를<br>누르면 출격</div>`;
  h += `</div>`;
  // 패
  h += `<div class="zl">패 ${s.hand.length}장 <span class="zs">파랑 = 유닛(누르면 출격) · 나머지 = 주문 · 턴이 끝나면 모두 버려요 · 덱 ${s.draw.length} · 버림 ${s.discard.length}</span></div><div class="hand">`;
  for (const card of s.hand) {
    const u = c.units[card.id];
    if (u) {
      const off = s.field.length >= c.rules.fieldSize || !!cast || !!s.deployed?.includes(card.uid);
      h += `<button class="card unit ${off ? "off" : ""}" data-h="${card.uid}"><b>${u.name}</b> <span class="sm">유닛</span>
        <div class="t">주사위 ${faces(u.dice).join("·")} · 방어 ${card.def ?? u.def}</div><div class="t">일격: ${esc(skillDesc(u.strike.cost, u.strikeText))}</div>${s.deployed?.includes(card.uid) ? `<div class="c">이번 턴엔 다시 출격 불가</div>` : ""}</button>`;
    } else {
      const sp = c.spells[card.id];
      const off = !!cast || (!!sp.cost && !payOptions(s, sp.cost, 1).length) || (sp.oncePerTurn && s.once.includes(sp.id));
      h += `<button class="card ${off ? "off" : ""}" data-h="${card.uid}"><b>${sp.name}</b> <span class="sm">주문</span>
        <div class="t">${esc(sp.text)}</div><div class="c">재료: ${costText(sp.cost)}</div></button>`;
    }
  }
  h += `</div>`;
  const fk = c.rules.freeCast;
  h += `<div class="acts${fk ? " four" : ""}"><button data-act="auto" ${cast ? "disabled" : ""}>자동 공격</button>
    ${fk ? `<button data-act="free" ${cast || s.once.includes("free") ? "disabled" : ""}>${fk.name}</button>` : ""}
    <button data-act="redraw" ${cast || s.ap < c.rules.ap.redraw ? "disabled" : ""}>패 새로 뽑기<br><small>AP ${c.rules.ap.redraw}</small></button>
    <button class="red" data-act="end" ${cast ? "disabled" : ""}>턴 종료</button></div>`;
  h += `<div class="log">${log.slice(-8).map(esc).join("<br>") || "여기에 전투 기록이 나와요."}</div>`;
  // 진행 안내
  if (cast) h += promptHTML(st);
  else if (selRoll) h += `<div class="prompt"><div class="in"><div class="q"><b>${rollV}</b>로 나눌 적을 누르세요. 초록 테두리 적이 나눠떨어져요.</div><div class="opts"><button data-pc="cancel">취소</button></div></div></div>`;
  app.innerHTML = h;
  flush(mineBanner);
  mineBanner = false;
  saveRun("battle");
}

function promptHTML(st: Step | null): string {
  const k = cast!;
  let q = "", opts = "";
  switch (st) {
    case "pay": {
      const [lo, hi] = costRange(k.k.cost!);
      const sum = k.pay.map((i) => s.board[i].n);
      q = `산판에서 재료를 누르세요: ${costText(k.k.cost)}. 쓴 수는 사라져요.${sum.length ? ` (고른 수: ${sum.join(", ")})` : ""}`;
      if (lo !== hi || k.k.cost!.rule === "allNonPrime") opts += `<button data-pc="pay" ${payValid() ? "" : "disabled"}>확인</button>`;
      break;
    }
    case "x": q = "바꿀 산판의 수를 누르세요 (재료로 쓴 수는 제외)"; break;
    case "fam": {
      const b = s.board.find((x) => x.id === k.ch.x)!;
      q = `${b.n}을 어느 계열의 다음 항으로?`;
      opts += BUILD_FAMS.filter((f) => inFam(f, b.n)).map((f) => `<button data-fam="${f}">${BF[f]}</button>`).join("");
      break;
    }
    case "roll": q = "바꿀 굴린 수(내 유닛의 네모 숫자)를 누르세요"; break;
    case "sign": {
      const pm = k.k.ops.some((o) => o.op === "atk" && o.f === "pm");
      if (pm) {
        const v = k.pay.length ? s.board[k.pay[0]].n : 0;
        q = "그대로 칠까요, ±1 할까요?";
        opts += `<button data-sign="0">${v} 그대로</button><button data-sign="1">${v + 1} (+1)</button>${v > 2 ? `<button data-sign="-1">${v - 1} (−1)</button>` : ""}`;
      } else { q = "더할까요, 뺄까요?"; opts += `<button data-sign="1">+1</button><button data-sign="-1">−1</button>`; }
      break;
    }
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
    case "enemy": { const v = attackValue(); q = v !== undefined ? `<b>${v}</b>로 공격할 적을 누르세요. 초록 테두리 적이 나눠떨어져요.` : "공격할 적을 누르세요"; break; }
    case "ally": q = "대상이 될 내 유닛을 누르세요"; break;
  }
  return `<div class="prompt"><div class="in"><div class="q"><b>${esc(k.name)}</b> · ${q}</div><div class="opts">${opts}<button class="red" data-pc="cancel">취소</button></div></div></div>`;
}

// ── 입력 ──
app.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("button,[data-e],[data-u]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  if (locked) return;
  unlockAudio();
  snapshot();
  const d = el.dataset;
  const fresh = d.start !== undefined || d.rush !== undefined;
  if (fresh && loadSave() && !confirm("진행 중인 게임이 지워져요. 새로 시작할까요?")) return;
  if (d.start !== undefined) return newRun();
  if (d.resume !== undefined) return resume();
  if (d.shop !== undefined) { lastPack = []; return renderShop(); }
  if (d.buy !== undefined) { meta = loadMeta(c); lastPack = openPack(c, meta) ?? []; if (lastPack.length) sfx("win"); return renderShop(); }
  if (d.coll !== undefined) return renderCollection();
  if (d.md !== undefined) { editMetaDeck(d.md); return renderCollection(); }
  if (d.zone !== undefined) return chooseZone(d.zone);
  if (d.rushmenu !== undefined) return renderDeckBuilder();
  if (d.dk !== undefined) { deckEdit(d.dk); return renderDeckBuilder(); }
  if (d.rush !== undefined) return startRush(+d.rush);
  if (d.rushnext !== undefined) { run.floor++; run.hp = Math.min(HP, run.hp + Math.ceil((HP - run.hp) / 2)); return startBattle(); }
  if (d.title !== undefined) return renderTitle();
  if (d.rw !== undefined) {
    if (d.rw) run.deck.push(d.rw);
    return nextStep();
  }
  if (!s || s.phase !== "player") return;
  const st = curStep();
  if (d.pc === "cancel") { cast = null; selRoll = null; return render(); }
  if (d.pc === "pay") { if (cast && payValid()) cast.payDone = true; return advance(); }
  if (d.fam && cast) { cast.ch.fam = d.fam as BuildFam; return advance(); }
  if (d.sign !== undefined && cast) { cast.ch.sign = +d.sign as 1 | -1 | 0; return advance(); }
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
  if (d.u && !d.sk && !d.st && !d.ret && !d.r) {
    if (cast && st === "ally") { cast.ch.target = d.u; return advance(); }
    return;
  }
  if (d.st) {
    const u = s.field.find((x) => x.uid === d.st)!;
    return startCast(c.units[u.id].strike, c.units[u.id].name + " 일격", { unitUid: u.uid, strike: true });
  }
  if (d.sk) {
    const u = s.field.find((x) => x.uid === d.sk)!;
    return startCast(c.units[u.id].skill!, c.units[u.id].name + " 기술", { unitUid: u.uid });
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
    const plan = planAttacks(s, c);
    if (!plan.length) return toast("나눠떨어지는 공격이 없어요");
    for (const [uid, v, eid] of plan) {
      const u = s.field.find((x) => x.uid === uid);
      const pi = u ? u.pending.findIndex((p) => p.v === v) : -1;
      if (pi >= 0 && s.enemies.some((e) => e.uid === eid)) { const r = attack(c, s, uid, pi, eid); if (typeof r !== "string") addLog(r); }
    }
    return check();
  }
  if (d.act === "help") return showHelp();
  if (d.act === "giveup") {
    if (!confirm(run.rush ? "이번 보스전을 포기할까요?" : "이번 원정을 포기할까요?")) return;
    s.phase = "lost";
    return run.rush ? renderRushEnd(false) : renderEnd(false);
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
    const ev = endTurn(c, s);
    const k = ev.findIndex((e) => e.t === "turn");
    const enemyPart = k < 0 ? ev : ev.slice(0, k);
    addLog(enemyPart);
    if (s.phase === "player") log.push(`── 턴 ${s.turn} ──`);
    if (k >= 0) addLog(ev.slice(k), false);
    // 적 턴 연출은 지금 화면(내 턴 끝 상태) 위에서 보여 주고, 끝나면 새 턴을 그린다
    locked = true;
    flush();
    const rest = k < 0 ? [] : ev.slice(k);
    setTimeout(() => {
      locked = false;
      snapshot();
      enqueue(rest);
      mineBanner = rest.length > 0;
      check();
    }, remaining() + 250);
    return;
  }
});

// ── 다른 화면 ──
function cardDesc(id: string): string {
  const u = c.units[id];
  if (u) return `<b>${u.name}</b> <span class="sm">유닛 · ${u.fam} · 지휘력 ${u.cost}</span><div class="t">주사위 ${faces(u.dice).join("·")} · 방어 ${u.def}${fac(u.def) ? " = " + fac(u.def) : ""}</div><div class="t"><b>일격 AP${u.strikeAp}</b>: ${esc(skillDesc(u.strike.cost, u.strikeText))}</div>${u.skill ? `<div class="t">기술 AP${u.skillAp ?? 1}: ${esc(skillDesc(u.skill.cost, u.skillText!))}</div>` : ""}${u.passiveText ? `<div class="t">항상: ${esc(u.passiveText)}</div>` : ""}`;
  const sp = c.spells[id];
  return `<b>${sp.name}</b> <span class="sm">주문</span><div class="t">${esc(sp.text)}</div><div class="c">재료: ${costText(sp.cost)}</div>`;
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
  saveRun("reward");
}
function renderEnd(win: boolean) {
  clearSave();
  const rec = run.rec ?? emptyRecord();
  rec.won = win;
  const items = scoreOf(rec);
  const pts = total(items);
  meta = loadMeta(c);
  meta.points += pts;
  meta.runs++;
  if (win) meta.wins++;
  meta.best = Math.max(meta.best, pts);
  saveMeta(meta);
  run.rec = undefined;
  app.innerHTML = `<h1>${win ? "완주!" : "패배"}</h1><p style="text-align:center">${win ? "메르센 군주를 쓰러뜨렸습니다." : `${esc(encName)}에서 쓰러졌습니다.`}<br>이긴 전투 ${run.won}</p>
    <p class="sm" style="text-align:center">지나온 구역: ${run.used.map((id) => zoneOf(id)?.name).join(" → ")}</p>
    <div class="box score"><b>점수</b>${items.map(([k, v]) => `<div class="sc"><span>${esc(k)}</span><b>+${v}</b></div>`).join("")}
    <div class="sc tot"><span>합계 (포인트)</span><b>${pts}</b></div><div class="sm">보유 포인트 ${meta.points} · 최고 ${meta.best}</div></div>
    <button class="big" data-shop>상점 (카드 팩)</button><button class="big ghost" data-start>다시 하기</button><button class="big ghost" data-title>처음으로</button>`;
}
// ── 상점·카드함 ──
let lastPack: string[] = [];
function renderShop() {
  meta = loadMeta(c);
  let h = `<h2>상점</h2><div class="dkbar">포인트 <b>${meta.points}</b></div>
  <p class="sm" style="text-align:center">카드 팩: ${PACK_PRICE}포인트, 무작위 ${PACK_SIZE}장 (대부분 주문, 한 장마다 10% 확률로 유닛)<br>나온 카드는 카드함에 들어가요. 카드함에서 시작 덱을 짤 수 있어요.</p>
  <button class="big red" data-buy ${meta.points >= PACK_PRICE ? "" : "disabled"}>카드 팩 사기 (${PACK_PRICE})</button>`;
  if (lastPack.length) {
    h += `<div class="zl">방금 나온 카드</div><div class="rw">`;
    for (const id of lastPack) h += `<div class="card ${c.units[id] ? "unit" : ""} r${rarity(c, id)}"><span class="rar">${RARITY_NAME[rarity(c, id)]}</span> ${cardDesc(id)}<div class="c">보유 ${meta.owned[id]}장</div></div>`;
    h += `</div>`;
  }
  h += `<button class="big" data-coll>카드함 · 시작 덱</button><button class="big ghost" data-title>처음으로</button>`;
  app.innerHTML = h;
}
function editMetaDeck(cmd: string) {
  meta = loadMeta(c);
  if (cmd === "reset") meta.deck = [...c.starter];
  else {
    const id = cmd.slice(1);
    if (cmd[0] === "+") { if (meta.deck.filter((x) => x === id).length < (meta.owned[id] ?? 0)) meta.deck.push(id); }
    else { const i = meta.deck.lastIndexOf(id); if (i >= 0) meta.deck.splice(i, 1); }
  }
  const order = [...Object.keys(c.units), ...Object.keys(c.spells)];
  meta.deck.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  saveMeta(meta);
}
function renderCollection() {
  meta = loadMeta(c);
  const y = scrollY;
  const prob = deckProblem(c, meta, meta.deck);
  const used = unitCostSum(c, meta.deck);
  const row = (id: string) => {
    const n = meta.deck.filter((x) => x === id).length, have = meta.owned[id] ?? 0;
    const u = c.units[id];
    const full = n >= have || meta.deck.length >= DECK_MAX || (!!u && used + u.cost > c.rules.commandStart);
    return `<div class="dk ${n ? "on" : ""}"><div class="dkd ${u ? "unit" : ""}"><span class="rar">${RARITY_NAME[rarity(c, id)]} · 보유 ${have}</span> ${cardDesc(id)}</div>
      <div class="dkb"><button data-md="-${id}" ${n ? "" : "disabled"}>−</button><span>${n}</span><button data-md="+${id}" ${full ? "disabled" : ""}>+</button></div></div>`;
  };
  const ids = [...Object.keys(c.units), ...Object.keys(c.spells)].filter((id) => (meta.owned[id] ?? 0) > 0);
  app.innerHTML = `<h2>카드함 · 시작 덱</h2>
  <div class="dkbar">덱 <b>${meta.deck.length}</b>장 · 지휘력 <b>${used}/${c.rules.commandStart}</b> · ${prob ? `<span class="bad">${prob}</span>` : "✓ 원정에 쓸 수 있어요"}</div>
  <p class="sm" style="text-align:center">시작 덱: ${DECK_MIN}~${DECK_MAX}장, 유닛 1장 이상, 유닛 지휘력 합 ${c.rules.commandStart} 이하. 원정 시작 때 이 덱을 써요.<br>카드함 ${ids.length}종 ${Object.values(meta.owned).reduce((a, b) => a + b, 0)}장</p>
  <div class="dkgo"><button class="ghost" data-md="reset">기본 덱으로</button><button class="ghost" data-shop>상점</button><button class="ghost" data-title>처음으로</button></div>
  <div class="zl">유닛</div>${ids.filter((id) => c.units[id]).map(row).join("")}
  <div class="zl">주문</div>${ids.filter((id) => c.spells[id]).map(row).join("")}`;
  scrollTo(0, y);
}
// ── 저장 (원정·보스 러시 진행 중) ──
const SAVE_KEY = "sangazi_v4_run";
const SAVE_VERSION = 2; // 2: 막·구역 구조
type Screen = "battle" | "reward" | "rushnext" | "zone";
interface Save { v: number; run: Run; s: V4State; encName: string; log: string[]; rewards: string[]; screen: Screen }
function saveRun(screen: Screen) {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VERSION, run, s, encName, log: log.slice(-30), rewards, screen } satisfies Save)); } catch { /* 저장 불가 */ }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* 없음 */ } }
function loadSave(): Save | null {
  try {
    const d = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null") as Save | null;
    if (!d || d.v !== SAVE_VERSION) return null;
    // 없어진 카드·적이 있으면 이어 할 수 없음
    const known = (id: string) => !!(c.units[id] || c.spells[id]);
    if (!d.run.deck.every(known) || !d.s.enemies.every((e) => c.enemies[e.id])) return null;
    return d;
  } catch { return null; }
}
function resume() {
  const d = loadSave();
  if (!d) return renderTitle();
  run = d.run; s = d.s; encName = d.encName; log = d.log; rewards = d.rewards;
  selRoll = null; cast = null;
  if (d.screen === "reward") return renderReward();
  if (d.screen === "rushnext") return renderRushNext();
  if (d.screen === "zone") return renderZonePick();
  if (s.phase !== "player") return afterBattle();
  render();
}

// ── 보스 러시 ──
const RUSH_KEY = "sangazi_v4_rushdeck";
const RUSH_CMD = 16; // 원정 3층 보스 앞 지휘력 (10 + 정예 2 + 층 끝 보스 3×2)
let rushDeck: string[] = (() => {
  try { const d = JSON.parse(localStorage.getItem(RUSH_KEY) ?? "null"); if (Array.isArray(d)) return d.filter((id) => c.units[id] || c.spells[id]); } catch { /* 없음 */ }
  return [...c.starter];
})();
function saveRushDeck() { try { localStorage.setItem(RUSH_KEY, JSON.stringify(rushDeck)); } catch { /* 저장 불가 */ } }
const cardOrder = () => [...Object.keys(c.units), ...Object.keys(c.spells)];
function deckEdit(cmd: string) {
  if (cmd === "reset") rushDeck = [...c.starter];
  else if (cmd === "clear") rushDeck = [];
  else {
    const id = cmd.slice(1);
    if (cmd[0] === "+") rushDeck.push(id);
    else { const i = rushDeck.lastIndexOf(id); if (i >= 0) rushDeck.splice(i, 1); }
  }
  rushDeck.sort((a, b) => cardOrder().indexOf(a) - cardOrder().indexOf(b));
  saveRushDeck();
}
function renderDeckBuilder() {
  const y = scrollY;
  const used = unitCostSum(c, rushDeck);
  const units = rushDeck.filter((id) => c.units[id]).length;
  const ok = rushDeck.length >= 5 && units >= 1 && used <= RUSH_CMD;
  const row = (id: string) => {
    const n = rushDeck.filter((x) => x === id).length;
    const u = c.units[id];
    const over = u && used + u.cost > RUSH_CMD;
    return `<div class="dk ${n ? "on" : ""}"><div class="dkd ${u ? "unit" : ""}">${cardDesc(id)}</div>
      <div class="dkb"><button data-dk="-${id}" ${n ? "" : "disabled"}>−</button><span>${n}</span><button data-dk="+${id}" ${over ? "disabled" : ""}>+</button></div></div>`;
  };
  let h = `<h2>보스 러시 — 덱 짜기</h2>
  <div class="dkbar">덱 <b>${rushDeck.length}</b>장 · 유닛 ${units} · 지휘력 <b class="${used > RUSH_CMD ? "bad" : ""}">${used}/${RUSH_CMD}</b></div>
  <p class="sm" style="text-align:center">유닛은 지휘력(비용) 합이 ${RUSH_CMD} 이하. 덱은 5장 이상, 유닛 1장 이상.<br>짠 덱은 이 폰에 저장돼요.</p>
  <div class="dkgo"><button class="ghost" data-dk="reset">시작 덱으로</button><button class="ghost" data-dk="clear">비우기</button><button class="ghost" data-title>처음으로</button></div>
  <div class="zl">유닛</div>${Object.keys(c.units).map(row).join("")}
  <div class="zl">주문</div>${Object.keys(c.spells).map(row).join("")}
  <div class="dkstart"><div class="sm">${ok ? "어느 보스부터?" : "덱 조건을 맞춰 주세요"}</div>
    <button data-rush="1" ${ok ? "" : "disabled"}>1막 보스부터 (3연전)</button>
    <button data-rush="2" ${ok ? "" : "disabled"}>2막 보스부터 (2연전)</button>
    <button class="red" data-rush="3" ${ok ? "" : "disabled"}>메르센 군주만</button></div>`;
  app.innerHTML = h;
  scrollTo(0, y);
}
function startRush(from: number) {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  run = { rng: createRng(seed), deck: [...rushDeck], floor: from, step: ACT_PLAN.indexOf("boss"), hp: HP, command: RUSH_CMD, won: 0, rush: from, picks: 0, used: [], zb: 0 };
  startBattle();
}
function renderRushNext() {
  app.innerHTML = `<h1>보스 격파!</h1><p style="text-align:center">${encName}<br>지휘관 ♥${s.commander.hp} → 다음 전투 전에 절반 회복</p>
  <button class="big" data-rushnext>다음 보스 (${run.floor + 1}막)</button><button class="big ghost" data-rushmenu>덱 다시 짜기</button>`;
  saveRun("rushnext");
}
function renderRushEnd(win: boolean) {
  clearSave();
  app.innerHTML = `<h1>${win ? "보스 러시 완료!" : "패배"}</h1><p style="text-align:center">${win ? "메르센 군주까지 쓰러뜨렸습니다." : `${run.floor}막 보스에게 졌습니다.`}<br>이긴 보스전 ${run.won} / ${4 - run.rush!} · ${s.turn}턴</p>
  <button class="big" data-rush="${run.rush}">같은 덱으로 다시</button><button class="big ghost" data-rushmenu>덱 다시 짜기</button><button class="big ghost" data-title>처음으로</button>`;
}
function skillDesc(cost: Cost | null, text: string) {
  const eff = text.includes("→") ? text.slice(text.indexOf("→") + 1).trim() : text;
  return cost ? `${costText(cost)}를 써서 ${eff}` : eff;
}
const RULES_HTML = () => `<p><b>목표</b>: 적의 숫자(방어 수)를 1로 만들면 쓰러져요.</p>
  <p><b>1. 출격</b> — 패의 파란 카드(유닛)를 누르면 내 진영(3칸)에 나가요.</p>
  <p><b>2. 굴림</b> — 내 턴이 시작되면 유닛마다 주사위를 굴려요. 유닛 아래 <b>네모 숫자</b>가 이번 턴에 굴린 수예요.</p>
  <p><b>3. 나누기</b> — 네모 숫자를 누르고 적을 누르면, 적 숫자가 그 수로 <b>나눠떨어질 때만</b> 나눠져요.<br>예) 적 24에 6 → 4, 다시 4 → 1(쓰러짐). 24에 5는 안 나눠져요.<br>적 숫자 밑의 <b>= 2³·3</b>은 어떤 수로 나눠지는지 알려 주는 힌트예요.</p>
  <p><b>4. 산판</b> — 굴린 수는 가운데 산판(8칸)에도 쌓여요. 주문과 기술은 산판의 수를 <b>재료로 써서</b>(쓴 수는 사라짐) 효과를 내요.</p>
  <p><b>5. 큰 소수</b> — 13·17 같은 수는 주사위로 안 나와요. 유닛의 빨간 <b>일격</b> 버튼으로 산판의 수를 바꿔 공격하세요. 유닛마다 바꾸는 방식이 달라요(산가지 12+1=13, 주판알 6+7=13, 쌍둥이 소수 11+2=13 …). 합치기로 큰 수를 만들어 두면 좋아요.</p>
  <p><b>6. 일격·기술과 AP</b> — 일격과 기술은 유닛마다 턴에 1번씩, 버튼에 적힌 만큼 AP를 써요. AP는 첫 턴 2, 턴마다 +2, 최대 5.</p>
  <p><b>7. 적 턴</b> — 적은 🎯 표시된 유닛을 같은 규칙으로 나눠요. 아무도 못 나누면 그냥 지나가고, 내 진영이 비어 있으면 지휘관(♥${HP})이 맞아요.<br><b>🔥 분노</b>: 적마다 분노 조건이 있어요(카드의 빨간 글씨). 조건이 맞으면 카드에 "이번 턴 끝에 분노"가 뜨고, 적 턴에 분노 주사위(큰 합성수)로 한 번 더 공격해요. 분노 주사위는 그때 내 진영의 유닛을 맞힐 수 있는 것으로 정해져요(진영을 바꾸면 달라질 수 있어요).</p>
  <p><b>8. 원정</b> — 3막. 막마다 구역 3곳을 지나 보스. 구역은 후보 3개 중 골라요(가끔 ⚔정예 구역 = 강한 중간 보스 1전투가 섞여요). 직접 고르는 선택권은 3번(정예를 이기면 +1), 없으면 무작위. 이기면 카드 한 장을 덱에 더해요. 마지막은 메르센 군주(3048 = 127·24). 자동 저장돼요.</p>`;
function showHelp() {
  const d = document.createElement("div");
  d.className = "help";
  d.innerHTML = `<div class="in">${RULES_HTML()}<button class="big" data-close>닫기</button><div class="ver">빌드 ${typeof __BUILD__ === "string" ? __BUILD__ : ""}</div></div>`;
  d.addEventListener("click", (e) => { if ((e.target as HTMLElement).closest("[data-close]") || e.target === d) d.remove(); });
  document.body.appendChild(d);
}
function renderTitle() {
  const sv = loadSave();
  meta = loadMeta(c);
  app.innerHTML = `${sv ? `<button class="big red" data-resume>이어 하기 · ${esc(sv.encName)}${sv.screen === "battle" ? ` 턴 ${sv.s.turn}` : ""}</button>` : ""}<h1>산가지결투</h1><p style="text-align:center" class="sm">v4 체험판 · 나누기 공격 + 식 주사위</p>
  <div class="box" style="margin:16px 4px">${RULES_HTML()}</div>
  <button class="big" data-start>원정 시작</button>
  <div class="dkgo"><button class="ghost" data-shop>상점 · ${meta.points}포인트</button><button class="ghost" data-coll>카드함 · 시작 덱</button></div>
  <p class="sm" style="text-align:center">원정 ${meta.runs}회 · 완주 ${meta.wins}회 · 최고 점수 ${meta.best}</p>
  <button class="big ghost" data-rushmenu>보스 러시 (덱을 직접 짜서 보스만 연전)</button><div class="ver">빌드 ${typeof __BUILD__ === "string" ? __BUILD__ : ""}</div>`;
}
renderTitle();
