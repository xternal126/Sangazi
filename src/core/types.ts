import type { DieSpec } from "./dice";
import type { Transform } from "./judge";
import type { Rng } from "./rng";

/* ---------- 효과 (눈의 성질) ---------- */

/** 굴린 합이 만족해야 할 조건 */
export type Condition = "any" | "prime" | "even" | "odd" | "square" | "high" | "fibonacci";

export type EffectAction =
  | { kind: "extraAttack" } // 한 번 더 공격할 수 있음 (EP는 따로 듦)
  | { kind: "gainEp"; n: number } // 플레이어 쪽만 의미
  | { kind: "heal"; n: number } // 공격자 회복
  | { kind: "bonusDamage"; n: number } // 명중 시 피해 증가
  | { kind: "stun" } // 명중 시 대상 다음 행동 불가
  | { kind: "poison"; n: number }; // 명중 시 대상에 독 n

export interface EffectDef {
  id: string;
  label: string;
  when: Condition;
  /** true면 명중했을 때만 발동. 대상에 거는 행동(피해·마비·독)은 이 값과 무관하게 명중이 필요하다. */
  onHit?: boolean;
  action: EffectAction;
}

/* ---------- 카드 ---------- */

export type Rarity = 0 | 1 | 2; // 일반 / 고급 / 희귀

export interface UnitCardDef {
  type: "unit";
  id: string;
  name: string;
  cost: number;
  rarity: Rarity;
  def: number;
  die: DieSpec; // 유닛은 주사위 1개
  hp: number;
  dmg: number;
  effects: string[];
}

export type SpellTarget = "ally" | "enemy" | "none";

export type SpellOp =
  | { op: "shrinkDie" } // 아군: 면 한 단계 ▼
  | { op: "growDie" } // 적: 면 한 단계 ▲
  | { op: "addDie"; die: DieSpec } // 적: 주사위 추가 (1의 열쇠를 잃게 함)
  | { op: "multiplyDef"; factor: number } // 적: 방어 수 배가
  | { op: "reduceDef" } // 아군: 방어 수 ÷ 최소 소인수 (합성수만)
  | { op: "transform"; t: Transform } // 아군: 이번 턴 판정 변환
  | { op: "shield" } // 아군: 받는 합이 제곱수면 1회 무효
  | { op: "taunt" } // 아군: 다음 적 턴에 이 유닛만 노림
  | { op: "revive" } // 아군: 다음 치명상을 HP 1로 버팀
  | { op: "grantEffect"; effect: string } // 아군: 이번 전투 동안 효과 부여
  | { op: "draw"; n: number }; // 즉시: 드로우

export interface SpellCardDef {
  type: "spell";
  id: string;
  name: string;
  cost: number;
  rarity: Rarity;
  target: SpellTarget;
  ops: SpellOp[];
  /** 쓰면 이번 전투에서 소멸 */
  exhaust?: boolean;
  text: string;
}

export type CardDef = UnitCardDef | SpellCardDef;

/* ---------- 적 ---------- */

export interface EnemyDef {
  id: string;
  name: string;
  def: number;
  dice: DieSpec[];
  hp: number;
  dmg: number;
  effects: string[];
  shield?: boolean;
  boss?: boolean;
  /** every 턴마다 enemy를 소환 (적이 max 미만일 때) */
  summon?: { every: number; enemy: string; max: number };
}

/* ---------- 규칙 수치 ---------- */

export interface Rules {
  epStart: number; // 1턴 EP
  epCap: number; // EP 상한
  drawPerTurn: number;
  handMax: number;
  fieldSize: number;
  attackCost: number;
  retreatCost: number;
  maxExtraAttacks: number; // 한 턴 추가 공격 상한 (유닛·적 공통)
  poisonCap: number;
  minFace: number; // 주사위 축소 하한
  maxFace: number;
  maxEnemyDice: number;
  maxDef: number; // 배가 상한
}

/** 전투 묶음 (지도 칸의 적 구성) */
export interface Encounters {
  early: string[][];
  late: string[][];
  elite: string[][];
  boss: string[][];
}

export type NodeType = "battle" | "elite" | "shop" | "rest" | "boss";

/** 원정 수치 */
export interface RunConfig {
  commanderHp: number;
  startGold: number;
  starterDeck: string[];
  mapRows: number; // 보스 전 행 수 (첫 행은 전투, 마지막 행은 휴식)
  mapCols: number;
  earlyRows: number; // 이 행까지 초반 전투
  eliteFromRow: number;
  /** 중간 행의 칸 종류 확률 (누적 아님) */
  nodeOdds: { battle: number; elite: number; shop: number; rest: number };
  battleGold: [number, number];
  eliteGold: [number, number];
  /** 보상 희귀도 확률 [일반, 고급, 희귀] */
  rewardRarity: { normal: [number, number, number]; elite: [number, number, number]; boss: [number, number, number]; shop: [number, number, number] };
  rewardChoices: number;
  shopItems: number;
  shopPrice: [number, number, number];
  removePrice: number;
  modPrice: number;
  restHealFrac: number;
  minUnits: number;
  modLimit: number; // ±보정 한계
  /** 지휘력: 덱의 유닛 코스트 합 상한 */
  commandStart: number;
  commandGain: { elite: number; boss: number };
  /** 다음 층으로 갈 때 회복 비율 */
  floorHealFrac: number;
  /** 무한 모드: 본편 층 수를 넘은 층마다 적 HP 배율 증가, dmgEvery 층마다 피해 +1 */
  endless: { hpPerFloor: number; dmgEvery: number };
}

/** 로스터 전체. core는 data를 직접 import하지 않고 이것을 받아 쓴다. */
export interface GameContent {
  cards: Record<string, CardDef>;
  enemies: Record<string, EnemyDef>;
  effects: Record<string, EffectDef>;
  rules: Rules;
  /** 층별 전투 구성. 길이 = 본편 층 수. 무한 모드는 마지막 층 구성을 강화해 쓴다 */
  floors: Encounters[];
  run: RunConfig;
}

/* ---------- 전투 상태 (JSON 직렬화 가능) ---------- */

export interface Status {
  poison: number;
  stunned: boolean; // 다음 행동 불가
  shield: boolean;
  taunt: boolean;
  revive: boolean;
  transforms: Transform[]; // 이번 턴
}

export interface Combatant {
  uid: string;
  name: string;
  def: number;
  baseDef: number;
  dice: DieSpec[];
  hp: number;
  maxHp: number;
  dmg: number;
  effects: string[];
  status: Status;
}

export interface Unit extends Combatant {
  side: "player";
  cardUid: number;
  cardId: string;
  attacked: boolean; // 이번 턴 공격 끝
  extra: number; // 이번 턴 받은 추가 공격 수
  dazed: boolean; // 마비로 이번 턴 공격 불가
}

export interface Enemy extends Combatant {
  side: "enemy";
  enemyId: string;
  boss: boolean;
}

/** 덱의 카드 한 장. die는 영구 개조된 주사위 (없으면 원본) */
export interface CardInstance {
  uid: number;
  id: string;
  die?: DieSpec;
}

/** 전투 중 카드. 퇴각한 유닛은 상태를 들고 손패로 돌아온다 */
export interface BattleCard extends CardInstance {
  unit?: Unit;
}

export type Phase = "player" | "won" | "lost";

export interface BattleState {
  rng: Rng;
  turn: number;
  ep: number;
  epMax: number;
  drawPile: BattleCard[];
  hand: BattleCard[];
  discard: BattleCard[];
  exhaust: BattleCard[];
  field: Unit[];
  enemies: Enemy[];
  commander: { hp: number; maxHp: number };
  phase: Phase;
  enemyTurns: number;
  nextEnemyUid: number;
  /** 적 강화 (무한 모드). 없으면 그대로 */
  scale?: EnemyScale;
}

export interface EnemyScale {
  hpMult: number;
  dmgAdd: number;
}

/* ---------- 이벤트 (UI 연출·로그·시뮬 통계용) ---------- */

export type BattleEvent =
  | { type: "turnStart"; turn: number; ep: number }
  | { type: "draw"; count: number }
  | { type: "deploy"; unit: string; cardId: string }
  | { type: "retreat"; unit: string }
  | { type: "spell"; cardId: string; target?: string }
  | {
      type: "attack";
      attacker: string;
      target: string;
      faces: number[];
      sum: number;
      hit: boolean;
      shielded: boolean;
      damage: number;
      triggered: string[];
      extraAttack: boolean;
      epGained: number;
      killed: boolean;
      revived: boolean;
    }
  | { type: "commanderHit"; attacker: string; damage: number }
  | { type: "poisonTick"; target: string; killed: boolean }
  | { type: "stunSkip"; target: string }
  | { type: "destroyed"; target: string }
  | { type: "summon"; enemy: string }
  | { type: "won" }
  | { type: "lost" };

export type ActionResult = { ok: true; events: BattleEvent[] } | { ok: false; reason: string };
