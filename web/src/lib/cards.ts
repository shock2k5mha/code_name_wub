/**
 * Read-only card catalog. src/data/cards.json is the source of truth;
 * these helpers look cards up and filter them for the library.
 */

import cardsJson from "@/data/cards.json";
import type { Card, CardType, Rarity, SymbolName } from "@/lib/types";

export const cards = cardsJson as Card[];

export function getCard(id: string): Card | undefined {
  return cards.find((card) => card.id === id);
}

export function getSets(): { code: string; name: string; count: number }[] {
  const bySet = new Map<string, { name: string; count: number }>();
  for (const card of cards) {
    const current = bySet.get(card.set);
    if (current) {
      current.count += 1;
    } else {
      bySet.set(card.set, { name: card.setName, count: 1 });
    }
  }
  return [...bySet.entries()].map(([code, value]) => ({
    code,
    name: value.name,
    count: value.count,
  }));
}

export function characters(): Card[] {
  return cards.filter((card) => card.type === "character");
}

export type CardFilters = {
  /** Case-insensitive substring of the card name. */
  q?: string;
  type?: CardType | "all";
  set?: string | "all";
  symbol?: SymbolName | "all";
  rarity?: Rarity | "all";
  difficulty?: number | "all";
  check?: number | "all";
  block?: number | "all";
  blockZone?: "high" | "mid" | "low" | "all";
  speed?: number | "all";
  damage?: number | "all";
  vitality?: number | "all";
  handSize?: number | "all";
};

function matchesChoice<T extends string>(
  value: T,
  selected: T | "all" | undefined,
): boolean {
  return !selected || selected === "all" || value === selected;
}

function matchesNumber(
  value: number | undefined,
  selected: number | "all" | undefined,
): boolean {
  return selected == null || selected === "all" || value === selected;
}

/** Library filter. Text matches the card name only. */
export function filterCards(filters: CardFilters): Card[] {
  const query = filters.q?.trim().toLowerCase() ?? "";
  return cards.filter((card) => {
    if (query && !card.name.toLowerCase().includes(query)) {
      return false;
    }
    if (!matchesChoice(card.type, filters.type)) {
      return false;
    }
    if (!matchesChoice(card.set, filters.set)) {
      return false;
    }
    if (!matchesChoice(card.rarity, filters.rarity)) {
      return false;
    }
    if (
      filters.symbol &&
      filters.symbol !== "all" &&
      !card.symbols.includes(filters.symbol)
    ) {
      return false;
    }
    if (!matchesNumber(card.difficulty, filters.difficulty)) {
      return false;
    }
    if (!matchesNumber(card.check, filters.check)) {
      return false;
    }
    if (!matchesNumber(card.block, filters.block)) {
      return false;
    }
    if (
      filters.blockZone &&
      filters.blockZone !== "all" &&
      card.blockZone !== filters.blockZone
    ) {
      return false;
    }
    if (!matchesNumber(card.speed, filters.speed)) {
      return false;
    }
    if (!matchesNumber(card.damage, filters.damage)) {
      return false;
    }
    if (!matchesNumber(card.vitality, filters.vitality)) {
      return false;
    }
    if (!matchesNumber(card.handSize, filters.handSize)) {
      return false;
    }
    return true;
  });
}
