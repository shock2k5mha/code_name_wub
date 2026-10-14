import type { DeckLoad } from "@/lib/game/engine";

/** Small piles for the play table. They are not constructed decks. */
export const DRILL_PLAYER: DeckLoad = {
  name: "Hero",
  characterId: "tk802-001",
  main: [
    { id: "tk802-070", count: 2 },
    { id: "aot01-192", count: 2 },
    { id: "mha09-006", count: 4 },
    { id: "tk802-016", count: 4 },
  ],
};

export const DRILL_RIVAL: DeckLoad = {
  name: "Rival",
  characterId: "mha09-001",
  main: [
    { id: "mha09-004", count: 4 },
    { id: "mha09-012", count: 4 },
    { id: "tk802-016", count: 4 },
  ],
};
