/** v4 (나누기 공격 + 식 주사위) 타입. 상태는 JSON 직렬화 가능. */
import type { BuildFam, Fam } from "./nums";
import type { Rng } from "../rng";

/** 연소 비용. count가 [최소, 최대]면 그 범위 안에서 고른 만큼 태운다. */
export interface Cost {
  fam: Fam;
  count: number | [number, number];
  /** 태우는 수의 값 범위 */
  min?: number;
  max?: number;
  /** 특수 조건 */
  rule?: "twin" | "run3" | "zeck" | "allNonPrime" | "sameTwo";
}

/**
 * 효과 연산. "태운 수"는 비용으로 낸 수.
 * x: 비용과 별도로 고르는 산판의 수 하나 (태우지 않음). roll: 아군이 굴린 값 하나.
 */
export type Op =
  // 산판에 수 만들기
  | { op: "addSum" }                 // 태운 수의 합
  | { op: "addPlus"; n: number }      // 태운 수 + n (메르센·페르마 노트)
  | { op: "addCountSquare" }         // 태운 개수 k → k²
  | { op: "add8T1" }                 // 태운 삼각수 T → 8T+1
  | { op: "addOnes"; n: number }     // 1을 n개
  | { op: "addPow"; e: 2 | 3 }       // 태운 n → n^e
  | { op: "addTri" }                 // 태운 n → T(n)
  | { op: "addFactors" }             // 태운 합성수 → 소인수들
  | { op: "lucasSplit" }             // 태운 루카스 수 → 피보나치 두 개
  | { op: "duplicate" }              // 태운 수 → 같은 수 두 개
  | { op: "nextPrimeOf" }            // 태운 합성수 → 그보다 큰 가장 작은 소수
  // 산판의 수 x 바꾸기
  | { op: "step" }                   // x ± 1
  | { op: "nextTerm" }               // x → 고른 계열의 다음 항
  | { op: "mirror" }                 // 두 자리 x 뒤집기
  | { op: "doubleX"; fam?: Fam }     // x × 2 (fam이면 그 계열만)
  | { op: "pin" }                    // x 고정
  // 굴린 값 바꾸기
  | { op: "rollStep" }
  | { op: "rollSplit" }              // 합성수 → 두 인수 (두 번 공격)
  | { op: "rollDouble" }
  | { op: "rollDivisor" }
  | { op: "rollSquare" }
  // 지어서 공격 (대상 적)
  | { op: "atk"; f: AtkF; once?: boolean }
  /** 합성수를 가장 작은 소인수와 나머지 몫으로 쪼개 두 번 공격 */
  | { op: "atkSplit" }
  // 방어·회복
  | { op: "gcdShield" }
  | { op: "taunt" }
  | { op: "eraser" }
  | { op: "healMul" }                // 아군 하나 × 태운 수 (원래 값까지)
  | { op: "selfMul"; by: "two" | "sqrt" }
  // 운영
  | { op: "draw"; n: number }
  | { op: "drawPerBurn"; max: number }
  | { op: "gather" }
  | { op: "ap"; n: number };

export interface Castable {
  cost: Cost | null;
  ops: Op[];
  /** 턴당 1회 */
  oncePerTurn?: boolean;
}

export type Passive =
  | "abacus" | "evenKnight" | "doubler" | "sieve" | "twin" | "squareShield"
  | "surveyor" | "pascal" | "rabbit" | "cube" | "zeckStart" | "taunt";

/** 지어서 공격하는 값: 재료(태운 수) → 공격 값. pm은 고른 부호(−1·0·+1)를 더한다 */
export type AtkF = "sum" | "product" | "productPlus1" | "lcm" | "minus1" | "double" | "sqrt" | "tri" | "nextFib" | "plus2" | "maxPF" | "sqSum" | "cube" | "sumPlus1" | "pm" | "min";
export interface UnitDef {
  id: string; name: string; fam: string; cost: number;
  dice: string; diceLabel: string; def: number;
  passive?: Passive; passiveText?: string;
  /** 일격: 산판의 수를 이 유닛만의 방식으로 바꿔 공격 (턴당 1번, AP strikeAp) */
  strike: Castable; strikeText: string; strikeAp: number;
  /** 보조 기술 (없을 수 있음, AP skillAp 기본 1) */
  skill?: Castable; skillText?: string; skillAp?: number;
  /** 고유 강화: 강화된 카드면 원래 카드 id와 단계 (원래 카드는 0, 보상 후보에서 빠짐) */
  base?: string; lv?: number;
  /** 다음 단계 카드 id */
  next?: string;
}
export interface SpellDef extends Castable {
  id: string; name: string; role: string; text: string;
  /** 쓰면 이번 전투에서 사라짐 (버린 더미로 안 감) */
  exhaust?: boolean;
}
export type EnemyGimmick =
  | { kind: "growEvery"; every: number; mul: number }
  | { kind: "burnPrimesHeal" }
  | { kind: "burn"; what: "one" | "max" | "square" }
  | { kind: "boss"; shell: number; every: number; order: BuildFam[]; /** 방어 수 속 shell 지수 상한 (넘으면 곱하지 않음) */ maxExp?: number }
  /** 적 차례마다 동전: 앞면이면 방어 수 ×mul (원래 값까지), 뒷면이면 내 다음 턴 AP +1 */
  | { kind: "coin"; mul: number }
  /** 적 차례마다 산판의 두 자리 수 n개를 뒤집음 (12→21, 10→1) */
  | { kind: "mirror"; n: number }
  /** every턴마다 졸개 id를 부름 (적이 3마리 미만일 때) */
  | { kind: "summon"; every: number; id: string };
/** 분노 조건: 맞으면 이번 적 턴에 평소 공격 뒤 분노 주사위를 한 번 더 굴린다 */
export type RageWhen =
  | { kind: "hit" }                 // 이번 턴에 내게 맞았으면
  | { kind: "miss" }                // 지난 적 턴에 못 맞혔으면
  | { kind: "low"; frac: number }   // 방어 수가 원래의 frac 이하
  | { kind: "full" }                // 산판이 가득 차면
  | { kind: "every"; n: number }    // n턴마다
  | { kind: "alone" }               // 동료가 쓰러져 혼자 남으면
  | { kind: "divs"; n: number };    // 산판에 내 약수(>1)가 n개 이상
/** dice가 없으면 분노에 들어설 때 전체 풀(`V4Content.ragePool`)에서 지금 진영에 먹히는 주사위를 받는다 */
export interface EnemyRage { when: RageWhen; dice?: string }
export interface EnemyDef {
  id: string; name: string; floor: number; def: number; dice: string; diceLabel: string;
  tier?: "elite" | "boss"; gimmick?: EnemyGimmick; text?: string; rage?: EnemyRage;
  /** 공략 귀띔 (화면의 "팁") */ hint?: string;
  /** 이 수 미만으로는 나눌 수 없음 (작은 수 면역) */
  minDiv?: number;
  /** 예고 공격 주기 (rules.omen.every 대신) */
  omen?: number;
  /** 기믹: 내 유닛을 못 나누면 굴린 수만큼 뺀다 (특정 보스·정예만) */
  subtract?: boolean;
}

export interface V4Rules {
  drawPerTurn: number; handMax: number; fieldSize: number; boardSize: number;
  ap: { max: number; gain: number; skill: number[]; redraw: number; /** 첫 턴 AP (기본 0) */ start?: number };
  redrawCards: number;
  commandStart: number;
  /** 지휘관이 맞는 때: empty = 진영이 비었을 때만, noTarget = 맞힐 유닛이 없을 때도 */
  commanderHit?: "empty" | "noTarget";
  /** 턴 시작에 유닛마다 굴리는 횟수 (기본 1) */
  rollsPerUnit?: number;
  /** 예고 공격: 적마다 every 적 차례마다 진영을 무시하고 지휘관 −dmg. 그 내 턴에 그 적의 방어 수를 깎으면 저지 */
  omen?: { every: number; dmg: number };
  /** 쓰러진 유닛 카드: discard = 버린 더미로 (기본), gone = 이번 전투에서 사라짐 */
  fallen?: "discard" | "gone";
  /** 적이 유닛을 못 나눴을 때: none = 빗나감 (기본), subtract = 굴린 수만큼 빼기 (1 이하가 되면 쓰러짐) */
  enemyMiss?: "none" | "subtract";
  /** 적이 유닛을 쓰러뜨리면 지휘관도 −1 (관통) */
  pierce?: boolean;
  // ── 공리를 포기하면 켜지는 규칙 (docs/axioms.md) ──
  /** 등호 성립: 적의 두 번째부터의 굴림은 산판에 쌓이지 않음 */
  extraRollsOffBoard?: boolean;
  /** 연속성: 분노 조건이 한 단계 쉬워짐 */
  rageEasy?: boolean;
  /** 닫힘: 적 턴이 끝날 때 산판의 무작위 수 1개 삭제 (고정 수 제외) */
  leak?: boolean;
  /** 배중률: 나눠떨어져도 이 확률로 빗나감 (내 공격) */
  evade?: number;
  /** 항등원: 유닛이 1을 굴리면 산판에 안 쌓이고 버려짐 */
  dropOnes?: boolean;
  /** 코시 수렴: 이번 내 턴에 안 맞은 적은 가장 작은 소인수만큼 방어 수 ×(원래 값까지) */
  regen?: boolean;
  /** 적 한 마리가 적 차례에 굴리는 횟수 (기본 1). 정예·보스는 따로 */
  enemyRolls?: { normal: number; elite: number; boss: number };
  /** 카드 없이 턴마다 1번 쓸 수 있는 기본 행동 (예: 산판 일격) */
  freeCast?: Castable & { name: string; text: string };
  /** 유물이 주는 무료 행동 (턴당 1회씩) */
  freeCasts?: (Castable & { id: string; name: string; text: string })[];
  /** 가진 유물 id (battle.ts가 id로 효과를 건다, docs/relics.md) */
  relics?: string[];
  /** 적이 첫 차례에 더 굴리는 횟수 (넷째 자리) */
  firstEnemyExtra?: number;
}

export interface V4Content {
  units: Record<string, UnitDef>;
  spells: Record<string, SpellDef>;
  enemies: Record<string, EnemyDef>;
  rules: V4Rules;
  starter: string[];
  /** 층별 적 조합 (임시값) */
  encounters: { floor: number; kind: "normal" | "elite" | "boss"; enemies: string[]; weight?: number }[];
  /** 구역 (막 구조). 없으면 예전 3층 구조 */
  zones?: Zone[];
  /** 분노 주사위 전체 풀 */
  ragePool?: string[];
}

export interface Zone {
  id: string; name: string; act: number; kind: "zone" | "elite"; text: string;
  /** 전투 수 */ battles: number;
  /** 전투마다의 적 조합 (앞에서부터 차례로) */ encounters: string[][];
}

export interface Card { uid: number; id: string; /** 퇴각한 유닛의 남은 방어 수 (전투 안에서만) */ def?: number }
export interface Pending { v: number; ref?: number }
export interface V4Unit { uid: string; card: Card; id: string; def: number; maxDef: number; pending: Pending[]; attacked?: boolean }
export interface V4Enemy { uid: string; id: string; def: number; maxDef: number; /** 이번 내 턴 시작 때 방어 수 */ turnDef?: number; /** 지난 적 턴에 못 맞힘 */ missed?: boolean; /** 지난 적 턴에 굴린 수 (분노 포함) */ rolled?: number[]; /** 예고 공격까지 남은 적 차례 (1 = 이번 적 차례) */ omen?: number }
export interface Num { id: number; n: number; from: "ally" | "enemy"; /** 고정: 밀려나지 않고 적이 없애지 못함 (내가 재료로 쓰면 사라짐) */ pin?: boolean; /** 유물이 고정한 수 (같은 유물은 하나만) */ rp?: string }

export interface V4State {
  rng: Rng;
  turn: number;
  phase: "player" | "won" | "lost";
  commander: { hp: number; maxHp: number };
  draw: Card[]; hand: Card[]; discard: Card[];
  /** 이번 전투에서 쓰러져 사라진 유닛 카드 (rules.fallen = "gone") */
  fallen?: Card[];
  field: V4Unit[];
  enemies: V4Enemy[];
  board: Num[];
  nextId: number;
  ap: number;
  skillsUsed: number;
  skillUnits: string[];
  once: string[];        // 턴당 1회 카드 사용 기록
  /** 다음 턴 시작에 더 받는 AP (최대치를 넘을 수 있음) */
  apBonus?: number;
  /** 유물: 고정 못을 썼나, 체로 번 냥, 이번 턴 계열별 명중 */
  nailed?: boolean; relicGold?: number; famHits?: Record<string, number>;
  deployed?: number[];   // 이번 턴에 출격한 카드 uid (퇴각 후 재출격 금지)
  battleOnce: string[];  // 전투당 1회
  shield: number[];      // 이번 턴 공약수 방패
  tauntUid: string | null;
  eraser: number;
  stats: { built: number; builtHits: number; rollHits: number; rolls: number; commanderHits: number; rages?: number; unitsLost?: number; omens?: number; omensBlocked?: number };
  /** 전투 시작 때 적 수 (분노 조건 alone) */
  enemyStart?: number;
  /** 지금까지 만든 적 수 (소환된 적 uid용) */
  spawned?: number;
}

export interface Choice {
  pay?: number[];      // 태울 산판 위치
  x?: number;          // 바꿀 산판 위치
  roll?: [string, number]; // [유닛 uid, pending 위치]
  target?: string;     // 적 또는 아군 uid
  sign?: 1 | -1 | 0;
  fam?: BuildFam;
  pick?: number;       // 약수·쪼개기 선택값
}

export type V4Event =
  | { t: "roll"; uid: string; v: number }
  | { t: "hit"; src: string; target: string; v: number; def: number; built?: boolean }
  | { t: "evade"; src: string; target: string; v: number }
  | { t: "miss"; src: string; target: string; v: number }
  | { t: "kill"; target: string }
  | { t: "add"; n: number; id?: number; from?: "ally" | "enemy"; src?: string }
  | { t: "burn"; n: number; by?: string; id?: number }
  /** 산판이 넘쳐 가장 오래된 수가 밀려남 */
  | { t: "push"; n: number; id: number }
  /** 노름꾼 동전: 앞면이면 방어 수 ×mul (same: 이미 원래 값), 뒷면이면 다음 턴 AP +1 */
  | { t: "coin"; src: string; heads: boolean; mul: number; def: number; same: boolean }
  /** 거울: 산판의 수 id가 from → to */
  | { t: "mirror"; id: number; from: number; to: number; by: string }
  /** 소환: src가 새 적 uid(id)를 부름 */
  | { t: "summon"; src: string; uid: string; id: string }
  /** 작은 수 면역으로 막힘 */
  | { t: "immune"; src: string; target: string; v: number }
  /** 기믹으로 적 방어 수가 늘어남 */
  | { t: "grow"; target: string; mul: number; def: number }
  | { t: "draw"; n: number }
  | { t: "ap"; n: number }
  | { t: "heal"; target: string; def: number }
  | { t: "commander"; dmg: number }
  | { t: "blocked"; target: string; v: number }
  | { t: "info"; text: string }
  | { t: "rage"; src: string }
  | { t: "turn"; n: number }
  | { t: "eroll"; src: string; v: number; rage?: boolean }
  | { t: "omen"; src: string; blocked: boolean; dmg: number };
