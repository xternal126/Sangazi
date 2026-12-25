/**
 * v4 연출: 행동 직전의 상자 위치를 기억해 두고, 다시 그린 뒤 사건(V4Event)을 순서대로 보여 준다.
 * 나눔 팝업(÷v), 숫자 튕김, 처치 도장, 적 턴 배너, 지휘관 피격 번쩍임 + 효과음.
 */
import { sfx } from "../ui/sfx";
import type { V4Event } from "../core/v4/types";

type Rects = Map<string, DOMRect>;
let before: Rects = new Map();
let queue: V4Event[] = [];
let busyUntil = 0;
/** 산판 연출 (data-anim 이 붙은 .board 만): 행동 직전 칸들과, 연출 중일 때 그려 둔 최종 칸들 */
type Cell = { id: string; n: string; cls: string };
let boardBefore: Cell[] | null = null;
let boardFinal: Cell[] | null = null;
const animBoard = () => document.querySelector<HTMLElement>(".board[data-anim]");
function readCells(root: ParentNode): Cell[] {
  return [...root.querySelectorAll<HTMLElement>("[data-bid],[data-fid]")].map((el) => ({
    id: el.dataset.bid ?? el.dataset.fid!, n: el.textContent ?? "",
    cls: ["en", "pinned"].filter((k) => el.classList.contains(k)).join(" "),
  }));
}

const sel = (uid: string) => (uid.startsWith("e") ? `[data-e="${uid}"]` : `[data-u="${uid}"]`);

/** 새 전투 시작: 빈 산판에서부터 연출한다 */
export function boardFromEmpty() { boardBefore = []; boardFinal = null; }
/** 행동 직전에 부른다 */
export function snapshot() {
  before = new Map();
  document.querySelectorAll<HTMLElement>("[data-e],[data-u]").forEach((el) => {
    const id = el.dataset.e ?? el.dataset.u!;
    if (!el.matches("button")) before.set(id, el.getBoundingClientRect());
  });
  const b = animBoard();
  boardBefore = b ? (b.classList.contains("anim") && boardFinal ? boardFinal : readCells(b)) : null;
}
export function enqueue(ev: V4Event[]) {
  queue.push(...ev);
}
/** 남은 연출 시간 (ms): 전투가 끝났을 때 보상 화면을 그만큼 늦춘다 */
export const remaining = () => Math.max(0, busyUntil - Date.now());

function rectOf(uid: string): DOMRect | undefined {
  const el = document.querySelector(sel(uid));
  return el ? el.getBoundingClientRect() : before.get(uid);
}
/** 연출은 화면 밖으로 삐져나가도 페이지 폭을 늘리지 않게 잘리는 층에 넣는다 */
function fxLayer(): HTMLElement {
  let l = document.querySelector<HTMLElement>(".fxl");
  if (!l) { l = document.createElement("div"); l.className = "fxl"; document.body.appendChild(l); }
  return l;
}
function spawn(cls: string, r: DOMRect | undefined, text: string, life: number, dy = 0.12) {
  const d = document.createElement("div");
  d.className = cls;
  d.textContent = text;
  if (r) Object.assign(d.style, { left: r.left + r.width / 2 + "px", top: r.top + r.height * dy + "px" });
  fxLayer().appendChild(d);
  setTimeout(() => d.remove(), life);
  return d;
}
function bump(uid: string, cls: string) {
  const el = document.querySelector<HTMLElement>(sel(uid));
  if (!el) return;
  el.classList.remove(cls);
  void el.offsetWidth;
  el.classList.add(cls);
}

/* ── 산판: 들어오기(날아와 쌓임) · 태워짐 · 밀려남. 칸은 자리를 바꿀 때 미끄러진다(FLIP) ── */
/** 산판 칸 안쪽 그리기 (화면마다 바꿀 수 있음: 실험판은 산가지 표기를 덧붙임) */
let cellInner: (n: string) => string = (n) => n;
export function setCellInner(f: (n: string) => string) { cellInner = f; }
const cellHTML = (c: Cell) => `<div class="bn ${c.cls}" data-fid="${c.id}">${cellInner(c.n)}</div>`;
function flip(board: HTMLElement, mutate: () => void) {
  const kids = [...board.querySelectorAll<HTMLElement>("[data-fid]")];
  const r0 = new Map(kids.map((k) => [k, k.getBoundingClientRect()]));
  mutate();
  for (const [k, r] of r0) {
    if (!k.isConnected) continue;
    const r1 = k.getBoundingClientRect();
    const dx = r.left - r1.left, dy = r.top - r1.top;
    if (dx || dy) k.animate?.([{ transform: `translate(${dx}px,${dy}px)` }, { transform: "none" }], { duration: 260, easing: "cubic-bezier(.2,.8,.3,1)" });
  }
}
function boardAdd(board: HTMLElement, id: number, n: number, enemy: boolean, src?: string) {
  if (!board.isConnected || board.querySelector(`[data-fid="${id}"]`)) return;
  const cell = document.createElement("div");
  cell.className = "bn fxnew" + (enemy ? " en" : "");
  cell.dataset.fid = String(id);
  cell.innerHTML = cellInner(String(n));
  flip(board, () => {
    const empty = board.querySelector(".bn.empty");
    if (empty) { board.insertBefore(cell, empty); empty.remove(); } else board.appendChild(cell);
  });
  const to = cell.getBoundingClientRect();
  const from = src ? rectOf(src) : undefined;
  if (from) {
    const dx = from.left + from.width / 2 - (to.left + to.width / 2), dy = from.top + from.height * 0.45 - (to.top + to.height / 2);
    cell.animate?.([{ transform: `translate(${dx}px,${dy}px) scale(.55)`, opacity: 0.4 }, { transform: "translate(0,-6px) scale(1.12)", opacity: 1, offset: 0.8 }, { transform: "none" }], { duration: 480, easing: "cubic-bezier(.3,.7,.3,1)" });
  } else cell.animate?.([{ transform: "scale(1.7)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 300, easing: "ease-out" });
}
function boardRemove(board: HTMLElement, id: number, how: "burn" | "push") {
  const cell = board.querySelector<HTMLElement>(`[data-fid="${id}"]`);
  if (!board.isConnected || !cell) return;
  const r = cell.getBoundingClientRect();
  const g = cell.cloneNode(true) as HTMLElement;
  g.classList.add("ghost");
  Object.assign(g.style, { position: "fixed", left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px", margin: "0" });
  fxLayer().appendChild(g);
  const kf = how === "burn"
    ? [{ transform: "none", opacity: 1, filter: "none" }, { transform: "scale(1.35)", opacity: 0.9, filter: "brightness(1.8) sepia(1) hue-rotate(-30deg) saturate(4)", offset: 0.35 }, { transform: "scale(.2) rotate(25deg)", opacity: 0, filter: "brightness(.4)" }]
    : [{ transform: "none", opacity: 1 }, { transform: "translateX(-36px) rotate(-12deg)", opacity: 0 }];
  const a = g.animate?.(kf, { duration: how === "burn" ? 520 : 420, easing: "ease-in", fill: "forwards" });
  setTimeout(() => g.remove(), 600);
  void a;
  flip(board, () => {
    cell.remove();
    const empty = document.createElement("div");
    empty.className = "bn empty";
    board.appendChild(empty);
  });
}
/** 노름꾼 동전 */
function coinFx(src: string, heads: boolean, text: string) {
  const r = rectOf(src);
  const d = spawn("coin", r, "?", 1500, 0.35);
  d.animate?.([
    { transform: "translate(-50%,-50%) translateY(0) rotateY(0)" },
    { transform: "translate(-50%,-50%) translateY(-80px) rotateY(900deg)", offset: 0.45 },
    { transform: `translate(-50%,-50%) translateY(0) rotateY(${heads ? 1800 : 1980}deg)` },
  ], { duration: 950, easing: "cubic-bezier(.3,.6,.4,1)", fill: "forwards" });
  sfx("roll");
  setTimeout(() => { d.textContent = heads ? "앞" : "뒤"; d.classList.add(heads ? "heads" : "tails"); d.animate?.([{ transform: "translate(-50%,-50%) scale(1.4)" }, { transform: "translate(-50%,-50%) scale(1)" }], { duration: 250, fill: "forwards" }); spawn(`pop ${heads ? "bad" : "good"} big`, r, text, 1100, 0.1); sfx(heads ? "hurt" : "skill"); }, 950);
}

/** 다시 그린 직후 부른다 */
/** mine: 적 턴 연출을 따로 보여 준 뒤라 "내 턴" 배너를 띄운다 */
/** rendered=false: 화면을 다시 그리지 않고 지금 화면 위에서 연출한다 (적 턴) */
export function flush(mine = false, rendered = true) {
  const ev = queue;
  queue = [];
  let t = 0;
  const at = (ms: number, f: () => void) => setTimeout(f, ms);
  // 산판 연출: 행동 직전 칸으로 되돌려 놓고 사건 순서대로 바꿔 간다. 끝나면 실제로 그린 칸으로
  const board = animBoard();
  const bev = ev.some((e) => (e.t === "add" && e.id !== undefined) || (e.t === "burn" && e.id !== undefined) || e.t === "push" || e.t === "mirror");
  let boardDone: (() => void) | null = null;
  if (board && boardBefore && bev) {
    const finalHTML = rendered ? board.innerHTML : null;
    boardFinal = rendered ? readCells(board) : null;
    const size = board.children.length;
    board.innerHTML = boardBefore.map(cellHTML).join("") + '<div class="bn empty"></div>'.repeat(Math.max(0, size - boardBefore.length));
    board.classList.add("anim");
    boardDone = () => { if (!board.isConnected) return; if (finalHTML !== null) board.innerHTML = finalHTML; board.classList.remove("anim"); boardFinal = null; };
  } else boardDone = null;
  boardBefore = null; // 한 번 쓰면 버린다 (다음 행동 직전에 다시 찍음)
  const B = boardDone ? board : null;
  let rolled = false, burned = false, placed = false, enemyTurn = false;
  for (const e of ev) {
    switch (e.t) {
      case "hit": {
        const enemySide = e.src.startsWith("e");
        if (enemySide && !enemyTurn) {
          enemyTurn = true;
          at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); });
          t += 450;
        }
        const big = Math.abs(e.v) >= 8;
        at(t, () => {
          spawn(`pop ${enemySide ? "bad" : "good"}${big ? " big" : ""}`, rectOf(e.target), e.v < 0 ? `−${-e.v}` : `÷${e.v}`, 1000);
          bump(e.target, big ? "shake" : "bump");
          const dv = document.querySelector(`${sel(e.target)} .def`);
          if (dv) dv.textContent = String(e.def);
          sfx(enemySide ? "hurt" : "hit");
          if (big && !enemySide) try { navigator.vibrate?.(40); } catch { /* 미지원 */ }
        });
        t += enemySide ? 380 : 260;
        break;
      }
      case "evade":
        at(t, () => { spawn("pop miss", rectOf(e.target), `회피!`, 900); sfx("miss"); bump(e.target, "bump"); });
        t += 300;
        break;
      case "miss":
        if (e.src.startsWith("e")) {
          if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
          at(t, () => { spawn("pop miss", rectOf(e.target), `${e.v} 빗나감`, 900); sfx("miss"); });
          t += 300;
        } else if (!e.src.startsWith("u")) {
          at(t, () => { spawn("pop miss", rectOf(e.target), `${e.v} 빗나감`, 900); sfx("miss"); });
          t += 200;
        }
        break;
      case "blocked":
        at(t, () => { spawn("pop shield", rectOf(e.target), `🛡 ${e.v}`, 900); sfx("deny"); });
        t += 300;
        break;
      case "kill":
        at(t, () => {
          const r = before.get(e.target) ?? rectOf(e.target);
          spawn("stamp", r, e.target.startsWith("e") ? "破" : "倒", 900, 0.5);
          document.querySelector<HTMLElement>(sel(e.target))?.classList.add("gone");
          sfx("kill");
          try { navigator.vibrate?.(e.target.startsWith("e") ? 60 : [60, 40, 60]); } catch { /* 미지원 */ }
        });
        t += 420;
        break;
      case "commander":
        at(t, () => { spawn("hurtflash", undefined, "", 900); sfx("hurt"); try { navigator.vibrate?.(120); } catch { /* 미지원 */ } });
        t += 450;
        break;
      case "heal":
        at(t, () => { spawn("pop good", rectOf(e.target), `→ ${e.def}`, 900); bump(e.target, "bump"); sfx("skill"); });
        t += 250;
        break;
      case "eroll":
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
        at(t, () => { spawn(`edrop${e.rage ? " rage" : ""}`, rectOf(e.src), String(e.v), 1400, 0.5); sfx("roll"); });
        t += 650;
        break;
      case "rage":
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
        at(t, () => { spawn("pop bad big", rectOf(e.src), "🔥 분노!", 1000); bump(e.src, "shake"); sfx("hurt"); try { navigator.vibrate?.([30, 30, 30]); } catch { /* 미지원 */ } });
        t += 450;
        break;
      case "roll": rolled = true; break;
      case "burn":
        burned = true;
        if (B && e.id !== undefined) { const id = e.id; at(t, () => boardRemove(B, id, "burn")); t += 200; }
        break;
      case "push":
        if (B) { const id = e.id; at(t, () => boardRemove(B, id, "push")); t += 160; }
        break;
      case "add":
        placed = true;
        if (B && e.id !== undefined) { const { id, n, src } = e; at(t, () => boardAdd(B, id, n, e.from === "enemy", src)); t += src?.startsWith("e") ? 380 : 130; }
        break;
      case "coin": {
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
        const { src, heads, mul, def, same } = e;
        at(t, () => coinFx(src, heads, heads ? (same ? "앞면 · 이미 최대 방어 수" : `앞면 · 방어 수 ×${mul}`) : "뒷면 · 내 AP +1"));
        at(t + 1000, () => { if (heads && !same) { const dv = document.querySelector(`${sel(src)} .def`); if (dv) dv.textContent = String(def); bump(src, "shake"); } });
        t += 1200;
        break;
      }
      case "mirror": {
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
        const { id, to, by } = e;
        at(t, () => {
          spawn("pop bad", rectOf(by), "🪞 거울", 900);
          const cell = B?.querySelector<HTMLElement>(`[data-fid="${id}"]`);
          if (!cell) return;
          cell.animate?.([{ transform: "rotateY(0)" }, { transform: "rotateY(90deg)", offset: 0.5 }, { transform: "rotateY(0)" }], { duration: 520, easing: "ease-in-out" });
          setTimeout(() => { cell.innerHTML = cellInner(String(to)); cell.classList.add("fxnew"); }, 260);
          sfx("skill");
        });
        t += 600;
        break;
      }
      case "summon":
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
        at(t, () => { spawn("pop bad big", rectOf(e.src), "📯 소환!", 1000); bump(e.src, "shake"); sfx("hurt"); });
        t += 500;
        break;
      case "immune":
        at(t, () => { spawn("pop miss", rectOf(e.target), `${e.v} 면역`, 900); bump(e.target, "bump"); sfx("deny"); });
        t += 300;
        break;
      case "grow":
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 차례", 700); sfx("turn"); }); t += 450; }
        at(t, () => { spawn("pop bad big", rectOf(e.target), `×${e.mul}`, 1000); const dv = document.querySelector(`${sel(e.target)} .def`); if (dv) dv.textContent = String(e.def); bump(e.target, "shake"); sfx("hurt"); });
        t += 450;
        break;
    }
  }
  if (boardDone) { const f = boardDone; at(t + 120, f); }
  if (burned) at(0, () => sfx("burn"));
  else if (placed && !rolled) at(0, () => sfx("place"));
  if (rolled) {
    at(t, () => {
      document.querySelectorAll<HTMLElement>(".rolls button").forEach((b) => { b.classList.remove("dicein"); void b.offsetWidth; b.classList.add("dicein"); });
      sfx("roll");
      if (enemyTurn || mine) spawn("banner mine", undefined, "내 차례", 600);
    });
    t += 300;
  }
  busyUntil = Date.now() + t;
}
