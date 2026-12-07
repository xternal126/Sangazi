/// <reference types="node" />
/**
 * 체험판 원정을 한 결정씩 진행하는 도구 (사람·Claude가 덱빌딩을 직접 고르고, 전투 턴은 봇이 둔다).
 *   npx tsx sim/play.ts <저장파일> new <시드> [난이도]
 *   npx tsx sim/play.ts <저장파일> show
 *   npx tsx sim/play.ts <저장파일> go <열>            지도: 다음 행의 열로 이동 (전투면 봇이 끝까지 둠)
 *   npx tsx sim/play.ts <저장파일> take <번호|skip> [교체 uid]
 *   npx tsx sim/play.ts <저장파일> buy <번호> [교체 uid] | remove <uid> | mod <uid> | leave
 *   npx tsx sim/play.ts <저장파일> heal | rmod <uid> | up <uid>  (상점·휴식 모두 up)
 */
import { readFileSync, writeFileSync, appendFileSync } from "node:fs";
import { costLabel } from "../src/core/board";
import { endTurn } from "../src/core/battle";
import {
  buy, commandCheck, currentNode, enterNode, finishBattle, leaveShop, newRun, reachableNodes, removeCard, restHeal, restModify, restUpgrade, RunState, shopModify,
  shopUpgrade, takeReward, unitCost, upgradeTo,
} from "../src/core/run";
import { loadRun, serializeRun } from "../src/core/save";
import type { BattleEvent, BattleState, UnitCardDef } from "../src/core/types";
import { buildContent, P_OPTS } from "../src/data/tension";
import { botTurn } from "./bot";

const C = buildContent(P_OPTS);
const [file, cmd, ...args] = process.argv.slice(2);
const logFile = file.replace(/\.json$/, "") + ".log.md";
const out: string[] = [];
const say = (s: string) => out.push(s);

let run: RunState;
if (cmd === "new") {
  run = newRun(C, +args[0], args[1]);
  writeFileSync(logFile, `# 원정 시드 ${args[0]} · 난이도 ${run.difficulty}\n\n`);
} else run = loadRun(C, readFileSync(file, "utf8"))!;

const name = (id: string) => C.cards[id]?.name ?? id;
function cardLine(id: string): string {
  const d = C.cards[id];
  if (d.type === "unit") {
    const ud = d as UnitCardDef;
    const fx = ud.effects.map((e) => C.effects[e].label).join("/");
    return `${d.name} [유닛 코${ud.cost} ${ud.die} 방${ud.def} ❤${ud.hp}⚔${ud.dmg}] ${fx}${ud.skill ? ` · 기술(${costLabel(ud.skill.pay)}→${ud.skill.text})` : ""}`;
  }
  return `${d.name} [주문 ${["일반", "고급", "희귀"][d.rarity]} ${d.target}] ${costLabel(d.pay)} → ${d.text}`;
}
function deckLine(): string {
  const m = new Map<string, number>();
  for (const k of run.deck) m.set(k.id, (m.get(k.id) ?? 0) + 1);
  return [...m].map(([id, n]) => `${name(id)}${n > 1 ? "×" + n : ""}`).join(", ");
}

function playBattle() {
  const s = run.battle!;
  const node = currentNode(run)!;
  const hp0 = s.commander.hp;
  const spells = new Map<string, number>();
  const skills = new Map<string, number>();
  let kills = 0, pushes = 0;
  const sink = (ev: BattleEvent[], st: BattleState) => {
    for (const e of ev) {
      if (e.type === "spell") spells.set(e.cardId, (spells.get(e.cardId) ?? 0) + 1);
      if (e.type === "skill") skills.set(e.cardId, (skills.get(e.cardId) ?? 0) + 1);
      if (e.type === "destroyed" && e.target.startsWith("e")) kills++;
      if (e.type === "pushOut") pushes++;
    }
    void st;
  };
  while (s.phase === "player" && s.turn <= 60) {
    botTurn(C, s, sink);
    if (s.phase !== "player") break;
    const r = endTurn(C, s);
    if (r.ok) sink(r.events, s);
  }
  if (s.phase === "player") s.phase = "lost";
  const lostU = s.exhaust.filter((k) => C.cards[k.id].type === "unit").map((k) => name(k.id));
  const fmt = (m: Map<string, number>) => [...m].map(([id, n]) => `${name(id)}${n}`).join(", ") || "없음";
  const line = `전투(${node.type}: ${node.enemies!.map((id) => `${C.enemies[id].name}${C.enemies[id].def}`).join("+")}) → ${s.phase === "won" ? "승" : "패"} ${s.turn}턴, 지휘관 ${hp0}→${Math.max(0, s.commander.hp)}, 주문 ${fmt(spells)}, 기술 ${fmt(skills)}, 밀려남 ${pushes}, 잃은 유닛 ${lostU.join(",") || "없음"}`;
  say(line);
  appendFileSync(logFile, `- ${run.floor}층 ${run.pos!.r + 1}행: ${line}\n`);
  finishBattle(C, run);
}

function act(): void {
  const ok = (r: { ok: boolean; reason?: string }) => {
    if (!r.ok) say("실패: " + (r as { reason: string }).reason);
    return r.ok;
  };
  switch (cmd) {
    case "go": {
      const o = reachableNodes(run).find((x) => x.c === +args[0]);
      if (!o) { say("갈 수 없는 칸"); return; }
      if (!ok(enterNode(C, run, o.r, o.c))) return;
      appendFileSync(logFile, `- ${run.floor}층 ${o.r + 1}행 → ${currentNode(run)!.type}\n`);
      if (run.screen === "battle") playBattle();
      return;
    }
    case "take": {
      const r = run.reward!;
      const i = args[0] === "skip" ? null : +args[0];
      const rep = /^\d+$/.test(args[1] ?? "") ? +args[1] : undefined;
      const why = args.slice(rep === undefined ? 1 : 2).join(" ");
      const repName = rep === undefined ? "" : name(run.deck.find((k) => k.uid === rep)?.id ?? String(rep));
      if (ok(takeReward(C, run, i, rep)))
        appendFileSync(logFile, `  - 보상: ${r.cards.map(name).join(" / ")} → **${i === null ? "건너뜀" : name(r.cards[i])}**${repName ? ` (교체: ${repName})` : ""}${why ? " — " + why : ""}\n`);
      return;
    }
    case "buy": {
      const it = run.shop!.items[+args[0]];
      if (ok(buy(C, run, +args[0], args[1] ? +args[1] : undefined))) appendFileSync(logFile, `  - 상점 구매: **${name(it.id)}** (${it.price})\n`);
      return;
    }
    case "remove": {
      const k = run.deck.find((x) => x.uid === +args[0]);
      if (ok(removeCard(C, run, +args[0]))) appendFileSync(logFile, `  - 상점 제거: ${name(k!.id)}\n`);
      return;
    }
    case "mod": {
      const k = run.deck.find((x) => x.uid === +args[0]);
      if (ok(shopModify(C, run, +args[0], "down"))) appendFileSync(logFile, `  - 상점 개조: ${name(k!.id)} 면▼\n`);
      return;
    }
    case "leave":
      leaveShop(run);
      return;
    case "up": {
      const k = run.deck.find((x) => x.uid === +args[0]);
      const to = k && upgradeTo(C, k);
      const r = run.screen === "shop" ? shopUpgrade(C, run, +args[0]) : restUpgrade(C, run, +args[0]);
      if (ok(r)) appendFileSync(logFile, `  - ${run.screen === "shop" ? "상점" : "휴식"} 강화: ${name(to!)}\n`);
      return;
    }
    case "heal":
      if (ok(restHeal(C, run))) appendFileSync(logFile, `  - 휴식: 회복\n`);
      return;
    case "rmod": {
      const k = run.deck.find((x) => x.uid === +args[0]);
      if (ok(restModify(C, run, +args[0], "down"))) appendFileSync(logFile, `  - 휴식: ${name(k!.id)} 면▼\n`);
      return;
    }
  }
}
if (cmd !== "new" && cmd !== "show") act();

function show() {
  say(`\n[${run.screen}] ${run.floor}층 · ❤${run.hp}/${run.maxHp} · 💰${run.gold} · 지휘력 ${unitCost(C, run.deck)}/${run.command}`);
  say(`덱(${run.deck.length}): ${deckLine()}`);
  if (run.screen === "map") {
    const from = run.pos ? run.pos.r + 1 : 0;
    for (let r = from; r < Math.min(run.map.rows.length, from + 8); r++)
      say(`  ${r + 1}행: ` + run.map.rows[r].map((n, c) => (n ? `${c}:${n.type}${n.enemies ? "(" + n.enemies.map((id) => C.enemies[id].def).join("·") + ")" : ""}` : "-")).join("  "));
    say(`  갈 수 있는 열: ${reachableNodes(run).map((x) => x.c).join(", ")}`);
  } else if (run.screen === "reward") {
    run.reward!.cards.forEach((id, i) => say(`  ${i}: ${cardLine(id)}${commandCheck(C, run, id) ? " ⚠지휘력 초과" : ""}`));
  } else if (run.screen === "shop") {
    run.shop!.items.forEach((it, i) => say(`  ${i}: ${it.sold ? "(판매됨) " : ""}${it.price}G ${cardLine(it.id)}`));
    say(`  강화 가능(up <uid>): ${run.deck.filter((k) => upgradeTo(C, k)).map((k) => `${k.uid}=${name(k.id)}`).join(" ")}`);
    say(`  덱 uid: ${run.deck.map((k) => `${k.uid}=${name(k.id)}${k.die ? "(" + k.die + ")" : ""}`).join(" ")}`);
  } else if (run.screen === "rest") {
    say(`  강화 가능(up <uid>): ${run.deck.filter((k) => upgradeTo(C, k)).map((k) => `${k.uid}=${name(k.id)}→${name(upgradeTo(C, k)!)}`).join(" ")}`);
    say(`  heal 또는 rmod <uid>: ${run.deck.filter((k) => C.cards[k.id].type === "unit").map((k) => `${k.uid}=${name(k.id)}${k.die ? "(" + k.die + ")" : ""}`).join(" ")}`);
  } else if (run.screen === "won" || run.screen === "lost") {
    appendFileSync(logFile, `\n**결과: ${run.screen === "won" ? "클리어" : "패배"}** · ❤${run.hp} · 최종 덱: ${deckLine()}\n`);
  }
}
show();
writeFileSync(file, serializeRun(run));
console.log(out.join("\n"));
