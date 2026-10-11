/**
 * Load saved decks from SQLite and turn the JSON columns back into arrays.
 * Saving happens in app/api/decks/route.ts, not here.
 */

import { prisma } from "@/lib/prisma";
import type { CardCount, DeckPayload, SymbolName } from "@/lib/types";

export function parseDeckRecord(record: {
  id: string;
  name: string;
  characterId: string;
  primarySymbol: string;
  mainJson: string;
  sideJson: string;
  createdAt: Date;
}): DeckPayload & { id: string; createdAt: Date } {
  return {
    id: record.id,
    name: record.name,
    characterId: record.characterId,
    primarySymbol: record.primarySymbol as SymbolName,
    main: JSON.parse(record.mainJson) as CardCount[],
    side: JSON.parse(record.sideJson) as CardCount[],
    createdAt: record.createdAt,
  };
}

export async function listDecks() {
  const decks = await prisma.deck.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return decks.map(parseDeckRecord);
}

export async function getDeck(id: string) {
  const deck = await prisma.deck.findUnique({ where: { id } });
  return deck ? parseDeckRecord(deck) : null;
}
