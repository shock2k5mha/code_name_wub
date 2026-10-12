/**
 * Read-only card catalog. src/data/cards.json is the source of truth;
 * these helpers look cards up and filter them for the library.
 */

import cardsJson from "@/data/cards.json";
import type { Card, CardType, SymbolName } from "@/lib/types";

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
  q?: string;
  type?: CardType | "all";
  set?: string | "all";
  symbol?: SymbolName | "all";
};

// TODO: Call this from app/cards/page.tsx with the searchParams query string.
export function filterCards(filters: CardFilters): Card[] {
  const query = filters.q?.trim().toLowerCase() ?? "";
  return cards.filter((card) => {
    if (filters.type && filters.type !== "all" && card.type !== filters.type) {
      return false;
    }
    if (filters.set && filters.set !== "all" && card.set !== filters.set) {
      return false;
    }
    if (
      filters.symbol &&
      filters.symbol !== "all" &&
      !card.symbols.includes(filters.symbol)
    ) {
      return false;
    }
    if (!query) {
      return true;
    }
    return (
      card.name.toLowerCase().includes(query) ||
      card.effect.toLowerCase().includes(query) ||
      card.id.toLowerCase().includes(query)
    );
  });
}
