/** 토스트·피해 팝업·도장 등 최소 연출 */
let toastTimer = 0;
export function toast(msg: string) {
  const t = document.getElementById("toast")!;
  t.textContent = msg;
  t.classList.add("on");
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.classList.remove("on"), 1600);
}

export const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));

function rectOf(uid: string): DOMRect | null {
  const el = document.querySelector(`[data-uid="${uid}"]`);
  return el ? el.getBoundingClientRect() : null;
}

function spawn(cls: string, style: Partial<CSSStyleDeclaration>, text: string, life: number) {
  const d = document.createElement("div");
  d.className = cls;
  d.textContent = text;
  Object.assign(d.style, style);
  document.body.appendChild(d);
  setTimeout(() => d.remove(), life);
}

/** 대상 위에 번쩍임과 숫자 팝업 */
export function popAt(uid: string, text: string, kind: "hit" | "miss" | "good") {
  const r = rectOf(uid);
  if (!r) return;
  if (kind !== "good")
    spawn(`flash ${kind}`, { left: r.left + "px", top: r.top + "px", width: r.width + "px", height: r.height + "px" }, "", 750);
  spawn(`pop ${kind}`, { left: r.left + r.width / 2 + "px", top: r.top + r.height / 2 + "px" }, text, 1050);
}

/** 지휘관 피격: 화면 전체가 붉게 번쩍이고 (지원 기기면) 짧게 진동 */
export function hurtFlash(dmg: number) {
  spawn("hurtflash", {}, "", 900);
  try {
    navigator.vibrate?.(dmg >= 2 ? [80, 60, 120] : 90);
  } catch {
    /* 진동 미지원 */
  }
}

/** 명중 시 도장 */
export function stampAt(uid: string) {
  const r = rectOf(uid);
  if (!r) return;
  spawn("stamp", { left: r.left + r.width * 0.7 + "px", top: r.top + 40 + "px" }, "中", 820);
}
