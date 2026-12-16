/**
 * 공리 (docs/axioms.md): 런을 시작할 때 포기하면 그 런이 어려워진다. 무게 합이 난이도의 최소 포기량을 넘어야 한다.
 * battle: 로스터(규칙)를 바꾸는 것. run: 원정 진행에서 처리하는 것 (화면·시뮬이 id로 확인).
 */
import type { V4Content } from "../../core/v4/types";

export interface Axiom {
  id: string; name: string; weight: number;
  /** 지킬 때 / 포기하면 */ keep: string; lose: string;
  battle?: (c: V4Content) => void;
}

export const AXIOMS: Axiom[] = [
  { id: "equality", name: "등호 성립", weight: 3, keep: "적과 아군의 공격 횟수가 같음", lose: "정예와 우두머리가 두 번 공격함 (두 번째 굴림은 산판에 쌓이지 않음)",
    battle: (c) => { c.rules.enemyRolls = { normal: 1, elite: 2, boss: 2 }; c.rules.extraRollsOffBoard = true; } },
  { id: "continuity", name: "연속성", weight: 2, keep: "분노는 정해진 조건을 모두 채워야 발동함", lose: "분노 조건이 한 단계 쉬워짐 (3턴마다 → 2턴마다 등)",
    battle: (c) => { c.rules.rageEasy = true; } },
  { id: "inverse", name: "역원의 존재", weight: 3, keep: "쓰러진 유닛도 다음 전투에는 돌아옴", lose: "쓰러진 유닛은 원정에서 영구히 이탈함" },
  { id: "induction", name: "수학적 귀납법", weight: 2, keep: "강화는 반드시 성공함", lose: "강화가 25% 확률로 실패함" },
  { id: "closure", name: "닫힘", weight: 2, keep: "산판의 수가 사라지지 않음", lose: "적 차례가 끝날 때 산판의 무작위 수 1개가 사라짐",
    battle: (c) => { c.rules.leak = true; } },
  { id: "infinity", name: "무한 공리", weight: 2, keep: "산판은 8칸", lose: "산판은 6칸",
    battle: (c) => { c.rules.boardSize = 6; } },
  { id: "choice", name: "선택 공리", weight: 3, keep: "매 턴 카드 5장 뽑기", lose: "매 턴 카드 4장 뽑기",
    battle: (c) => { c.rules.drawPerTurn = 4; } },
  { id: "excluded", name: "배중률", weight: 2, keep: "나누어떨어지면 반드시 적중함", lose: "나누어떨어져도 15% 확률로 빗나감",
    battle: (c) => { c.rules.evade = 0.15; } },
  { id: "archimedes", name: "아르키메데스 성질", weight: 3, keep: "매 턴 AP +2", lose: "매 턴 AP +1 (첫 턴은 그대로)",
    battle: (c) => { c.rules.ap.gain = 1; } },
  { id: "associative", name: "결합 법칙", weight: 2, keep: "짓기 주문은 표시된 재료만 사용함", lose: "짓기 주문에 필요한 재료 +1개",
    battle: (c) => {
      for (const sp of Object.values(c.spells)) {
        if (sp.role !== "짓기" || !sp.cost) continue;
        const k = sp.cost.count;
        sp.cost.count = typeof k === "number" ? k + 1 : [k[0] + 1, k[1] + 1];
      }
    } },
  { id: "identity", name: "항등원", weight: 1, keep: "1도 산판에 쌓임", lose: "유닛이 1을 굴리면 그 수는 버려짐",
    battle: (c) => { c.rules.dropOnes = true; } },
  { id: "parallel", name: "평행선 공준", weight: 3, keep: "진영은 3칸", lose: "진영은 2칸",
    battle: (c) => { c.rules.fieldSize = 2; } },
  { id: "peano", name: "페아노 공리", weight: 1, keep: "카드 보상 3장 중 1장 선택", lose: "카드 보상 2장 중 1장 선택" },
  { id: "cauchy", name: "코시 수렴", weight: 2, keep: "깎인 방어 수가 그대로 유지됨", lose: "한 턴 동안 공격받지 않은 적은 방어 수 × 가장 작은 소인수 (최대 방어 수까지 회복)",
    battle: (c) => { c.rules.regen = true; } },
  { id: "meanvalue", name: "평균값 정리", weight: 1, keep: "막 사이에 지휘관을 회복함", lose: "막 사이에 지휘관을 회복하지 않음" },
];

/** 난이도: 지휘관 생명, 적 방어 수 배율, 포기해야 하는 공리 무게 합의 최소값 */
export const DIFFICULTIES = [
  { id: "easy", name: "쉬움", hp: 9, defMul: 1, minWeight: 0 },
  { id: "normal", name: "보통", hp: 5, defMul: 1, minWeight: 3 },
  { id: "hard", name: "어려움", hp: 3, defMul: 2, minWeight: 6 },
  { id: "hell", name: "지옥", hp: 1, defMul: 6, minWeight: 10 },
];
/** 포기한 무게 1마다 점수 +5% */
export const WEIGHT_BONUS = 0.05;

export const axiomWeight = (ids: string[]) => ids.reduce((a, id) => a + (AXIOMS.find((x) => x.id === id)?.weight ?? 0), 0);

/** 난이도·포기한 공리를 로스터에 적용 (복사본을 돌려준다) */
export function withRules(base: V4Content, diffId: string, abandoned: string[]): V4Content {
  const c: V4Content = JSON.parse(JSON.stringify(base));
  const d = DIFFICULTIES.find((x) => x.id === diffId) ?? DIFFICULTIES[1];
  if (d.defMul !== 1) for (const e of Object.values(c.enemies)) e.def *= d.defMul;
  for (const a of AXIOMS) if (abandoned.includes(a.id)) a.battle?.(c);
  return c;
}
