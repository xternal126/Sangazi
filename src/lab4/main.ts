/**
 * v4 UI 실험판: 화면이 어떻게 움직이는지만 보는 짧은 원정 (저장 없음).
 * 타이틀 → 구역 고르기 → 전투 → 카드 보상 → 구역 고르기(정예 포함) → 전투 → 보상 → 1막 보스 → 결과.
 * 규칙은 src/core/v4, 로스터는 src/data/v4 그대로. 주문·기술 진행(curStep 등)은 src/ui4/main.ts에서 옮겨 왔다.
 *
 * 화면 원칙
 * - 진영 타일에는 방어 수(약수 문양 위 큰 숫자)·굴린 수·노림만 크게. 자세한 글은 '살펴보기' 칸에.
 * - 손패는 작은 카드. 탭하면 살펴보기 칸에 전문과 [출격]/[사용].
 * - 주문·기술의 단계 안내도 살펴보기 칸에서 (화면 아래를 가리는 띠 대신).
 */
import "./fonts.css";
import "./style.css";
import "./theme.css";
import { boardFromEmpty, enqueue, flush, remaining, setCellInner, snapshot } from "../ui4/fx";
import { setSound, sfx, soundOn, unlockAudio } from "../ui/sfx";
import {
  attack, bossFam, builtValue, costRange, createBattle, endTurn, enemyTarget, faces, hitChance, needs, payOptions, playSpell, rageDice, rageReady, rageText, redraw, retreat,
  canDivide, place, skillReady, strikeReady, subtracts, summon, enemyRollCount, useFree, useSkill, useStrike,
} from "../core/v4/battle";
import { planAttacks } from "../core/v4/plan";
import { ACT_PLAN, ACTS, pickEncounter, rewardOptions, unitCostSum, upgradable, upgradeAt, zoneOptions } from "../core/v4/run";
import { createRng, nextFloat, nextInt, type Rng } from "../core/rng";
import { primeFactors } from "../core/numtheory";
import { BUILD_FAMS, inFam, type BuildFam } from "../core/v4/nums";
import type { Castable, Choice, Cost, V4Event, V4State, Zone } from "../core/v4/types";
import { BASE, FINAL_BOSSES } from "../data/v4";
import { shrinkDefs, withLevels } from "../data/v4/levels";
import { EVENTS, NODE_SLOTS, SHOP, type Gain } from "../data/v4/events";
import { AXIOMS, DIFFICULTIES, WEIGHT_BONUS, axiomWeight, withRules } from "../data/v4/axioms";
import { COPY_SPELL, COPY_UNIT, DECK_SLOTS, SCRAP_SPELL, SCRAP_UNIT, SLOT_PRICE, buyCopy, buySlot, copyPrice, deckSlots, scrap, scrapValue, switchSlot } from "../ui4/meta";
import { DECK_MAX, DECK_MIN, FAM_PUSH, PACK_PRICE, PACK_SIZE, PACK_UNIT, UNIT_CAP, SPELL_CAP, UNIT_FAMS, UNIT_PRICE, capOf, gotOf, inUnitFam, pullUnit, resetFullFams, unitPullPrice, RARITY_NAME, deckProblem, emptyRecord, freshMeta, loadMeta as loadCards, openPack, rarity, saveMeta as saveCards, scoreOf, total, type Meta as CardMeta, type RunRecord } from "../ui4/meta";
import { emblemSVG } from "../ui/svg";
import { ROLE_COLOR, spellIcon } from "./icons";
import { RELIC, RELIC_PRICE, RELICS, relicOptions, withRelics } from "../data/v4/relics";
import { TIER_COLOR, TIER_NAME, relicSVG } from "./relicIcons";
import { CHALLENGES, addLife, checkChallenges, lifeOf, type Challenge } from "../ui4/challenges";

/** 고유 강화 실험: 시작 유닛 일격은 0단계(약함)부터 */
const LAB_BASE = shrinkDefs(withLevels(BASE), 2); // 유닛 방어 수 인수 −2 (reports/v4-unitdef.md)
LAB_BASE.rules.fallen = "gone"; // 쓰러진 유닛은 이번 전투에서 돌아오지 않음
/** 지금 런의 로스터: 난이도·포기한 공리를 적용한 것 (withRules) */
let c = LAB_BASE;
const CARDS_KEY = "sangazi_lab_cards";
let cards: CardMeta = loadCards(LAB_BASE, CARDS_KEY);
/** 테스트: 처음 열 때 한 번 포인트 200 (상점의 테스트 버튼으로 더 받을 수 있음) */
const TEST_PTS = 200, TEST_PTS_KEY = "sangazi_lab_testpts1";
try { if (!localStorage.getItem(TEST_PTS_KEY)) { cards.points += TEST_PTS; saveCards(cards, CARDS_KEY); localStorage.setItem(TEST_PTS_KEY, "1"); } } catch { /* 저장 못 함 */ }
const app = document.getElementById("app")!;
const ov = document.getElementById("ov")!;
const GOLD = "#e2b04a", RED = "#e0503c";

for (const ev of ["pointerdown", "touchend", "click"]) document.addEventListener(ev, unlockAudio, true);

/* ═════════════ 원정: 3막 × [구역, 구역, 구역, 우두머리] ═════════════ */

type Kind = "battle" | "elite" | "boss" | "shop" | "event";
type Screen = "zone" | "battle" | "reward" | "upgrade" | "end" | "shop" | "event" | "relic";
interface Lab {
  rng: Rng; deck: string[]; hp: number; maxHp: number; won: number;
  /** 막(1~3)과 막 안의 자리(ACT_PLAN 번호) */ act: number; slot: number;
  /** 지금 구역과 그 안의 전투 번호, 간 구역 */ zone?: string; zb: number; used: string[];
  /** 자리마다 간 곳 (지도 표시) */ picked: Kind[];
  /** 고르는 중인 후보 (구역 id 또는 보상 카드 id) */ opts: string[];
  /** 남은 강화 횟수, 지휘력 */ ups: number; command: number;
  screen: Screen; practice?: boolean; /** 모의 전투 (practice와 함께) */ mock?: boolean; /** 튜토리얼 전투 */ tut?: boolean;
  /** 냥, 지금 들른 상점·사건 (저장용) */ gold?: number;
  node?: { t: "shop"; stock: string[]; sold: number[]; did: string[]; relic?: string } | { t: "event"; id: string; done?: boolean };
  /** 가진 유물, 고르는 중인 유물 후보와 고른 뒤 갈 곳 (docs/relics.md) */ relics?: string[]; ropts?: string[]; rnext?: "reward" | "leave";
  /** 빠른 원정: 1·2·3막 구역 하나씩 + 최종 우두머리. rpk = 이번 보상에서 더 고를 장수 */ short?: boolean; rpk?: number;
  /** 난이도 id, 최종 우두머리 적 id */ diff: string; boss: string;
  /** 포기한 공리 id, 점수 기록 */ axioms: string[]; rec: RunRecord;
}
const gave = (id: string) => !!L?.axioms?.includes(id);
let L: Lab;
const diffOf = (id: string) => DIFFICULTIES.find((d) => d.id === id) ?? DIFFICULTIES[1];
/** 빠른 원정: 포인트 배율, 구역 끝 지휘력, 보상 장수 (reports/v4-short.md) */
const SHORT_PTS = 0.4, SHORT_CMD = 2, SHORT_PICKS = 2;
/** 포기해야 하는 최소 무게 (빠른 원정은 절반) */
const minWeightOf = (id: string, short = meta.short) => { const m = diffOf(id).minWeight; return short ? Math.ceil(m / 2) : m; };
const diffText = (id: string) => { const d = diffOf(id); return `지휘관 ♥${d.hp}${d.defMul > 1 ? ` 적 방어 수 ×${d.defMul}` : ""} · 공리 무게 ${minWeightOf(id)} 이상 포기`; };
/** 런의 로스터를 다시 만든다 */
function useRules(diff: string, axioms: string[], relics: string[] = []) { c = withRelics(withRules(LAB_BASE, diff, axioms), relics); }
const has = (id: string) => !!L?.relics?.includes(id);
/** 유물 하나 얻기: 규칙 다시 만들고, 대가가 있으면 바로 */
function gainRelic(id: string) {
  (L.relics ??= []).includes(id) || L.relics.push(id);
  useRules(L.diff, L.axioms, L.relics);
  if (id === "goldabacus") { L.maxHp = Math.max(1, L.maxHp - 2); L.hp = Math.min(L.hp, L.maxHp); }
  toast(`유물 획득: ${RELIC[id].name}`);
  sfx("win");
}

/* ── 기록: 열린 최종 우두머리, 난이도별로 깬 우두머리 (원정과 따로 저장) ── */
const META_KEY = "sangazi_lab_meta";
interface Meta { v: 1; unlocked: number; clears: Record<string, string[]>; diff: string; boss: string; axioms: string[];
  /** 빠른 원정 고름, 빠른 원정으로 깬 우두머리 (난이도별) */ short?: boolean; quick?: Record<string, string[]>;
  /** 마친 튜토리얼 번호 */ tutDone?: number[];
  /** 처음 볼 때 안내를 이미 본 화면 (upgrade·shop·relic·event) */ seen?: string[] }
function loadMeta(): Meta {
  const def: Meta = { v: 1, unlocked: 1, clears: {}, diff: "normal", boss: FINAL_BOSSES[0], axioms: [] };
  try { const j = JSON.parse(localStorage.getItem(META_KEY) ?? "null"); if (j?.v === 1) return { ...def, ...j }; } catch { /* 없음 */ }
  return def;
}
let meta = loadMeta();
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(meta)); } catch { /* 저장 못 함 */ } }
/** 최종 우두머리를 깼을 때: 기록하고 다음 우두머리를 연다. 새로 열린 우두머리 id */
function recordClear(): string | null {
  if (L.short) { ((meta.quick ??= {})[L.diff] ??= []).includes(L.boss) || meta.quick[L.diff].push(L.boss); saveMeta(); return null; }
  (meta.clears[L.diff] ??= []).includes(L.boss) || meta.clears[L.diff].push(L.boss);
  const i = FINAL_BOSSES.indexOf(L.boss);
  let opened: string | null = null;
  if (i >= 0 && i + 1 >= meta.unlocked && i + 1 < FINAL_BOSSES.length) { meta.unlocked = i + 2; opened = FINAL_BOSSES[i + 1]; meta.boss = opened; }
  saveMeta();
  return opened;
}
const SAVE_KEY = "sangazi_lab_run";
const SAVE_VER = 1;

function newLab() {
  const seed = (Date.now() ^ (Math.random() * 1e9)) >>> 0;
  const hp = diffOf(meta.diff).hp;
  useRules(meta.diff, meta.axioms);
  cards = loadCards(LAB_BASE, CARDS_KEY);
  L = { rng: createRng(seed), deck: [...cards.deck], hp, maxHp: hp, won: 0, act: 1, slot: 0, zb: 0, used: [], picked: [], opts: [], ups: 1, command: c.rules.commandStart, screen: "upgrade", diff: meta.diff, boss: meta.boss, axioms: [...meta.axioms], rec: emptyRecord(), short: !!meta.short, gold: SHOP.start };
  showUpgrade();
}
const zoneOf = (id?: string) => (id ? c.zones!.find((z) => z.id === id) : undefined);

/** 막 안의 다음 자리: 우두머리면 바로 전투, 아니면 구역 고르기 */
function enterSlot() {
  L.zone = undefined;
  L.zb = 0;
  if (ACT_PLAN[L.slot] === "boss") return beginBattle();
  L.opts = zoneOptions(c, L.rng, L.act, L.used).map((z) => z.id);
  // 막마다 정해진 자리에 상점이나 사건 문이 하나 더 (전투 대신 고를 수 있음)
  if (NODE_SLOTS.includes(L.slot)) L.opts.push(nextFloat(L.rng) < 0.5 ? "@shop" : "@event");
  L.screen = "zone";
  saveLab();
  renderZonePick();
}
function chooseZone(i: number) {
  if (L.opts[i][0] === "@") return enterNode(L.opts[i] === "@shop" ? "shop" : "event");
  const z = zoneOf(L.opts[i])!;
  L.zone = z.id;
  L.used.push(z.id);
  L.zb = 0;
  beginBattle();
}
/** 지금 자리의 전투 시작 */
function beginBattle() {
  const z = zoneOf(L.zone);
  if (z) {
    const k: Kind = z.kind === "elite" ? "elite" : "battle";
    return startBattle(z.encounters[L.zb], k, `${L.act}막 · ${k === "elite" ? "☠ " : ""}${z.name}${z.encounters.length > 1 ? ` ${L.zb + 1}/${z.encounters.length}` : ""}`);
  }
  if (L.act === ACTS) return startBattle([L.boss], "boss", `${L.act}막 · ${c.enemies[L.boss].name}`);
  startBattle(pickEncounter(c, L.rng, L.act, "boss").enemies, "boss", `${L.act}막 · 우두머리`);
}
/** 이긴 뒤: 지휘력·강화를 쌓고 카드 보상 */
function battleWon() {
  L.won++;
  const z = zoneOf(L.zone);
  const boss = ACT_PLAN[L.slot] === "boss";
  const zoneDone = boss || !z || L.zb + 1 >= z.encounters.length;
  if (z?.kind === "elite" || kind === "elite") L.command += 1;
  if (boss) L.command += 3;
  L.gold = (L.gold ?? 0) + (boss ? SHOP.earn.boss : z?.kind === "elite" || kind === "elite" ? SHOP.earn.elite : SHOP.earn.battle) + (has("pouch") ? 6 : 0) + (s?.relicGold ?? 0);
  if (boss && has("herb") && L.act < ACTS) { L.maxHp++; L.hp++; toast("약초 효과: 최대 ♥ +1"); }
  if (zoneDone) L.ups += z?.kind === "elite" || kind === "elite" ? 2 : 1;
  if (L.short && zoneDone && !boss) L.command += SHORT_CMD;
  if (boss && L.act === ACTS) { L.screen = "end"; clearSave(); return renderEnd(true, recordClear()); }
  L.opts = rewardOptions(c, L.rng, gave("peano") ? 2 : 3);
  L.rpk = L.short ? SHORT_PICKS : 1;
  // 정예는 일반·희귀, 1·2막 우두머리는 우두머리 유물 3개 중 1개 (카드 보상 앞에)
  const elite = z?.kind === "elite" || kind === "elite";
  L.ropts = elite || boss ? relicOptions(() => nextFloat(L.rng), L.relics ?? [], boss ? ["boss"] : ["common", "rare"], 3) : [];
  if (L.ropts.length) { L.screen = "relic"; L.rnext = "reward"; saveLab(); return renderRelicPick(); }
  L.screen = "reward";
  saveLab();
  renderReward();
}
/** 유물 고르기 → 카드 보상 */
function renderRelicPick() {
  const opts = L.ropts ?? [];
  let pick = -1;
  const title = L.rnext === "leave" ? encName : kind === "boss" ? "👑 우두머리 유물" : "☠ 정예 유물";
  const draw = () => {
    app.innerHTML = `${hudLite(encName)}${firstTip("relic")}<div class="h2" style="margin-top:14px">${title}</div><div class="sub2">유물 하나를 고르세요 · 원정이 끝날 때까지 효과가 이어집니다</div>
      ${opts.map((id, i) => relicCard(id, `data-pick-r="${i}"`, pick === i)).join("")}
      <button class="pri wide" data-take ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "유물을 고르세요" : `「${RELIC[opts[pick]].name}」 획득`}</button>
      <button class="ghost wide" data-skip>건너뛰기</button>`;
  };
  rewardHandler = (el) => {
    if (el.dataset.pickR !== undefined) { pick = +el.dataset.pickR; draw(); return; }
    if (el.dataset.take !== undefined && pick >= 0) gainRelic(opts[pick]);
    if (el.dataset.take !== undefined || el.dataset.skip !== undefined) {
      rewardHandler = null;
      L.ropts = [];
      if (L.rnext === "leave") return leaveNode();
      L.screen = "reward";
      saveLab();
      renderReward();
    }
  };
  draw();
  scrollTo(0, 0);
}
/** 유물 카드 (고르기·상점) */
function relicCard(id: string, attr: string, picked = false, tag = "") {
  const r = RELIC[id];
  return `<button class="rc${picked ? " picked" : ""}" style="--tc:${TIER_COLOR[r.tier]}" ${attr}>${tag}<span class="ri">${relicSVG(id, 40)}</span><span class="rb"><b>${r.name}</b><small class="rt">${TIER_NAME[r.tier]}</small><span>${esc(r.text)}</span>${r.cost ? `<span class="rcost">대가: ${esc(r.cost)}</span>` : ""}</span></button>`;
}
function relicInfo(id: string) {
  const ids = L?.relics?.includes(id) ? L.relics : [id];
  openOv(`<h2>유물 ${ids.length}개</h2>${ids.map((x) => relicCard(x, "", x === id).replace(/^<button/, "<div").replace(/<\/button>$/, "</div>")).join("")}`);
}
/** 가진 유물 줄 (탭하면 설명, 무료 행동 유물은 전투 중 사용) */
function relicBar(inBattle: boolean): string {
  if (!L?.relics?.length) return "";
  return `<div class="relics">${L.relics.map((id) => {
    const fc = inBattle ? c.rules.freeCasts?.find((k) => k.id === id) : undefined;
    const ready = fc && s?.phase === "player" && !s.once.includes("free:" + id) && payOptions(s, fc.cost, 1).length > 0;
    const used = fc && s?.once.includes("free:" + id);
    return `<button class="rl${ready ? " ready" : ""}${used ? " used" : ""}" data-relic="${id}">${relicSVG(id, 22)}</button>`;
  }).join("")}</div>`;
}
/** 보상을 고른 뒤: 강화가 남았으면 강화, 아니면 다음 전투·자리 */
function afterReward() {
  if (L.ups > 0 && upgradable(c, L.deck).length) { L.screen = "upgrade"; saveLab(); return showUpgrade(); }
  L.ups = 0;
  const z = zoneOf(L.zone);
  if (z && L.zb + 1 < z.encounters.length) { L.zb++; return beginBattle(); }
  L.slot++;
  if (L.short) {
    // 빠른 원정: 자리마다 막이 하나씩 오른다 (1·2·3막 구역, 3막 최종 우두머리)
    const act = Math.min(L.slot + 1, ACTS);
    if (act !== L.act) {
      L.act = act;
      const heal = gave("meanvalue") ? 0 : Math.ceil((L.maxHp - L.hp) / 2);
      L.hp += heal;
      if (heal) toast(`${L.act}막으로 · 지휘관 ♥${heal} 회복`);
    }
  } else if (L.slot >= ACT_PLAN.length) {
    L.slot = 0;
    L.act++;
    L.picked = [];
    const heal = gave("meanvalue") ? 0 : Math.ceil((L.maxHp - L.hp) / 2);
    L.hp += heal;
    if (heal) toast(`${L.act}막으로 · 지휘관 ♥${heal} 회복`);
  }
  enterSlot();
}
function showUpgrade() {
  const start = L.won === 0;
  renderUpgrade(start ? "시작 강화" : "강화", start ? "유닛 하나의 일격을 강화하고 출발하세요" : `유닛 하나의 일격을 한 단계 강화${L.ups > 1 ? ` (남은 강화 ${L.ups}회)` : ""}`, () => {
    L.ups = Math.max(0, L.ups - 1);
    if (start) { L.ups = 0; return enterSlot(); }
    afterReward();
  });
}

/* ── 처음 볼 때 안내 (원정에서 한 번씩, 「알겠어요」로 닫음) ── */
const FIRST_TIPS: Record<string, string> = {
  upgrade: "<b>강화</b>: 유닛 하나의 <b>일격</b>을 한 단계 올립니다. 단계가 오르면 AP 소모가 줄거나 더 강한 공격을 할 수 있습니다 (●가 강화 단계). 구역을 마칠 때마다 1회, 정예 구역에서는 2회 강화할 수 있습니다. 같은 카드가 여러 장 있어도 강화되는 것은 한 장뿐입니다.",
  shop: "<b>떠돌이 상점</b>: 전투에서 얻은 <b>냥</b>으로 카드 구입, <b>카드 제거</b>, 강화, 회복, 유물 구입을 할 수 있습니다. 덱이 얇을수록 좋은 카드가 손에 들어올 가능성이 높아집니다. 냥은 원정이 끝나면 사라지니 아끼지 말고 쓰세요.",
  relic: "<b>유물</b>: 원정이 끝날 때까지 효과가 유지되는 물건입니다. 화면 위쪽의 기호를 누르면 설명을 볼 수 있습니다. <b>보라색으로 빛나는</b> 유물은 전투 중 턴당 1회 사용할 수 있습니다. 우두머리 유물은 강력하지만 <b>대가</b>가 따릅니다.",
  event: "<b>사건</b>: 전투 없이 보상이나 대가를 얻는 자리입니다. 선택하기 전에 ♥와 냥을 확인하세요. 원하지 않으면 [지나가기]를 선택해도 됩니다.",
};
function firstTip(key: string): string {
  if (!L || L.practice || meta.seen?.includes(key) || !FIRST_TIPS[key]) return "";
  return `<div class="coach first" data-tipbox="${key}"><span class="cn">처음</span><div>${FIRST_TIPS[key]}</div><button class="pri" data-tip="${key}">확인</button></div>`;
}

/* ── 저장: 화면이 바뀔 때와 내 턴마다 ── */
function saveLab() {
  if (!L || L.practice) return;
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ v: SAVE_VER, L, s: L.screen === "battle" ? s : undefined, kind, encName })); } catch { /* 저장 못 함 */ }
}
function clearSave() { try { localStorage.removeItem(SAVE_KEY); } catch { /* 없음 */ } }
function loadSave(): { L: Lab; s?: V4State; kind: Kind; encName: string } | null {
  try {
    const j = JSON.parse(localStorage.getItem(SAVE_KEY) ?? "null");
    if (!j || j.v !== SAVE_VER || !j.L?.deck?.every((id: string) => c.units[id] || c.spells[id])) return null;
    // 난이도·최종 우두머리가 생기기 전 저장: 어려움(♥3)·메르센 군주
    j.L.diff ??= "hard";
    if (!c.enemies[j.L.boss]) j.L.boss = "lord";
    return j;
  } catch { return null; }
}
function resumeLab() {
  const sv = loadSave();
  if (!sv) return renderTitle();
  L = sv.L;
  L.axioms ??= [];
  L.rec ??= emptyRecord();
  useRules(L.diff, L.axioms, L.relics ?? []);
  if (L.screen === "battle" && sv.s) {
    s = sv.s; kind = sv.kind; encName = sv.encName;
    battleId++; log = []; selRoll = null; cast = null; inspect = null; selHand = null; locked = false;
    popSeen = new Set(["intro"]);
    document.body.className = kind === "battle" ? "" : kind;
    return render();
  }
  if (L.screen === "zone") return renderZonePick();
  if (L.screen === "reward") return renderReward();
  if (L.screen === "relic") return renderRelicPick();
  if (L.screen === "upgrade") return showUpgrade();
  if (L.screen === "shop" && L.node) return renderShopNode();
  if (L.screen === "event" && L.node) return (L.node as EventNode).done ? leaveNode() : renderEvent();
  enterSlot();
}

/* ═════════════ 표기 ═════════════ */

const SUP: Record<string, string> = { 0: "⁰", 1: "¹", 2: "²", 3: "³", 4: "⁴", 5: "⁵", 6: "⁶", 7: "⁷", 8: "⁸", 9: "⁹" };
function fac(n: number): string {
  if (n < 4) return "";
  const f = primeFactors(n);
  if (f.length === 1) return "소수";
  const m = new Map<number, number>();
  for (const p of f) m.set(p, (m.get(p) ?? 0) + 1);
  return [...m].map(([p, e]) => p + (e > 1 ? String(e).split("").map((d) => SUP[d]).join("") : "")).join("·");
}
const FAM: Record<string, string> = {
  any: "아무", odd: "홀수", even: "짝수", prime: "소수", composite: "합성수", nonprime: "소수 아닌 수", square: "제곱수", tri: "삼각수",
  fib: "피보나치 수", pow2: "2ⁿ", lucas: "루카스 수", cube: "세제곱수", one: "1", enemy: "적이 굴린 수",
};
const BF: Record<BuildFam, string> = { square: "제곱수", tri: "삼각수", fib: "피보나치", pow2: "2ⁿ", prime: "소수" };
function costText(k: Cost | null): string {
  if (!k) return "비용 없음";
  if (k.rule === "allNonPrime") return "산판의 소수가 아닌 수 모두";
  if (k.rule === "run3") return "산판의 연속한 수 3개";
  if (k.rule === "twin") return "산판의 쌍둥이 소수 2개";
  if (k.rule === "sameTwo") return "산판의 같은 수 2개";
  const [lo, hi] = costRange(k);
  const cnt = lo === hi ? `${lo}개` : lo <= 1 ? `최대 ${hi}개` : `${lo}~${hi}개`;
  if (k.fam === "one") return `산판의 1 ${lo === hi && lo <= 4 ? ["", "한", "두", "세", "네"][lo] + " 개" : cnt}`;
  if (k.fam === "enemy") return `적이 굴린 수 ${cnt}`;
  const rng = k.min !== undefined || k.max !== undefined ? `(${k.min ?? 1}~${k.max ?? ""})` : "";
  return `산판의 ${k.fam === "any" ? "수" : FAM[k.fam]}${rng} ${cnt}${k.rule === "zeck" ? " (서로 이웃하지 않게)" : ""}`;
}
const esc = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/태워/g, "써서").replace(/태움/g, "없앰").replace(/태우는/g, "없애는");
function effText(cost: Cost | null, text: string) {
  const eff = text.includes("→") ? text.slice(text.indexOf("→") + 1).trim() : text;
  return cost ? `<b>${costText(cost)}</b> → ${esc(eff)}` : esc(eff);
}
function lock(n: number, col: string, cls = "def"): string {
  const len = String(n).length;
  return `<div class="lock">${emblemSVG(n, col)}<div class="${cls}${len >= 5 ? " l5" : len >= 4 ? " l4" : ""}">${n}</div></div>`;
}
/** 산가지 표기 SVG: 일의 자리는 세로, 십의 자리는 가로 막대, 번갈아. 6~9는 5를 뜻하는 가로(세로) 막대 + 나머지 */
function rods(n: number, h = 10): string {
  const ds = String(n).split("").map(Number), cw = h * 0.95, gap = h * 0.35, sw = Math.max(1.4, h / 9);
  let w = 0;
  const L: string[] = [];
  const ln = (x1: number, y1: number, x2: number, y2: number) => L.push(`<line x1="${x1.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}"/>`);
  ds.forEach((d, i) => {
    const vert = (ds.length - 1 - i) % 2 === 0, x0 = w, five = d >= 6, k = five ? d - 5 : d;
    if (d === 0) { w += cw * 0.5 + gap; return; }
    if (vert) {
      const step = k > 1 ? (cw - sw) / (Math.max(k, 3) - 1) : 0;
      for (let j = 0; j < k; j++) ln(x0 + sw / 2 + j * step, five ? h * 0.3 : 0, x0 + sw / 2 + j * step, h);
      if (five) ln(x0, h * 0.12, x0 + cw, h * 0.12);
    } else {
      const step = k > 1 ? (h - sw) / (Math.max(k, 3) - 1) : 0;
      for (let j = 0; j < k; j++) { const y = k === 1 ? h / 2 : sw / 2 + j * step; ln(five ? x0 + cw * 0.3 : x0, y, x0 + cw, y); }
      if (five) ln(x0 + cw * 0.12, 0, x0 + cw * 0.12, h);
    }
    w += cw + gap;
  });
  w = Math.max(1, w - gap);
  return `<svg width="${w.toFixed(1)}" height="${h}" viewBox="0 0 ${w.toFixed(1)} ${h}" stroke="currentColor" stroke-width="${sw.toFixed(1)}" stroke-linecap="square" aria-hidden="true">${L.join("")}</svg>`;
}
/** 유닛 관리 화면의 큰 지휘력 명패 (카드 왼쪽 칸) */
/** 옻칠 테마 타이틀의 산가지 그림 */
function rodsArt(): string {
  const r: string[] = [];
  [40, 62, 84, 106].forEach((x, i) => r.push(`<line x1="${x}" y1="40" x2="${x}" y2="120" style="animation-delay:${0.1 + i * 0.12}s"/>`));
  r.push(`<line class="r" x1="28" y1="30" x2="118" y2="30" style="animation-delay:.65s"/>`);
  [60, 85, 110].forEach((y, i) => r.push(`<line x1="140" y1="${y}" x2="185" y2="${y}" style="animation-delay:${0.8 + i * 0.12}s"/>`));
  return `<svg class="rodsart" viewBox="0 0 200 150">${r.join("")}</svg>`;
}
const cmdPlate = (n: number) => `<span class="cmdl"><small>지휘력</small><b>${n}</b></span>`;
/** 산판 칸 안쪽: 수 + 두 자리까지 산가지 표기 (연출 중 칸도 같게) */
const cellInner = (t: string) => { const n = +t; return `${t}${n > 0 && n < 100 ? `<span class="rd">${rods(n, 9)}</span>` : ""}`; };
setCellInner(cellInner);
/** 지휘관 체력 막대 */
const hpPips = (hp: number, max: number) => max <= 12 ? `<span class="hpbar">${Array.from({ length: max }, (_, i) => `<i class="${i < hp ? "" : "x"}"></i>`).join("")}</span>` : "";
const facesHTML = (dice: string) => `<div class="faces">${faces(dice).map((f) => `<i>${f}</i>`).join("")}</div>`;
const uname = (uid: string) => {
  const u = s.field.find((x) => x.uid === uid);
  if (u) return c.units[u.id].name;
  const e = s.enemies.find((x) => x.uid === uid);
  if (e) return c.enemies[e.id].name;
  return uid.startsWith("e") ? "적" : uid.startsWith("skill:") ? c.units[uid.slice(6)]?.name ?? "기술" : uid.startsWith("strike:") ? (c.units[uid.slice(7)]?.name ?? "") + " 일격" : c.spells[uid]?.name ?? "아군";
};

let toastT = 0;
function toast(t: string) {
  sfx("deny");
  const el = document.getElementById("toast")!;
  el.textContent = t;
  el.classList.add("on");
  clearTimeout(toastT);
  toastT = window.setTimeout(() => el.classList.remove("on"), 1600);
}

/* ═════════════ 타이틀 ═════════════ */

function renderTitle() {
  document.body.className = "";
  ov.style.display = "none";
  app.innerHTML = `<div class="title">${rodsArt()}
    <div class="thead"><div class="tseal">算</div><div><h1>산가지결투</h1><div class="tag">나누어 <b>1</b>로 만드는 덱빌딩</div></div></div>
    <div class="trods">${rods(144, 24)}<span>144 = 2<sup>4</sup> · 3<sup>2</sup> <i>÷ 9</i> → 16</span></div>
    <div class="menu">
      ${loadSave() ? `<button class="pri wide" data-go="resume">이어하기 <small>${(() => { const v = loadSave()!.L; return `${v.short ? "빠른 · " : ""}${v.act}막 · 덱 ${v.deck.length}장 · ♥${v.hp}`; })()}</small></button>` : ""}
      <button class="${loadSave() ? "" : "pri "}wide" data-go="start">${loadSave() ? "새 원정" : "원정 출발"}</button>
      <div class="seg len"><button data-len="long" class="${meta.short ? "" : "on"}">긴 원정<small>3막 · 전투 약 20회</small></button><button data-len="short" class="${meta.short ? "on" : ""}">빠른 원정<small>구역 3곳 + 최종 전투 · 전투 약 7회</small></button></div>
      <div class="seg diff">${DIFFICULTIES.map((d) => `<button data-diff="${d.id}" class="${meta.diff === d.id ? "on" : ""}">${d.name}<span class="pips">${"<i></i>".repeat(d.hp)}</span><small>♥${d.hp}</small></button>`).join("")}</div>
      <div class="dtx">${diffText(meta.diff)}</div>
      <div class="bosses"><div class="bl">최종 우두머리</div>${FINAL_BOSSES.map((id, i) => {
        const open = i < meta.unlocked, e = LAB_BASE.enemies[id];
        const marks = DIFFICULTIES.filter((d) => meta.clears[d.id]?.includes(id)).map((d) => d.name).join("·")
          + (DIFFICULTIES.some((d) => meta.quick?.[d.id]?.includes(id)) ? ` (빠른 원정: ${DIFFICULTIES.filter((d) => meta.quick?.[d.id]?.includes(id)).map((d) => d.name).join("·")})` : "");
        return open ? `<button class="bo${meta.boss === id ? " on" : ""}" data-boss="${id}">${lock(e.def, RED, "n")}<span><b>${e.name}</b><small>${marks ? `깬 난이도: ${marks}` : "아직 완주 기록 없음"}</small></span></button>`
          : `<button class="bo locked" disabled><span class="lk">🔒</span><span><b>???</b><small>앞선 우두머리를 쓰러뜨리면 열림</small></span></button>`;
      }).join("")}</div>
      <div class="seg"><button data-go="shop">상점<small>${cards.points}포인트</small></button><button data-go="coll">카드함 · 시작 덱<small>${cards.deck.length}장</small></button></div>
      <button class="wide" data-go="ach">🏅 도전 과제 <small>${cards.ach?.length ?? 0}/${CHALLENGES.length}</small></button>
      <div class="seg tut">${TUTS.map((t, i) => { const done = tutDoneList().includes(i); return `<button data-tut="${i}" class="${done ? "" : "on"}">${done ? "✓" : "🎓"} 튜토리얼 ${i + 1}편<small>${esc(t.name.split(" · ")[1])}</small></button>`; }).join("")}</div>
      <button class="wide ghost" data-go="help">규칙</button>
      <button class="wide ghost" data-go="mock">모의 전투 (테스트)</button>
      <button class="wide ghost" data-go="sound">효과음 ${soundOn() ? "켜짐 🔊" : "꺼짐 🔇"}</button>
      <div class="seg theme"><button data-theme="wood" class="${uiTheme === "wood" ? "on" : ""}">목제 산판<small>새 화면</small></button><button data-theme="lacquer" class="${uiTheme === "lacquer" ? "on" : ""}">옻칠<small>이전 화면</small></button></div>
    </div>
    <div class="lab">v4 실험판 · 3막 원정 (막마다 구역 3곳 + 우두머리) · 자동 저장<br>고유 강화 · 쓰러진 유닛은 해당 전투에서 돌아오지 않음<br>빌드 ${typeof __BUILD__ === "string" ? __BUILD__ : "개발"}</div></div>`;
}

/* ═════════════ 구역 고르기 ═════════════ */

function towerHTML(): string {
  const ic: Record<Kind, string> = { battle: "⚔", elite: "☠", boss: "👑", shop: "🛒", event: "❓" };
  return `<div class="tower"><span class="actl">${L.short ? "빠른" : L.act + "막"}</span>${ACT_PLAN.map((p, i) => {
    const cls = i < L.slot ? "done" : i === L.slot ? "now" : "";
    const t = i < L.slot ? ic[L.picked[i]] ?? "✓" : p === "boss" ? "👑" : String(i + 1);
    return (i ? `<span class="ln ${i <= L.slot ? "done" : ""}"></span>` : "") + `<span class="fl ${cls}">${t}</span>`;
  }).join("")}</div>`;
}
const hudLite = (mid: string) =>
  `<div class="hud"><span class="hp"><span class="heart">♥</span>${L.hp}<small>/${L.maxHp}</small>${hpPips(L.hp, L.maxHp)}</span><span class="gold">${L.gold ?? 0}냥</span><span class="mid"><b>${mid}</b>v4 실험판</span>
  <button class="ghost" data-go="deck">덱 ${L.deck.length}장</button><button class="ghost" data-go="menu">☰</button></div>${relicBar(false)}`;

function renderZonePick() {
  document.body.className = "";
  const zoneHTML = (z: Zone, i: number) => {
    const elite = z.kind === "elite";
    const enc = z.encounters[0];
    const ems = enc.map((id) => `<span class="em">${lock(c.enemies[id].def, RED, "n")}${c.enemies[id].name}</span>`).join("");
    return `<button class="door ${elite ? "elite" : ""}" data-zone="${i}"><span class="ic">${elite ? "☠" : "⚔"}<small>${elite ? "정예" : "구역"}</small></span>
      <span class="bd"><span class="ttl">${z.name}${z.encounters.length > 1 ? ` <small>${z.encounters.length}전투</small>` : ""}</span><div class="ems">${ems}</div><div class="rw">${esc(z.text)}${elite ? " · <b>승리 시 강화 2회 · 지휘력 +1</b>" : ""}</div></span></button>`;
  };
  app.innerHTML = `${hudLite(`${L.act}막 · ${L.slot + 1}번째 구역`)}${towerHTML()}
    <div class="h2">어디로 갈까?</div><div class="sub2">큰 수는 적의 방어 수입니다. 구역을 마치면 1회 강화할 수 있습니다.</div>
    ${L.opts.map((id, i) => (id[0] === "@" ? nodeDoor(id, i) : zoneHTML(zoneOf(id)!, i))).join("")}`;
  scrollTo(0, 0);
}

/* ═════════════ 전투 ═════════════ */

let s: V4State;
let kind: Kind = "battle";
let encName = "";
let log: string[] = [];
let selRoll: [string, number] | null = null;
type Cast = { k: Castable; name: string; spellUid?: number; unitUid?: string; strike?: boolean; free?: string; ch: Choice; pay: number[]; payDone: boolean };
let cast: Cast | null = null;
let inspect: string | null = null;
let selHand: number | null = null;
let locked = false;
let mineBanner = false;
/** 전투를 떠나면 바뀐다: 늦게 도착한 연출 타이머가 다른 화면을 덮어쓰지 않게 */
let battleId = 0;

function startBattle(enemies: string[], k: Kind, name: string) {
  kind = k;
  encName = name;
  battleId++;
  L.picked[L.slot] = k;
  L.screen = "battle";
  const r = createBattle(c, { deck: L.deck, enemies, seed: nextInt(L.rng, 1e9), commanderHp: L.hp });
  s = r.s;
  log = [];
  selRoll = null;
  cast = null;
  inspect = null;
  selHand = null;
  document.body.className = k === "battle" ? "" : k;
  boardFromEmpty();
  addLog(r.ev);
  popSeen = new Set();
  render();
  scrollTo(0, 0);
}

/* ── 알림 팝업: 전투 시작 때 기믹, 분노 임박 ── */
let popSeen = new Set<string>();
let popTimer = 0;
const FAM_KO: Record<string, string> = { square: "제곱수", tri: "삼각수", fib: "피보나치 수", pow2: "2ⁿ", prime: "소수" };
/** 적 기믹을 풀어 쓴 문장들 */
function gimmickLines(id: string): string[] {
  const d = c.enemies[id];
  const out: string[] = [];
  const g = d.gimmick;
  if (g?.kind === "growEvery") out.push(`<b>${g.every}턴마다</b> 방어 수 <b>×${g.mul}</b> (최대 방어 수까지 회복) — 그 전에 방어 수를 깎아 두세요`);
  if (g?.kind === "burnPrimesHeal") out.push(`적 차례에 산판의 <b>소수 2개를 먹고</b>, 그 곱만큼 방어 수를 회복함 (최대 방어 수까지)`);
  if (g?.kind === "burn") out.push(`적 차례에 산판의 <b>${g.what === "one" ? "1" : g.what === "max" ? "가장 큰 수" : "제곱수"}</b>를 없앰`);
  if (g?.kind === "boss") out.push(`매 턴 계열 하나를 지목(✂). 적 차례에 그 계열의 산판 수 <b>2개</b>를 없앰 (${g.order.map((f) => FAM_KO[f]).join(" → ")} 순서)`, `<b>${g.every}턴마다</b> 방어 수 <b>×${g.shell}</b>${g.maxExp ? ` (방어 수 속 ${g.shell}이 ${g.maxExp}제곱이면 더 곱하지 않음)` : ""}`);
  if (g?.kind === "mirror") out.push(`적 차례에 산판의 <b>두 자리 수 ${g.n}개를 뒤집음</b> (12 → 21, 10 → 1)`);
  if (g?.kind === "summon") out.push(`<b>${g.every}턴마다</b> ${c.enemies[g.id].name}(${c.enemies[g.id].def})을 불러냄 (적 최대 3마리)`);
  if (d.minDiv) out.push(`<b>굴린 수가 ${d.minDiv} 미만이면 튕겨냄</b> — 산판에서 지은 수는 통함`);
  if (g?.kind === "coin") out.push(`적 차례마다 <b>동전</b> 던지기: 앞면이면 방어 수 <b>×${g.mul}</b> (최대 방어 수까지), 뒷면이면 <b>다음 턴 내 AP +1</b>`);
  if (d.subtract) out.push(`<b>나누지 못하면 굴린 수만큼 방어 수를 깎음</b> — 1 이하가 되면 유닛이 쓰러짐`);
  return out;
}
const plain = (h: string) => h.replace(/<[^>]+>/g, "");
/** 적 한 줄 요약 (모의 전투 목록 등) */
const enemyBrief = (id: string) => { const d = c.enemies[id]; const g = gimmickLines(id); return g.length ? plain(g.join(" · ")) : d.hint ?? `방어 ${d.def} · 주사위 ${d.diceLabel}`; };
/** 다음 적 차례(들)에 분노할 적: [적, 이번 차례인가] */
function rageSoon(): [V4State["enemies"][number], boolean][] {
  const out: [V4State["enemies"][number], boolean][] = [];
  for (const e of s.enemies) {
    const r = c.enemies[e.id].rage;
    if (!r || e.def <= 1) continue;
    if (rageReady(c, s, e)) out.push([e, true]);
    else if (r.when.kind === "every" && (s.turn + 1) % r.when.n === 0) out.push([e, false]);
    else if (r.when.kind === "full" && s.board.length >= c.rules.boardSize - 1) out.push([e, false]);
    else if (r.when.kind === "low" && e.def <= e.maxDef * r.when.frac * 4 && e.def > e.maxDef * r.when.frac) out.push([e, false]);
  }
  return out;
}
function soonWhy(e: V4State["enemies"][number]): string {
  const w = c.enemies[e.id].rage!.when;
  if (w.kind === "every") return "다음 턴";
  if (w.kind === "full") return "산판 한 칸 남음";
  if (w.kind === "low") return "더 깎으면";
  return "곧";
}
/** 분노 경고 켜기/끄기 (기기에 저장) */
let rageWarn = (() => { try { return localStorage.getItem("sangazi_lab_ragewarn") !== "off"; } catch { return true; } })();
/** 화면 테마: wood = 목제 산판 (기본), lacquer = 옻칠 (이전 화면) */
let uiTheme: "wood" | "lacquer" = (() => { try { return localStorage.getItem("sangazi_lab_theme") === "lacquer" ? "lacquer" : "wood"; } catch { return "wood"; } })();
function applyTheme() { document.documentElement.classList.toggle("wood", uiTheme === "wood"); document.documentElement.classList.toggle("lacquer", uiTheme === "lacquer"); }
function setTheme(t: "wood" | "lacquer") { uiTheme = t; try { localStorage.setItem("sangazi_lab_theme", t); } catch { /* 저장 못 함 */ } applyTheme(); }
applyTheme();
let hintFold = (() => { try { return localStorage.getItem("sangazi_lab_hintfold") === "1"; } catch { return false; } })();
function setHintFold(on: boolean) { hintFold = on; try { localStorage.setItem("sangazi_lab_hintfold", on ? "1" : "0"); } catch { /* 저장 못 함 */ } }
function setRageWarn(on: boolean) { rageWarn = on; try { localStorage.setItem("sangazi_lab_ragewarn", on ? "on" : "off"); } catch { /* 저장 못 함 */ } }
function schedulePopups() {
  if (locked || cast || s.phase !== "player") return;
  clearTimeout(popTimer);
  const id = battleId;
  popTimer = window.setTimeout(() => {
    if (id !== battleId || locked || s.phase !== "player" || ov.style.display === "block") return;
    // 1) 전투 시작: 기믹 있는 적
    if (!popSeen.has("intro")) {
      popSeen.add("intro");
      const ids = [...new Set(s.enemies.map((e) => e.id))].filter((x) => gimmickLines(x).length || c.enemies[x].hint);
      if (ids.length) {
        openPop(`<div class="pk">⚠ 특수 능력</div>${ids.map((x) => { const d = c.enemies[x];
          return `<div class="pe"><div class="pn">${esc(d.name)} <small>${d.def}${fac(d.def) ? " = " + fac(d.def) : ""}</small></div><ul>${gimmickLines(x).map((t) => `<li>${t}</li>`).join("")}${d.rage ? `<li class="rg">🔥 ${esc(rageText(d.rage))}</li>` : ""}${d.hint ? `<li class="tp">💡 ${esc(d.hint)}</li>` : ""}</ul></div>`; }).join("")}
          <button class="pri wide" data-pop="close">확인</button>`, true);
        return;
      }
    }
    // 2) 분노 임박 (적·턴·단계마다 한 번)
    const soon = rageSoon().filter(([e, now]) => !popSeen.has(`${e.uid}:${s.turn}:${now}`) && !(now ? false : popSeen.has(`${e.uid}:${s.turn}:true`)));
    if (soon.length) {
      for (const [e, now] of soon) popSeen.add(`${e.uid}:${s.turn}:${now}`);
      if (!rageWarn) return;
      openPop(soon.map(([e, now]) => { const d = c.enemies[e.id];
        return `<div class="rw"><b>🔥 분노 경고: ${esc(d.name)}</b><small>${now ? "이번 적 차례" : soonWhy(e)}</small></div>`; }).join(""), false);
    }
  }, remaining() + 150);
}
function openPop(html: string, modal: boolean) {
  let el = document.getElementById("pop");
  if (!el) { el = document.createElement("div"); el.id = "pop"; document.body.appendChild(el); el.addEventListener("click", () => closePop()); }
  el.className = modal ? "modal" : "toastp";
  el.innerHTML = `<div class="pb">${html}</div>`;
  el.style.display = "flex";
  sfx(modal ? "turn" : "deny");
  clearTimeout(popClose);
  if (!modal) popClose = window.setTimeout(closePop, 2200);
}
let popClose = 0;
function closePop() { const el = document.getElementById("pop"); if (el) el.style.display = "none"; }

function addLog(ev: V4Event[], fx = true) {
  if (fx) enqueue(ev);
  for (const e of ev) {
    let t = "";
    switch (e.t) {
      case "hit": t = e.v < 0 ? `<b>${uname(e.src)}</b>이(가) ${uname(e.target)}의 방어 수를 ${-e.v} 깎음 → <b>${e.def}</b>` : `<b>${uname(e.src)}</b>이(가) ${e.v}로 ${uname(e.target)}을(를) 나눔 → <b>${e.def}</b>`; break;
      case "miss": if (!e.src.startsWith("u")) t = `${uname(e.src)}의 ${e.v} 공격이 빗나감`; break;
      case "evade": t = `${uname(e.target)}이(가) ${e.v}를 피함 (배중률 포기)`; break;
      case "kill": t = e.target.startsWith("u") && c.rules.fallen === "gone" ? `✝ 유닛 쓰러짐 — 이번 전투에서는 돌아오지 않음` : `✖ 쓰러짐`; break;
      case "commander": t = `<b class="hitc">지휘관 ♥ −${e.dmg}</b>`; break;
      case "blocked": t = `방패가 ${e.v} 공격을 막음`; break;
      case "heal": t = `방어 수 → ${e.def}`; break;
      case "info": t = e.text; break;
      case "coin": t = e.heads ? `🪙 앞면 — ${uname(e.src)}의 방어 수 ×${e.mul}${e.same ? " (이미 최대 방어 수)" : ` → ${e.def}`}` : `🪙 뒷면 — 다음 턴 AP +1`; break;
      case "mirror": t = `🪞 ${uname(e.by)}: 산판의 ${e.from} → ${e.to}`; break;
      case "summon": t = `📯 ${uname(e.src)}가 ${c.enemies[e.id].name}을(를) 불러냄`; break;
      case "immune": t = `${uname(e.target)}: ${e.v}는 튕겨냄 (굴린 수 ${c.enemies[s.enemies.find((x) => x.uid === e.target)?.id ?? ""]?.minDiv ?? 6} 미만 면역)`; break;
      case "grow": t = `${uname(e.target)}의 방어 수 ×${e.mul} → <b>${e.def}</b>`; break;
      case "eroll": t = `🎲 ${uname(e.src)} ${e.rage ? "분노 " : ""}${e.v}`; break;
      case "rage": t = `🔥 ${uname(e.src)} 분노!`; break;
      case "burn": if (e.by?.startsWith("e")) t = `${uname(e.by)}가 ${e.n}을 없앰`; break;
    }
    if (t) log.push(t);
  }
  log = log.slice(-40);
}

/* ── 주문·기술 진행 (ui4에서 옮김) ── */
type Step = "pay" | "x" | "fam" | "roll" | "sign" | "pick" | "enemy" | "ally";
function curStep(): Step | null {
  if (!cast) return null;
  const n = needs(cast.k);
  const ch = cast.ch;
  if (cast.k.cost && !cast.payDone) return "pay";
  if (n.x && ch.x === undefined) return "x";
  if (n.fam && !ch.fam) return "fam";
  if (n.roll && !ch.roll) return "roll";
  if (n.sign && ch.sign === undefined) return "sign";
  if (n.pick && !ch.pick) return "pick";
  if (n.enemy && !ch.target) return "enemy";
  if (n.ally && !ch.target) return "ally";
  return null;
}
function payValid(): boolean {
  if (!cast) return false;
  return payOptions(s, cast.k.cost, 3000).some((o) => o.length === cast!.pay.length && o.every((i) => cast!.pay.includes(i)));
}
function payPossible(i: number): boolean {
  if (!cast) return false;
  const want = [...cast.pay, i];
  return payOptions(s, cast.k.cost, 3000).some((o) => want.every((j) => o.includes(j)));
}
function startCast(k: Castable, name: string, from: { spellUid?: number; unitUid?: string; strike?: boolean; free?: string }) {
  if (k.cost && !payOptions(s, k.cost, 1).length) return toast("산판에 놓을 수 없는 수입니다: " + costText(k.cost));
  selRoll = null;
  selHand = null;
  inspect = null;
  cast = { k, name, ...from, ch: {}, pay: [], payDone: !k.cost };
  if (k.cost?.rule === "allNonPrime") cast.pay = payOptions(s, k.cost)[0];
  advance();
}
function advance() {
  if (!cast) return render();
  if (curStep() === "pay" && cast.k.cost) {
    const [lo, hi] = costRange(cast.k.cost);
    if (lo === hi && cast.pay.length === lo && payValid()) cast.payDone = true;
  }
  if (curStep() === null) return finishCast();
  render();
}
function finishCast() {
  if (!cast) return;
  const ch: Choice = { ...cast.ch, pay: cast.pay };
  const k = cast;
  const r = k.free ? useFree(c, s, ch, true, k.free) : k.spellUid !== undefined ? playSpell(c, s, k.spellUid, ch) : k.strike ? useStrike(c, s, k.unitUid!, ch) : useSkill(c, s, k.unitUid!, ch);
  cast = null;
  if (typeof r === "string") toast(r);
  else { sfx(k.unitUid ? "skill" : "spell"); addLog(r); }
  check();
}
function check() {
  render();
  if (s.phase !== "player") {
    const won = s.phase === "won";
    const id = battleId;
    setTimeout(() => sfx(won ? "win" : "lose"), remaining());
    setTimeout(() => id === battleId && afterBattle(), remaining() + 900);
  }
}
function afterBattle() {
  battleId++;
  document.querySelector(".fxl")?.replaceChildren(); // 남은 연출 지우기
  locked = false;
  if (!L.practice) {
    const r = L.rec;
    r.battles++; r.turns += s.turn; r.unitsLost += s.stats.unitsLost ?? 0;
    r.damage += Math.max(0, L.hp - Math.max(0, s.commander.hp));
    r.kills += (s.enemyStart ?? 0) - s.enemies.length;
    if (s.phase === "won") { if (kind === "elite") r.elites++; if (kind === "boss") r.bosses++; }
    // 역원의 존재 포기: 쓰러진 유닛은 덱에서 영구히 빠짐 (카드 uid = 덱 자리 + 1)
    if (gave("inverse") && s.fallen?.length) {
      const gone = new Set(s.fallen.map((f) => f.uid - 1));
      const names = s.fallen.map((f) => c.units[f.id]?.name ?? f.id);
      L.deck = L.deck.filter((_, i) => !gone.has(i));
      if (s.phase === "won") toast(`영구히 이탈한 유닛: ${names.join(", ")}`);
    }
  }
  L.hp = Math.max(0, s.commander.hp);
  document.body.className = "";
  if (L.tut) return renderTutEnd(s.phase === "won");
  if (L.mock) return renderMockEnd(s.phase === "won");
  if (L.practice) return renderEnd(s.phase === "won");
  if (s.phase !== "won") { L.screen = "end"; clearSave(); return renderEnd(false); }
  battleWon();
}

/** 지금 고른 공격 값 */
function attackValue(): number | undefined {
  if (selRoll) return s.field.find((u) => u.uid === selRoll![0])?.pending[selRoll[1]]?.v;
  if (cast && curStep() === "enemy") {
    const op = cast.k.ops.find((o) => o.op === "atk");
    if (op && op.op === "atk") return builtValue(op.f, cast.pay.map((i) => s.board[i].n), cast.ch.sign ?? 0);
  }
  return undefined;
}

/** 내 유닛이 이번 적 차례에 맞을 확률 (노리는 적들 합산) */
function unitRisk(uid: string): number | null {
  let miss = 1, aimed = false;
  for (const e of s.enemies) {
    const t = enemyTarget(c, s, e);
    if (t?.uid !== uid) continue;
    aimed = true;
    miss *= (1 - hitChance(c, s, e, t)) ** enemyRollCount(c, e.id);
    if (rageReady(c, s, e)) { const d = rageDice(c, s, e); if (d) miss *= 1 - hitChance(c, s, e, t, d); }
  }
  return aimed ? 1 - miss : null;
}
/** 빼기 규칙: 이번 적 턴에 쓰러질 확률 (적 굴림마다 독립, 지금 방어 수 기준 근사) */
function unitKillRisk(uid: string): number | null {
  let live = 1, aimed = false;
  for (const e of s.enemies) {
    const t = enemyTarget(c, s, e);
    if (t?.uid !== uid) continue;
    aimed = true;
    const one = (dice: string) => {
      const fs = faces(dice);
      return fs.filter((f) => f > 1 && (t.def === f || (subtracts(c, e) && t.def % f !== 0 && t.def - f <= 1))).length / fs.length;
    };
    live *= (1 - one(c.enemies[e.id].dice)) ** enemyRollCount(c, e.id);
    if (rageReady(c, s, e)) { const d = rageDice(c, s, e); if (d) live *= 1 - one(d); }
  }
  return aimed ? 1 - live : null;
}
/** 진영이 비었을 때 지휘관이 받을 피해 */
function commanderThreat(): number {
  if (s.field.length) return 0;
  return s.enemies.reduce((a, e) => a + enemyRollCount(c, e.id) + (rageReady(c, s, e) ? 1 : 0), 0);
}

/* ── 그리기 ── */

function enemyTile(e: V4State["enemies"][number], av: number | undefined, st: Step | null): string {
  const d = c.enemies[e.id];
  const t = enemyTarget(c, s, e);
  const rg = rageReady(c, s, e);
  let cls = "t e" + (d.tier === "boss" ? " boss" : "") + (rg ? " raging" : "") + (inspect === e.uid ? " insp" : "");
  let bottom: string;
  if (av !== undefined) {
    const ok = canDivide(c, e, av);
    cls += ok ? " hit" : " dim";
    const q = e.def / av;
    bottom = ok ? `<div class="pv ${q === 1 ? "kill" : "ok"}">÷${av} → ${q}${q === 1 ? " 처치!" : ""}</div>` : `<div class="pv no">${av}로 나누어지지 않음</div>`;
  } else {
    if (st === "enemy") cls += " can";
    if (rg) bottom = `<div class="intent rage">🔥 분노 · ${t ? c.units[t.id].name : "지휘관"}</div>`;
    else if (!s.field.length) bottom = `<div class="intent charge">▼ 지휘관 피해 −${enemyRollCount(c, e.id)}</div>`;
    else if (t) { const p = hitChance(c, s, e, t); bottom = subtracts(c, e) ? `<div class="intent unit">🎯 ${c.units[t.id].name} <span class="pct">${p > 0 ? `÷ ${Math.round(p * 100)}%` : "빼기"}</span></div>` : p > 0 ? `<div class="intent unit">🎯 ${c.units[t.id].name} <span class="pct">${Math.round(p * 100)}%</span></div>` : `<div class="intent safe">🎯 ${c.units[t.id].name} · 공격 실패</div>`; }
    else bottom = `<div class="intent safe">—</div>`;
  }
  const rolled = e.rolled?.length ? e.rolled.map((v, i) => `<span class="edie${i ? " rage" : ""}">${v}</span>`).join("") : "";
  const marks = (gimmickLines(e.id).length || d.hint ? "ⓘ" : "") + (bossFam(c, s, e) ? " ✂" : "") + (enemyRollCount(c, e.id) > 1 ? ` ⚔×${enemyRollCount(c, e.id)}` : "");
  return `<div class="${cls}" data-e="${e.uid}"><div class="nm">${d.name}${d.tier === "elite" ? " ☠" : ""}${marks ? ` <span style="opacity:.6">${marks}</span>` : ""}</div>
    ${lock(e.def, RED)}<div class="fac">${fac(e.def) ? "= " + fac(e.def) : "&nbsp;"}</div>${facesHTML(d.dice)}
    <div class="erl">${rolled}</div>${bottom}</div>`;
}

function unitTile(u: V4State["field"][number], st: Step | null): string {
  const d = c.units[u.id];
  const sready = !strikeReady(c, s, u);
  const kready = !!d.skill && !skillReady(c, s, u);
  let cls = "t p" + (inspect === u.uid ? " insp" : "") + (st === "ally" ? " can" : "");
  if (!u.pending.length && !sready && !kready) cls += " done";
  let rolls = "";
  u.pending.forEach((p, i) => {
    const sel = (selRoll && selRoll[0] === u.uid && selRoll[1] === i) || (cast?.ch.roll?.[0] === u.uid && cast.ch.roll[1] === i);
    rolls += `<button class="${sel ? "sel" : ""}" data-r="${u.uid}:${i}">${p.v}</button>`;
  });
  if (!u.pending.length) rolls = `<span class="spent">공격 완료</span>`;
  const risk = unitRisk(u.uid);
  const sub = s.enemies.some((e) => subtracts(c, e) && enemyTarget(c, s, e)?.uid === u.uid);
  const kr = sub ? unitKillRisk(u.uid) : null;
  const bottom = sub ? (kr === null ? `<div class="intent safe">안전</div>` : `<div class="intent ${kr > 0 ? "risk" : "aim"}">🎯 ${kr > 0 ? `쓰러질 확률 <span class="pct">${Math.round(kr * 100)}%</span>` : "표적"}</div>`)
    : risk === null ? `<div class="intent safe">안전</div>` : risk > 0 ? `<div class="intent risk">🎯 피격 확률 <span class="pct">${Math.round(risk * 100)}%</span></div>` : `<div class="intent safe">표적 · 공격 실패</div>`;
  return `<div class="${cls}" data-u="${u.uid}"><div class="nm">${d.name}</div>${lock(u.def, GOLD)}<div class="fac">${fac(u.def) ? "= " + fac(u.def) : "&nbsp;"}</div>
    <div class="rolls">${rolls}</div>
    <div class="acts"><b class="${sready ? "on" : "off"}">⚡일격</b>${d.skill ? `<b class="${kready ? "sk" : "off"}">⚙ 기술</b>` : ""}</div>${bottom}</div>`;
}

function miniCard(id: string, uid: number): string {
  const u = c.units[id];
  const sel = selHand === uid ? " sel" : "";
  if (u) {
    const off = s.field.length >= c.rules.fieldSize || !!s.deployed?.includes(uid);
    const card = s.hand.find((h) => h.uid === uid);
    return `<div class="mc unit${sel}${off ? " off" : ""}" data-h="${uid}">${lock(card?.def ?? u.def, GOLD, "n")}<div class="nm">${u.name}</div>
      <div class="facesm">${faces(u.dice).join("·")}</div><div class="fam">${u.fam}</div></div>`;
  }
  const sp = c.spells[id];
  const off = (!!sp.cost && !payOptions(s, sp.cost, 1).length) || (sp.oncePerTurn && s.once.includes(sp.id));
  return `<div class="mc spell${sel}${off ? " off" : ""}" style="--rc:${ROLE_COLOR[sp.role] ?? "#888"}" data-h="${uid}"><div class="kind">${sp.role}</div>
    <div class="glyph">${spellIcon(sp.id, sp.role)}</div><div class="nm">${sp.name}</div><div class="pay${sp.cost ? "" : " free"}">${sp.cost ? costText(sp.cost).replace(/^산판의 /, "") : "비용 없음"}</div></div>`;
}

/** 카드 전문 (보상·살펴보기) */
/** cmd: 지휘력 명패를 보일지 (전투 중에는 안 보임) */
function cardBody(id: string, def?: number, cmd = false): string {
  const u = c.units[id];
  if (u) {
    return `<h3>${u.name}${cmd ? `<span class="cmdb">지휘력 <b>${u.cost}</b></span>` : ""}<span class="sub">유닛 · ${u.fam}</span></h3>
      <div class="ln">방어 <b>${def ?? u.def}</b>${fac(def ?? u.def) ? ` = ${fac(def ?? u.def)}` : ""} · 주사위 ${u.diceLabel} → <b>${faces(u.dice).join(" · ")}</b></div>
      <div class="ln"><span class="k st">일격 AP${u.strikeAp}</span>${effText(u.strike.cost, u.strikeText)}</div>
      ${u.skill ? `<div class="ln"><span class="k sk">기술 AP${u.skillAp ?? 1}</span>${effText(u.skill.cost, u.skillText!)}</div>` : ""}
      ${u.passiveText ? `<div class="ln"><span class="k pa">상시 능력 </span>${esc(u.passiveText)}</div>` : ""}`;
  }
  const sp = c.spells[id];
  return `<h3>${sp.name}<span class="sub">주문 · ${sp.role}</span></h3><div class="ln"><span class="payline${sp.cost ? "" : " free"}">${sp.cost ? "재료 " + costText(sp.cost) : "비용 없음"}</span></div><div class="ln">${esc(sp.text)}</div>`;
}

function hint(): string {
  const units = s.hand.filter((h) => c.units[h.id] && !s.deployed?.includes(h.uid));
  if (!s.field.length) return units.length ? "아군 진영이 비어 있습니다. 아래 <b>유닛 카드</b>를 눌러 출격하세요. 진영이 비어 있으면 <b>지휘관</b>이 공격받습니다." : "아군 진영이 비어 있습니다. 다음 턴까지 버텨야 합니다. (<b>턴 종료</b>)";
  const vals = s.field.flatMap((u) => u.pending.map((p) => p.v));
  if (vals.some((v) => v > 1 && s.enemies.some((e) => canDivide(c, e, v)))) return "<b>상아색 숫자</b>(굴린 수)를 누른 다음 <b>적</b>을 누르세요. 나누어떨어지면 공격이 적중합니다.";
  if (s.field.length < c.rules.fieldSize && units.length) return "빈 진영 칸이 있습니다. <b>유닛 카드</b>를 눌러 더 출격시킬 수 있습니다.";
  return "굴린 수로는 더 나눌 수 없습니다. 유닛의 <b>[일격]</b>으로 산판의 수를 사용하거나 <b>턴을 마치세요</b>.";
}

function inspectorHTML(st: Step | null): string {
  if (s.phase !== "player") return `<div class="insp-p"><div class="q">전투 종료</div></div>`;
  if (cast) return `<div class="insp-p prompt">${promptHTML(st)}</div>`;
  if (selRoll) {
    const v = attackValue();
    return `<div class="insp-p prompt"><div class="q"><b>${v}</b>로 나눌 적을 누르세요. 비취색 테두리가 적중 가능한 적입니다.</div><div class="opts"><button class="ghost" data-pc="cancel">취소</button></div></div>`;
  }
  if (selHand !== null) {
    const card = s.hand.find((h) => h.uid === selHand);
    if (card) {
      const u = c.units[card.id];
      let btn: string;
      if (u) {
        const why = s.field.length >= c.rules.fieldSize ? "진영이 가득 참" : s.deployed?.includes(card.uid) ? "이번 턴에는 더 출격할 수 없음" : "";
        btn = `<button class="pri" data-do="deploy" ${why ? "disabled" : ""}>${why || "출격"}</button>`;
      } else {
        const sp = c.spells[card.id];
        const why = sp.oncePerTurn && s.once.includes(sp.id) ? "턴당 1회" : sp.cost && !payOptions(s, sp.cost, 1).length ? "산판에 쓸 재료가 없음" : "";
        btn = `<button class="pri" data-do="cast" ${why ? "disabled" : ""}>${why || "사용"}</button>`;
      }
      return `<div class="insp-p ${u ? "card" : "spell"}">${cardBody(card.id, card.def)}<div class="row">${btn}<button class="ghost" data-pc="cancel">닫기</button></div></div>`;
    }
  }
  const iu = inspect ? s.field.find((x) => x.uid === inspect) : undefined;
  if (iu) {
    const d = c.units[iu.id];
    const sw = strikeReady(c, s, iu), kw = d.skill ? skillReady(c, s, iu) : "없음";
    return `<div class="insp-p card">${cardBody(iu.id, iu.def).replace(/방어 <b>\d+<\/b>/, `방어 <b>${iu.def}</b>/${iu.maxDef}`)}
      <div class="row"><button class="dan" data-st="${iu.uid}" ${sw ? "disabled" : ""}>⚡ 일격 AP${d.strikeAp}</button>${d.skill ? `<button data-sk="${iu.uid}" ${kw ? "disabled" : ""} style="border-color:var(--blue2)">⚙ 기술 AP${d.skillAp ?? 1}</button>` : ""}
      <button class="ghost" data-ret="${iu.uid}" ${iu.attacked ? "disabled" : ""}>퇴각</button></div></div>`;
  }
  const ie = inspect ? s.enemies.find((x) => x.uid === inspect) : undefined;
  if (ie) {
    const d = c.enemies[ie.id];
    const bf = bossFam(c, s, ie);
    const rg = rageReady(c, s, ie);
    return `<div class="insp-p enemy"><h3>${d.name}<span class="sub">${d.tier === "elite" ? "정예 · " : d.tier === "boss" ? "우두머리 · " : ""}방어 ${ie.def}/${ie.maxDef}${fac(ie.def) ? " = " + fac(ie.def) : ""}</span></h3>
      <div class="ln">주사위 ${d.diceLabel} → <b>${faces(d.dice).join(" · ")}</b></div>
      ${gimmickLines(ie.id).map((t) => `<div class="ln"><span class="k gm">특수 능력</span>${t}</div>`).join("")}
      ${d.hint ? `<div class="ln"><span class="k tp">공략 팁</span>${esc(d.hint)}</div>` : ""}
      ${d.rage ? `<div class="ln"><span class="k rg">분노</span>${esc(rageText(d.rage).replace(/^분노: /, ""))}${rg ? ` · <b class="hitc">이번 적 차례!</b> 분노 주사위 ${faces(rageDice(c, s, ie) ?? "[1]").join("·")}` : ""}</div>` : ""}
      ${bf ? `<div class="ln"><span class="k gm">지목: </span>이번 턴 종료 시 산판의 ${BF[bf]} 2개를 없앰</div>` : ""}
      <div class="row"><button class="ghost" data-pc="cancel">닫기</button></div></div>`;
  }
  if (hintFold) return `<button class="insp-p fold" data-pc="fold" aria-label="안내 펼치기"><span class="q">${hint()}</span><span class="fa">▾</span></button>`;
  return `<div class="insp-p"><button class="foldb" data-pc="fold" aria-label="안내 접기">▴ 접기</button><div class="q">${hint()}</div><div class="hint" style="margin-top:4px">적이나 유닛을 누르면 자세히 볼 수 있습니다. 유닛을 누르면 일격과 기술을 사용할 수 있습니다.</div></div>`;
}

function promptHTML(st: Step | null): string {
  const k = cast!;
  let q = "", opts = "";
  switch (st) {
    case "pay": {
      const [lo, hi] = costRange(k.k.cost!);
      const got = k.pay.map((i) => s.board[i].n);
      q = `산판에서 재료를 누르세요: <b>${costText(k.k.cost)}</b> (쓴 수는 사라져요)${got.length ? ` · 고른 수 ${got.join(", ")}` : ""}`;
      if (lo !== hi || k.k.cost!.rule === "allNonPrime") opts += `<button class="pri" data-pc="pay" ${payValid() ? "" : "disabled"}>확인</button>`;
      break;
    }
    case "x": q = "바꿀 산판의 수를 누르세요 (재료로 쓴 수는 제외)"; break;
    case "fam": {
      const b = s.board.find((x) => x.id === k.ch.x)!;
      q = `<b>${b.n}</b>을 어느 계열의 다음 항으로?`;
      opts += BUILD_FAMS.filter((f) => inFam(f, b.n)).map((f) => `<button data-fam="${f}">${BF[f]}</button>`).join("");
      break;
    }
    case "roll": q = "바꿀 굴린 수(내 유닛의 상아색 숫자)를 누르세요"; break;
    case "sign": {
      if (k.k.ops.some((o) => o.op === "atk" && o.f === "pm")) {
        const v = k.pay.length ? s.board[k.pay[0]].n : 0;
        q = "그대로 칠까요, ±1 할까요?";
        opts += `<button data-sign="0">${v} 그대로</button><button data-sign="1">${v + 1} (+1)</button>${v > 2 ? `<button data-sign="-1">${v - 1} (−1)</button>` : ""}`;
      } else { q = "더할까요, 뺄까요?"; opts += `<button data-sign="1">+1</button><button data-sign="-1">−1</button>`; }
      break;
    }
    case "pick": {
      const u = s.field.find((x) => x.uid === k.ch.roll![0])!;
      const v = u.pending[k.ch.roll![1]].v;
      const ds: number[] = [];
      for (let d = 2; d < v; d++) if (v % d === 0) ds.push(d);
      const split = k.k.ops.some((o) => o.op === "rollSplit");
      q = split ? `<b>${v}</b>를 어떻게 쪼갤까요?` : `<b>${v}</b>를 어느 약수로?`;
      opts += (split ? ds.filter((d) => d * d <= v) : ds).map((d) => `<button data-pick="${d}">${split ? `${d}×${v / d}` : d}</button>`).join("") || "<span>쪼갤 수 없음</span>";
      break;
    }
    case "enemy": { const v = attackValue(); q = v !== undefined ? `<b>${v}</b>로 공격할 적을 누르세요 · 비취색 테두리가 나눠떨어지는 적` : "공격할 적을 누르세요"; break; }
    case "ally": q = "대상이 될 내 유닛을 누르세요"; break;
  }
  return `<div class="q">【${esc(k.name)}】 ${q}</div><div class="opts">${opts}<button class="ghost" data-pc="cancel">취소</button></div>`;
}

function render() {
  const st = curStep();
  const av = attackValue();
  const apDots = Array.from({ length: c.rules.ap.max }, (_, i) => `<i class="${i < s.ap ? "on" : ""}"></i>`).join("");
  const cmd = commanderThreat();
  const lethal = cmd >= s.commander.hp && cmd > 0;
  const badge = cmd ? `<span class="threat${lethal ? " lethal" : ""}">${lethal ? "☠ 치명 " : "지휘관 "}−${cmd}</span>` : `<span class="threat zero">아군이 대신 막는 중</span>`;
  const ribbon = kind === "elite" ? `<div class="ribbon elite">정예</div>` : kind === "boss" ? `<div class="ribbon boss">우두머리</div>` : "";
  // 산판
  let board = "";
  for (let i = 0; i < c.rules.boardSize; i++) {
    const b = s.board[i];
    if (!b) { board += `<div class="bn empty"></div>`; continue; }
    let cls = "bn" + (b.from === "enemy" ? " en" : "");
    if (cast && cast.pay.includes(i)) cls += " pay";
    if (cast && cast.ch.x === b.id) cls += " x";
    if (st === "pay" && !cast!.pay.includes(i) && !payPossible(i)) cls += " no";
    if (st === "x" && cast!.pay.includes(i)) cls += " no";
    if (b.pin) cls += " pinned";
    board += `<button class="${cls}" data-b="${i}" data-bid="${b.id}">${cellInner(String(b.n))}</button>`;
  }
  const handEl = app.querySelector(".hand");
  const sx = handEl ? handEl.scrollLeft : 0;
  app.innerHTML = `
  <div class="hud"><span class="hp" data-cmd><span class="heart">♥</span>${Math.max(0, s.commander.hp)}<small>/${s.commander.maxHp}</small>${hpPips(Math.max(0, s.commander.hp), s.commander.maxHp)}</span>${badge}
    <span class="mid"><b>${s.turn}턴</b>${esc(encName)}</span><button class="ghost" data-go="help">?</button><button class="ghost" data-go="menu">☰</button></div>
  ${relicBar(true)}${ribbon}
  <div class="zone en">적 진영</div>
  <div class="field${s.enemies.length === 1 ? " one" : ""}">${s.enemies.map((e) => enemyTile(e, av, st)).join("")}</div>
  <div class="rail"><span class="lbl">산판 ${s.board.length}/${c.rules.boardSize} <small>· 주문과 일격의 재료 · 붉은 수는 적이 굴린 수</small></span><div class="board" data-anim style="grid-template-columns:repeat(${c.rules.boardSize > 10 ? Math.ceil(c.rules.boardSize / 2) : c.rules.boardSize},1fr)">${board}</div></div>
  <div class="last">${log.length ? log[log.length - 1] : "&nbsp;"}</div>
  <div class="zone me" style="justify-content:space-between">내 진영 ${s.field.length}/${c.rules.fieldSize}<span class="ap">AP ${apDots}</span></div>
  <div class="field">${s.field.map((u) => unitTile(u, st)).join("")}${'<div class="slot">빈 칸</div>'.repeat(Math.max(0, c.rules.fieldSize - s.field.length))}</div>
  ${inspectorHTML(st)}
  <div class="hand">${s.hand.map((h) => miniCard(h.id, h.uid)).join("") || '<span class="hint">손패 없음</span>'}</div>
  <div class="foot"><button class="ghost" data-do="auto" ${cast ? "disabled" : ""}>자동 공격</button>
    <button class="ghost" data-do="redraw" ${cast || s.ap < c.rules.ap.redraw ? "disabled" : ""}>새로 뽑기<small>AP ${c.rules.ap.redraw} · 덱 ${s.draw.length}${s.fallen?.length ? ` · ✝${s.fallen.length}` : ""}</small></button>
    <button class="dan grow" data-do="end" ${cast ? "disabled" : ""}>턴 종료</button></div>`;
  const h2 = app.querySelector(".hand");
  if (h2) h2.scrollLeft = sx;
  if (L.tut) tutDraw();
  flush(mineBanner);
  mineBanner = false;
  schedulePopups();
  if (!locked && s.phase === "player") saveLab();
}

/* ═════════════ 입력 ═════════════ */

function battleClick(el: HTMLElement) {
  const d = el.dataset;
  const st = curStep();
  if (d.pc === "fold") { setHintFold(!hintFold); return render(); }
  if (d.pc === "cancel") { cast = null; selRoll = null; selHand = null; inspect = null; return render(); }
  if (d.relic) {
    const fc = c.rules.freeCasts?.find((k) => k.id === d.relic);
    if (fc && !cast && !s.once.includes("free:" + fc.id) && payOptions(s, fc.cost, 1).length) return startCast(fc, fc.name, { free: fc.id });
    return relicInfo(d.relic);
  }
  if (d.pc === "pay") { if (cast && payValid()) cast.payDone = true; return advance(); }
  if (d.fam && cast) { cast.ch.fam = d.fam as BuildFam; return advance(); }
  if (d.sign !== undefined && cast) { cast.ch.sign = +d.sign as 1 | -1 | 0; return advance(); }
  if (d.pick && cast) { cast.ch.pick = +d.pick; return advance(); }
  if (d.b !== undefined) {
    const i = +d.b;
    if (!cast) { const n = s.board[i]?.n; if (n) toast(`${n}${fac(n) ? " = " + fac(n) : ""} · ${BUILD_FAMS.filter((f) => inFam(f, n)).map((f) => BF[f]).join("·") || "해당 계열의 수가 없음"}`); return; }
    if (st === "pay") {
      if (cast.k.cost?.rule === "allNonPrime") return;
      if (cast.pay.includes(i)) cast.pay = cast.pay.filter((x) => x !== i);
      else if (payPossible(i)) cast.pay.push(i);
      else return toast("이 수는 재료로 사용할 수 없음");
      return advance();
    }
    if (st === "x" && !cast.pay.includes(i)) { cast.ch.x = s.board[i].id; return advance(); }
    return;
  }
  if (d.r) {
    const [uid, pi] = d.r.split(":");
    if (cast && st === "roll") { cast.ch.roll = [uid, +pi]; return advance(); }
    if (cast) return;
    selHand = null;
    inspect = null;
    selRoll = selRoll && selRoll[0] === uid && selRoll[1] === +pi ? null : [uid, +pi];
    return render();
  }
  if (d.e) {
    if (cast && st === "enemy") { cast.ch.target = d.e; return advance(); }
    if (cast) return;
    if (selRoll) {
      const r = attack(c, s, selRoll[0], selRoll[1], d.e);
      selRoll = null;
      if (typeof r === "string") toast(r); else addLog(r);
      return check();
    }
    selHand = null;
    inspect = inspect === d.e ? null : d.e;
    return render();
  }
  if (d.u) {
    if (cast && st === "ally") { cast.ch.target = d.u; return advance(); }
    if (cast) return;
    selRoll = null;
    selHand = null;
    inspect = inspect === d.u ? null : d.u;
    return render();
  }
  if (d.st) { const u = s.field.find((x) => x.uid === d.st)!; return startCast(c.units[u.id].strike, c.units[u.id].name + " 일격", { unitUid: u.uid, strike: true }); }
  if (d.sk) { const u = s.field.find((x) => x.uid === d.sk)!; return startCast(c.units[u.id].skill!, c.units[u.id].name + " 기술", { unitUid: u.uid }); }
  if (d.ret) {
    const r = retreat(c, s, d.ret);
    if (r) toast(r);
    inspect = null;
    return render();
  }
  if (d.h) {
    if (cast) return;
    const uid = +d.h;
    if (selHand === uid) return useHand(uid); // 두 번 누르면 바로
    selRoll = null;
    inspect = null;
    selHand = uid;
    return render();
  }
  if (d.do === "deploy" || d.do === "cast") return selHand !== null ? useHand(selHand) : undefined;
  if (d.do === "auto") {
    const plan = planAttacks(s, c);
    if (!plan.length) return toast("적중 가능한 공격이 없음");
    for (const [uid, v, eid] of plan) {
      const u = s.field.find((x) => x.uid === uid);
      const pi = u ? u.pending.findIndex((p) => p.v === v) : -1;
      if (pi >= 0 && s.enemies.some((e) => e.uid === eid)) { const r = attack(c, s, uid, pi, eid); if (typeof r !== "string") addLog(r); }
    }
    selRoll = null;
    return check();
  }
  if (d.do === "redraw") {
    const r = redraw(c, s);
    if (typeof r === "string") toast(r); else addLog(r);
    selHand = null;
    return render();
  }
  if (d.do === "end") {
    selRoll = null; selHand = null; inspect = null;
    const ev = endTurn(c, s);
    const k = ev.findIndex((e) => e.t === "turn");
    addLog(k < 0 ? ev : ev.slice(0, k));
    if (k >= 0) addLog(ev.slice(k), false);
    // 적 턴 연출은 지금 화면 위에서, 끝나면 새 턴을 그린다
    locked = true;
    flush(false, false);
    const rest = k < 0 ? [] : ev.slice(k);
    const id = battleId;
    setTimeout(() => {
      if (id !== battleId) return;
      locked = false;
      snapshot();
      enqueue(rest);
      mineBanner = rest.length > 0;
      check();
    }, remaining() + 250);
  }
}

function useHand(uid: number) {
  const card = s.hand.find((h) => h.uid === uid);
  if (!card) return;
  if (c.units[card.id]) {
    const r = summon(c, s, uid);
    if (typeof r === "string") return toast(r === "진영이 가득 참" ? "진영이 가득 찼습니다. 유닛을 퇴각시키세요." : r);
    sfx("deploy");
    addLog(r);
    selHand = null;
    return render();
  }
  const sp = c.spells[card.id];
  if (sp.oncePerTurn && s.once.includes(sp.id)) return toast("턴당 1회");
  startCast(sp, sp.name, { spellUid: uid });
}

/* ═════════════ 보상·결과·오버레이 ═════════════ */

function renderReward() {
  const opts = L.opts;
  const used = unitCostSum(c, L.deck);
  const over = (id: string) => !!c.units[id] && used + c.units[id].cost > L.command;
  let pick = -1;
  const title = kind === "event" ? encName : kind === "elite" ? "☠ 정예 격파" : kind === "boss" ? "👑 우두머리 격파" : "승리";
  const draw = () => {
    app.innerHTML = `${hudLite(encName)}<div class="h2" style="margin-top:14px">${title}</div><div class="sub2">카드 1장을 골라 덱에 넣으세요${(L.rpk ?? 1) > 1 ? ` (${L.rpk}장 더)` : ""} · 지휘력 ${used}/${L.command}</div>
      ${opts.map((id, i) => `<button class="fc ${c.units[id] ? "unit" : "spell"}${pick === i ? " picked" : ""}" style="--rc:${c.spells[id] ? ROLE_COLOR[c.spells[id].role] : ""}" data-pick-r="${i}" ${over(id) ? "disabled" : ""}>${over(id) ? `<span class="overc">지휘력 부족</span>` : ""}<div class="l">${c.units[id] ? lock(c.units[id].def, GOLD, "n") + `<span class="die">${c.units[id].diceLabel}</span>${cmdPlate(c.units[id].cost)}` : `<div class="glyph">${spellIcon(id, c.spells[id].role, 46)}</div><span class="die" style="color:${ROLE_COLOR[c.spells[id].role]}">${c.spells[id].role}</span>`}</div><div class="r insp-p" style="border:none;background:none;padding:0;min-height:0;margin:0">${cardBody(id, undefined, true)}</div></button>`).join("")}
      <button class="pri wide" data-take ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "카드를 고르세요" : `「${c.units[opts[pick]]?.name ?? c.spells[opts[pick]].name}」 덱에 넣기`}</button>
      <button class="ghost wide" data-skip>건너뛰기</button>`;
  };
  rewardHandler = (el) => {
    if (el.dataset.pickR !== undefined) { pick = +el.dataset.pickR; draw(); return; }
    if (el.dataset.take !== undefined && pick >= 0) {
      L.deck.push(opts[pick]);
      L.rpk = (L.rpk ?? 1) - 1;
      if (L.rpk > 0 && opts.length > 1) { opts.splice(pick, 1); pick = -1; saveLab(); draw(); return; }
    }
    if (el.dataset.take !== undefined || el.dataset.skip !== undefined) {
      rewardHandler = null;
      afterReward();
    }
  };
  draw();
  scrollTo(0, 0);
}

/** 고유 강화: 덱의 유닛 하나를 다음 단계로 (같은 카드 여러 장이면 한 장만) */
function renderUpgrade(title: string, sub: string, done: () => void) {
  const ix = upgradable(c, L.deck);
  if (!ix.length) return done();
  let pick = -1;
  const stars = (lv: number, max: number) => `<span class="lvst">${"●".repeat(lv)}${"○".repeat(max - lv)}</span>`;
  const maxLv = (id: string) => { let n = 0, u = c.units[id]; while (u.next) { n++; u = c.units[u.next]; } return (u.lv ?? 0); };
  const strikeLn = (id: string) => { const u = c.units[id]; return `<span class="k st">일격 AP${u.strikeAp}</span>${effText(u.strike.cost, u.strikeText)}`; };
  const draw = () => {
    app.innerHTML = `${firstTip("upgrade")}<div class="h2" style="margin-top:14px">⚒ ${title}</div><div class="sub2">${sub}</div>
      ${ix.map((i, k) => { const id = L.deck[i], u = c.units[id], nx = c.units[u.next!];
        return `<button class="fc unit upg${pick === k ? " picked" : ""}" data-pick-u="${k}"><div class="l">${lock(u.def, GOLD, "n")}<span class="die">${u.diceLabel}</span></div>
          <div class="r insp-p" style="border:none;background:none;padding:0;min-height:0;margin:0"><h3>${u.name} → ${nx.name} ${stars(nx.lv ?? 0, maxLv(id))}</h3>
          ${u.diceLabel !== nx.diceLabel ? `<div class="ln now">주사위 ${u.diceLabel} → <b>${nx.diceLabel}</b></div>` : ""}<div class="ln was">${strikeLn(id)}</div><div class="ln now">▼ ${strikeLn(nx.id)}</div></div></button>`; }).join("")}
      <button class="pri wide" data-up ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "강화할 유닛을 고르세요" : `「${c.units[L.deck[ix[pick]]].name}」 강화`}</button>
      <button class="ghost wide" data-skip>건너뛰기</button>`;
  };
  rewardHandler = (el) => {
    if (el.dataset.pickU !== undefined) { pick = +el.dataset.pickU; draw(); return; }
    if (el.dataset.up !== undefined && pick >= 0) {
      if (gave("induction") && nextFloat(L.rng) < 0.25) { sfx("lose"); toast("강화 실패 (수학적 귀납법 포기)"); }
      else { upgradeAt(c, L.deck, ix[pick]); sfx("win"); }
    }
    if (el.dataset.up !== undefined || el.dataset.skip !== undefined) { rewardHandler = null; done(); }
  };
  draw();
  scrollTo(0, 0);
}
let rewardHandler: ((el: HTMLElement) => void) | null = null;

/* ═════════════ 원정 중 상점 · 사건 ═════════════ */

function nodeDoor(id: string, i: number) {
  return id === "@shop"
    ? `<button class="door rest" data-zone="${i}"><span class="ic">🛒 <small>상점</small></span><span class="bd"><span class="ttl">떠돌이 상점</span><div class="rw">전투 없이 냥으로 카드·강화·회복을 사고 카드를 덱에서 뺄 수 있습니다. 강화 보상은 없습니다.</div></span></button>`
    : `<button class="door rest" data-zone="${i}"><span class="ic">❓ <small>사건</small></span><span class="bd"><span class="ttl">갈림길</span><div class="rw">무슨 일이 기다릴지 모릅니다. 전투는 없습니다.</div></span></button>`;
}
function enterNode(t: "shop" | "event") {
  L.zone = undefined;
  L.picked[L.slot] = t;
  kind = t;
  if (t === "shop") {
    L.node = { t, stock: rewardOptions(c, L.rng, 3), sold: [], did: [], relic: relicOptions(() => nextFloat(L.rng), L.relics ?? [], nextFloat(L.rng) < 0.25 ? ["rare"] : ["common"], 1)[0] };
    L.screen = "shop";
    saveLab();
    return renderShopNode();
  }
  L.node = { t, id: EVENTS[nextInt(L.rng, EVENTS.length)].id };
  L.screen = "event";
  saveLab();
  renderEvent();
}
/** 상점·사건을 마치고 다음 자리로 (남은 강화가 있으면 먼저) */
function leaveNode() {
  L.node = undefined;
  rewardHandler = null;
  afterReward();
}
type ShopNode = { t: "shop"; stock: string[]; sold: number[]; did: string[]; relic?: string };
/** 상점 값 (산가지 왕관: +50%) */
const pr = (p: number) => (has("crown") ? Math.round(p * 1.5) : p);
const relicPrice = (id: string) => pr(RELIC[id].tier === "rare" ? RELIC_PRICE.rare : RELIC_PRICE.common);
type EventNode = { t: "event"; id: string; done?: boolean };
const unitPrice = (id: string) => pr(c.units[id] ? SHOP.card + Math.max(0, c.units[id].cost - 1) * SHOP.unitPerCommand : SHOP.card);
const cardFace = (id: string) => `<div class="l">${c.units[id] ? lock(c.units[id].def, GOLD, "n") + `<span class="die">${c.units[id].diceLabel}</span>${cmdPlate(c.units[id].cost)}` : `<div class="glyph">${spellIcon(id, c.spells[id].role, 46)}</div><span class="die" style="color:${ROLE_COLOR[c.spells[id].role]}">${c.spells[id].role}</span>`}</div><div class="r insp-p" style="border:none;background:none;padding:0;min-height:0;margin:0">${cardBody(id, undefined, true)}</div>`;
const cardCls = (id: string) => `fc ${c.units[id] ? "unit" : "spell"}`;
const cardRc = (id: string) => `--rc:${c.spells[id] ? ROLE_COLOR[c.spells[id].role] : ""}`;
const cardName = (id: string) => c.units[id]?.name ?? c.spells[id].name;
function renderShopNode() {
  document.body.className = "";
  const n = L.node as ShopNode;
  const g = L.gold ?? 0;
  const used = unitCostSum(c, L.deck);
  const btn = (key: string, price: number, label: string, ok = true) => {
    const done = n.did.includes(key);
    return `<button class="wide" data-buy-s="${key}" ${done || g < price || !ok ? "disabled" : ""}>${label} · ${done ? "구입 완료" : `${price}냥`}</button>`;
  };
  app.innerHTML = `${hudLite(`${L.act}막 · 상점`)}${towerHTML()}${firstTip("shop")}
    <div class="h2">떠돌이 상점</div><div class="sub2">보유 냥 <b>${g}</b> · 카드는 종류마다 한 장씩, 나머지는 한 번씩 살 수 있습니다 · 지휘력 ${used}/${L.command}</div>
    ${n.stock.map((id, i) => { const sold = n.sold.includes(i), over = !!c.units[id] && used + c.units[id].cost > L.command, p = unitPrice(id);
      return `<button class="${cardCls(id)}" style="${cardRc(id)}" data-buy-s="c${i}" ${sold || over || g < p ? "disabled" : ""}><span class="overc price">${sold ? "품절" : over ? "지휘력 부족" : `${p}냥`}</span>${cardFace(id)}</button>`; }).join("")}
    ${n.relic ? relicCard(n.relic, `data-buy-s="relic" ${n.did.includes("relic") || g < relicPrice(n.relic) ? "disabled" : ""}`, false, `<span class="overc price">${n.did.includes("relic") ? "품절" : `${relicPrice(n.relic)}냥`}</span>`) : ""}
    ${btn("remove", pr(SHOP.remove), "카드 1장 제거", L.deck.length > DECK_MIN)}
    ${btn("upgrade", pr(SHOP.upgrade), "강화 1회", upgradable(c, L.deck).length > 0)}
    ${btn("heal", pr(SHOP.heal), `♥${SHOP.healHp} 회복`, L.hp < L.maxHp)}
    <button class="pri wide" data-leave>떠나기</button>`;
}
function buyShop(key: string) {
  const n = L.node as ShopNode;
  if (!n || n.t !== "shop") return;
  const pay = (p: number) => { if ((L.gold ?? 0) < p) return false; L.gold = (L.gold ?? 0) - p; sfx("win"); return true; };
  const back = () => { L.screen = "shop"; saveLab(); renderShopNode(); };
  if (key[0] === "c") {
    const i = +key.slice(1), id = n.stock[i];
    if (n.sold.includes(i) || !pay(unitPrice(id))) return;
    n.sold.push(i); L.deck.push(id); toast(`「${cardName(id)}」을(를) 덱에 넣음`);
    return back();
  }
  if (n.did.includes(key)) return;
  if (key === "relic" && n.relic) { if (!pay(relicPrice(n.relic))) return; n.did.push(key); gainRelic(n.relic); return back(); }
  if (key === "heal") { if (!pay(pr(SHOP.heal))) return; L.hp = Math.min(L.maxHp, L.hp + SHOP.healHp); n.did.push(key); return back(); }
  if (key === "upgrade") {
    if (!pay(pr(SHOP.upgrade))) return;
    n.did.push(key); saveLab();
    return renderUpgrade("강화", "유닛 하나의 일격을 한 단계 강화 (상점)", back);
  }
  if (key === "remove") { if (!pay(pr(SHOP.remove))) return; n.did.push(key); saveLab(); return renderRemove(1, back); }
}
/** 덱에서 n장 제거 (최소 장수는 지킨다) */
function renderRemove(n: number, done: () => void) {
  let pick = -1;
  const draw = () => {
    const can = L.deck.length > DECK_MIN;
    app.innerHTML = `${hudLite("카드 제거")}<div class="h2" style="margin-top:14px">카드 제거</div><div class="sub2">덱에서 뺄 제거할 카드를 고르세요${n > 1 ? ` (${n}장 남음)` : ""} · 덱 ${L.deck.length}장 (최소 ${DECK_MIN})</div>
      ${L.deck.map((id, i) => `<button class="${cardCls(id)}${pick === i ? " picked" : ""}" style="${cardRc(id)}" data-pick-r="${i}" ${can ? "" : "disabled"}>${cardFace(id)}</button>`).join("")}
      <button class="pri wide" data-take ${pick < 0 ? "disabled" : ""}>${pick < 0 ? "카드를 고르세요" : `「${cardName(L.deck[pick])}」 제거`}</button>
      <button class="ghost wide" data-skip>그만두기</button>`;
  };
  rewardHandler = (el) => {
    if (el.dataset.pickR !== undefined) { pick = +el.dataset.pickR; draw(); return; }
    if (el.dataset.take !== undefined && pick >= 0) {
      L.deck.splice(pick, 1); sfx("burn"); n--; pick = -1;
      if (n > 0 && L.deck.length > DECK_MIN) { saveLab(); draw(); return; }
    }
    if (el.dataset.take !== undefined || el.dataset.skip !== undefined) { rewardHandler = null; done(); }
  };
  draw();
  scrollTo(0, 0);
}
function renderEvent() {
  document.body.className = "";
  const ev = EVENTS.find((e) => e.id === (L.node as EventNode).id)!;
  const afford = (k: { gold?: number; hp?: number } = {}) => (L.gold ?? 0) >= (k.gold ?? 0) && L.hp > (k.hp ?? 0);
  const left = AXIOMS.filter((a) => !L.axioms.includes(a.id)).length;
  app.innerHTML = `${hudLite(`${L.act}막 · 사건`)}${towerHTML()}${firstTip("event")}
    <div class="evt"><div class="evi">${ev.icon}</div><div class="evb"><div class="h2">${ev.name}</div><div class="sub2">${ev.text}</div></div></div>
    <div class="evchs">${ev.choices.map((ch, i) => {
      const ok = afford(ch.cost) && (!ch.gain.axiom || left);
      const k = ch.cost ?? {};
      const chip = k.hp ? `<span class="evc hp">♥${k.hp}</span>` : k.gold ? `<span class="evc gold">${k.gold}냥</span>` : `<span class="evc free">무료</span>`;
      const why = ok ? "" : `<small>${(L.gold ?? 0) < (k.gold ?? 0) ? "냥이 부족합니다" : L.hp <= (k.hp ?? 0) ? "♥가 부족합니다" : "포기할 공리가 없습니다"}</small>`;
      return `<button class="evch" data-evc="${i}" ${ok ? "" : "disabled"}>${chip}<span class="evl">${ch.label}${why}</span></button>`;
    }).join("")}</div>
    <button class="ghost wide" data-leave>지나가기</button>`;
  scrollTo(0, 0);
}
function chooseEvent(i: number) {
  const n = L.node as EventNode;
  if (!n || n.t !== "event" || n.done) return;
  const ev = EVENTS.find((e) => e.id === n.id)!, ch = ev.choices[i];
  if ((L.gold ?? 0) < (ch.cost?.gold ?? 0) || L.hp <= (ch.cost?.hp ?? 0)) return;
  L.gold = (L.gold ?? 0) - (ch.cost?.gold ?? 0);
  L.hp -= ch.cost?.hp ?? 0;
  n.done = true;
  encName = ev.name;
  applyGain(ch.gain);
}
/** 사건 보상: 바로 받는 것 → 카드 빼기 → 카드 보상 → 강화 순서 */
function applyGain(g: Gain) {
  if (g.gamble) {
    if (nextFloat(L.rng) < g.gamble.chance) { toast("성공!"); sfx("win"); return applyGain(g.gamble.win); }
    sfx("lose");
    if (g.gamble.lose === "fight") {
      toast("패배! 노름꾼이 달려든다.");
      L.node = undefined;
      const id = `gambler${Math.min(L.act, 3)}`;
      return startBattle([id], "elite", `${L.act}막 · ☠ ${c.enemies[id].name}`);
    }
    toast("꽝"); return leaveNode();
  }
  L.gold = (L.gold ?? 0) + (g.gold ?? 0);
  if (g.maxHp) L.maxHp += g.maxHp;
  if (g.hp) L.hp = Math.min(L.maxHp, L.hp + g.hp);
  if (g.command) L.command += g.command;
  if (g.axiom) {
    const left = AXIOMS.filter((a) => !L.axioms.includes(a.id));
    const a = left[nextInt(L.rng, left.length)];
    if (a) { L.axioms.push(a.id); useRules(L.diff, L.axioms, L.relics ?? []); toast(`공리 포기: ${a.name} — ${a.lose}`); }
  }
  L.ups += g.ups ?? 0;
  if (g.relic === "random") { const id = relicOptions(() => nextFloat(L.rng), L.relics ?? [], ["common"], 1)[0]; if (id) gainRelic(id); }
  if (g.relic === "pick") {
    L.ropts = relicOptions(() => nextFloat(L.rng), L.relics ?? [], ["common", "rare"], 3);
    if (L.ropts.length) { L.rnext = "leave"; L.screen = "relic"; saveLab(); return renderRelicPick(); }
  }
  saveLab();
  const next = () => {
    if (g.cards) { L.opts = rewardOptions(c, L.rng, 3); L.rpk = 1; L.node = undefined; L.screen = "reward"; saveLab(); return renderReward(); }
    leaveNode();
  };
  if (g.remove) return renderRemove(g.remove, next);
  next();
}

/* ═════════════ 공리 고르기 · 상점 · 카드함 ═════════════ */

function renderAxioms() {
  document.body.className = "";
  const d = diffOf(meta.diff), w = axiomWeight(meta.axioms), mw = minWeightOf(meta.diff), ok = w >= mw;
  const y = scrollY;
  app.innerHTML = `<div class="h2" style="margin-top:14px">공리 포기</div>
    <div class="sub2">${meta.short ? "빠른 원정 · " : ""}${d.name}: 무게 <b>${mw}</b> 이상 포기해야 출발할 수 있습니다 · 포기한 무게마다 포인트 +${WEIGHT_BONUS * 100}%</div>
    <div class="axbar ${ok ? "ok" : ""}">포기한 무게 <b>${w}</b> / ${mw} · 포인트 ×${(1 + w * WEIGHT_BONUS).toFixed(2)}</div>
    ${AXIOMS.map((a) => { const on = meta.axioms.includes(a.id);
      return `<button class="ax${on ? " on" : ""}" data-ax="${a.id}"><span class="aw">${"●".repeat(a.weight)}</span><span class="ab"><b>${a.name}</b><small>${on ? `<s>${a.keep}</s><br>✖ ${a.lose}` : a.keep}</small></span></button>`; }).join("")}
    <button class="pri wide" data-go="depart" ${ok ? "" : "disabled"}>${ok ? "출발" : `무게 ${mw - w}만큼 더 포기해야 합니다.`}</button>
    <button class="ghost wide" data-go="title">타이틀</button>`;
  scrollTo(0, y);
}

let lastPack: string[] = [];
/** 유닛 뽑기에서 고른 계열(null = 무작위)과 밀기 단계 */
let pullFam: string | null = null, pullPush = 0;
/** 방금 뽑은 카드를 펼치는 연출을 이번 그리기에서 할지 */
let gachaAnim = false;
/** 카드함 리셋은 두 번 눌러야 (실수 방지) */
let resetArmed = false;
function renderShop() {
  cards = loadCards(LAB_BASE, CARDS_KEY);
  const y = scrollY;
  const pp = unitPullPrice(pullFam ? pullPush : -1);
  resetFullFams(LAB_BASE, cards);
  const famIds = (f: string) => Object.keys(LAB_BASE.units).filter((id) => !LAB_BASE.units[id].base && inUnitFam(LAB_BASE, id, f));
  const famN = (f: string) => famIds(f).filter((id) => gotOf(cards, id) < UNIT_CAP).length;
  const anim = gachaAnim;
  gachaAnim = false;
  const tile = (id: string, i: number) => {
    const t = cardTile(id, `${LAB_BASE.units[id] ? RARITY_NAME[rarity(LAB_BASE, id)] + " 유닛" : "주문"} · 보유 ${cards.owned[id]}장 · 한도 ${gotOf(cards, id)}/${capOf(LAB_BASE, id)}`);
    return anim ? `<div class="gacha g${LAB_BASE.units[id] ? rarity(LAB_BASE, id) + 1 : 0}" style="--d:${(i * 0.55).toFixed(2)}s"><div class="gfront">${t}</div><div class="gback"><span>算</span></div></div>` : t;
  };
  app.innerHTML = `<div class="h2" style="margin-top:14px">상점</div>
    <div class="axbar ok">보유 포인트 <b>${cards.points}</b> · 최고 기록 ${cards.best} · 원정 ${cards.runs}회 (완주 ${cards.wins})</div>
    <div class="bl2">유닛 뽑기 · 1기 ${UNIT_PRICE}포인트</div>
    <div class="sub2" style="margin:0 0 6px">희귀도 보통 70% · 고급 24% · 희귀 6% · 계열을 고르고 포인트를 더 내면 해당 계열이 나올 확률이 높아집니다<br>같은 유닛은 ${UNIT_CAP}장, 같은 주문은 ${SPELL_CAP}장까지<br>한 계열 유닛이 모두 한도에 도달하면 그 계열의 한도가 초기화됩니다.</div>
    <div class="seg fam"><button data-pf="" class="${pullFam ? "" : "on"}">무작위</button>${UNIT_FAMS.map((f) => `<button data-pf="${f}" class="${pullFam === f ? "on" : ""}">${f}<small>남은 ${famN(f)}/${famIds(f).length}종</small></button>`).join("")}</div>
    ${pullFam ? `<div class="seg">${FAM_PUSH.map((x, i) => `<button data-pp="${i}" class="${pullPush === i ? "on" : ""}">+${x.cost} · ${pullFam} ${Math.round(x.p * 100)}%</button>`).join("")}</div>` : ""}
    <button class="pri wide" data-pull ${cards.points >= pp ? "" : "disabled"}>유닛 뽑기 (${pp})${pullFam ? ` · ${pullFam} ${Math.round(FAM_PUSH[pullPush].p * 100)}%` : ""}</button>
    <div class="bl2">카드 팩 · ${PACK_SIZE}장 ${PACK_PRICE}포인트</div>
    <div class="sub2" style="margin:0 0 6px">대부분 주문 · 카드마다 ${Math.round(PACK_UNIT * 100)}% 확률로 유닛 포함</div>
    <button class="wide" data-buy ${cards.points >= PACK_PRICE ? "" : "disabled"}>카드 팩 사기 (${PACK_PRICE})</button>
    ${lastPack.length ? `<div class="bl2">새로 얻은 카드</div><div class="gachas">${lastPack.map(tile).join("")}</div>` : ""}
    <button class="wide" data-go="coll">카드함 · 시작 덱</button><button class="ghost wide" data-testpts>테스트: 포인트 +${TEST_PTS}</button><button class="ghost wide" data-testreset>${resetArmed ? "한 번 더 누르면 카드함 초기화" : "테스트: 카드함 초기화"}</button><button class="ghost wide" data-go="title">타이틀</button>`;
  if (anim) {
    const el = app.querySelector(".gachas");
    if (el) el.scrollIntoView({ block: "center" });
    lastPack.forEach((id, i) => setTimeout(() => sfx(LAB_BASE.units[id] && rarity(LAB_BASE, id) >= 1 ? "win" : "skill"), 650 + i * 550));
  } else scrollTo(0, y);
}
/** 보상 카드 모양 (상점·카드함) */
function cardTile(id: string, tag: string, side = "") {
  const u = LAB_BASE.units[id], sp = LAB_BASE.spells[id];
  return `<div class="fc ${u ? "unit" : "spell"} r${rarity(LAB_BASE, id)}" style="--rc:${sp ? ROLE_COLOR[sp.role] : ""}"><span class="rtag">${tag}</span><div class="l">${u ? lock(u.def, GOLD, "n") + `<span class="die">${u.diceLabel}</span>${cmdPlate(u.cost)}` : `<div class="glyph">${spellIcon(id, sp.role, 46)}</div><span class="die" style="color:${ROLE_COLOR[sp.role]}">${sp.role}</span>`}</div><div class="r insp-p" style="border:none;background:none;padding:0;min-height:0;margin:0">${cardBody(id, undefined, true)}</div>${side}</div>`;
}
function editDeck(cmd: string) {
  cards = loadCards(LAB_BASE, CARDS_KEY);
  if (cmd === "reset") cards.deck = [...LAB_BASE.starter];
  else {
    const id = cmd.slice(1);
    if (cmd[0] === "+") { if (cards.deck.filter((x) => x === id).length < (cards.owned[id] ?? 0)) cards.deck.push(id); }
    else { const i = cards.deck.lastIndexOf(id); if (i >= 0) cards.deck.splice(i, 1); }
  }
  const order = [...Object.keys(LAB_BASE.units), ...Object.keys(LAB_BASE.spells)];
  cards.deck.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  saveCards(cards, CARDS_KEY);
}
/** 카드함 화면: 덱 편집 또는 골라 사기·분해 */
let collMode: "deck" | "trade" = "deck";
function renderCollection() {
  cards = loadCards(LAB_BASE, CARDS_KEY);
  const y = scrollY;
  const prob = deckProblem(LAB_BASE, cards, cards.deck);
  const used = unitCostSum(LAB_BASE, cards.deck);
  const all = [...Object.keys(LAB_BASE.units), ...Object.keys(LAB_BASE.spells)];
  const ids = all.filter((id) => (cards.owned[id] ?? 0) > 0);
  const trade = collMode === "trade";
  const row = (id: string) => {
    const n = cards.deck.filter((x) => x === id).length, have = cards.owned[id] ?? 0, u = LAB_BASE.units[id];
    if (trade) {
      const cp = copyPrice(LAB_BASE, cards, id), sv = scrapValue(LAB_BASE, cards, id);
      return cardTile(id, `${RARITY_NAME[rarity(LAB_BASE, id)]} · 보유 ${have}/${capOf(LAB_BASE, id)}`, `<div class="dkb trade"><button data-cp="${id}" ${cp !== null && cards.points >= cp ? "" : "disabled"}>${cp === null ? "한도" : `+1<small>${cp}P</small>`}</button><button data-sc="${id}" ${sv === null ? "disabled" : ""}>${sv === null ? "분해×" : `분해<small>+${sv}P</small>`}</button></div>`);
    }
    const full = n >= have || cards.deck.length >= DECK_MAX || (!!u && used + u.cost > LAB_BASE.rules.commandStart);
    return cardTile(id, `${RARITY_NAME[rarity(LAB_BASE, id)]} · 보유 ${have}`, `<div class="dkb"><button data-md="-${id}" ${n ? "" : "disabled"}>−</button><span>${n}</span><button data-md="+${id}" ${full ? "disabled" : ""}>+</button></div>`);
  };
  const nSlots = cards.slots ?? 1, cur = cards.slot ?? 0;
  const slots = `<div class="seg slots">${Array.from({ length: DECK_SLOTS }, (_, i) => i < nSlots
    ? `<button data-slot="${i}" class="${i === cur ? "on" : ""}">덱 ${i + 1}<small>${deckSlots(cards)[i].length}장</small></button>`
    : i === nSlots ? `<button data-buyslot ${cards.points >= SLOT_PRICE[i] ? "" : "disabled"}>🔒 덱 ${i + 1}<small>${SLOT_PRICE[i]}P로 열기</small></button>`
    : `<button disabled>🔒 덱 ${i + 1}<small>${SLOT_PRICE[i]}P</small></button>`).join("")}</div>`;
  app.innerHTML = `<div class="h2" style="margin-top:14px">카드함 · 시작 덱</div>
    <div class="seg"><button data-cm="deck" class="${trade ? "" : "on"}">덱 편집</button><button data-cm="trade" class="${trade ? "on" : ""}">골라 사기 · 분해<small>${cards.points}P</small></button></div>
    ${trade ? `<div class="sub2">가진 카드를 한 장 더 사거나(보유 한도까지), 남는 카드를 포인트로 바꿀 수 있습니다.<br>한 장 더: 주문 ${COPY_SPELL} · 유닛 ${COPY_UNIT.join("/")} (보통/고급/희귀)<br>분해: 주문 +${SCRAP_SPELL} · 유닛 +${SCRAP_UNIT.join("/")} · 덱 칸에 넣은 카드와 기본 카드는 그대로 남습니다.</div>`
    : `${slots}<div class="axbar ${prob ? "" : "ok"}">덱 <b>${cards.deck.length}</b>장 · 지휘력 <b>${used}/${LAB_BASE.rules.commandStart}</b> · ${prob ? `⚠ ${prob}` : "✓ 원정에 사용할 수 있습니다."}</div>
    <div class="sub2">${DECK_MIN}~${DECK_MAX}장, 유닛 1장 이상. 카드는 0단계로 시작하며 강화는 원정 중에 합니다. 원정에는 선택한 덱 칸의 덱이 출전합니다.</div>`}
    <div class="seg">${trade ? "" : `<button data-md="reset">기본 덱 불러오기</button>`}<button data-go="shop">상점</button><button data-go="title">타이틀</button></div>
    <div class="bl2">유닛</div>${ids.filter((id) => LAB_BASE.units[id]).map(row).join("")}
    <div class="bl2">주문</div>${ids.filter((id) => LAB_BASE.spells[id]).map(row).join("")}`;
  scrollTo(0, y);
}

/** 도전 과제 화면 */
let achArmed = false;
function renderChallenges() {
  cards = loadCards(LAB_BASE, CARDS_KEY);
  // 누적 과제는 화면을 열 때도 확인 (예전 기록으로 이미 이룬 것)
  const got = checkChallenges(LAB_BASE, cards, null);
  if (got.length) { saveCards(cards, CARDS_KEY); toast(`도전 과제 ${got.length}개 · +${got.reduce((a, x) => a + x.pts, 0)}P`); }
  const done = cards.ach ?? [], l = lifeOf(cards);
  const item = (ch: Challenge) => {
    const ok = done.includes(ch.id);
    const pr = ch.life?.(l);
    const bar = pr && !ok ? `<div class="achbar"><i style="width:${Math.min(100, Math.round((pr[0] / pr[1]) * 100))}%"></i><span>${Math.min(pr[0], pr[1])}/${pr[1]}</span></div>` : "";
    return `<div class="achi${ok ? " ok" : ""}"><span class="am">${ok ? "🏅" : "○"}</span><span class="at"><b>${esc(ch.name)}</b><small>${esc(ch.text)}</small>${bar}</span><span class="ap">${ok ? "✓" : `+${ch.pts}`}</span></div>`;
  };
  const groups = [...new Set(CHALLENGES.map((x) => x.group))];
  const sum = CHALLENGES.filter((x) => done.includes(x.id)).reduce((a, x) => a + x.pts, 0), max = CHALLENGES.reduce((a, x) => a + x.pts, 0);
  app.innerHTML = `<div class="h2" style="margin-top:14px">도전 과제</div>
    <div class="axbar ok">이룬 과제 <b>${done.length}/${CHALLENGES.length}</b> · 받은 포인트 ${sum}/${max} · 보유 ${cards.points}P</div>
    <div class="sub2">원정이 끝날 때 달성 여부를 확인하고, 처음 한 번 포인트를 지급합니다. 빠른 원정도 포함됩니다 (연습·모의 전투 제외).</div>
    ${groups.map((g) => `<div class="bl2">${g}</div>${CHALLENGES.filter((x) => x.group === g).map(item).join("")}`).join("")}
    <button class="wide" data-go="shop">상점</button><button class="ghost wide" data-achreset>${achArmed ? "한 번 더 누르면 도전 과제와 누적 기록 초기화" : "테스트: 도전 과제 초기화"}</button><button class="ghost wide" data-go="title">타이틀</button>`;
}

function renderEnd(win: boolean, opened: string | null = null) {
  document.body.className = "";
  let score = "";
  const wasPractice = !!L.practice;
  if (!wasPractice) {
    L.rec.won = win;
    L.rec.hpLeft = L.hp;
    const items = scoreOf(L.rec);
    const base = total(items);
    const w = axiomWeight(L.axioms);
    const pts0 = Math.round(base * (1 + w * WEIGHT_BONUS));
    const pts = L.short ? Math.round(pts0 * SHORT_PTS) : pts0;
    cards = loadCards(LAB_BASE, CARDS_KEY);
    cards.points += pts; cards.runs++; if (win) cards.wins++; cards.best = Math.max(cards.best, pts);
    const ctx = { win, short: !!L.short, diff: L.diff, boss: L.boss, rec: L.rec, deck: L.deck, relics: L.relics?.length ?? 0, weight: w };
    addLife(cards, ctx);
    const got = checkChallenges(LAB_BASE, cards, ctx);
    saveCards(cards, CARDS_KEY);
    L.practice = true; // 다시 그려도 두 번 더하지 않게
    score = `<div class="panel score">${items.map(([k, v]) => `<div class="sc"><span>${esc(k)}</span><b>+${v}</b></div>`).join("")}
      ${w ? `<div class="sc"><span>포기한 공리 무게 ${w} (×${(1 + w * WEIGHT_BONUS).toFixed(2)})</span><b>+${pts0 - base}</b></div>` : ""}
      ${L.short ? `<div class="sc"><span>빠른 원정 (×${SHORT_PTS})</span><b>−${pts0 - pts}</b></div>` : ""}
      <div class="sc tot"><span>포인트</span><b>${pts}</b></div>
      ${got.map((ch) => `<div class="sc ach"><span>🏅 도전 과제: ${esc(ch.name)}</span><b>+${ch.pts}</b></div>`).join("")}
      <div class="sc"><span>보유 포인트</span><b>${cards.points}</b></div></div>
      ${got.length ? `<button class="wide" data-go="ach">도전 과제 보기</button>` : ""}
      <button class="wide" data-go="shop">상점 (유닛 뽑기 ${UNIT_PRICE} · 카드 팩 ${PACK_PRICE})</button>`;
  }
  app.innerHTML = `<div class="result"><div class="rhead"><div class="rseal ${win ? "win" : "lose"}">${win ? "完" : "敗"}</div><div class="big ${win ? "win" : "lose"}">${win ? "승리" : "패배"}</div></div>
    <div class="sub2">${wasPractice ? esc(encName) + " 연습 종료" : win ? `${c.enemies[L.boss].name}을(를) 쓰러뜨렸습니다 · ${diffOf(L.diff).name}` : `${esc(encName)}에서 쓰러졌습니다 · ${diffOf(L.diff).name}`}</div>${towerHTML()}
    ${opened ? `<div class="unlock">🔓 새 최종 우두머리: <b>${c.enemies[opened].name}</b><small>${esc(c.enemies[opened].hint ?? c.enemies[opened].text ?? "")}</small></div>` : ""}
    <div class="panel">승리한 전투 ${L.won} · 덱 ${L.deck.length}장 · 지휘관 ♥${L.hp}/${L.maxHp}</div>${score}
    <button class="pri wide" data-go="start">다시 원정</button><button class="ghost wide" data-go="title">타이틀</button></div>`;
}

function openOv(html: string) {
  ov.innerHTML = `<div class="box">${html}<button class="wide ghost" data-ov="close">닫기</button></div>`;
  ov.style.display = "block";
  ov.scrollTop = 0;
}
const HELP = `<h2>규칙</h2><div class="help">
  <p><b>목표</b> — 적의 방어 수를 <b>1</b>로 만들면 쓰러집니다. 방어 수가 적의 생명입니다.</p>
  <p><b>출격</b> — 손패에서 유닛 카드를 누른 뒤 [출격]을 누르세요. 진영은 3칸입니다.</p>
  <p><b>나누기</b> — 내 턴이 시작되면 유닛마다 주사위를 굴립니다 (유닛 칸의 상아색 숫자). 숫자를 누른 다음 적을 누르면, <b>나누어떨어질 때</b> 방어 수가 몫으로 바뀝니다. 24 ÷ 6 → 4, 다시 4로 나누면 1입니다.</p>
  <p><b>산판</b> — 굴린 수는 가운데 산판(8칸)에 쌓입니다. 주문·일격·기술은 산판의 수를 <b>재료로 사용해</b> 효과를 냅니다.</p>
  <p><b>일격</b> — 유닛을 누르면 빨간 [일격] 버튼이 나타납니다. 산판의 수를 유닛마다 다른 방식으로 바꾸어 공격합니다 (13·17 같은 소수를 상대할 때 유용합니다). AP를 사용합니다 (첫 턴 2, 이후 매 턴 +2, 최대 5).</p>
  <p><b>적 차례</b> — 적도 같은 규칙으로 공격합니다. 적이 굴린 수로 아군의 방어 수가 나누어지면 피해를 입습니다. 쓰러진 유닛은 해당 전투에서 돌아오지 않습니다. 일부 강적은 <b>공격이 나누어떨어지지 않으면 굴린 수만큼 방어 수를 깎습니다</b>. 아군 진영이 비어 있으면 <b>지휘관</b>이 공격받습니다. 🔥 분노한 적은 한 번 더 공격합니다.</p></div>`;

/* ═════════════ 튜토리얼: 정해진 주사위로 한 판 (나눗셈 명중 → 산판 → 턴 종료 → 일격) ═════════════ */

let tutStep = 0, tutNo = 0;
interface TutStep { t: string; hl: string; next?: boolean; done?: () => boolean }
const hasN = (n: number) => s.board.some((b) => b.n === n);
const alive = (id: string) => s.enemies.some((e) => e.id === id);
const TUTS: { name: string; steps: TutStep[]; setup: () => void; sum: string[] }[] = [
  { name: "1편 · 나눗셈 공격",
    setup: () => { startBattle(["drifter"], "battle", "튜토리얼 1"); s.rng.dice = [4, 5]; },
    steps: [
      { t: "적 위의 큰 숫자 <b>24</b>가 <b>방어 수</b>입니다. 내 수로 <b>나누어떨어지면 공격이 적중</b>하고, 방어 수는 몫으로 바뀝니다. 방어 수가 <b>1</b>이 되면 적을 쓰러뜨립니다.", hl: ".t.e", next: true },
      { t: "손패에서 금색 <b>산가지</b>(유닛 카드)를 누른 뒤 <b>[출격]</b>을 누르세요.", hl: ".mc.unit, [data-do=deploy]", done: () => s.field.length > 0 },
      { t: "출격한 유닛이 주사위를 굴립니다 → 상아색 <b>4</b>. 4를 누르고 적을 누르세요. <b>24 ÷ 4 = 6</b>", hl: ".rolls button, .t.e.hit", done: () => (s.enemies[0]?.def ?? 0) < 24 },
      { t: "굴린 수는 <b>산판</b>에 쌓입니다. 산판의 수는 주문·일격의 <b>재료</b>로 쓰이며, 사용하면 사라집니다. 붉은 수는 적이 굴린 수입니다.", hl: ".rail", next: true },
      { t: "이번 턴을 마치세요. <b>[턴 종료]</b>를 누르면 적 차례가 시작됩니다. 적은 <b>자신이 굴린 수로 아군의 방어 수를 나눕니다</b>. 아군 진영이 비어 있으면 <b>지휘관 ♥</b>이 피해를 입습니다.", hl: "[data-do=end]", done: () => s.turn >= 2 },
      { t: "새 턴에 유닛이 <b>5</b>를 굴렸습니다. 5로는 6을 나눌 수 없죠. 이럴 때는 <b>일격</b>을 사용하세요. 유닛을 누르고 <b>[⚡ 일격]</b> → 산판의 <b>5</b> → <b>+1</b> → 적 순서로 누르세요. 일격에는 <b>AP</b>가 필요합니다 (금색 막대).", hl: ".t.p, [data-st], .board .bn:not(.empty), [data-sign=\"1\"], .t.e.can, .t.e.hit" },
    ],
    sum: ["<b>나누어떨어지면 적중</b>합니다. 방어 수는 몫으로 바뀌며, 1이 되면 적이 쓰러집니다.", "굴린 수는 <b>산판</b>에 쌓입니다. <b>주문·일격·기술</b>의 재료로 사용할 수 있습니다.", "<b>일격과 기술</b>은 AP를 사용합니다 (매 턴 +2). 유닛은 턴마다 한 번 공격합니다.", "적 차례에는 적이 굴린 수로 아군을 공격합니다. 진영이 비어 있으면 지휘관 ♥이 피해를 입습니다."] },
  { name: "2편 · 짓기·기술·분노",
    setup: () => {
      startBattle(["ghost13", "imp12"], "battle", "튜토리얼 2");
      const ev: V4Event[] = [];
      place(c, s, 8, "ally", ev); place(c, s, 2, "ally", ev);
      s.rng.dice = [5, 9, 5, 4];
      for (const id of ["sangaji+2", "pythagoras"]) { const h = s.hand.find((x) => x.id === id); if (h) summon(c, s, h.uid); }
      boardFromEmpty();
    },
    steps: [
      { t: "2편: <b>굴린 수로 나눌 수 없을 때</b>입니다. 유닛 둘이 이미 출격해 있습니다. 굴린 <b>5</b>와 <b>9</b>로는 13도 12도 나눌 수 없습니다. 이럴 때는 산판의 수를 조합해 공격할 수를 <b>만드세요</b>.", hl: ".rolls button, .t.e", next: true },
      { t: "손패에서 <b>[합치기]</b> 주문을 누르고 <b>[사용]</b>을 누르세요. 산판의 <b>8</b>과 <b>5</b>를 차례로 고르면 합인 <b>13</b>이 산판에 놓입니다. 주문은 AP 대신 산판의 수를 재료로 사용합니다.", hl: ".mc.spell, [data-do=cast], .board .bn:not(.empty)", done: () => hasN(13) || !alive("ghost13") },
      { t: "<b>산가지</b>를 누르고 <b>[⚡ 일격]</b> → 산판의 <b>13</b> → <b>그대로</b> → <b>열세 귀신</b> 순서로 누르세요. 13 ÷ 13 = 1, 적을 쓰러뜨립니다!", hl: ".t.p, [data-st], .board .bn:not(.empty), [data-sign=\"0\"], .t.e.can, .t.e.hit", done: () => !alive("ghost13") },
      { t: "🔥 <b>작은 셈꾼</b>이 혼자 남아 <b>분노</b>했습니다. 분노한 적은 이번 적 차례에 <b>한 번 더</b> 공격합니다. 적을 누르면 분노 조건을 확인할 수 있습니다.", hl: ".t.e", next: true },
      { t: "<b>기술</b>은 공격 대신 산판의 수를 바꿉니다. <b>피타고라스</b>를 누르고 <b>[⚙ 기술]</b> → 산판의 <b>2</b>를 고르면 <b>4</b>(2²)가 생깁니다.", hl: ".t.p, [data-sk], .board .bn:not(.empty)", done: () => hasN(4) || s.turn >= 2 },
      { t: "지은 수는 <b>다음 턴에도 산판에 남습니다</b>. AP를 모두 썼으니 <b>[턴 종료]</b>를 누르세요. 분노한 셈꾼이 두 번 공격합니다.", hl: "[data-do=end]", done: () => s.turn >= 2 },
      { t: "피타고라스가 <b>4</b>를 굴렸습니다. 4를 누르고 작은 셈꾼을 누르세요. <b>12 ÷ 4 = 3</b>", hl: ".rolls button, .t.e.hit", done: () => (s.enemies[0]?.def ?? 0) < 12 },
      { t: "마무리: <b>산가지의 [⚡ 일격]</b>을 사용하세요. 산판에 남은 <b>4</b> → <b>−1</b> → <b>3</b>을 고른 뒤 적을 누르면 3 ÷ 3 = 1!", hl: ".t.p, [data-st], .board .bn:not(.empty), [data-sign=\"-1\"], .t.e.can, .t.e.hit" },
    ],
    sum: ["굴린 수로 나눌 수 없다면 <b>주문으로 공격할 수를 만드세요</b> (합치기·한 걸음 등, AP 없음).", "<b>일격</b>: 산판의 수로 공격 (AP 사용) · <b>기술</b>: 산판의 수를 바꾸거나 새 수를 만듦 (AP 사용)", "지은 수는 다음 턴에도 산판에 남습니다. 미리 만들어 두세요.", "<b>🔥 분노</b>: 조건을 만족한 적은 이번 적 차례에 한 번 더 공격합니다. 적을 눌러 조건을 확인하세요.", "적 이름 옆 <b>ⓘ</b>를 누르면 특수 능력을 확인할 수 있습니다. 전투 시작 시에도 알림이 나타납니다.", "원정: 구역 선택 → 전투 → 카드 보상 → 강화 순서로 진행합니다. 각 막의 끝에는 우두머리가 기다립니다."] },
];
/** 마친 튜토리얼 (예전 저장은 true = 1편) */
function tutDoneList(): number[] { if (!Array.isArray(meta.tutDone)) meta.tutDone = meta.tutDone ? [0] : []; return meta.tutDone; }
function startTut(no = 0) {
  if (L && !L.practice) saveLab();
  useRules("easy", []);
  tutNo = no;
  const deck = no === 0 ? ["sangaji+2", "merge", "step"] : ["sangaji+2", "pythagoras", "merge"];
  L = { rng: createRng(7), deck, hp: 5, maxHp: 5, won: 0, act: 1, slot: 0, zb: 0, used: [], picked: [], opts: [], ups: 0, command: 99, screen: "battle", diff: "easy", boss: meta.boss, axioms: [], rec: emptyRecord(), practice: true, tut: true };
  tutStep = 0;
  popSeen = new Set(["intro"]);
  TUTS[no].setup();
  render();
}
function tutDraw() {
  const T = TUTS[tutNo].steps;
  while (tutStep < T.length - 1 && T[tutStep].done?.()) tutStep++;
  const st = T[tutStep];
  if (!st || s.phase !== "player") return;
  app.querySelector(".hud")?.insertAdjacentHTML("afterend", `<div class="coach"><span class="cn">${tutStep + 1}/${T.length}</span><div>${st.t}</div>${st.next ? `<button class="pri" data-tutn>다음</button>` : ""}</div>`);
  app.querySelectorAll(st.hl).forEach((el) => el.classList.add("tut-hl"));
}
function renderTutEnd(win: boolean) {
  document.body.className = "";
  const T = TUTS[tutNo];
  if (win) { const l = tutDoneList(); if (!l.includes(tutNo)) l.push(tutNo); saveMeta(); }
  const nextT = tutNo + 1 < TUTS.length;
  app.innerHTML = `<div class="result"><div class="rhead"><div class="rseal ${win ? "win" : "lose"}">${win ? "完" : "敗"}</div><div class="big ${win ? "win" : "lose"}">${win ? "잘했습니다!" : "다시 도전할까요?"}</div></div>
    <div class="sub2">튜토리얼 ${esc(T.name)}</div>
    ${win ? `<div class="tutsum"><b>기억할 것</b><ul>${T.sum.map((x) => `<li>${x}</li>`).join("")}</ul></div>` : ""}
    ${win && nextT ? `<button class="pri wide" data-tut="${tutNo + 1}">다음: 튜토리얼 ${esc(TUTS[tutNo + 1].name)}</button>` : ""}
    <button class="${win && nextT ? "" : "pri "}wide" data-go="start">원정 시작</button><button class="wide" data-tut="${tutNo}">이 튜토리얼 다시</button><button class="ghost wide" data-go="title">타이틀</button></div>`;
  scrollTo(0, 0);
}

/* ═════════════ 모의 전투: 런·카드함과 상관없는 자유 덱 1회 전투 (테스트용) ═════════════ */

const MOCK_KEY = "sangazi_lab_mock";
interface Mock { v: 1; n: Record<string, number>; lv: Record<string, number>; foe: number; hp: number; relics?: string[] }
interface Foe { act: number; kind: "elite" | "boss"; enemies: string[] }
/** 막별 정예(구역·노름꾼)와 우두머리(1·2막 우두머리, 최종 우두머리) */
function foeRoster(): Foe[] {
  const out: Foe[] = [];
  const seen = new Set<string>();
  const add = (act: number, kind: Foe["kind"], enemies: string[]) => { const k = enemies.join(","); if (!seen.has(k) && enemies.every((id) => LAB_BASE.enemies[id])) { seen.add(k); out.push({ act, kind, enemies }); } };
  for (let act = 1; act <= ACTS; act++) {
    for (const z of LAB_BASE.zones ?? []) if (z.act === act && z.kind === "elite") for (const en of z.encounters) add(act, "elite", en);
    add(act, "elite", [`gambler${act}`]);
    if (act < ACTS) for (const e of LAB_BASE.encounters) if (e.floor === act && e.kind === "boss") add(act, "boss", e.enemies);
  }
  for (const id of FINAL_BOSSES) add(ACTS, "boss", [id]);
  return out;
}
function loadMock(): Mock {
  try { const j = JSON.parse(localStorage.getItem(MOCK_KEY) ?? "null"); if (j?.v === 1) return j; } catch { /* 없음 */ }
  const n: Record<string, number> = {};
  for (const id of LAB_BASE.starter) n[id] = (n[id] ?? 0) + 1;
  return { v: 1, n, lv: {}, foe: 0, hp: 5 };
}
let mock: Mock | null = null;
function saveMock() { try { localStorage.setItem(MOCK_KEY, JSON.stringify(mock)); } catch { /* 저장 못 함 */ } }
const mockIds = () => [...Object.keys(LAB_BASE.units).filter((id) => !LAB_BASE.units[id].base), ...Object.keys(LAB_BASE.spells)];
const mockCard = (id: string) => { const k = mock!.lv[id] ?? 0; return LAB_BASE.units[id] && k ? `${id}+${k}` : id; };
function mockDeck(): string[] { return mockIds().flatMap((id) => Array<string>(mock!.n[id] ?? 0).fill(mockCard(id))); }
const MOCK_MAX = 30;
function renderMock() {
  mock ??= loadMock();
  document.body.className = "";
  const y = scrollY;
  const deck = mockDeck(), units = deck.filter((id) => LAB_BASE.units[id]).length;
  const foes = foeRoster();
  if (mock.foe >= foes.length) mock.foe = 0;
  const ok = units > 0 && deck.length <= MOCK_MAX;
  const foeBtn = (f: Foe, i: number) => { const e = LAB_BASE.enemies[f.enemies[0]];
    return `<button class="bo${mock!.foe === i ? " on" : ""}" data-mf="${i}">${lock(e.def, RED, "n")}<span><b>${f.kind === "boss" ? "👑 " : `<span class="rtg">정예</span> `}${f.enemies.map((id) => LAB_BASE.enemies[id].name).join(" + ")}</b><small>${esc(f.enemies.map(enemyBrief).filter((x, i, a) => a.indexOf(x) === i).join(" / "))}</small></span></button>`; };
  const row = (id: string) => { const u = LAB_BASE.units[id], n = mock!.n[id] ?? 0, k = mock!.lv[id] ?? 0, cid = mockCard(id);
    return `<div class="mk${n ? " has" : ""}"><button class="ghost nm" data-mi="${cid}"><b>${LAB_BASE.units[cid]?.name ?? LAB_BASE.spells[id].name}</b><small>${u ? `방어 ${LAB_BASE.units[cid].def} · ${LAB_BASE.units[cid].diceLabel} · 지휘력 ${u.cost}` : LAB_BASE.spells[id].role}</small></button>
      ${u && u.next ? `<button class="lvb" data-ml="${id}">${["0단계", "+", "++"][k]}</button>` : ""}<button data-mk="-${id}" ${n ? "" : "disabled"}>−</button><span class="ct">${n}</span><button data-mk="+${id}" ${deck.length >= MOCK_MAX ? "disabled" : ""}>+</button></div>`; };
  app.innerHTML = `<div class="h2" style="margin-top:14px">모의 전투:</div>
    <div class="sub2">테스트 전용입니다. 원정·카드함과 연동되지 않으며 기록도 저장되지 않습니다. 공리와 난이도는 적용되지 않습니다.</div>
    <button class="pri wide" data-mgo ${ok ? "" : "disabled"}>${ok ? `싸우기 · 덱 ${deck.length}장` : units ? `덱은 ${MOCK_MAX}장까지 넣을 수 있습니다.` : "유닛을 1장 이상 넣으세요."}</button>
    <div class="bl2">유물 (눌러서 켜고 끄기)</div><div class="relics mock">${RELICS.map((r) => `<button class="rl${mock!.relics?.includes(r.id) ? " on" : ""}" data-mr="${r.id}" title="${r.name}">${relicSVG(r.id, 22)}</button>`).join("")}</div>
    <div class="sub2" style="margin:2px 0 6px">${(mock.relics ?? []).map((id) => `<b>${RELIC[id].name}</b> ${esc(RELIC[id].text)}`).join(" · ") || "켠 유물 없음"}</div>
    <div class="bl2">지휘관 생명</div><div class="seg">${[1, 3, 5, 9, 99].map((h) => `<button data-mh="${h}" class="${mock!.hp === h ? "on" : ""}">♥${h}</button>`).join("")}</div>
    ${[1, 2, 3].map((a) => `<div class="bl2">${a}막 정예 · 우두머리</div>${foes.map((f, i) => (f.act === a ? foeBtn(f, i) : "")).join("")}`).join("")}
    <div class="bl2">덱 ${deck.length}장 (유닛 ${units}) · 이름을 누르면 카드 설명 보기 <button class="ghost mini" data-mk="clear">비우기</button> <button class="ghost mini" data-mk="starter">시작 덱</button></div>
    <div class="bl2">유닛</div>${mockIds().filter((id) => LAB_BASE.units[id]).map(row).join("")}
    <div class="bl2">주문</div>${mockIds().filter((id) => LAB_BASE.spells[id]).map(row).join("")}
    <button class="pri wide" data-mgo ${ok ? "" : "disabled"}>싸우기</button><button class="ghost wide" data-go="title">타이틀</button>`;
  scrollTo(0, y);
}
function mockEdit(cmd: string) {
  const m = mock!;
  if (cmd === "clear") m.n = {};
  else if (cmd === "starter") { m.n = {}; m.lv = {}; for (const id of LAB_BASE.starter) m.n[id] = (m.n[id] ?? 0) + 1; }
  else { const id = cmd.slice(1); m.n[id] = Math.max(0, (m.n[id] ?? 0) + (cmd[0] === "+" ? 1 : -1)); if (!m.n[id]) delete m.n[id]; }
  saveMock();
  renderMock();
}
function startMock() {
  const m = mock!;
  const deck = mockDeck();
  const f = foeRoster()[m.foe];
  if (!f || !deck.some((id) => LAB_BASE.units[id])) return;
  if (L && !L.practice) saveLab();
  useRules("easy", [], m.relics ?? []);
  L = { rng: createRng(Date.now() >>> 0), relics: [...(m.relics ?? [])], deck, hp: m.hp, maxHp: m.hp, won: 0, act: f.act, slot: 3, zb: 0, used: [], picked: [], opts: [], ups: 0, command: 99, screen: "battle", diff: "easy", boss: meta.boss, axioms: [], rec: emptyRecord(), practice: true, mock: true };
  popSeen = new Set();
  startBattle(f.enemies, f.kind, `모의 · ${f.enemies.map((id) => c.enemies[id].name).join(" + ")}`);
}
function renderMockEnd(win: boolean) {
  document.body.className = "";
  app.innerHTML = `<div class="result"><div class="rhead"><div class="rseal ${win ? "win" : "lose"}">${win ? "完" : "敗"}</div><div class="big ${win ? "win" : "lose"}">${win ? "승리" : "패배"}</div></div>
    <div class="sub2">${esc(encName)} · ${s.turn}턴 · 잃은 유닛 ${s.stats.unitsLost ?? 0} · 지휘관 ♥${Math.max(0, s.commander.hp)}/${L.maxHp}</div>
    <button class="pri wide" data-mgo>같은 덱으로 다시 싸우기</button><button class="wide" data-go="mock">구성 바꾸기</button><button class="ghost wide" data-go="title">타이틀</button></div>`;
  scrollTo(0, 0);
}

/* ═════════════ 클릭 한곳에서 ═════════════ */

app.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("button,[data-e],[data-u],[data-h]");
  if (!el || (el as HTMLButtonElement).disabled) return;
  if (el.matches("button")) sfx("tap");
  const d = el.dataset;
  if (d.go === "start") return renderAxioms();
  if (d.go === "depart") { if (axiomWeight(meta.axioms) >= minWeightOf(meta.diff)) newLab(); return; }
  if (d.ax) { const i = meta.axioms.indexOf(d.ax); if (i >= 0) meta.axioms.splice(i, 1); else meta.axioms.push(d.ax); saveMeta(); return renderAxioms(); }
  if (d.go === "shop") { lastPack = []; resetArmed = false; return renderShop(); }
  if (d.pf !== undefined) { pullFam = d.pf || null; lastPack = []; return renderShop(); }
  if (d.pp !== undefined) { pullPush = +d.pp; lastPack = []; return renderShop(); }
  if (d.testreset !== undefined) {
    if (!resetArmed) { resetArmed = true; lastPack = []; return renderShop(); }
    resetArmed = false;
    cards = loadCards(LAB_BASE, CARDS_KEY);
    const f = freshMeta(LAB_BASE);
    cards.owned = f.owned; cards.deck = f.deck; cards.got = undefined; cards.decks = undefined; cards.slot = 0;
    saveCards(cards, CARDS_KEY);
    toast("카드함을 기본 카드로 되돌렸습니다 (포인트와 기록은 유지됩니다).");
    lastPack = [];
    return renderShop();
  }
  if (el.dataset.testreset === undefined) resetArmed = false;
  if (d.testpts !== undefined) { cards = loadCards(LAB_BASE, CARDS_KEY); cards.points += TEST_PTS; saveCards(cards, CARDS_KEY); toast(`포인트 +${TEST_PTS}`); lastPack = []; return renderShop(); }
  if (d.pull !== undefined) { cards = loadCards(LAB_BASE, CARDS_KEY); const id = pullUnit(LAB_BASE, cards, pullFam, pullPush, CARDS_KEY); lastPack = id ? [id] : []; gachaAnim = !!id; return renderShop(); }
  if (d.buy !== undefined) { cards = loadCards(LAB_BASE, CARDS_KEY); lastPack = openPack(LAB_BASE, cards, CARDS_KEY) ?? []; gachaAnim = lastPack.length > 0; return renderShop(); }
  if (d.go === "coll") return renderCollection();
  if (d.go === "ach") { achArmed = false; scrollTo(0, 0); return renderChallenges(); }
  if (d.achreset !== undefined) {
    if (!achArmed) { achArmed = true; return renderChallenges(); }
    achArmed = false;
    cards = loadCards(LAB_BASE, CARDS_KEY); cards.ach = []; cards.life = undefined; saveCards(cards, CARDS_KEY);
    toast("도전 과제를 초기화했습니다 (포인트는 유지됩니다).");
    return renderChallenges();
  }
  if (d.cm) { collMode = d.cm as "deck" | "trade"; return renderCollection(); }
  if (d.slot !== undefined) { cards = loadCards(LAB_BASE, CARDS_KEY); switchSlot(cards, +d.slot, CARDS_KEY); return renderCollection(); }
  if (d.buyslot !== undefined) { cards = loadCards(LAB_BASE, CARDS_KEY); if (buySlot(cards, CARDS_KEY)) { toast(`덱 ${cards.slots}칸을 열었습니다 (현재 덱을 복사했습니다).`); switchSlot(cards, cards.slots! - 1, CARDS_KEY); } return renderCollection(); }
  if (d.cp) { cards = loadCards(LAB_BASE, CARDS_KEY); if (buyCopy(LAB_BASE, cards, d.cp, CARDS_KEY)) { toast(`${cardName(d.cp)} +1`); sfx("skill"); } return renderCollection(); }
  if (d.sc) { cards = loadCards(LAB_BASE, CARDS_KEY); const v = scrapValue(LAB_BASE, cards, d.sc); if (scrap(LAB_BASE, cards, d.sc, CARDS_KEY)) toast(`${cardName(d.sc)} 분해 · +${v}P`); return renderCollection(); }
  if (d.md) { editDeck(d.md); return renderCollection(); }
  if (d.go === "resume") return resumeLab();
  if (d.go === "title") return renderTitle();
  if (d.go === "help") return openOv(HELP);
  if (d.go === "mock") return renderMock();
  if (d.tut !== undefined) return startTut(+d.tut);
  if (d.tip) { (meta.seen ??= []).includes(d.tip) || meta.seen.push(d.tip); saveMeta(); app.querySelector(`[data-tipbox="${d.tip}"]`)?.remove(); return; }
  if (d.tutn !== undefined) { tutStep++; return render(); }
  if (d.mk) return mockEdit(d.mk);
  if (d.ml) { mock!.lv[d.ml] = ((mock!.lv[d.ml] ?? 0) + 1) % 3; saveMock(); return renderMock(); }
  if (d.mf !== undefined) { mock!.foe = +d.mf; saveMock(); return renderMock(); }
  if (d.mh !== undefined) { mock!.hp = +d.mh; saveMock(); return renderMock(); }
  if (d.mi) { useRules("easy", []); return openOv(`<div class="insp-p" style="min-height:0">${cardBody(d.mi, undefined, true)}</div>`); }
  if (d.mgo !== undefined) { mock ??= loadMock(); return startMock(); }
  if (d.theme) { setTheme(d.theme === "lacquer" ? "lacquer" : "wood"); return renderTitle(); }
  if (d.go === "sound") { setSound(!soundOn()); return renderTitle(); }
  if (d.go === "deck") return openOv(`<h2>덱 ${L.deck.length}장</h2>${L.deck.map((id) => `<div class="insp-p" style="min-height:0;margin:6px 0">${cardBody(id, undefined, true)}</div>`).join("")}`);
  if (d.go === "menu") return openOv(`<h2>메뉴</h2>${L && !L.practice && L.axioms.length ? `<div class="axl">포기한 공리 (무게 ${axiomWeight(L.axioms)})${AXIOMS.filter((a) => L.axioms.includes(a.id)).map((a) => `<div><b>${a.name}</b> ${a.lose}</div>`).join("")}</div>` : ""}${L?.screen === "battle" && s?.phase === "player" ? `<button class="wide" data-ov="win">이 전투를 승리한 것으로 처리 (실험용)</button>` : ""}<button class="wide" data-ov="sword">연습: 스물셋 검객 (빼기 기믹)</button><button class="wide" data-ov="p:gambler3">연습: 노름판 주인 (동전 기믹)</button>${FINAL_BOSSES.slice(0, meta.unlocked).map((id) => `<button class="wide" data-ov="p:${id}">연습 전투: ${c.enemies[id].name}</button>`).join("")}<button class="wide" data-ov="ragewarn">분노 경고: ${rageWarn ? "켜짐" : "꺼짐"}</button><button class="wide ghost" data-ov="quit">타이틀로 (원정은 저장됨)</button>`);
  if (d.buyS !== undefined) return buyShop(d.buyS);
  if (d.evc !== undefined) return chooseEvent(+d.evc);
  if (d.leave !== undefined) return leaveNode();
  if (d.diff) { meta.diff = d.diff; saveMeta(); return renderTitle(); }
  if (d.len) { meta.short = d.len === "short"; saveMeta(); return renderTitle(); }
  if (d.boss) { meta.boss = d.boss; saveMeta(); return renderTitle(); }
  if (d.zone !== undefined) return chooseZone(+d.zone);
  if (d.relic && L?.screen !== "battle") return relicInfo(d.relic);
  if (d.mr) { mock ??= loadMock(); const r = (mock.relics ??= []); const i = r.indexOf(d.mr); if (i >= 0) r.splice(i, 1); else r.push(d.mr); saveMock(); return renderMock(); }
  if (rewardHandler && (d.pickR !== undefined || d.pickU !== undefined || d.up !== undefined || d.take !== undefined || d.skip !== undefined)) return rewardHandler(el);
  if (!s || s.phase !== "player" || locked) return;
  snapshot();
  battleClick(el);
});
ov.addEventListener("click", (ev) => {
  const el = (ev.target as HTMLElement).closest<HTMLElement>("[data-ov]");
  if (!el && ev.target !== ov) return;
  const a = el?.dataset.ov ?? "close";
  ov.style.display = "none";
  if (a === "quit") { saveLab(); battleId++; renderTitle(); }
  if (a === "ragewarn") { setRageWarn(!rageWarn); toast(`분노 경고 ${rageWarn ? "켜짐" : "꺼짐"}`); }
  if (a === "win" && s && s.phase === "player") { s.phase = "won"; afterBattle(); }
  if (a === "sword" || a.startsWith("p:")) {
    const pid = a === "sword" ? "sword23" : a.slice(2);
    // 3막 강적 연습: 저장과 상관없이, 지금 덱(없으면 시작 덱)의 유닛을 모두 최고 단계로
    saveLab();
    useRules(L && !L.practice ? L.diff : meta.diff, L && !L.practice ? L.axioms : meta.axioms, L && !L.practice ? L.relics ?? [] : []);
    const deck = [...(L?.deck ?? c.starter)];
    for (let i = 0; i < deck.length; i++) while (c.units[deck[i]]?.next) deck[i] = c.units[deck[i]].next!;
    L = { ...(L ?? { rng: createRng(1), hp: 3, maxHp: 3, won: 0, zb: 0, used: [], picked: [], opts: [], ups: 0, command: 10, screen: "battle" as Screen, diff: meta.diff, boss: meta.boss, axioms: meta.axioms, rec: emptyRecord() }), deck, act: 3, slot: 3, zone: undefined, practice: true };
    startBattle([pid], c.enemies[pid].tier === "elite" ? "elite" : "boss", c.enemies[pid].name);
  }
});

renderTitle();
