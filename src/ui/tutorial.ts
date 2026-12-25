/**
 * 튜토리얼: 정해 둔 전투에서 조작을 하나씩 시켜 보며 규칙을 알려 준다.
 * 전투 화면(runBattleScreen)을 그대로 쓰고, 입력 허용(allow)과 그린 뒤 훅(afterRender)으로 단계를 진행한다.
 * 주사위 눈은 core의 rng.dice로 미리 정해 둔다 (늘 같은 흐름).
 */
import { createBattle } from "../core/battle";
import type { BattleState, EnemyDef, GameContent, SpellCardDef } from "../core/types";
import { runBattleScreen } from "./battle";

export const TUT_KEY = "sangazi_tutorial_done";
export const tutorialDone = () => {
  try {
    return localStorage.getItem(TUT_KEY) === "1";
  } catch {
    return false;
  }
};
const markDone = () => {
  try {
    localStorage.setItem(TUT_KEY, "1");
  } catch {
    /* 저장 불가 */
  }
};

interface Step {
  /** 안내 글 (간단한 HTML) */
  text: string;
  /** 강조할 요소 (app 안 CSS 선택자) */
  hl?: string;
  /** 정보 단계: '다음' 버튼으로 넘어감 */
  next?: string;
  /** 행동 단계: 받을 입력 */
  allow?: (a: string, el: HTMLElement) => boolean;
  /** 행동 단계: 다 됐는지 (그린 뒤 확인) */
  done?: () => boolean;
  /** 단계에 들어올 때 */
  enter?: () => void;
}

export function runTutorial(app: HTMLElement, ov: HTMLElement, base: GameContent, onExit: () => void) {
  const hasSkill = !!(base.cards.sangaji?.type === "unit" && base.cards.sangaji.skill);
  const dummy: EnemyDef = { id: "tut_dummy", name: "허수아비", def: 12, dice: ["1d4"], hp: hasSkill ? 3 : 2, dmg: 1, effects: [] };
  // 주문은 버전마다 바뀌므로 튜토리얼 전용 '두 배'를 쓴다
  const dbl: SpellCardDef = { type: "spell", id: "tut_double", name: "두 배", rarity: 0, target: "none", pay: { kind: "class", cls: "any", count: 1 }, ops: [{ op: "placeDouble" }], text: "연소한 수의 두 배를 추가" };
  const c: GameContent = { ...base, enemies: { ...base.enemies, tut_dummy: dummy }, cards: { ...base.cards, tut_double: dbl } };
  const { state: s } = createBattle(c, {
    deck: [
      { uid: 1, id: "sangaji" },
      { uid: 2, id: "tut_double" },
    ],
    enemies: ["tut_dummy"],
    commander: { hp: 10, maxHp: 10 },
    seed: 12345,
  });
  s.hand = [
    { uid: 1, id: "sangaji" },
    { uid: 2, id: "tut_double" },
  ];
  s.drawPile = [];
  s.board = [];

  const foe = ".t.e";
  const mine = ".t.p";

  let last = "";
  let lastCard = 0;
  const unit = () => s.field[0];
  const is = (a: string) => (x: string) => x === a;
  const card = (uid: number) => (a: string, el: HTMLElement) => a === "hand" && +el.dataset.card! === uid;
  const nums = (st: BattleState) => st.board.map((b) => b.n);

  const steps: Step[] = [
    {
      text: "<b>산가지결투</b>에 오신 것을 환영합니다! 적의 생명을 0으로 만들면 이깁니다.<br>조작을 하나씩 직접 해 보며 규칙을 익혀 봅시다.",
      next: "시작",
    },
    {
      text: "적 카드의 큰 숫자 <b>12</b>가 <b>방어 수</b>입니다.<br>주사위를 굴려 나온 수가 방어 수의 <b>약수</b>면 명중합니다.<br>12의 약수: <b>1·2·3·4·6·12</b>",
      hl: foe,
      next: "다음",
    },
    {
      text: "손패의 유닛 <b>산가지</b>를 탭하고 <b>출격</b> 버튼을 눌러 진영에 내보내세요.<br>유닛은 비용 없이 낼 수 있습니다.",
      hl: '.hand [data-card="1"], [data-a="deploy"]',
      allow: (a, el) => card(1)(a, el) || a === "deploy",
      done: () => s.field.length > 0,
    },
    {
      text: "내보낸 <b>산가지</b>를 탭해 공격 태세를 갖추세요.",
      hl: mine,
      allow: is("unit"),
      done: () => last === "unit",
    },
    {
      text: "적 아래에 <b>명중 확률</b>과 약수가 보입니다. <span style='color:var(--green)'>초록</span> 약수는 이 유닛의 주사위(1~12)로 나올 수 있는 수입니다.<br>적을 탭해 공격하세요!",
      hl: foe,
      allow: is("enemy"),
      enter: () => (s.rng.dice = [3]),
      done: () => s.board.length > 0,
    },
    {
      text: "3은 12의 약수라 <b>명중</b>!<br>굴린 수 <b>3</b>은 가운데 <b>산판</b>에 쌓입니다. 산판의 수는 주문과 기술의 <b>비용</b>이 됩니다.<br>산판이 가득 차면 왼쪽(오래된) 수부터 밀려납니다.",
      hl: ".board",
      next: "다음",
    },
    {
      text: "주문 <b>두 배</b>를 탭하세요.<br>비용은 '아무 수 1개'입니다.",
      hl: '.hand [data-card="2"]',
      allow: card(2),
      done: () => lastCard === 2,
    },
    {
      text: "산판에서 낼 수 <b>3</b>이 표시됐습니다. 주문을 쓰면 그 수는 <b>연소</b>되어 사라지고, 효과가 납니다.<br><b>사용</b> 버튼을 누르세요.",
      hl: '[data-a="castNone"]',
      allow: (a, el) => card(2)(a, el) || a === "bnum" || a === "castNone",
      done: () => nums(s).includes(6),
    },
    {
      text: "3이 연소되고 <b>6</b>이 생겼습니다.<br>적 아래 줄은 적의 <b>의도</b>: 누구를 노리는지, 명중 확률이 얼마인지입니다. 내 유닛도 같은 규칙(방어 수 60의 약수)으로 맞습니다.",
      hl: foe + " .intent",
      next: "다음",
    },
    {
      text: "유닛은 턴마다 한 번 공격합니다. <b>턴 종료</b>를 눌러 적의 차례로 넘기세요.",
      hl: '[data-a="endturn"]',
      allow: is("endturn"),
      enter: () => (s.rng.dice = [4]),
      done: () => s.turn >= 2 && s.phase === "player",
    },
    {
      text: "적이 굴린 4도 산판에 쌓였습니다 (<b style='color:var(--seal)'>빨강</b> = 적의 수). 적의 수도 똑같이 쓸 수 있습니다.<br>새 턴이 되어 손패를 다시 뽑았습니다.",
      hl: ".board",
      next: "다음",
    },
    ...(hasSkill
      ? ([
          {
            text: "이번엔 <b>기술</b>을 써 봅시다. <b>산가지</b>를 탭하세요.",
            hl: mine,
            allow: is("unit"),
            done: () => last === "unit",
          },
          {
            text: `산가지의 기술: <b>6 이상인 수 1개</b>를 연소해 이번 턴 피해 +1.<br><b>기술</b> 버튼을 누르고, 이어서 <b>기술 사용</b>을 누르세요. ${c.rules.ap ? "<br>기술에는 <b>AP</b>(내 진영 옆 ⚡)가 듭니다. 턴마다 AP +1 (최대 3, 첫 턴은 0)." : "(기술은 진영 전체에서 턴당 한 번)"}`,
            hl: '[data-a="skill"]',
            allow: is("skill"),
            done: () => !!unit()?.skillUsed,
          },
          {
            text: "피해가 2가 됐습니다. 적을 탭해 마무리하세요!",
            hl: foe,
            allow: (a) => a === "enemy" || a === "unit",
            enter: () => (s.rng.dice = [2]),
            done: () => s.phase === "won",
          },
        ] as Step[])
      : ([
          {
            text: "산가지를 탭한 뒤 적을 탭해 마무리하세요!",
            hl: `${mine}, ${foe}`,
            allow: (a) => a === "unit" || a === "enemy",
            enter: () => (s.rng.dice = [4]),
            done: () => s.phase === "won",
          },
        ] as Step[])),
  ];

  let i = -1;
  const bub = document.createElement("div");
  bub.id = "tut";
  document.body.appendChild(bub);

  const close = () => {
    bub.remove();
    document.querySelectorAll(".tut-hl").forEach((x) => x.classList.remove("tut-hl"));
  };

  function paint() {
    const st = steps[i];
    if (!st) return;
    document.querySelectorAll(".tut-hl").forEach((x) => x.classList.remove("tut-hl"));
    let top = false;
    if (st.hl) {
      const els = app.querySelectorAll<HTMLElement>(st.hl);
      els.forEach((x) => x.classList.add("tut-hl"));
      const r = els[0]?.getBoundingClientRect();
      // 강조한 것이 화면 아래쪽이면 안내를 위에
      if (r && r.top + r.height / 2 > window.innerHeight * 0.55) top = true;
    }
    bub.className = top ? "top" : "";
    bub.innerHTML = `<div class="tt">${st.text}</div><div class="tb"><span class="hint">${i + 1}/${steps.length}</span>
      <button class="ghost" data-t="skip">건너뛰기</button>${st.next ? `<button data-t="next">${st.next}</button>` : ""}</div>`;
  }

  function go(n: number) {
    i = n;
    last = "";
    lastCard = 0;
    steps[i]?.enter?.();
    paint();
  }

  bub.onclick = (e) => {
    const t = (e.target as HTMLElement).closest<HTMLElement>("[data-t]")?.dataset.t;
    if (t === "next") go(i + 1);
    if (t === "skip" && confirm("튜토리얼을 그만둘까요?")) {
      markDone();
      close();
      onExit();
    }
  };

  runBattleScreen(app, ov, {
    content: c,
    state: s,
    title: "튜토리얼",
    initialEvents: [],
    allow: (a, el) => {
      const st = steps[i];
      if (!st?.allow || !st.allow(a, el)) return false;
      last = a;
      if (a === "hand") lastCard = +el.dataset.card!;
      return true;
    },
    afterRender: () => {
      const st = steps[i];
      if (st?.done?.()) return go(i + 1);
      paint();
    },
    onEnd: () => {
      markDone();
      close();
      app.onclick = null;
      app.innerHTML = `<h1>🏆 튜토리얼 완료</h1>
        <div class="panel rules">
        <b>정리</b><br>
        · 주사위 합이 방어 수의 <b>약수</b>면 명중. 약수가 많은 방어 수일수록 맞히기 쉽습니다.<br>
        · 굴린 수는 <b>산판</b>에 쌓이고, 주문·기술은 산판의 수를 <b>연소</b>해 씁니다.<br>
        · 적 아래 줄에서 적이 무엇을 할지 미리 볼 수 있습니다. 🔥 기술은 필요한 수를 먼저 써 버리면 막힙니다.<br>
        ${c.rules.ap ? `· <b>AP</b>: 턴마다 +1 (최대 3, 전투 시작 0). 그 턴 첫 기술 ${c.rules.ap.skill[0]}AP·두 번째 기술(다른 유닛) ${c.rules.ap.skill[1]}AP. <b>패 돌리기</b> ${c.rules.ap.redraw}AP: 손패를 덱에 섞고 ${c.rules.redraw}장 뽑기.<br>` : ""}
        · 원정: 지도를 따라 전투·상점·휴식을 거쳐 ${c.floors.length}층 보스를 쓰러뜨리세요. 지휘관 생명은 원정 내내 이어집니다.<br>
        자세한 내용은 타이틀의 <b>규칙</b>에 있습니다.</div>
        <button class="big" data-a="out">타이틀로</button>`;
      app.querySelector<HTMLElement>("[data-a=out]")!.onclick = onExit;
    },
    onMenu: () => {
      if (!confirm("튜토리얼을 그만둘까요?")) return;
      close();
      onExit();
    },
  });
  go(0);
}
