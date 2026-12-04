import { createBattle, makeEnemy, makeUnit } from "../src/core/battle";
import type { BattleState, CardDef, EnemyDef, GameContent } from "../src/core/types";
import { CONTENT } from "../src/data";

/** 테스트용 로스터: 실제 로스터 + 결과가 고정된 주사위(1d1+k)를 쓰는 카드·적 */
export function testContent(extraCards: CardDef[] = [], extraEnemies: EnemyDef[] = []): GameContent {
  return {
    ...CONTENT,
    cards: { ...CONTENT.cards, ...Object.fromEntries(extraCards.map((c) => [c.id, c])) },
    enemies: { ...CONTENT.enemies, ...Object.fromEntries(extraEnemies.map((e) => [e.id, e])) },
  };
}

/** 빈 덱 전투에 유닛·적을 직접 배치 */
export function arena(c: GameContent, units: string[], enemies: string[], seed = 1): BattleState {
  const { state } = createBattle(c, { deck: [], enemies: [], commander: { hp: 30, maxHp: 30 }, seed });
  units.forEach((id, i) => state.field.push(makeUnit(c, { uid: 100 + i, id })));
  enemies.forEach((id) => state.enemies.push(makeEnemy(c, id, "e" + state.nextEnemyUid++)));
  return state;
}

export function fixedUnit(id: string, die: string, over: Partial<CardDef> = {}): CardDef {
  return { type: "unit", id, name: id, cost: 1, rarity: 0, def: 12, die, hp: 5, dmg: 1, effects: [], ...over } as CardDef;
}

export function fixedEnemy(id: string, dice: string[], over: Partial<EnemyDef> = {}): EnemyDef {
  return { id, name: id, def: 12, dice, hp: 5, dmg: 1, effects: [], ...over };
}
