/**
 * UI 실험판: 화면이 어떻게 움직이는지만 보는 짧은 원정.
 * 타이틀 → 1층(전투 둘 중 하나) → 보상 → 2층(전투·정예·휴식) → 보상 → 3층(전투·정예) → 보상 → 4층 우두머리 → 결과.
 * 규칙·로스터는 체험판(산판의 긴장)과 같다. 저장하지 않는다.
 */
import "./lab.css";
import { createBattle } from "../core/battle";
import { createRng, nextInt, Rng } from "../core/rng";
import { rollCards } from "../core/run";
import type { CardInstance } from "../core/types";
import { buildContent, P_OPTS } from "../data/tension";
import { toast } from "../ui/fx";
import { setSound, sfx, soundOn, unlockAudio } from "../ui/sfx";
import { runLabBattle, BattleKind } from "./battle";
import { fullCard, lockHTML, miniCard, RED } from "./view";

const C = buildContent(P_OPTS);
const app = document.getElementById("app")!;
const ov = document.getElementById("ov")!;

for (const ev of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) document.addEventListener(ev, unlockAudio, true);
document.addEventListener(
  "click",
  (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b && !b.disabled && b.dataset.a !== "sound") sfx("tap");
  },
  true,
);

/* ---------- 짧은 원정 상태 ---------- */

type DoorKind = BattleKind | "rest";
interface Door {
  kind: DoorKind;
  enemies?: string[];
}
interface Lab {
  rng: Rng;
  deck: CardInstance[];
  nextUid: number;
  hp: number;
  maxHp: number;
  floor: number; // 0부터
  picked: DoorKind[];
  wins: number;
}
let L: Lab;
const F = C.floors[0];
const FLOORS: Door[][] = [
  [{ kind: "battle", enemies: F.early[0] }, { kind: "battle", enemies: F.early[1] }],
  [{ kind: "battle", enemies: F.late[0] }, { kind: "elite", enemies: F.elite[0] }, { kind: "rest" }],
  [{ kind: "battle", enemies: F.late[1] }, { kind: "elite", enemies: F.elite[1] }],
  [{ kind: "boss", enemies: F.boss[0] }],
];
const DOOR = {
  battle: { ic: "⚔", name: "전투", cls: "" },
  elite: { ic: "☠", name: "정예", cls: "elite" },
  boss: { ic: "👑", name: "우두머리", cls: "boss" },
  rest: { ic: "🔥", name: "휴식", cls: "rest" },
};

type Handlers = Record<string, (el: HTMLElement) => void>;
function show(html: string, h: Handlers) {
  ov.style.display = "none";
  document.body.className = "";
  app.innerHTML = html;
  app.onclick = (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!el || (el as HTMLButtonElement).disabled) return;
    h[el.dataset.a!]?.(el);
  };
  window.scrollTo(0, 0);
}
function openOv(html: string) {
  ov.innerHTML = `<div class="box">${html}<button class="wide ghost" data-a="closeOv">닫기</button></div>`;
  ov.style.display = "block";
  ov.scrollTop = 0;
  ov.onclick = (e) => {
    if ((e.target as HTMLElement).closest("[data-a=closeOv]")) ov.style.display = "none";
  };
}

const hudHTML = (mid: string) =>
  `<div class="hud"><span class="hp"><span class="heart">❤</span>${L.hp}<small>/${L.maxHp}</small></span><span class="mid"><b>${mid}</b>실험판</span>
  <button class="ghost" data-a="deck">덱 ${L.deck.length}</button><button class="ghost" data-a="title">☰</button></div>`;
const commonH: Handlers = {
  deck: () => openOv(`<h2>덱 ${L.deck.length}장</h2><div class="pilegrid">${L.deck.map((k) => miniCard(C, k)).join("")}</div>`),
  title: () => {
    if (confirm("타이틀로 돌아갈까요?")) title();
  },
};

/* ---------- 타이틀 ---------- */

let hpChoice = 8;

/** 산가지 그림: 가로·세로 막대가 떨어져 쌓인다 (5를 뜻하는 가로대 + 세로 3개 = 8 처럼) */
function rodsArt(): string {
  const rods: string[] = [];
  const v = [40, 62, 84, 106];
  v.forEach((x, i) => rods.push(`<line x1="${x}" y1="40" x2="${x}" y2="120" style="animation-delay:${0.1 + i * 0.12}s"/>`));
  rods.push(`<line class="r" x1="28" y1="30" x2="118" y2="30" style="animation-delay:.65s"/>`);
  [60, 85, 110].forEach((y, i) => rods.push(`<line x1="140" y1="${y}" x2="185" y2="${y}" style="animation-delay:${0.8 + i * 0.12}s"/>`));
  return `<svg class="rodsart" viewBox="0 0 200 150">${rods.join("")}</svg>`;
}

function title() {
  show(
    `<div class="title">${rodsArt()}
      <h1>산가지결투</h1><div class="tag">약수로 자물쇠를 여는 덱빌딩</div>
      <div class="menu">
        <button class="pri wide" data-a="start">원정 시작</button>
        <div class="seg"><button data-a="hp" data-v="30" class="${hpChoice === 30 ? "on" : ""}">❤ 30 넉넉히</button><button data-a="hp" data-v="8" class="${hpChoice === 8 ? "on" : ""}">❤ 8 보통</button></div>
        <button class="wide ghost" data-a="sound">효과음 ${soundOn() ? "켜짐 🔊" : "꺼짐 🔇"}</button>
      </div>
      <div class="lab">UI 실험판 · 4층짜리 짧은 원정 (저장 안 됨)<br>전투 규칙·카드는 체험판과 같음<br>빌드 ${typeof __BUILD__ === "string" ? __BUILD__ : "개발"}</div></div>`,
    {
      start: () => newLab(),
      hp: (el) => {
        hpChoice = +el.dataset.v!;
        title();
      },
      sound: () => {
        setSound(!soundOn());
        sfx("tap");
        title();
      },
    },
  );
}

function newLab() {
  const seed = (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0;
  L = { rng: createRng(seed), deck: C.run.starterDeck.map((id, i) => ({ uid: i + 1, id })), nextUid: C.run.starterDeck.length + 1, hp: hpChoice, maxHp: hpChoice, floor: 0, picked: [], wins: 0 };
  floorScreen();
}

/* ---------- 층 선택 ---------- */

function towerHTML(): string {
  return `<div class="tower">${FLOORS.map((fl, i) => {
    const cls = i < L.floor ? "done" : i === L.floor ? "now" : "";
    const ic = i < L.floor ? DOOR[L.picked[i]].ic : i === FLOORS.length - 1 ? "👑" : String(i + 1);
    return (i ? `<span class="ln ${i <= L.floor ? "done" : ""}"></span>` : "") + `<span class="fl ${cls}">${ic}</span>`;
  }).join("")}</div>`;
}

function doorHTML(d: Door, i: number): string {
  const m = DOOR[d.kind];
  let body: string;
  if (d.kind === "rest") body = `<div class="rw">지휘관 생명 <b>+${Math.ceil(L.maxHp * 0.3)}</b> 회복 · 카드 보상 없음</div>`;
  else {
    const ems = d.enemies!.map((id) => `<span class="em">${lockHTML(C.enemies[id].def, RED)}${C.enemies[id].name}</span>`).join("");
    const rw = d.kind === "elite" ? "보상: <b>고급·희귀 카드</b> 확률 높음 · 적이 강함" : d.kind === "boss" ? "보상: <b>희귀 카드</b> · 원정의 끝" : "보상: 카드 1장";
    body = `<div class="ems">${ems}</div><div class="rw">${rw}</div>`;
  }
  return `<button class="door ${m.cls}" data-a="door" data-i="${i}"><span class="ic">${m.ic}<small>${m.name}</small></span><span class="bd"><span class="ttl">${
    d.kind === "rest" ? "모닥불" : d.enemies!.map((id) => C.enemies[id].def).join(" · ")
  }</span>${body}</span></button>`;
}

function floorScreen() {
  const doors = FLOORS[L.floor];
  const last = L.floor === FLOORS.length - 1;
  show(
    `${hudHTML(`${L.floor + 1}층`)}${towerHTML()}
    <div class="h2">${last ? "마지막 층" : `${L.floor + 1}층 · 갈림길`}</div>
    <div class="sub2">${last ? "우두머리가 기다립니다" : "갈 길을 고르세요 · 큰 숫자는 적의 방어 수"}</div>
    ${doors.map(doorHTML).join("")}`,
    {
      ...commonH,
      door: (el) => {
        const d = doors[+el.dataset.i!];
        L.picked[L.floor] = d.kind;
        if (d.kind === "rest") return restScreen();
        battle(d);
      },
    },
  );
}

function restScreen() {
  const heal = Math.min(L.maxHp - L.hp, Math.ceil(L.maxHp * 0.3));
  L.hp += heal;
  show(
    `${hudHTML(`${L.floor + 1}층`)}<div class="result"><div class="big" style="color:var(--jade);font-size:60px">🔥</div><div class="h2">모닥불</div>
    <div class="panel">지휘관 생명 <b style="color:var(--jade)">+${heal}</b> → ❤ ${L.hp}/${L.maxHp}</div><button class="pri wide" data-a="next">다음 층으로</button></div>`,
    { ...commonH, next: () => nextFloor() },
  );
}

function nextFloor() {
  L.floor++;
  if (L.floor >= FLOORS.length) return endScreen(true);
  floorScreen();
}

/* ---------- 전투 ---------- */

function battle(d: Door) {
  const kind = d.kind as BattleKind;
  const { state, events } = createBattle(C, {
    deck: L.deck,
    enemies: d.enemies!,
    commander: { hp: L.hp, maxHp: L.maxHp },
    seed: nextInt(L.rng, 2 ** 30),
  });
  ov.style.display = "none";
  window.scrollTo(0, 0);
  runLabBattle(app, ov, {
    content: C,
    state,
    kind,
    floorLabel: `${L.floor + 1}층 ${DOOR[kind].name}`,
    initialEvents: events,
    onEnd: (s) => {
      L.hp = Math.max(0, s.commander.hp);
      if (s.phase !== "won") return endScreen(false);
      L.wins++;
      rewardScreen(kind);
    },
    onMenu: () => {
      ov.innerHTML = `<div class="box"><h2>메뉴</h2><button class="pri wide" data-a="close">계속하기</button>
        <button class="wide" data-a="win">이 전투 이긴 것으로 (실험용)</button><button class="ghost wide" data-a="quit">타이틀로</button></div>`;
      ov.style.display = "block";
      const prev = ov.onclick;
      ov.onclick = (e) => {
        const a = (e.target as HTMLElement).closest<HTMLElement>("[data-a]")?.dataset.a;
        if (a === "close") {
          ov.style.display = "none";
          ov.onclick = prev;
        }
        if (a === "quit") title();
        if (a === "win") {
          L.hp = Math.max(0, state.commander.hp);
          L.wins++;
          rewardScreen(kind);
        }
      };
    },
  });
}

/* ---------- 보상 ---------- */

function rewardScreen(kind: BattleKind) {
  const cards = rollCards(C, L.rng, 3, kind === "battle" ? "normal" : kind);
  let pick = -1;
  const draw = () =>
    show(
      `${hudHTML(`${L.floor + 1}층`)}
      <div class="h2" style="margin-top:14px">${kind === "elite" ? "☠ 정예 격파" : kind === "boss" ? "👑 우두머리 격파" : "승리"}</div>
      <div class="sub2">카드 1장을 골라 덱에 넣으세요</div>
      ${cards.map((id, i) => fullCard(C, id, pick === i ? "picked" : "", ` data-a="pick" data-i="${i}"`)).join("")}
      <button class="pri wide" data-a="take" ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "카드를 고르세요" : `「${C.cards[cards[pick]].name}」 넣기`}</button>
      <button class="ghost wide" data-a="skip">건너뛰기</button>`,
      {
        ...commonH,
        pick: (el) => {
          pick = +el.dataset.i!;
          draw();
        },
        take: () => {
          L.deck.push({ uid: L.nextUid++, id: cards[pick] });
          toast(`${C.cards[cards[pick]].name} 추가`);
          nextFloor();
        },
        skip: () => nextFloor(),
      },
    );
  draw();
}

/* ---------- 결과 ---------- */

function endScreen(win: boolean) {
  show(
    `<div class="result"><div class="big ${win ? "win" : "lose"}">${win ? "完 승리" : "敗 패배"}</div>
    <div class="sub2">${win ? "짧은 원정을 마쳤습니다" : `${L.floor + 1}층에서 쓰러졌습니다`}</div>
    ${towerHTML()}
    <div class="panel">이긴 전투 ${L.wins} · 덱 ${L.deck.length}장 · 남은 생명 ${L.hp}/${L.maxHp}</div>
    <button class="pri wide" data-a="again">다시 하기</button><button class="ghost wide" data-a="title">타이틀</button></div>`,
    { again: () => newLab(), title: () => title() },
  );
}

title();
