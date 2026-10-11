/**
 * Shared shapes for the hub.
 *
 * Cards come from src/data/cards.json (loaded by lib/cards.ts).
 * The first real set is Challenger: My Hero Academia Final Battle,
 * transcribed from UVS Ultra. imageUrl points at their hosted preview.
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
  /** Symbols printed as attuned (they still count toward the deck's primary symbol). */
  attunedSymbols?: SymbolName[];
  difficulty?: number;
  /** UVS Ultra labels this "Control". It is the check value. */
  check?: number;
  /** Printed block modifier. Omitted when the card cannot block. */
  block?: number;
  speed?: number;
  damage?: number;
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
  primarySymbol: SymbolName;
  main: CardCount[];
  side: CardCount[];
};

export type LegalityCheck = {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
};
