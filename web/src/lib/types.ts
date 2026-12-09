/**
 * Shared shapes for the hub.
 *
 * Cards come from src/data/cards.json (loaded by lib/cards.ts).
 * Sets so far: Challenger: My Hero Academia Final Battle (mha09) and
 * TEKKEN 8 (tk802), transcribed from UVS Ultra. imageUrl points at their hosted preview.
 * A deck is a starting character, a primary symbol, and two lists of
 * { id, count }: the main deck and the sideboard. SQLite stores those
 * lists as JSON strings (prisma/schema.prisma, lib/decks.ts).
 */

export const CARD_TYPES = [
  "character",
  "foundation",
  "attack",
  "action",
  "asset",
  "backup",
  "arena",
  "token",
] as const;
export type CardType = (typeof CARD_TYPES)[number];

/** Resource symbols printed on UniVersus cards. "All" is the star symbol. */
export const SYMBOLS = [
  "All",
  "Air",
  "Chaos",
  "Death",
  "Earth",
  "Evil",
  "Fire",
  "Good",
  "Infinity",
  "Life",
  "Order",
  "Void",
  "Water",
] as const;
export type SymbolName = (typeof SYMBOLS)[number];

export const RARITIES = [
  "common",
  "uncommon",
  "rare",
  "ultra",
  "promo",
  "secret",
  "starter",
] as const;
export type Rarity = (typeof RARITIES)[number];

export type PrintedKeyword = {
  name: string;
  /** The number beside the keyword. "Stun: 2" has a rating of 2. */
  rating?: number;
  /** Printed as "Deadlock" in front of this keyword. */
  deadlock?: boolean;
  /** Extra printed requirement, such as Combo's "Weapon, Foundation". */
  requirement?: string;
};

export type Card = {
  id: string;
  name: string;
  type: CardType;
  set: string;
  setName: string;
  /** Collector number within the set, e.g. "001". */
  number: string;
  symbols: SymbolName[];
  rarity: Rarity;
  effect: string;
  /** Hosted on uvsultra.online. We do not store the image file. */
  imageUrl: string;
  traits?: string[];
  /** Keyword abilities printed on the card, with their ratings. */
  keywords?: PrintedKeyword[];
  /** Symbols printed as attuned (they still count toward the deck's primary symbol). */
  attunedSymbols?: SymbolName[];
  difficulty?: number;
  /** UVS Ultra labels this "Control". It is the check value. */
  check?: number;
  /** Printed block modifier. Omitted when the card cannot block. */
  block?: number;
  /** High, mid, or low, from the block icon. */
  blockZone?: "high" | "mid" | "low";
  speed?: number;
  damage?: number;
  /** High, mid, or low, from the attack icon. */
  attackZone?: "high" | "mid" | "low";
  vitality?: number;
  handSize?: number;
};

export type CardCount = {
  id: string;
  count: number;
};

export type DeckPayload = {
  name: string;
  characterId: string;
  /** Empty until the player picks a symbol from the starting character. */
  primarySymbol: SymbolName | "";
  main: CardCount[];
  side: CardCount[];
  /** Shown on the public Decks tab when true. */
  isPublic: boolean;
};

export type LegalityCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};
