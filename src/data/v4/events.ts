/**
 * 원정 중 전투가 아닌 칸: 사건과 상점 (실험판).
 * 사건은 고르는 즉시 cost를 내고 gain을 받는다. 효과 처리는 src/lab4/main.ts의 applyGain.
 */
export interface Gain {
  gold?: number; hp?: number; maxHp?: number; command?: number;
  /** 강화 횟수, 덱에서 뺄 장수, 카드 보상(3장 중 1장) 횟수 */
  ups?: number; remove?: number; cards?: number;
  /** 아직 포기 안 한 공리 하나를 무작위로 더 포기 */
  axiom?: boolean;
  /** chance 확률로 win을 받는다. lose: "fight"면 지면 노름꾼(정예, 막마다 gambler1~3)과 싸운다 */
  gamble?: { chance: number; win: Gain; lose?: "fight" };
  /** 유물: random = 무작위 일반 유물, pick = 일반·희귀 3개 중 고르기 */
  relic?: "random" | "pick";
}
export interface EventChoice { label: string; cost?: { gold?: number; hp?: number }; gain: Gain }
export interface LabEvent { id: string; name: string; icon: string; text: string; choices: EventChoice[] }

export const EVENTS: LabEvent[] = [
  { id: "sieve", name: "에라토스테네스의 체", icon: "⛩", text: "덱을 체에 걸러 보자. 쓸모없는 카드는 덜어 내고 필요한 카드만 남긴다.",
    choices: [
      { label: "카드 1장 제거", gain: { remove: 1 } },
      { label: "♥1을 내고 카드 2장 제거", cost: { hp: 1 }, gain: { remove: 2 } },
    ] },
  { id: "pythagoras", name: "피타고라스 학당", icon: "📐", text: "피타고라스 학당의 비밀 수업. 배움에는 그만한 대가가 따른다.",
    choices: [
      { label: "♥2를 내고 강화 2회", cost: { hp: 2 }, gain: { ups: 2 } },
      { label: "25냥을 내고 강화 1회", cost: { gold: 25 }, gain: { ups: 1 } },
    ] },
  { id: "library", name: "무너진 서고", icon: "📜", text: "무너진 서고. 먼지 쌓인 책장 아래로 책과 엽전이 흩어져 있다.",
    choices: [
      { label: "카드 3장 중 1장 받기", gain: { cards: 1 } },
      { label: "흩어진 엽전 줍기 (+30냥)", gain: { gold: 30 } },
    ] },
  { id: "spring", name: "약수의 샘", icon: "⛲", text: "약수의 샘. 이곳의 물은 무엇이든 나누어떨어진다.",
    choices: [
      { label: "♥3 회복", gain: { hp: 3 } },
      { label: "최대 ♥ +1 (늘어난 만큼 회복)", gain: { maxHp: 1, hp: 1 } },
    ] },
  { id: "zeno", name: "제논의 거북이", icon: "🐢", text: "아킬레우스는 아직 거북이를 따라잡지 못했다. 거북이가 길을 묻는다.",
    choices: [
      { label: "♥1을 내고 지휘력 +2", cost: { hp: 1 }, gain: { command: 2 } },
      { label: "지휘력 +1", gain: { command: 1 } },
    ] },
  { id: "heresy", name: "이단의 서", icon: "📕", text: "공리를 하나 버릴 때마다 힘을 얻는다는 수상한 책이다.",
    choices: [
      { label: "무작위 공리 하나 더 포기 → 카드 2번 강화 · +40냥", gain: { axiom: true, ups: 2, gold: 40 } },
    ] },
  { id: "dice", name: "확률의 노름판", icon: "🎲", text: "노름꾼이 주사위를 흔든다. 판돈을 걸겠는가? 지면 쉽게 보내 주지 않을 것이다.",
    choices: [
      { label: "20냥 걸기: 이기면 60냥 · 지면 노름꾼과 결투", cost: { gold: 20 }, gain: { gamble: { chance: 0.5, win: { gold: 60 }, lose: "fight" } } },
      { label: "맨손으로 한 판: 이기면 카드 2번 강화 · 지면 노름꾼과 결투", gain: { gamble: { chance: 0.5, win: { ups: 2 }, lose: "fight" } } },
    ] },
  { id: "junk", name: "고물상", icon: "🧺", text: "낡은 셈 도구가 수레에 가득하다. 쓸 만한 물건이 섞여 있을지도 모른다.",
    choices: [
      { label: "♥1을 내고 아무 물건이나 고르기 (일반 유물)", cost: { hp: 1 }, gain: { relic: "random" } },
      { label: "50냥을 내고 유물 3개 중 1개 고르기", cost: { gold: 50 }, gain: { relic: "pick" } },
    ] },
];

/** 상점 값과 전투로 버는 냥 */
export const SHOP = {
  card: 35, unitPerCommand: 10, remove: 40, upgrade: 45, heal: 25, healHp: 2,
  start: 20, earn: { battle: 12, elite: 25, boss: 40 },
};
/** 막마다 상점·사건 문이 하나 더 열리는 자리 (ACT_PLAN 번호) */
export const NODE_SLOTS = [1, 2];
