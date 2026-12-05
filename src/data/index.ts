import type { GameContent } from "../core/types";
import { CARDS } from "./cards";
import { EFFECTS } from "./effects";
import { ENCOUNTERS, ENEMIES } from "./enemies";
import { RUN } from "./run";
import { RULES } from "./rules";

export { STARTER_DECK } from "./cards";
export { ENCOUNTERS } from "./enemies";

export const CONTENT: GameContent = { cards: CARDS, enemies: ENEMIES, effects: EFFECTS, rules: RULES, encounters: ENCOUNTERS, run: RUN };
