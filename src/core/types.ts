import type { DieSpec } from "./dice";
import type { Transform } from "./judge";
import type { Rng } from "./rng";

/* ---------- 수의 계열 ---------- */

/** 산판 수의 계열 (비용 조건·공명) */
export type NumClass =
  | "any"
  | "prime"
  | "composite"
  | "even"
  | "odd"
  | "square"
  | "triangular"
  | "fibonacci"
  | "pow2"
  | "mersenne" // 2ⁿ−1 (1·3·7·15·31…)
  | "cube" // 세제곱수 (1·8·27·64…)
  | "big" // 10 이상
  | "enemy"; // 적이 놓은 수

/* ---------- 효과 (눈의 성질) ---------- */

/** 굴린 합이 만족해야 할 조건 */
export type Condition = Exclude<NumClass, "enemy" | "big"> | "high";

export type EffectAction =
  // 직접 효과
  | { kind: "extraAttack" } // 한 번 더 공격
  | { kind: "heal"; n: number } // 공격자 회복
  | { kind: "bonusDamage"; n: number } // 명중 시 피해 증가
  | { kind: "stun" } // 명중 시 대상 다음 행동 불가
  | { kind: "poison"; n: number } // 명중 시 대상에 독 n
  // 공급: 굴린 뒤 산판에 수를 더 놓는다
  | { kind: "place"; n: number } // 정한 수
  | { kind: "dupIfPresent" } // 굴린 수가 이미 산판에 있으면 하나 더
  | { kind: "nextTriangular" } // 다음 삼각수
  | { kind: "factorRoll" } // 굴린 합성수 대신 그 소인수들을 놓는다
  | { kind: "fibNext" } // 굴린 수와 산판 맨 끝 수가 이웃 피보나치면 다음 항
  | { kind: "twinPrime" } // 쌍둥이 소수 짝
  // 변환
  | { kind: "mergePair" } // 같은 수 둘을 합쳐 두 배로
  | { kind: "splitLargest" } // 가장 큰 수를 반으로 쪼갬
  | { kind: "eatDivisor"; heal: number } // 자기 방어 수의 약수 하나를 지우고 회복
  | { kind: "eatEnemyPoison"; n: number } // 적의 수 하나를 먹고 대상에 독
  | { kind: "startFactor" } // (턴 시작) 합성수 하나 분해
  | { kind: "startMersenne" } // (턴 시작) 가장 큰 2의 거듭제곱 −1
  // 공명: 산판 상태를 읽음
  | { kind: "resOddDamage"; cap: number } // 산판의 홀수 개수(최대 cap)만큼 피해 +
  | { kind: "resSquareGuard"; need: number } // 제곱수 need개 이상이면 받는 피해 −1
  | { kind: "resPrimeStun"; need: number } // 소수 need개 이상이면 마비
  | { kind: "resRunDamage" } // 가장 긴 연속 수 길이 −1만큼 피해 +
  | { kind: "resClassDamage"; cls: NumClass; need: number; n: number } // 그 계열 need개 이상이면 피해 +n
  | { kind: "placeQuotient" } // 굴리기 전 맨 오른쪽 수 ÷ 주사윗값 (나눠떨어지면)
  | { kind: "placeTwinMid" } // 주사윗값 ±1이 모두 소수면 둘 다
  | { kind: "placeCubeRoll" } // 주사윗값이 2·3이면 세제곱
  | { kind: "placeOneIfOne" } // 주사윗값이 1이면 1 하나 더
  | { kind: "keyDamage"; n: number } // (패시브) 열쇠로 공격하면 피해 +n
  | { kind: "startDrawIfFew"; max: number } // (턴 시작) 산판 수 max개 이하면 1장 더
  | { kind: "startCollatz" } // (턴 시작) 가장 큰 수를 콜라츠 한 걸음
  // 턴 종료 공명 (플레이어가 턴을 끝낼 때, 적 차례 전)
  | { kind: "resPinDraw"; need: number } // 고정된 수 need개 이상 → 다음 턴 1장 더
  | { kind: "resSquareShot"; need: number; n: number } // 제곱수 need개 이상 → 무작위 적 피해 n
  | { kind: "resEmptyNova"; max: number; n: number; single?: boolean } // 산판 수 max개 이하 → 모든 적 피해 n
  | { kind: "resPrimeArmor"; need: number } // 소수 need개 이상 → 생명이 가장 적은 아군 보호막 +1
  // 밀려날 때
  | { kind: "pushSquareArmor"; cap: number }; // 제곱수가 밀려나면 생명이 가장 적은 아군 보호막 +1 (턴당 cap)

export interface EffectDef {
  id: string;
  label: string;
  /** 카드에 쓰는 전체 설명: 어떤 수를, 언제, 어떻게 */
  text: string;
  when: Condition;
  /** true면 명중했을 때만 발동. 대상에 거는 행동(피해·마비·독)은 이 값과 무관하게 명중이 필요하다. */
  onHit?: boolean;
  /** 발동 시점. 기본은 공격 시 */
  at?: "attack" | "turnStart" | "passive" | "turnEnd" | "onPush";
  action: EffectAction;
}

/* ---------- 카드 ---------- */

export type Rarity = 0 | 1 | 2; // 일반 / 고급 / 희귀

export interface UnitCardDef {
  type: "unit";
  id: string;
  name: string;
  /** 지휘력 코스트 (덱에 넣을 때의 부담). 전투 중 출격 비용은 없다 */
  cost: number;
  rarity: Rarity;
  def: number;
  die: DieSpec; // 유닛은 주사위 1개
  hp: number;
  dmg: number;
  effects: string[];
  /** 기술: 산판의 수를 연소해서 쓰는 능동 능력 (턴당 1회) */
  skill?: SkillDef;
  /** 고유 강화: 다음 단계 카드 id · 원본 id · 단계 (강화판은 보상·상점·도감에 따로 나오지 않음) */
  up?: string;
  base?: string;
  level?: number;
}

/** 유닛 기술. target self = 이 유닛 */
export interface SkillDef {
  pay: Cost;
  /** 낸 수를 지우지 않고 남긴다 (고정 등) */
  keep?: boolean;
  target: "self" | "enemy" | "none";
  ops: SpellOp[];
  text: string;
}

export type SpellTarget = "ally" | "enemy" | "none";

/** 주문 비용: 산판의 수로 낸다. 낸 수는 사라진다 (keep이면 남는다) */
export type Cost =
  | { kind: "free" }
  | { kind: "class"; cls: NumClass; count: number; distinct?: boolean; min?: number; max?: number }
  | { kind: "pair" } // 같은 수 2개
  | { kind: "twin" } // 쌍둥이 소수 쌍 (차이 2)
  | { kind: "run"; len: number } // 연속한 정수
  | { kind: "fibRun"; len: number } // 연속한 피보나치 항
  | { kind: "sum"; min: number } // 합이 min 이상
  | { kind: "all"; min: number } // 산판 전부 (min개 이상)
  | { kind: "upTo"; count: number } // 아무 수 1~count개 (플레이어가 골라 지움)
  | { kind: "targetDivisor"; count: number; min?: number } // 대상 적 방어 수의 약수
  | { kind: "divisorOf"; n: number; count: number; min?: number }; // 정해진 수의 약수

/** 계열 보너스: 비용을 낸 뒤 산판에 남은 cls 수의 개수만큼 +, 최대 cap */
export interface PerClass {
  cls: NumClass;
  cap: number;
}

/** 주문 작업. x = 낸 수 (한 개를 낼 때 그 값) */
export type SpellOp =
  // 산판 (대상 없음)
  | { op: "placeFactors" } // 낸 합성수의 소인수들을 놓는다
  | { op: "placeDouble" } // 2x
  | { op: "placeSum" } // 낸 수들의 합
  | { op: "placeSquare" } // x²
  | { op: "placeReverse" } // 자리 뒤집기
  | { op: "placeN"; n: number; count: number }
  | { op: "pin" } // 낸 수를 고정 (keep 비용과 함께)
  | { op: "boardPlus" } // 이번 전투 산판 +1칸
  | { op: "draw"; n: number }
  | { op: "gainAp"; n: number } // AP +n (rules.ap, 최대치까지)
  | { op: "erase" } // 효과 없음: 낸 수를 지우는 것 자체가 목적
  | { op: "damageAll"; n: number; stunPrime?: boolean }
  | { op: "placeFibPair" } // 낸 이웃 피보나치 두 수의 다음 두 항
  | { op: "placeSumPinned" } // 낸 수들의 합을 고정해서
  | { op: "placeTwins" } // 낸 소수 p의 p−2, p+2 중 소수인 것 모두
  | { op: "placeRunExt" } // x−1 또는 x+1 (가장 긴 연속을 늘리는 쪽)
  | { op: "placeProduct" } // 낸 수들의 곱
  | { op: "placeGcd" } // 낸 두 수의 최대공약수
  | { op: "placeNextPrime" } // x보다 큰 가장 작은 소수
  | { op: "placeCube" } // x³
  | { op: "placeCollatz" } // 짝수면 x/2, 홀수면 3x+1
  | { op: "placeQuot" } // 두 수 중 큰 수 ÷ 작은 수 (나눠떨어질 때)
  | { op: "placeHalves" } // x/2 두 개 (짝수)
  | { op: "placeNeighborPrimes" } // x±1 중 소수
  | { op: "healLowest"; n: number } // 생명이 가장 적은 아군 회복
  | { op: "pledge" } // 적금: 낸 수를 고정하고 턴 끝까지 남으면 다음 턴 2장 더 (keep)
  | { op: "recall" } // 이번 턴 밀려난 수 중 가장 큰 수를 다시 추가
  // 아군
  | { op: "shrinkDie" } // 면 한 단계 ▼
  | { op: "transform"; t: Transform } // 이번 턴 판정 변환
  | { op: "taunt" }
  | { op: "revive" } // 다음 치명상을 HP 1로 버팀
  | { op: "grantEffect"; effect: string }
  | { op: "bonusAttack" } // 이번 턴 공격 1회 더
  | { op: "setKey" } // 다음 공격 합을 x로 (1 제외)
  | { op: "keyOne" } // 다음 공격 합을 1로 (반드시 명중)
  | { op: "divideDef" } // 방어 수 ÷ x (나눠떨어질 때)
  | { op: "armorSqrt" } // 보호막 +√x
  | { op: "armor"; n: number; per?: PerClass }
  | { op: "armorGcd"; cap: number } // 낸 두 수의 최대공약수만큼 보호막 (최대 cap)
  | { op: "dmgUp"; n: number; per?: PerClass } // 이번 턴 피해 +n
  | { op: "rollPlus"; n: number } // 다음 공격 주사윗값 +n
  // 적
  | { op: "growDie" }
  | { op: "addDie"; die: DieSpec }
  | { op: "multiplyDef"; factor?: number } // factor 없으면 ×x
  | { op: "damage"; n: number; addMinPaid?: boolean; per?: PerClass }
  | { op: "stunIfDivides" } // x가 방어 수의 약수면 마비
  | { op: "stun" } // 대상 마비
  | { op: "poison"; n: number };

export interface SpellCardDef {
  type: "spell";
  id: string;
  name: string;
  rarity: Rarity;
  target: SpellTarget;
  pay: Cost;
  /** 낸 수를 지우지 않고 남긴다 (고정 등) */
  keep?: boolean;
  ops: SpellOp[];
  /** 쓰면 이번 전투에서 소멸 */
  exhaust?: boolean;
  text: string;
  /** 고유 강화: 다음 단계 카드 id · 원본 id · 단계 (강화판은 보상·상점·도감에 따로 나오지 않음) */
  up?: string;
  base?: string;
  level?: number;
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
  /** 시작 보호막 */
  armor?: number;
  /** 산판 기믹 (적 턴에 발동) */
  gimmick?: EnemyGimmick;
  /** 살아 있는 동안 산판 칸 증감 */
  boardDelta?: number;
  /** 도감·화면용 기믹 설명 */
  note?: string;
  boss?: boolean;
  /** every 턴마다 enemy를 소환 (적이 max 미만일 때) */
  summon?: { every: number; enemy: string; max: number };
  /** 돌격: n번째 적 턴마다 도발을 무시하고 지휘관을 직격 */
  charge?: number;
  /** 적 기술: 적 턴 시작에 산판의 수로 비용을 낼 수 있으면 연소하고 발동 */
  skill?: EnemySkill;
  /** 분노: 생명이 최대의 at 이하로 떨어지면 (적 턴 시작에) 한 번 돌입 */
  rage?: EnemyRage;
}

export type EnemyAct =
  | { act: "armor"; n: number } // 자기 보호막
  | { act: "heal"; n: number } // 자기 회복
  | { act: "allArmor"; n: number } // 모든 적 보호막
  | { act: "hitUnits"; n: number } // 진영 유닛 모두 피해 (보호막이 먼저 막음)
  | { act: "hitCommander"; n: number } // 지휘관 피해
  | { act: "dmgUp"; n: number }; // 이번 적 턴 공격 피해 +n

export interface EnemySkill {
  pay: Cost;
  acts: EnemyAct[];
  /** 쓴 뒤 다시 쓰기까지 적 턴 수 (기본 2 = 한 턴 쉼) */
  cd?: number;
  /** 화면 설명 (비용 → 효과) */
  text: string;
}

export interface EnemyRage {
  /** 최대 생명 대비 비율 (0.5 = 절반 이하) */
  at: number;
  /** 피해 + */
  dmg?: number;
  /** 매 턴 공격 횟수 + */
  attacks?: number;
  /** 돌입할 때 보호막 */
  armor?: number;
  /** 돌입할 때 방어 수가 이 수로 바뀜 */
  def?: number;
  text: string;
}

export type EnemyGimmick =
  | "splitDice" // 주사위를 하나하나 따로 놓음
  | "eatDivisor" // 자기 방어 수의 약수를 먹고 생명 +1
  | "seal" // 가장 큰 수 봉인
  | "eatOdd" // 홀수 하나를 지우고 아군에 독
  | "unpair" // 같은 수 쌍을 하나로
  | "shuffle" // 산판 순서 섞기
  | "succ" // 모든 수 +1
  | "primeArmor" // 산판 소수 2개마다 받는 피해 −1 (상시)
  | "twinRage" // 짝이 쓰러지면 주사위 축소
  | "mersenne" // 2의 거듭제곱 −1
  | "carmichael" // 소수 p → 3p
  | "perfect" // 자기 약수를 먹어 보호막
  | "goldbach" // 짝수 → 두 소수
  | "unpin" // 가장 오른쪽 고정된 수의 고정을 품
  | "fullRage" // 산판에 빈칸이 없으면 피해 +1
  | "forget"; // 산판 수가 6개 이상이면 오래된 수 2개 제거

/* ---------- 규칙 수치 ---------- */

export interface Rules {
  drawPerTurn: number;
  handMax: number;
  fieldSize: number;
  boardSize: number; // 산판 기본 칸 수
  maxNum: number; // 산판 수 상한
  maxExtraAttacks: number; // 한 턴 추가 공격 상한 (유닛·적 공통)
  poisonCap: number;
  minFace: number; // 주사위 축소 하한
  maxFace: number;
  maxEnemyDice: number;
  maxDef: number; // 배가 상한
  /** 기술 방식: free = 공격과 별개 (기본), replace = 그 턴 공격 대신 */
  skillMode?: "free" | "replace" | "one";
  /** 패 돌리기: 턴당 한 번, 그 턴의 기술 대신 손패를 모두 덱에 섞고 이만큼 뽑는다 (없거나 0이면 끔) */
  redraw?: number;
  /** AP: 턴마다 gain씩 쌓여 max에서 멈춤 (첫 턴 0, 전투마다 초기화). 있으면 skillMode 대신 이것으로 기술·패 돌리기를 제한 */
  ap?: ApRules;
}

export interface ApRules {
  max: number;
  gain: number;
  /** 첫 턴 AP (기본 0) */
  start?: number;
  /** 이번 턴 n번째 기술의 AP 비용 (길이 = 턴당 최대 기술 수, 같은 유닛은 턴당 한 번) */
  skill: number[];
  /** 패 돌리기 비용 (턴당 한 번) */
  redraw: number;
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
  /** 난이도: 지휘관 최대 체력만 다르다. 첫 항목이 기본 */
  difficulties: { id: string; name: string; hp: number }[];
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
  /** 상점 카드 강화 가격 (강화판이 있는 로스터에서만 쓰임) */
  upgradePrice?: number;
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
  armor: number; // 보호막 (피해를 먼저 흡수)
  taunt: boolean;
  key?: number; // 다음 공격 합 고정 (열쇠 꺼내기)
  rollPlus?: number; // 다음 공격 주사윗값 +n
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
  bonus: number; // 주문으로 받은 공격 횟수
  dazed: boolean; // 마비로 이번 턴 공격 불가
  skillUsed?: boolean; // 이번 턴 기술 사용
  dmgUp?: number; // 이번 턴 피해 +
  pushFx?: number; // 이번 턴 <밀려날 때> 발동 횟수
}

export interface Enemy extends Combatant {
  side: "enemy";
  enemyId: string;
  boss: boolean;
  /** 돌격 주기 (EnemyDef.charge) */
  charge?: number;
  /** 플레이어 턴 시작 때 생명 (이보다 줄면 돌격 저지) */
  chargeHp?: number;
  /** 적 기술 재사용까지 남은 적 턴 */
  skillCd?: number;
  /** 분노 돌입함 */
  raged?: boolean;
  /** 이번 적 턴 피해 + (기술) */
  dmgUp?: number;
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
  /** 산판. 앞쪽이 오래된 수 */
  board: BoardNum[];
  /** 주문으로 늘린 칸 수 */
  boardBonus: number;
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
  /** 이번 턴 쓴 기술 수 (skillMode one) */
  skillsUsed?: number;
  /** 쌓인 AP (rules.ap) */
  ap?: number;
  /** 이번 턴 패 돌리기를 했나 */
  redrawn?: boolean;
  /** 다음 턴 추가로 뽑을 장 수 */
  bonusDraw?: number;
  /** 이번 턴 밀려난 수 */
  pushed?: number[];
  /** 적금 묶음: id → 처음 개수 */
  pledges?: { id: number; need: number }[];
  /** 적 강화 (무한 모드). 없으면 그대로 */
  scale?: EnemyScale;
}

export interface BoardNum {
  n: number;
  from: "ally" | "enemy";
  pin?: boolean;
  /** 봉인한 적 uid (그 적이 쓰러지면 풀림). 봉인된 수는 칸만 차지 */
  seal?: string;
  /** 적금 묶음 id */
  pledge?: number;
}

export interface EnemyScale {
  hpMult: number;
  dmgAdd: number;
}

/* ---------- 이벤트 (UI 연출·로그·시뮬 통계용) ---------- */

export type BattleEvent =
  | { type: "turnStart"; turn: number }
  | { type: "draw"; count: number }
  | { type: "redraw"; returned: number; count: number }
  | { type: "ap"; n: number }
  | { type: "deploy"; unit: string; cardId: string }
  | { type: "retreat"; unit: string }
  | { type: "spell"; cardId: string; target?: string }
  | { type: "skill"; unit: string; cardId: string; target?: string }
  | { type: "turnEndFx"; unit: string; effect: string }
  | { type: "pledge"; kept: boolean }
  | {
      type: "attack";
      attacker: string;
      target: string;
      faces: number[];
      sum: number;
      hit: boolean;
      absorbed: number;
      damage: number;
      triggered: string[];
      extraAttack: boolean;
      killed: boolean;
      revived: boolean;
    }
  | { type: "spellHit"; target: string; damage: number; killed: boolean }
  | { type: "commanderHit"; attacker: string; damage: number; sum: number; charge?: boolean; skill?: boolean }
  | { type: "place"; n: number; from: "ally" | "enemy" }
  | { type: "pushOut"; n: number }
  /** 산판 변화. who = 유닛·적 uid 또는 카드 id, what = 설명 키 */
  | { type: "board"; who: string; what: BoardWhat; before: number[]; after: number[] }
  | { type: "poisonTick"; target: string; killed: boolean }
  | { type: "stunSkip"; target: string }
  | { type: "destroyed"; target: string }
  | { type: "summon"; enemy: string }
  | { type: "enemySkill"; enemy: string; paid: number[]; text: string }
  | { type: "rage"; enemy: string; text: string }
  | { type: "won" }
  | { type: "lost" };

export type BoardWhat =
  | "factor" | "merge" | "split" | "eat" | "dec" | "seal" | "unseal" | "unpair" | "shuffle" | "succ"
  | "carmichael" | "goldbach" | "pay" | "pin" | "full" | "unpin" | "forget";

export type ActionResult = { ok: true; events: BattleEvent[] } | { ok: false; reason: string };
