/**
 * 화면 전환. 원정(지도·전투·보상·상점·휴식)과 연습 전투, 도감, 규칙, 판정 계산기.
 * 상태는 core의 RunState 하나이며 바뀔 때마다 localStorage에 저장한다.
 */
import { createBattle } from "../core/battle";
import { costLabel } from "../core/board";
import { hitProb } from "../core/judge";
import {
  buy, canRemove, commandCheck, continueEndless, currentNode, difficultyOf, enterNode, finishBattle, hasUpgrades, leaveShop, modResult, ModOp, newRun,
  reachable, removeCard, replaceOptions, restHeal, restHealAmount, restModify, restUpgrade, RunState, shopModify, shopUpgrade, takeReward, unitCost,
  upgradeTo,
} from "../core/run";
import { loadRun, SAVE_KEY, serializeRun } from "../core/save";
import type { CardInstance, Encounters, NodeType, UnitCardDef } from "../core/types";
import { CONTENT, TEST_DECK } from "../data";
import { buildContent, P_OPTS, TENSION_TEST_DECK } from "../data/tension";
import { runBattle, setSkin, skin, Skin } from "./skin";
import { doorHTML, fullCard, rodsArt } from "./lacquer/view";
import { runTutorial, tutorialDone } from "./tutorial";
import { renderCalc } from "./calc";
import { cardHTML, sortCards } from "./cardview";
import { toast } from "./fx";
import { setSound, sfx, soundOn, unlockAudio } from "./sfx";
import { emblemSVG, RED } from "./svg";
import { pct, richText } from "./text";

const app = document.getElementById("app")!;
const ov = document.getElementById("ov")!;
/** 체험판 (산판의 긴장): 로스터와 저장을 따로 쓴다 */
const TENSION = typeof __VARIANT__ === "string" && __VARIANT__ === "tension";
const C = TENSION ? buildContent(P_OPTS) : CONTENT;
const TEST = TENSION ? TENSION_TEST_DECK : TEST_DECK;
const KEY = TENSION ? SAVE_KEY + "_tension" : SAVE_KEY;

let run: RunState | null = null;

/** 카드 크기 맞추기: 같은 묶음(손패·도감·보상·상점)의 카드를 가장 큰 카드 높이로 */
function equalizeCards() {
  const groups = new Map<Element | string, HTMLElement[]>();
  document.querySelectorAll<HTMLElement>(".cc").forEach((el) => {
    // 손패는 전부 같게, 그 밖(도감·보상·상점)은 유닛끼리·주문끼리 같게
    const hand = el.closest(".hand");
    const g = hand ?? `${el.closest("#ov") ? "ov" : "app"}:${el.classList.contains("unit") ? "u" : "s"}`;
    if (!groups.has(g)) groups.set(g, []);
    groups.get(g)!.push(el);
  });
  for (const els of groups.values()) {
    for (const el of els) el.style.minHeight = "";
    const h = Math.max(...els.map((el) => el.offsetHeight));
    for (const el of els) el.style.minHeight = h + "px";
  }
}
// 모바일은 첫 탭 뒤에만 소리를 낼 수 있다. 버튼을 누를 때 짧은 소리
for (const ev of ["pointerdown", "pointerup", "touchend", "click", "keydown"]) document.addEventListener(ev, unlockAudio, true);
document.addEventListener(
  "click",
  (e) => {
    const b = (e.target as HTMLElement).closest("button");
    if (b && !b.disabled && b.dataset.a !== "sound") sfx("tap");
  },
  true,
);

let eqQueued = false;
new MutationObserver(() => {
  if (eqQueued) return;
  eqQueued = true;
  requestAnimationFrame(() => {
    eqQueued = false;
    equalizeCards();
  });
}).observe(document.body, { childList: true, subtree: true });

/* ---------- 저장 ---------- */

function save() {
  if (!run) return;
  try {
    localStorage.setItem(KEY, serializeRun(run));
  } catch {
    /* 저장소를 못 쓰는 환경: 저장 없이 진행 */
  }
}
function loadSaved(): RunState | null {
  try {
    return loadRun(C, localStorage.getItem(KEY));
  } catch {
    return null;
  }
}
function hasLiveSave(): boolean {
  const r = loadSaved();
  return !!r && r.screen !== "won" && r.screen !== "lost";
}

/* ---------- 공용 ---------- */

type Handlers = Record<string, (el: HTMLElement) => void>;
function bind(root: HTMLElement, h: Handlers) {
  root.onclick = (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>("[data-a]");
    if (!el || (el as HTMLButtonElement).disabled) return;
    h[el.dataset.a!]?.(el);
  };
}
function openOv(html: string, h: Handlers = {}) {
  ov.innerHTML = `<div class="box">${html}<button class="big ghost" data-a="closeOv">닫기</button></div>`;
  ov.style.display = "block";
  ov.scrollTop = 0;
  bind(ov, { closeOv: closeOv, ...h });
}
function closeOv() {
  ov.style.display = "none";
  ov.innerHTML = "";
}
function show(html: string, h: Handlers) {
  closeOv();
  document.body.className = "";
  app.innerHTML = html;
  bind(app, h);
  window.scrollTo(0, 0);
}

const ICON: Record<NodeType, string> = { battle: "⚔", elite: "☠", shop: "💰", rest: "🔥", boss: "👑" };
const KIND_LABEL: Record<string, string> = { battle: "전투", early: "초반 전투", late: "후반 전투", elite: "☠ 정예", boss: "👑 보스" };

const floorLabel = () =>
  difficultyOf(C, run!.difficulty).name + " " + (run!.floor > C.floors.length ? `∞${run!.floor}층` : `${run!.floor}/${C.floors.length}층`);
const commandLabel = () => `⚑${unitCost(C, run!.deck)}/${run!.command}`;
const topBar = () =>
  `<div class="bar"><span>${floorLabel()}</span><span>❤ ${run!.hp}/${run!.maxHp}</span><span>💰${run!.gold}</span><span title="지휘력">${commandLabel()}</span>
  <button data-a="deck">덱 ${run!.deck.length}</button><button class="ghost" data-a="menu">메뉴</button></div>`;

/** 지휘력을 넘는 유닛을 받을 때 내보낼 유닛 고르기. 넘지 않으면 바로 accept() */
function withCommand(id: string, accept: (replaceUid?: number) => void) {
  if (commandCheck(C, run!, id) === null) return accept();
  const opts = replaceOptions(C, run!, id);
  const d = C.cards[id] as UnitCardDef;
  if (!opts.length) return toast(`지휘력 부족 (${commandLabel()}) — 유닛 하나를 빼도 ${d.name}(코스트 ${d.cost})가 들어가지 않습니다`);
  const units = sortCards(C, run!.deck.filter((k) => opts.includes(k.uid)));
  openOv(
    `<h2>지휘력 초과</h2><div class="panel">⚑ 지휘력 ${commandLabel()} — <b>${d.name}</b>(코스트 ${d.cost})를 넣으려면 유닛 하나를 내보내야 합니다</div>
    <div class="grid">${units.map((k) => cardHTML(C, k, { attrs: ` data-a="out" data-uid="${k.uid}"` })).join("")}</div>`,
    {
      out: (el) => {
        const uid = +el.dataset.uid!;
        const name = C.cards[run!.deck.find((k) => k.uid === uid)!.id].name;
        if (!confirm(`${name}을(를) 내보내고 ${d.name}을(를) 넣을까요?`)) return;
        accept(uid);
      },
    },
  );
}

const commonHandlers = (): Handlers => ({
  deck: () => deckOv(),
  dex: () => dexOv(),
  menu: () => {
    save();
    title();
  },
});

/** 원정 화면 라우터 */
function go() {
  if (!run) return title();
  save();
  switch (run.screen) {
    case "map": return mapScreen();
    case "battle": return battleScreen();
    case "reward": return rewardScreen();
    case "shop": return shopScreen();
    case "rest": return restScreen();
    case "won": return endScreen(true);
    case "lost": return endScreen(false);
  }
}

/* ---------- 타이틀 ---------- */

function title() {
  const has = hasLiveSave();
  const lacquer = skin() === "new";
  const seg = (v: Skin, label: string) => `<button data-a="skin" data-s="${v}" class="${skin() === v ? "on" : "ghost"}">${label}</button>`;
  show(
    `${lacquer ? rodsArt() + "<h1>산가지결투</h1>" : "<h1>算 산가지결투</h1>"}<div class="sub">약수로 자물쇠를 여는 덱빌딩 로그라이크</div>${TENSION ? '<div class="sub" style="color:var(--seal);font-weight:800">체험판: 산판의 긴장 (기술·턴 종료·밀려날 때)</div>' : ""}
    ${has ? '<button class="big" data-a="continue">이어하기</button>' : ""}
    <button class="big ${has ? "ghost" : ""}" data-a="new">새 원정</button>
    <button class="big ${tutorialDone() ? "ghost" : ""}" data-a="tutorial">튜토리얼${tutorialDone() ? "" : " <small>· 처음이라면 여기부터</small>"}</button>
    <button class="big ghost" data-a="practice">연습 전투</button>
    <button class="big ghost" data-a="dex">카드 도감</button>
    <button class="big ghost" data-a="rules">규칙</button>
    <button class="big ghost" data-a="calc">판정 계산기</button>
    <button class="big ghost" data-a="sound">효과음 ${soundOn() ? "켜짐 🔊" : "꺼짐 🔇"}</button>
    <div class="skinpick"><div class="zl">화면 고르기 <small>진행은 그대로</small></div><div class="seg">${seg("old", "옛 UI · 한지")}${seg("new", "새 UI · 옻칠")}</div></div>
    <div class="hint" style="text-align:center;margin-top:10px">빌드 ${typeof __BUILD__ === "string" ? __BUILD__ : "개발"} (한국 시간)</div>`,
    {
      continue: () => {
        run = loadSaved();
        go();
      },
      new: () => {
        if (hasLiveSave() && !confirm("진행 중인 원정을 버리고 새로 시작할까요?")) return;
        pickDifficulty();
      },
      practice: () => practice(),
      tutorial: () => tutorial(),
      dex: () => dexOv(),
      rules: () => rules(),
      calc: () => renderCalc(app, title),
      sound: () => {
        setSound(!soundOn());
        sfx("tap");
        title();
      },
      skin: (el) => {
        setSkin(el.dataset.s as Skin);
        title();
      },
    },
  );
}

/* ---------- 지도 ---------- */

function mapScreen() {
  const r0 = run!;
  const L = r0.map.rows.length, W = 300, H = 600;
  const X = (c: number) => ((c + 0.5) * W) / r0.map.rows[0].length;
  const Y = (r: number) => (L - 1 - r) * 74 + 40;
  const onPath = (a: number, b: number, c2: number, d: number) =>
    r0.path.some((p, i) => i > 0 && r0.path[i - 1][0] === a && r0.path[i - 1][1] === b && p[0] === c2 && p[1] === d);
  const lines: string[] = [];
  const line = (r: number, c: number, nr: number, nc: number) => {
    const op = onPath(r, c, nr, nc);
    lines.push(`<line x1="${X(c)}" y1="${Y(r)}" x2="${X(nc)}" y2="${Y(nr)}" stroke="${op ? "#a6303c" : "#b5a780"}" stroke-width="${op ? 3 : 2}" stroke-dasharray="${op ? "" : "5,5"}" vector-effect="non-scaling-stroke"/>`);
  };
  r0.map.edges.forEach((E, r) => E.forEach((to, c) => to.forEach((nc) => line(r, c, r + 1, nc))));
  const bossC = r0.map.rows[L - 1].findIndex(Boolean);
  r0.map.rows[L - 2].forEach((_, c) => line(L - 2, c, L - 1, bossC));
  const nodes: string[] = [];
  const doors: string[] = []; // 새 UI: 지금 갈 수 있는 칸을 위에 크게
  const lacquer = skin() === "new";
  r0.map.rows.forEach((row, r) =>
    row.forEach((n, c) => {
      if (!n) return;
      const lbl = n.enemies ? n.enemies.map((id) => C.enemies[id].def).join("·") : n.type === "rest" ? "휴식" : "상점";
      const cur = r0.pos?.r === r && r0.pos?.c === c;
      const past = !cur && r0.path.some((p) => p[0] === r && p[1] === c);
      const av = reachable(r0, r, c);
      const go = `data-a="node" data-r="${r}" data-c="${c}"`;
      if (av && lacquer) doors.push(doorHTML(C, n.type, n.enemies ?? null, doors.length + 1, " " + go));
      nodes.push(`<button class="node ${n.type === "boss" ? "boss" : ""} ${av ? "av" : ""} ${cur ? "cur" : ""} ${past ? "past" : ""}"
        ${av ? go : ""} style="left:${(X(c) / W) * 100}%;top:${(Y(r) / H) * 100}%">${ICON[n.type]}<span class="nl">${lbl}</span>${av && lacquer ? `<span class="no">${doors.length}</span>` : ""}</button>`);
    }),
  );
  const boss = r0.map.rows[L - 1][bossC]!;
  const bossInfo = boss.enemies!.map((id) => `${C.enemies[id].name}(${C.enemies[id].def})`).join(", ");
  show(
    `${topBar()}${lacquer ? `<div class="h2">${doors.length > 1 ? "갈림길" : "다음 길"}</div><div class="sub2">큰 숫자는 적의 방어 수 · 동그란 번호는 아래 지도의 칸</div>${doors.join("")}<div class="zl">${run!.floor}층 지도</div>` : ""}
    <div class="hint" style="text-align:center">반짝이는 칸으로 이동 · 숫자는 그 칸 적들의 방어 수</div>
    <div class="legend"><span>⚔ 전투</span><span>☠ 정예</span><span>💰 상점</span><span>🔥 휴식</span><span>👑 ${bossInfo}</span></div>
    <div class="map"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none">${lines.join("")}</svg>${nodes.join("")}</div>
    <div class="btns" style="grid-template-columns:1fr 1fr"><button class="ghost" data-a="dex">카드 도감</button><button class="ghost" data-a="rules">규칙</button></div>`,
    {
      ...commonHandlers(),
      rules: () => openOv(rulesHTML()),
      node: (el) => {
        const res = enterNode(C, run!, +el.dataset.r!, +el.dataset.c!);
        if (!res.ok) return toast(res.reason);
        go();
      },
    },
  );
  const av = app.querySelector(".node.av");
  if (av && !lacquer) av.scrollIntoView({ block: "center" });
}

/* ---------- 전투 ---------- */

function battleScreen() {
  const node = currentNode(run!)!;
  closeOv();
  window.scrollTo(0, 0);
  runBattle(app, ov, {
    content: C,
    state: run!.battle!,
    kind: node.type === "elite" || node.type === "boss" ? node.type : "battle",
    title: `${floorLabel()} ${KIND_LABEL[node.type]}`,
    initialEvents: [],
    onChange: save,
    onEnd: () => {
      lastLoss = Math.max(0, run!.hp - Math.max(0, run!.battle!.commander.hp));
      finishBattle(C, run!);
      go();
    },
    onMenu: () => {
      if (!confirm("타이틀로 돌아갈까요? (진행은 저장됩니다)")) return;
      save();
      title();
    },
  });
}

/* ---------- 보상 ---------- */

/** 방금 전투에서 잃은 지휘관 생명 (보상 화면에 표시) */
let lastLoss = 0;

function rewardScreen(pick = -1) {
  const rw = run!.reward!;
  const lacquer = skin() === "new";
  const take = (i: number) => {
    const id = rw.cards[i];
    withCommand(id, (rep) => {
      const r = takeReward(C, run!, i, rep);
      if (!r.ok) return toast(r.reason);
      toast(`${C.cards[id].name} 추가`);
      go();
    });
  };
  show(
    `<h2>${rw.elite ? "☠ 정예 격파!" : "승리!"}</h2>
    <div class="panel">💰 +${rw.gold} (보유 ${run!.gold}) · ❤ ${run!.hp}/${run!.maxHp}${lastLoss ? ` <b class="hitc">(이번 전투 -${lastLoss})</b>` : ""}${rw.command ? ` · <b>⚑ 지휘력 +${rw.command}</b>` : ""}<br>⚑ 지휘력 ${commandLabel()}</div>
    <div class="hint" style="text-align:center">카드 1장을 골라 덱에 추가${rw.boss ? " · 고르면 다음 층으로" : ""}</div>
    ${
      lacquer // 새 UI: 큰 카드를 고른 뒤 버튼으로 확정
        ? rw.cards.map((id, i) => fullCard(C, { id }, pick === i ? "picked" : "", ` data-a="pick" data-i="${i}"`)).join("") +
          `<button class="big" data-a="take" ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "카드를 고르세요" : `「${C.cards[rw.cards[pick]].name}」 넣기`}</button>`
        : `<div class="grid">${rw.cards.map((id, i) => cardHTML(C, { id }, { attrs: ` data-a="pick" data-i="${i}"` })).join("")}</div>`
    }
    <button class="big ghost" data-a="skip">건너뛰기</button>
    <button class="big ghost" data-a="deck">덱 보기 (${run!.deck.length}장)</button>`,
    {
      deck: () => deckOv(),
      pick: (el) => {
        const i = +el.dataset.i!;
        if (!lacquer) return take(i);
        const y = window.scrollY;
        rewardScreen(i);
        window.scrollTo(0, y);
      },
      take: () => take(pick),
      skip: () => {
        takeReward(C, run!, null);
        go();
      },
    },
  );
}

/* ---------- 상점 ---------- */

function shopScreen() {
  const sh = run!.shop!;
  const R = C.run;
  show(
    `${topBar()}
    <h2>💰 상점</h2>
    <div class="grid">${sh.items
      .map((it, i) => {
        const attrs = it.sold ? "" : ` data-a="buy" data-i="${i}"`;
        const cls = it.sold || run!.gold < it.price ? "na" : "";
        const extra = `<div class="price">${it.sold ? "판매됨" : "💰" + it.price}</div>`;
        return skin() === "new" ? fullCard(C, { id: it.id }, cls, attrs, extra) : cardHTML(C, { id: it.id }, { attrs, cls, extra });
      })
      .join("")}</div>
    <div class="btns" style="grid-template-columns:1fr 1fr${hasUpgrades(C) ? " 1fr" : ""}">
      <button data-a="remove" ${sh.removed || run!.gold < R.removePrice ? "disabled" : ""}>카드 제거 💰${R.removePrice}</button>
      <button data-a="mod" ${sh.modded || run!.gold < R.modPrice ? "disabled" : ""}>주사위 개조 💰${R.modPrice}</button>
      ${hasUpgrades(C) ? `<button data-a="upg" ${sh.upgraded || run!.gold < (R.upgradePrice ?? 50) || !canUpgradeAny() ? "disabled" : ""}>카드 강화 💰${R.upgradePrice ?? 50}</button>` : ""}
    </div>
    <button class="big" data-a="leave">떠나기</button>`,
    {
      ...commonHandlers(),
      buy: (el) => {
        const i = +el.dataset.i!;
        const it = sh.items[i];
        if (run!.gold < it.price) return toast("💰 부족");
        withCommand(it.id, (rep) => {
          const r = buy(C, run!, i, rep);
          if (!r.ok) return toast(r.reason);
          toast(`${C.cards[it.id].name} 구입`);
          go();
        });
      },
      remove: () => removeOv(),
      mod: () => modPickOv("shop"),
      upg: () => upgPickOv("shop"),
      leave: () => {
        leaveShop(run!);
        go();
      },
    },
  );
}

function removeOv() {
  openOv(
    `<h2>제거할 카드</h2><div class="hint" style="text-align:center">💰${C.run.removePrice} · 유닛은 최소 ${C.run.minUnits}장 유지</div>
    <div class="grid">${sortCards(C, run!.deck).map((k) => cardHTML(C, k, { attrs: ` data-a="rm" data-uid="${k.uid}"`, cls: canRemove(C, run!, k.uid) ? "na" : "" })).join("")}</div>`,
    {
      rm: (el) => {
        const uid = +el.dataset.uid!;
        const name = C.cards[run!.deck.find((k) => k.uid === uid)!.id].name;
        if (!confirm(`${name}을(를) 덱에서 제거할까요?`)) return;
        const r = removeCard(C, run!, uid);
        if (!r.ok) return toast(r.reason);
        toast(`${name} 제거`);
        go();
      },
    },
  );
}

/* ---------- 개조 ---------- */

function modPickOv(src: "shop" | "rest") {
  const units = sortCards(C, run!.deck.filter((k) => C.cards[k.id].type === "unit"));
  openOv(
    `<h2>개조할 유닛</h2><div class="hint" style="text-align:center">주사위를 영구히 바꿉니다 · 작을수록 잘 맞힘</div>
    <div class="grid">${units.map((k) => cardHTML(C, k, { attrs: ` data-a="pickMod" data-uid="${k.uid}"` })).join("")}</div>`,
    { pickMod: (el) => modOpsOv(+el.dataset.uid!, src) },
  );
}

function modOpsOv(uid: number, src: "shop" | "rest") {
  const k = run!.deck.find((x) => x.uid === uid)!;
  const d = C.cards[k.id] as UnitCardDef;
  const cur = k.die ?? d.die;
  const L = run!.map.rows.length;
  const boss = run!.map.rows[L - 1].find(Boolean)!;
  const bossDef = C.enemies[boss.enemies![0]].def;
  const row = (op: ModOp, label: string) => {
    const after = modResult(C, k, op);
    const preview = after ? `${cur} → <b>${after}</b> · 보스(${bossDef}) ${pct(hitProb([cur], bossDef))}→${pct(hitProb([after], bossDef))}` : "더 바꿀 수 없음";
    return `<div class="modrow"><button data-a="op" data-op="${op}" ${after ? "" : "disabled"} style="min-width:96px">${label}</button><span class="hint">${preview}</span></div>`;
  };
  openOv(
    `<h2>${d.name} 개조</h2><div class="grid">${cardHTML(C, k)}</div>
    ${row("down", "면▼ (강화)")}${row("plus", "+1 보정")}${row("minus", "−1 보정")}`,
    {
      op: (el) => {
        const op = el.dataset.op as ModOp;
        const r = src === "shop" ? shopModify(C, run!, uid, op) : restModify(C, run!, uid, op);
        if (!r.ok) return toast(r.reason);
        toast(`${d.name} 개조 완료`);
        go();
      },
    },
  );
}

/* ---------- 고유 강화 ---------- */

const canUpgradeAny = () => run!.deck.some((k) => upgradeTo(C, k));

/** 강화 단계 표시: 지금 단계/최대 단계 */
function upgLevels(id: string): string {
  let max = 0, d = C.cards[C.cards[id].base ?? id];
  while (d?.up) {
    max++;
    d = C.cards[d.up];
  }
  return max ? `<div class="price">강화 ${C.cards[id].level ?? 0}/${max}</div>` : "";
}

/** 강화로 바뀐 점 (짧은 글) */
function upgDiff(fromId: string, toId: string): string {
  const a = C.cards[fromId], b = C.cards[toId];
  const out: string[] = [];
  const pay = (keep: boolean | undefined, p: Parameters<typeof costLabel>[0]) => `${keep ? "고르기" : "연소"} ${costLabel(p)}`;
  if (a.type === "unit" && b.type === "unit") {
    if (a.hp !== b.hp) out.push(`생명 ${a.hp}→${b.hp}`);
    if (a.dmg !== b.dmg) out.push(`피해 ${a.dmg}→${b.dmg}`);
    if (a.skill && b.skill) {
      const pa = pay(a.skill.keep, a.skill.pay), pb = pay(b.skill.keep, b.skill.pay);
      if (pa !== pb) out.push(`기술 비용 ${pa}→${pb}`);
      if (a.skill.text !== b.skill.text) out.push(`기술: ${b.skill.text}`);
    }
  } else if (a.type === "spell" && b.type === "spell") {
    const pa = a.pay.kind === "free" ? "비용 없음" : pay(a.keep, a.pay), pb = b.pay.kind === "free" ? "비용 없음" : pay(b.keep, b.pay);
    if (pa !== pb) out.push(`비용 ${pa}→${pb}`);
    if (a.exhaust && !b.exhaust) out.push("소멸 안 함");
    if (a.text !== b.text && !(pa !== pb && b.text.replace(/연소한|고른/g, "") === a.text.replace(/연소한|고른/g, ""))) out.push(b.text);
  }
  return out.join(" · ");
}

function upgPickOv(src: "shop" | "rest") {
  const list = sortCards(C, run!.deck.filter((k) => upgradeTo(C, k)));
  openOv(
    `<h2>강화할 카드</h2><div class="hint" style="text-align:center">카드마다 고유 강화 · 약한 카드 2단계, 강한 카드 1단계, 5코스트는 없음</div>
    <div class="grid">${list.map((k) => cardHTML(C, k, { attrs: ` data-a="pickUp" data-uid="${k.uid}"`, extra: upgLevels(k.id) })).join("")}</div>`,
    { pickUp: (el) => upgConfirmOv(+el.dataset.uid!, src) },
  );
}

function upgConfirmOv(uid: number, src: "shop" | "rest") {
  const k = run!.deck.find((x) => x.uid === uid)!;
  const to = upgradeTo(C, k)!;
  openOv(
    `<h2>${C.cards[k.id].name} → ${C.cards[to].name}</h2>
    <div class="grid">${cardHTML(C, k)}${cardHTML(C, { ...k, id: to }, { cls: "upnext" })}</div>
    <div class="panel">⬆ ${upgDiff(k.id, to)}</div>
    <button class="big" data-a="doUp">강화하기${src === "shop" ? ` 💰${C.run.upgradePrice ?? 50}` : ""}</button>`,
    {
      doUp: () => {
        const r = src === "shop" ? shopUpgrade(C, run!, uid) : restUpgrade(C, run!, uid);
        if (!r.ok) return toast(r.reason);
        sfx("skill");
        toast(`${C.cards[to].name} 강화 완료`);
        go();
      },
    },
  );
}

/* ---------- 휴식 ---------- */

function restScreen() {
  const h = restHealAmount(C, run!);
  show(
    `${topBar()}<h2>🔥 휴식처</h2>
    <div class="panel">하나를 고르세요</div>
    <button class="big" data-a="heal">쉬기 — 지휘관 ❤ +${h} (${run!.hp}→${Math.min(run!.maxHp, run!.hp + h)})</button>
    <button class="big" data-a="mod">개조 — 유닛 주사위 1회 영구 변경</button>
    ${hasUpgrades(C) ? `<button class="big" data-a="upg" ${canUpgradeAny() ? "" : "disabled"}>강화 — 카드 1장 고유 강화</button>` : ""}`,
    {
      ...commonHandlers(),
      heal: () => {
        restHeal(C, run!);
        toast(`❤ +${h}`);
        go();
      },
      mod: () => modPickOv("rest"),
      upg: () => upgPickOv("rest"),
    },
  );
}

/* ---------- 난이도 ---------- */

function pickDifficulty() {
  const ds = C.run.difficulties;
  show(
    `<h2>난이도</h2><div class="panel">난이도에 따라 지휘관 최대 체력만 달라집니다. 적과 보상은 같습니다.</div>
    ${ds.map((d, i) => `<button class="big ${i ? "ghost" : ""}" data-a="pick" data-d="${d.id}">${d.name} · 지휘관 ❤ ${d.hp}<br><small class="hint">최고 기록 ${bestOf(d.id) ? bestOf(d.id) + "층" : "없음"}</small></button>`).join("")}
    <button class="big ghost" data-a="back">돌아가기</button>`,
    {
      pick: (el) => {
        run = newRun(C, (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0, el.dataset.d);
        go();
      },
      back: () => title(),
    },
  );
}

/* ---------- 끝 ---------- */

function endScreen(win: boolean) {
  const r0 = run!;
  const best = recordBest(r0.difficulty, r0.floor);
  show(
    `<h1>${win ? "🏆 원정 성공" : r0.endless ? "∞ 무한 모드 종료" : "💀 원정 실패"}</h1>
    <div class="panel"><div class="stat">
      <span>도달</span><b>${r0.floor}층 ${r0.endless ? "(무한)" : ""}</b>
      <span>난이도</span><b>${difficultyOf(C, r0.difficulty).name} (❤${r0.maxHp})</b>
      <span>최고 기록</span><b>${best}층</b>
      <span>지휘관</span><b>❤ ${r0.hp}/${r0.maxHp}</b>
      <span>치른 전투</span><b>${r0.stats.battles}회 · ${r0.stats.turns}턴</b>
      <span>덱</span><b>${r0.deck.length}장 · ⚑${unitCost(C, r0.deck)}/${r0.command}</b></div></div>
    ${win ? `<button class="big" data-a="endless">∞ 무한 모드로 계속</button><div class="hint" style="text-align:center">층마다 적이 강해집니다 · 최고 층 기록</div>` : ""}
    <button class="big ${win ? "ghost" : ""}" data-a="new">새 원정</button>
    <button class="big ghost" data-a="deck">최종 덱 보기</button>
    <button class="big ghost" data-a="title">타이틀</button>`,
    {
      deck: () => deckOv(),
      title: () => title(),
      endless: () => {
        continueEndless(C, run!);
        go();
      },
      new: () => pickDifficulty(),
    },
  );
}

/** 최고 도달 층 기록 (원정 저장과 별개) */
/** 난이도별 최고 기록 키 (쉬움은 예전 키를 그대로 씀) */
const bestKey = (id: string) => (TENSION ? "sangazi_tension_best_" + id : id === C.run.difficulties[0].id ? "sangazi_best" : "sangazi_best_" + id);
function bestOf(id: string): number {
  try {
    return +(localStorage.getItem(bestKey(id)) ?? 0);
  } catch {
    return 0;
  }
}
function recordBest(id: string, floor: number): number {
  try {
    const prev = bestOf(id);
    const best = Math.max(prev, floor);
    localStorage.setItem(bestKey(id), String(best));
    return best;
  } catch {
    return floor;
  }
}

/* ---------- 덱·도감 ---------- */

function deckOv() {
  openOv(`<h2>덱 (${run!.deck.length}장)</h2><div class="hint" style="text-align:center">⚑ 지휘력 ${commandLabel()} (유닛 코스트 합)</div><div class="grid">${sortCards(C, run!.deck).map((k) => cardHTML(C, k)).join("")}</div>`);
}

function dexOv() {
  const ids = Object.keys(C.cards).filter((id) => !C.cards[id].base);
  const sec = (t: string, f: (id: string) => boolean) => {
    const list = sortCards(C, ids.filter(f).map((id) => ({ id })));
    return list.length ? `<div class="zl">${t} (${list.length})</div><div class="grid">${list.map((k) => cardHTML(C, k, C.cards[k.id].up ? { attrs: ` data-a="dexUp" data-id="${k.id}"`, extra: upgLevels(k.id).replace("강화 0/", "강화 ") } : {})).join("")}</div>` : "";
  };
  const u = (r: number) => (id: string) => C.cards[id].type === "unit" && C.cards[id].rarity === r;
  const sp = (t: string) => (id: string) => { const d = C.cards[id]; return d.type === "spell" && d.target === t; };
  const enemies = Object.values(C.enemies)
    .map((e) => `<div class="enc" style="cursor:default"><span class="ems"><span>${emblemSVG(e.def, RED)}</span></span><span><span class="d">${e.def}</span> ${e.name}${e.boss ? " 👑" : ""}<br><span class="hint">${e.dice.join("+")} · ❤${e.hp} ⚔${e.dmg}${e.effects.map((x) => " · " + richText(C.effects[x].text)).join("")}${e.note ? " · " + richText(e.note) : ""}${e.skill ? " · 🔥 " + e.skill.text : ""}${e.rage ? ` · 😡 생명 절반 이하: ${e.rage.text}` : ""}</span></span></div>`)
    .join("");
  openOv(
    `<h2>카드 도감</h2><div class="hint" style="text-align:center">${hasUpgrades(C) ? "‘강화’ 표시 카드를 누르면 단계별 강화를 봅니다 · " : ""}◆ 고급 · ◆◆ 희귀 · 시작 덱: ${[...new Set(C.run.starterDeck)].map((id) => C.cards[id].name).join(", ")}</div>
    ${sec("유닛 · 일반", u(0))}${sec("유닛 · 고급 ◆", u(1))}${sec("유닛 · 희귀 ◆◆", u(2))}
    ${sec("주문 · 아군 대상", sp("ally"))}${sec("주문 · 적 대상", sp("enemy"))}${sec("주문 · 즉시", sp("none"))}
    <div class="zl">적 (${Object.keys(C.enemies).length})</div>${enemies}`,
    {
      dexUp: (el) => {
        const chain = [el.dataset.id!];
        while (C.cards[chain[chain.length - 1]].up) chain.push(C.cards[chain[chain.length - 1]].up!);
        openOv(`<h2>${C.cards[chain[0]].name} 강화</h2><div class="grid">${chain.map((id) => cardHTML(C, { id })).join("")}</div>${chain.slice(1).map((id, i) => `<div class="panel"><b>${C.cards[id].name}</b> ${upgDiff(chain[i], id)}</div>`).join("")}<button class="big ghost" data-a="back">도감으로</button>`, { back: () => dexOv() });
      },
    },
  );
}

/* ---------- 튜토리얼 ---------- */

function tutorial() {
  closeOv();
  window.scrollTo(0, 0);
  runTutorial(app, ov, C, () => title());
}

/* ---------- 연습 전투 ---------- */

type DeckKind = "starter" | "test" | "all";
let deckKind: DeckKind = "starter";

function practice() {
  const groups = C.floors.flatMap((f, fi) => (Object.entries(f) as [keyof Encounters, string[][]][]).map(([k, list]) => [fi, k, list] as const));
  const rows = groups
    .flatMap(([fi, kind, list]) =>
      list.map((enc, i) => {
        const ems = enc.map((id) => `<span>${emblemSVG(C.enemies[id].def, RED)}</span>`).join("");
        return `<button class="enc" data-a="go" data-f="${fi}" data-k="${kind}" data-i="${i}"><span class="ems">${ems}</span>
          <span><span class="k">${fi + 1}층 ${KIND_LABEL[kind]}</span><br><span class="d">${enc.map((id) => C.enemies[id].def).join(" · ")}</span><br><span class="hint">${enc.map((id) => C.enemies[id].name).join(", ")}</span></span></button>`;
      }),
    )
    .join("");
  show(
    `<div class="bar"><span>연습 전투 (저장 안 됨)</span><button class="ghost" data-a="back">타이틀</button></div>
    <div class="zl">덱</div>
    <div class="seg"><button data-a="deckKind" data-d="starter" class="${deckKind === "starter" ? "on" : "ghost"}">시작 덱 ${C.run.starterDeck.length}장</button>
    <button data-a="deckKind" data-d="test" class="${deckKind === "test" ? "on" : "ghost"}">${TENSION ? "체험 덱" : "시험 덱"} ${TEST.length}장</button>
    <button data-a="deckKind" data-d="all" class="${deckKind === "all" ? "on" : "ghost"}">모든 카드 ${Object.keys(C.cards).length}장</button></div>
    <div class="zl">상대 (숫자는 방어 수)</div>${rows}`,
    {
      back: () => title(),
      deckKind: (el) => {
        deckKind = el.dataset.d as DeckKind;
        practice();
      },
      go: (el) => practiceBattle(+el.dataset.f!, el.dataset.k as keyof Encounters, +el.dataset.i!),
    },
  );
}

function practiceBattle(fi: number, kind: keyof Encounters, i: number) {
  const ids = deckKind === "starter" ? C.run.starterDeck : deckKind === "test" ? TEST : Object.keys(C.cards);
  const deck: CardInstance[] = ids.map((id, n) => ({ uid: n + 1, id }));
  const { state, events } = createBattle(C, {
    deck,
    enemies: C.floors[fi][kind][i],
    commander: { hp: C.run.commanderHp, maxHp: C.run.commanderHp },
    seed: (Date.now() ^ (Math.random() * 2 ** 31)) >>> 0,
  });
  closeOv();
  window.scrollTo(0, 0);
  runBattle(app, ov, {
    content: C,
    state,
    kind: kind === "elite" || kind === "boss" ? kind : "battle",
    title: "연습 · " + KIND_LABEL[kind],
    initialEvents: events,
    onEnd: (s) => {
      const win = s.phase === "won";
      show(
        `<h1>${win ? "🏆 승리" : "💀 패배"}</h1>
        <div class="panel">${s.turn}턴 · 지휘관 ❤ ${Math.max(0, s.commander.hp)}/${s.commander.maxHp}</div>
        <button class="big" data-a="again">다시 하기</button><button class="big ghost" data-a="practice">다른 상대</button>
        <button class="big ghost" data-a="title">타이틀</button>`,
        { again: () => practiceBattle(fi, kind, i), practice: () => practice(), title: () => title() },
      );
    },
    onMenu: () => {
      if (confirm("연습 전투를 그만둘까요?")) practice();
    },
  });
}

/* ---------- 규칙 ---------- */

function rulesHTML(): string {
  const R = C.rules;
  return `<h2>규칙</h2><div class="panel rules">
  <b>명중</b>: 공격 유닛의 주사위 <b>합</b>이 대상 <b>방어 수의 약수</b>면 명중. 방어 수가 크다고 단단한 게 아니라, 약수가 적을수록(소수일수록) 맞히기 어렵습니다. 1은 모든 수의 약수입니다.<br>
  <b>크기</b>: 주사위는 작을수록 잘 맞힙니다. 비싼 유닛일수록 작은 주사위와 단단한 방어 수를 가집니다.<br>
  <b>산판</b>: 공격할 때마다 주사윗값(굴린 합)이 산판 <b>맨 오른쪽</b>에 추가됩니다 (적중 여부와 무관, 적의 공격도 마찬가지). 효과는 그 다음에 적용됩니다. ${R.boardSize}칸이 차면 <b>맨 왼쪽</b> 수부터 밀려납니다. 적이 추가한 수(빨강)도 똑같이 쓸 수 있습니다.<br>
  <b>연소</b>: 주문은 산판의 수를 연소해서 씁니다. 연소한 수는 사라집니다. 연소할 수는 왼쪽부터 자동으로 고르고, n을 쓰는 주문은 효과가 있는 가장 큰 수부터 고릅니다. 주문을 고른 뒤 산판의 수를 탭하면 바꿀 수 있습니다. 효과가 없는 주문은 쓸 수 없고 연소도 되지 않습니다.<br>
  <b>효과 표시</b>: <b class="tag t-atk">공격 시</b> <b class="tag t-hit">적중 시</b> <b class="tag t-start">턴 시작 시</b> <b class="tag t-pas">패시브</b> <b class="tag t-end">턴 종료 시</b>(적). 기간 표시가 없으면 이번 전투 내내, "이번 턴"이면 그 턴만. <b>마비</b>: 대상의 다음 행동을 막음. 추가 공격은 턴당 최대 2회.<br>
  <b>행동</b>: 출격은 진영 칸이 빌 때까지 자유. 유닛마다 턴당 1번 공격. 퇴각은 그 유닛의 공격 대신 손패로 돌아갑니다. 순서가 자유라 공격으로 수를 쌓은 뒤 주문을 쓰는 것이 기본입니다.<br>
  <b>턴</b>: 매 턴 ${R.drawPerTurn}장을 뽑고, 턴 종료 시 손패는 버림 더미로. 진영의 유닛은 남습니다 (최대 ${R.fieldSize}).<br>
  <b>적 의도</b>: 적은 가장 맞히기 쉬운 내 유닛을 노립니다. 진영이 비었거나 맞힐 유닛이 없으면 지휘관을 직격합니다 (도발 유닛이 있으면 예외).<br>
  <b>보기</b>: 내 유닛을 탭하면 적마다 명중 확률과 약수가 보입니다. <span style="color:var(--green)">초록</span>은 사정거리 안, <span style="color:var(--gold)">금색</span>은 판정 변환으로 늘어난 수.<br>
  ${TENSION ? `<b>기술</b>: 일부 유닛은 <b class="tag t-skill">기술</b>을 가집니다. 진영의 유닛을 탭한 뒤 <b>기술</b> 버튼을 누르면 산판의 수를 연소해서 씁니다. 공격과 별개지만 <b>진영 전체에서 턴당 한 번</b>뿐입니다. 마비된 유닛은 쓸 수 없습니다.<br>
  <b class="tag t-end">턴 종료 시</b>(아군): 턴 종료 버튼을 누르면 적 차례보다 먼저, 진영 왼쪽부터 발동합니다. <b class="tag t-push">밀려날 때</b>: 산판이 가득 차서 수가 밀려날 때 발동합니다 (연소·제거는 해당 없음).<br>
  <b>적금</b>: 고른 수를 고정합니다. 턴이 끝날 때 모두 남아 있으면 다음 턴 2장 더 뽑습니다. 고정된 수도 연소할 수 있습니다.<br>` : ""}
  <b>원정</b>: ${C.floors.length}층. 지도의 숫자는 그 칸 적들의 방어 수. 보스는 처음부터 보입니다. 지휘관 HP는 원정 내내 이어집니다. 본편을 깨면 무한 모드로 계속할 수 있습니다.<br>
  <b>지휘력 ⚑</b>: 덱에 넣은 유닛의 코스트 합은 지휘력을 넘을 수 없습니다 (처음 ${C.run.commandStart}, 정예 +${C.run.commandGain.elite}, 보스 +${C.run.commandGain.boss}). 넘는 유닛을 받으려면 다른 유닛을 내보냅니다. 유닛을 아무렇게나 잃으면 곧 낼 유닛이 떨어집니다.<br>
  <b>개조</b>: 휴식처나 상점에서 유닛 주사위를 영구히 줄이거나(면▼) ±1 보정합니다.</div>`;
}

function rules() {
  show(`${rulesHTML()}<button class="big" data-a="back">돌아가기</button>`, { back: () => title() });
}

title();
