import type { GameContent } from "../core/types";
import { CARDS } from "./cards";
import { EFFECTS } from "./effects";
import { ENEMIES, FLOORS } from "./enemies";
import { RUN } from "./run";
import { RULES } from "./rules";

export { STARTER_DECK, TEST_DECK } from "./cards";
export { FLOORS } from "./enemies";

export const CONTENT: GameContent = { cards: CARDS, enemies: ENEMIES, effects: EFFECTS, rules: RULES, floors: FLOORS, run: RUN };
