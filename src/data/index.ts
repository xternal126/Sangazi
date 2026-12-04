import type { GameContent } from "../core/types";
import { CARDS } from "./cards";
import { EFFECTS } from "./effects";
import { ENEMIES } from "./enemies";
import { RULES } from "./rules";

export { STARTER_DECK } from "./cards";
export { ENCOUNTERS } from "./enemies";

export const CONTENT: GameContent = { cards: CARDS, enemies: ENEMIES, effects: EFFECTS, rules: RULES };
