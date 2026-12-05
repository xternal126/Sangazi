/**
 * 화면 전환. M3: 타이틀 → 연습 전투 선택 → 전투 → 결과. (지도·보상·저장은 M4)
 */
import "./style.css";
import { createBattle } from "../core/battle";
import type { BattleState, CardInstance } from "../core/types";
import { CONTENT, ENCOUNTERS, STARTER_DECK } from "../data";
import { runBattleScreen } from "./battle";
import { renderCalc } from "./calc";
import { emblemSVG, RED } from "./svg";

const app = document.getElementById("app")!;
const ov = document.getElementById("ov")!;
const C = CONTENT;

type DeckKind = "starter" | "all";
let deckKind: DeckKind = "starter";

const KIND_LABEL: Record<string, string> = { early: "초반 전투", late: "후반 전투", elite: "☠ 정예", boss: "👑 보스" };

function deckIds(): string[] {
  return deckKind === "starter" ? STARTER_DECK : Object.keys(C.cards);
}

function title() {
  ov.style.display = "none";
  app.innerHTML = `<h1>算 산가지결투</h1><div class="sub">약수로 자물쇠를 여는 덱빌딩 로그라이크</div>
  <button class="big" data-a="practice">연습 전투</button>
  <button class="big ghost" data-a="rules">규칙</button>
  <button class="big ghost" data-a="calc">판정 계산기</button>
  <div class="hint" style="text-align:center;margin-top:24px">M3 시험판 · 지도와 원정은 다음 단계에서</div>`;
  app.onclick = (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
    if (a === "practice") practice();
    else if (a === "rules") rules();
    else if (a === "calc") renderCalc(app, title);
  };
}

function practice() {
  const groups = Object.entries(ENCOUNTERS) as [string, string[][]][];
  const rows = groups
    .flatMap(([kind, list]) =>
      list.map((enc, i) => {
        const ems = enc.map((id) => `<span>${emblemSVG(C.enemies[id].def, RED)}</span>`).join("");
        const defs = enc.map((id) => C.enemies[id].def).join(" · ");
        const names = enc.map((id) => C.enemies[id].name).join(", ");
        return `<button class="enc" data-a="go" data-k="${kind}" data-i="${i}"><span class="ems">${ems}</span>
          <span><span class="k">${KIND_LABEL[kind] ?? kind}</span><br><span class="d">${defs}</span><br><span class="hint">${names}</span></span></button>`;
      }),
    )
    .join("");
  app.innerHTML = `<div class="bar"><span>연습 전투</span><button class="ghost" data-a="back">타이틀</button></div>
  <div class="zl">덱</div>
  <div class="seg"><button data-a="deck" data-d="starter" class="${deckKind === "starter" ? "on" : "ghost"}">시작 덱 ${STARTER_DECK.length}장</button>
  <button data-a="deck" data-d="all" class="${deckKind === "all" ? "on" : "ghost"}">모든 카드 ${Object.keys(C.cards).length}장</button></div>
  <div class="zl">상대 (숫자는 방어 수)</div>${rows}`;
  app.onclick = (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!el) return;
    if (el.dataset.a === "back") title();
    else if (el.dataset.a === "deck") {
      deckKind = el.dataset.d as DeckKind;
      practice();
    } else if (el.dataset.a === "go") startBattle(el.dataset.k!, +el.dataset.i!);
  };
}

function startBattle(kind: string, i: number) {
  const enc = (ENCOUNTERS as Record<string, string[][]>)[kind][i];
  const deck: CardInstance[] = deckIds().map((id, n) => ({ uid: n + 1, id }));
  const { state, events } = createBattle(C, {
    deck,
    enemies: enc,
    commander: { hp: 30, maxHp: 30 },
    seed: (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0,
  });
  window.scrollTo(0, 0);
  runBattleScreen(app, ov, {
    content: C,
    state,
    title: KIND_LABEL[kind] ?? kind,
    initialEvents: events,
    onEnd: (s) => result(s, kind, i),
  });
}

function result(s: BattleState, kind: string, i: number) {
  ov.style.display = "none";
  const win = s.phase === "won";
  app.innerHTML = `<h1>${win ? "🏆 승리" : "💀 패배"}</h1>
  <div class="panel">${s.turn}턴 · 지휘관 ❤ ${Math.max(0, s.commander.hp)}/${s.commander.maxHp}<br>파괴된 아군 ${s.exhaust.filter((k) => C.cards[k.id].type === "unit").length}</div>
  <button class="big" data-a="again">다시 하기</button>
  <button class="big ghost" data-a="practice">다른 상대</button>
  <button class="big ghost" data-a="title">타이틀</button>`;
  window.scrollTo(0, 0);
  app.onclick = (e) => {
    const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
    if (a === "again") startBattle(kind, i);
    else if (a === "practice") practice();
    else if (a === "title") title();
  };
}

function rules() {
  const R = C.rules;
  app.innerHTML = `<h2>규칙</h2><div class="panel rules">
  <b>명중</b>: 공격 유닛의 주사위 <b>합</b>이 대상 <b>방어 수의 약수</b>면 명중. 방어 수가 크다고 단단한 게 아니라, 약수가 적을수록(소수일수록) 맞히기 어렵습니다. 1은 모든 수의 약수입니다.<br>
  <b>크기</b>: 주사위는 작을수록 잘 맞힙니다. 비싼 유닛일수록 작은 주사위와 단단한 방어 수를 가집니다.<br>
  <b>EP</b>: 매 턴 ${R.epStart}부터 1씩 늘어 최대 ${R.epCap}. 출격은 코스트만큼, 공격 ${R.attackCost}, 퇴각 ${R.retreatCost}.<br>
  <b>턴</b>: 매 턴 ${R.drawPerTurn}장을 뽑고, 턴 종료 시 손패는 버림 더미로. 진영의 유닛은 남습니다 (최대 ${R.fieldSize}).<br>
  <b>적 의도</b>: 적은 가장 맞히기 쉬운 내 유닛을 노립니다. 진영이 비었거나 맞힐 유닛이 없으면 지휘관을 직격합니다 (도발 유닛이 있으면 예외).<br>
  <b>보기</b>: 내 유닛을 탭하면 적마다 명중 확률과 약수가 보입니다. <span style="color:var(--green)">초록</span>은 사정거리 안, <span style="color:var(--gold)">금색</span>은 판정 변환으로 늘어난 수.</div>
  <button class="big" data-a="back">돌아가기</button>`;
  app.onclick = (e) => {
    if ((e.target as HTMLElement).closest("[data-a=back]")) title();
  };
}

title();
