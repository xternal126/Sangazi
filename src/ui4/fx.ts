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

const sel = (uid: string) => (uid.startsWith("e") ? `[data-e="${uid}"]` : `[data-u="${uid}"]`);

/** 행동 직전에 부른다 */
export function snapshot() {
  before = new Map();
  document.querySelectorAll<HTMLElement>("[data-e],[data-u]").forEach((el) => {
    const id = el.dataset.e ?? el.dataset.u!;
    if (!el.matches("button")) before.set(id, el.getBoundingClientRect());
  });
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

/** 다시 그린 직후 부른다 */
/** mine: 적 턴 연출을 따로 보여 준 뒤라 "내 턴" 배너를 띄운다 */
export function flush(mine = false) {
  const ev = queue;
  queue = [];
  let t = 0;
  const at = (ms: number, f: () => void) => setTimeout(f, ms);
  let rolled = false, burned = false, placed = false, enemyTurn = false;
  for (const e of ev) {
    switch (e.t) {
      case "hit": {
        const enemySide = e.src.startsWith("e");
        if (enemySide && !enemyTurn) {
          enemyTurn = true;
          at(t, () => { spawn("banner", undefined, "적 턴", 700); sfx("turn"); });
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
          if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 턴", 700); sfx("turn"); }); t += 450; }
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
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 턴", 700); sfx("turn"); }); t += 450; }
        at(t, () => { spawn(`edrop${e.rage ? " rage" : ""}`, rectOf(e.src), String(e.v), 1400, 0.5); sfx("roll"); });
        t += 650;
        break;
      case "rage":
        if (!enemyTurn) { enemyTurn = true; at(t, () => { spawn("banner", undefined, "적 턴", 700); sfx("turn"); }); t += 450; }
        at(t, () => { spawn("pop bad big", rectOf(e.src), "🔥 분노!", 1000); bump(e.src, "shake"); sfx("hurt"); try { navigator.vibrate?.([30, 30, 30]); } catch { /* 미지원 */ } });
        t += 450;
        break;
      case "roll": rolled = true; break;
      case "burn": burned = true; break;
      case "add": placed = true; break;
    }
  }
  if (burned) at(0, () => sfx("burn"));
  else if (placed && !rolled) at(0, () => sfx("place"));
  if (rolled) {
    at(t, () => {
      document.querySelectorAll<HTMLElement>(".rolls button").forEach((b) => { b.classList.remove("dicein"); void b.offsetWidth; b.classList.add("dicein"); });
      sfx("roll");
      if (enemyTurn || mine) spawn("banner mine", undefined, "내 턴", 600);
    });
    t += 300;
  }
  busyUntil = Date.now() + t;
}
