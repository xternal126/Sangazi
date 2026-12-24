/**
 * 화면 고르기: 옛 UI(한지)와 새 UI(옻칠). 게임 상태·저장은 같고 그리는 방식만 다르다.
 * 두 스타일시트는 클래스 이름이 겹치므로 글자로 들고 있다가 고른 것 하나만 <style>에 넣는다.
 */
import paperCss from "./style.css?inline";
import lacquerCss from "./lacquer/style.css?inline";
import { BattleScreenOpts, runBattleScreen } from "./battle";
import { runLacquerBattle } from "./lacquer/battle";

export type Skin = "old" | "new";
export const SKIN_KEY = "sangazi_ui";

let cur: Skin = "old";
try {
  if (localStorage.getItem(SKIN_KEY) === "new") cur = "new";
} catch {
  /* 저장소를 못 쓰는 환경 */
}

const styleEl = document.createElement("style");
document.head.appendChild(styleEl);

function apply() {
  styleEl.textContent = cur === "new" ? lacquerCss : paperCss;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", cur === "new" ? "#14110d" : "#efe6d3");
}
apply();

export const skin = (): Skin => cur;

export function setSkin(v: Skin) {
  cur = v;
  try {
    localStorage.setItem(SKIN_KEY, v);
  } catch {
    /* 저장 불가: 이번 실행에만 적용 */
  }
  apply();
}

/** 고른 화면으로 전투를 연다 */
export function runBattle(app: HTMLElement, ov: HTMLElement, o: BattleScreenOpts) {
  (cur === "new" ? runLacquerBattle : runBattleScreen)(app, ov, o);
}
