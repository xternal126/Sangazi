import { describe, expect, it } from "vitest";
import { endTurn } from "../src/core/battle";
import {
  RUN_VERSION, buy, commandCheck, continueEndless, enterNode, finishBattle, floorScale, leaveShop, modResult, newRun, reachable, reachableNodes,
  removeCard, replaceOptions, restHeal, restModify, RunState, shopModify, takeReward, unitCost,
} from "../src/core/run";
import { loadRun, serializeRun } from "../src/core/save";
import { CONTENT } from "../src/data";

const C = CONTENT;

/** 원하는 종류의 칸으로 강제로 들어간다 */
function forceNode(run: RunState, type: "shop" | "rest" | "battle") {
  const o = reachableNodes(run)[0];
  run.map.rows[o.r][o.c] = { type, enemies: type === "battle" ? ["f1_sentry"] : null };
  expect(enterNode(C, run, o.r, o.c).ok).toBe(true);
}

describe("지도", () => {
  it("같은 시드면 같은 지도, 모든 칸은 들어오는 길이 있다", () => {
    const a = newRun(C, 5), b = newRun(C, 5);
    expect(JSON.stringify(a.map)).toBe(JSON.stringify(b.map));
    for (let seed = 1; seed < 40; seed++) {
      const m = newRun(C, seed).map;
      for (let r = 1; r < C.run.mapRows; r++)
        for (let c = 0; c < C.run.mapCols; c++) expect(m.edges[r - 1].some((e) => e.includes(c)), `seed ${seed} r${r} c${c}`).toBe(true);
      expect(m.rows[0].every((n) => n?.type === "battle")).toBe(true);
      expect(m.rows[C.run.mapRows].filter(Boolean)[0]!.type).toBe("boss");
      expect(m.rows.flat().some((n) => n?.type === "shop")).toBe(true);
    }
  });
  it("첫 행만 갈 수 있고, 이후엔 연결된 칸만", () => {
    const run = newRun(C, 3);
    expect(reachableNodes(run).every((o) => o.r === 0)).toBe(true);
    run.map.rows[0][0] = { type: "rest", enemies: null };
    enterNode(C, run, 0, 0);
    restHeal(C, run);
    const next = reachableNodes(run);
    expect(next.map((o) => o.c).sort()).toEqual([...run.map.edges[0][0]].sort());
    expect(reachable(run, 2, 0)).toBe(false);
  });
});

describe("전투와 보상", () => {
  it("전투 승리 → 골드와 카드 3장 보상, 지휘관 HP 유지", () => {
    const run = newRun(C, 9);
    forceNode(run, "battle");
    expect(run.screen).toBe("battle");
    const b = run.battle!;
    b.enemies = [];
    b.phase = "won";
    b.commander.hp = 21;
    const gold = run.gold;
    finishBattle(C, run);
    expect(run.screen).toBe("reward");
    expect(run.hp).toBe(21);
    expect(run.gold).toBeGreaterThan(gold);
    expect(run.reward!.cards.length).toBe(3);
    const n = run.deck.length;
    takeReward(C, run, 0);
    expect(run.deck.length).toBe(n + 1);
    expect(run.screen).toBe("map");
  });
  it("지휘관이 쓰러지면 원정 실패", () => {
    const run = newRun(C, 9);
    forceNode(run, "battle");
    run.battle!.commander.hp = 1;
    run.battle!.field = [];
    while (run.battle!.phase === "player") endTurn(C, run.battle!);
    finishBattle(C, run);
    expect(run.screen).toBe("lost");
  });
});

describe("상점·휴식·개조", () => {
  it("구매·제거·개조는 골드를 쓰고 상점마다 한 번", () => {
    const run = newRun(C, 2);
    run.gold = 1000;
    run.command = 99;
    forceNode(run, "shop");
    const n = run.deck.length;
    expect(buy(C, run, 0).ok).toBe(true);
    expect(buy(C, run, 0).ok).toBe(false);
    expect(run.deck.length).toBe(n + 1);
    const spell = run.deck.find((k) => C.cards[k.id].type === "spell")!;
    expect(removeCard(C, run, spell.uid).ok).toBe(true);
    expect(removeCard(C, run, run.deck[0].uid).ok).toBe(false);
    const unit = run.deck.find((k) => k.id === "sangaji")!;
    expect(shopModify(C, run, unit.uid, "down").ok).toBe(true);
    expect(unit.die).toBe("1d10");
    expect(shopModify(C, run, unit.uid, "down").ok).toBe(false);
    leaveShop(run);
    expect(run.screen).toBe("map");
  });
  it("유닛은 최소 장수 아래로 제거할 수 없다", () => {
    const run = newRun(C, 2);
    run.gold = 1000;
    run.deck = run.deck.filter((k) => C.cards[k.id].type === "spell" || k.uid <= 3);
    forceNode(run, "shop");
    const u = run.deck.find((k) => C.cards[k.id].type === "unit")!;
    expect(removeCard(C, run, u.uid).ok).toBe(false);
  });
  it("개조는 줄이거나 보정만, d4 아래로는 못 줄인다", () => {
    expect(modResult(C, { uid: 1, id: "gauss" }, "down")).toBeNull();
    expect(modResult(C, { uid: 1, id: "gauss" }, "plus")).toBe("1d4+1");
    expect(modResult(C, { uid: 1, id: "gauss", die: "1d4-3" }, "minus")).toBeNull();
    expect(modResult(C, { uid: 1, id: "double" }, "down")).toBeNull();
  });
  it("휴식: 회복 또는 개조 중 하나", () => {
    const run = newRun(C, 4);
    run.hp = 10;
    forceNode(run, "rest");
    restHeal(C, run);
    expect(run.hp).toBe(19);
    expect(restHeal(C, run).ok).toBe(false);
    const run2 = newRun(C, 4);
    forceNode(run2, "rest");
    expect(restModify(C, run2, run2.deck[0].uid, "down").ok).toBe(true);
    expect(run2.screen).toBe("map");
  });
});

describe("저장·불러오기", () => {
  it("전투 중 저장해도 그대로 이어진다", () => {
    const run = newRun(C, 12);
    forceNode(run, "battle");
    endTurn(C, run.battle!);
    const back = loadRun(C, serializeRun(run))!;
    expect(JSON.stringify(back)).toBe(JSON.stringify(run));
  });
  it("로스터에서 없어진 카드·적은 정리된다", () => {
    const run = newRun(C, 12);
    run.deck.push({ uid: 999, id: "gone_card" });
    run.map.rows[1][0] = { type: "battle", enemies: ["gone_enemy"] };
    const back = loadRun(C, serializeRun(run))!;
    expect(back.deck.some((k) => k.id === "gone_card")).toBe(false);
    expect(back.map.rows[1][0]!.enemies!.every((id) => C.enemies[id])).toBe(true);
  });
  it("진행 중 전투에 없어진 카드가 있으면 그 전투를 다시 시작", () => {
    const run = newRun(C, 12);
    forceNode(run, "battle");
    run.battle!.hand.push({ uid: 999, id: "gone_card" });
    const back = loadRun(C, serializeRun(run))!;
    expect(back.screen).toBe("battle");
    expect(back.battle!.turn).toBe(1);
    expect(back.battle!.hand.some((k) => k.id === "gone_card")).toBe(false);
  });
  it("버전 없는 저장·깨진 저장·더 새 버전은 거부", () => {
    expect(loadRun(C, "{bad")).toBeNull();
    expect(loadRun(C, JSON.stringify({ ...newRun(C, 1), version: 99 }))).toBeNull();
    expect(loadRun(C, null)).toBeNull();
  });
});

describe("지휘력·층·무한 모드", () => {
  const winBattle = (run: RunState) => {
    const b = run.battle!;
    b.enemies = [];
    b.phase = "won";
    finishBattle(C, run);
  };
  it("유닛 코스트 합이 지휘력을 넘으면 교체해야 받는다", () => {
    const run = newRun(C, 21);
    run.command = unitCost(C, run.deck); // 꽉 참
    forceNode(run, "battle");
    winBattle(run);
    run.reward!.cards = ["gauss", "double", "sangaji"];
    expect(commandCheck(C, run, "gauss")).not.toBeNull();
    expect(takeReward(C, run, 0).ok).toBe(false);
    expect(commandCheck(C, run, "double")).toBeNull(); // 주문은 제한 없음
    const opts = replaceOptions(C, run, "gauss");
    expect(opts.length).toBe(0); // 4코스트를 넣으려면 1~2코스트 하나로는 부족
    const natural = run.deck.find((k) => k.id === "sangaji")!;
    expect(takeReward(C, run, 2, natural.uid).ok).toBe(true); // 같은 코스트끼리 교체
    expect(unitCost(C, run.deck)).toBe(run.command);
  });
  it("보스를 깨면 지휘력이 늘고 다음 층으로, 마지막 층이면 클리어 → 무한 모드", () => {
    const run = newRun(C, 22);
    const cmd = run.command;
    for (let f = 1; f <= C.floors.length; f++) {
      expect(run.floor).toBe(f);
      run.pos = { r: C.run.mapRows - 1, c: 1 };
      const bossRow = run.map.rows.length - 1;
      run.screen = "map";
      expect(enterNode(C, run, bossRow, run.map.rows[bossRow].findIndex(Boolean)).ok).toBe(true);
      winBattle(run);
      expect(run.reward!.boss).toBe(true);
      takeReward(C, run, null);
    }
    expect(run.screen).toBe("won");
    expect(run.command).toBe(cmd + C.run.commandGain.boss * C.floors.length);
    expect(continueEndless(C, run).ok).toBe(true);
    expect(run.floor).toBe(C.floors.length + 1);
    expect(floorScale(C, run.floor)!.hpMult).toBeGreaterThan(1);
  });
  it("v1 저장을 최신 버전으로 옮긴다", () => {
    const run = newRun(C, 23) as any;
    delete run.floor;
    delete run.command;
    delete run.endless;
    run.version = 1;
    const back = loadRun(C, JSON.stringify(run))!;
    expect(back).toMatchObject({ version: RUN_VERSION, floor: 1, command: C.run.commandStart, endless: false, difficulty: "easy" });
  });
  it("난이도: 지휘관 체력 30/10/5/1, v3 저장은 최대 체력으로 난이도 추정", () => {
    expect(C.run.difficulties.map((d) => newRun(C, 1, d.id).maxHp)).toEqual([30, 10, 5, 1]);
    expect(newRun(C, 1).difficulty).toBe("easy");
    const old = newRun(C, 2, "hard") as any;
    delete old.difficulty;
    old.version = 3;
    expect(loadRun(C, JSON.stringify(old))).toMatchObject({ difficulty: "hard", maxHp: 5 });
  });
  it("v2 저장의 진행 중 전투(EP 방식)는 처음부터 다시 시작", () => {
    const run = newRun(C, 29);
    const n = reachableNodes(run).find((o) => run.map.rows[o.r][o.c]?.enemies)!;
    enterNode(C, run, n.r, n.c);
    const old = JSON.parse(JSON.stringify(run));
    old.version = 2;
    delete old.battle.board;
    old.battle.ep = 3;
    const back = loadRun(C, JSON.stringify(old))!;
    expect(back.screen).toBe("battle");
    expect(back.battle!.board).toEqual([]);
    expect(back.battle!.turn).toBe(1);
  });
});
