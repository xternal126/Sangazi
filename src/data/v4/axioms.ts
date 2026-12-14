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
  { id: "equality", name: "등호 성립", weight: 3, keep: "적과 아군의 공격 횟수가 같다", lose: "정예·우두머리가 두 번 공격 (두 번째 굴림은 산판에 안 쌓임)",
    battle: (c) => { c.rules.enemyRolls = { normal: 1, elite: 2, boss: 2 }; c.rules.extraRollsOffBoard = true; } },
  { id: "continuity", name: "연속성", weight: 2, keep: "분노는 조건이 다 차야 온다", lose: "분노 조건이 한 단계 쉬워짐 (3턴마다 → 2턴마다 등)",
    battle: (c) => { c.rules.rageEasy = true; } },
  { id: "inverse", name: "역원의 존재", weight: 3, keep: "쓰러진 유닛도 다음 전투엔 돌아온다", lose: "쓰러진 유닛은 원정에서 영구히 빠짐" },
  { id: "induction", name: "수학적 귀납법", weight: 2, keep: "강화는 반드시 성공한다", lose: "강화가 25% 확률로 실패" },
  { id: "closure", name: "닫힘", weight: 2, keep: "산판의 수는 사라지지 않는다", lose: "적 턴이 끝날 때 산판의 무작위 수 1개 삭제",
    battle: (c) => { c.rules.leak = true; } },
  { id: "infinity", name: "무한 공리", weight: 2, keep: "산판은 8칸", lose: "산판 6칸",
    battle: (c) => { c.rules.boardSize = 6; } },
  { id: "choice", name: "선택 공리", weight: 3, keep: "매 턴 5장을 뽑는다", lose: "매 턴 4장",
    battle: (c) => { c.rules.drawPerTurn = 4; } },
  { id: "excluded", name: "배중률", weight: 2, keep: "나눠떨어지면 반드시 명중", lose: "나눠떨어져도 15%는 빗나감",
    battle: (c) => { c.rules.evade = 0.15; } },
  { id: "archimedes", name: "아르키메데스 성질", weight: 3, keep: "AP를 매 턴 +2", lose: "AP를 매 턴 +1 (첫 턴은 그대로)",
    battle: (c) => { c.rules.ap.gain = 1; } },
  { id: "associative", name: "결합 법칙", weight: 2, keep: "짓기 주문은 적힌 재료만 먹는다", lose: "짓기 주문 재료 +1개",
    battle: (c) => {
      for (const sp of Object.values(c.spells)) {
        if (sp.role !== "짓기" || !sp.cost) continue;
        const k = sp.cost.count;
        sp.cost.count = typeof k === "number" ? k + 1 : [k[0] + 1, k[1] + 1];
      }
    } },
  { id: "identity", name: "항등원", weight: 1, keep: "1도 산판에 쌓인다", lose: "유닛이 1을 굴리면 버려짐",
    battle: (c) => { c.rules.dropOnes = true; } },
  { id: "parallel", name: "평행선 공준", weight: 3, keep: "진영 3칸", lose: "진영 2칸",
    battle: (c) => { c.rules.fieldSize = 2; } },
  { id: "peano", name: "페아노 공리", weight: 1, keep: "카드 보상 3장 중 1장", lose: "카드 보상 2장 중 1장" },
  { id: "cauchy", name: "코시 수렴", weight: 2, keep: "깎인 방어 수는 그대로", lose: "한 턴 안 맞은 적은 방어 수 × 가장 작은 소인수 (원래 값까지)",
    battle: (c) => { c.rules.regen = true; } },
  { id: "meanvalue", name: "평균값 정리", weight: 1, keep: "막 사이에 지휘관 회복", lose: "막 사이 회복 없음" },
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
