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
  isPublic: boolean;
  createdAt: Date;
}): DeckPayload & { id: string; createdAt: Date } {
  return {
    id: record.id,
    name: record.name,
    characterId: record.characterId,
    primarySymbol: record.primarySymbol as SymbolName,
    main: JSON.parse(record.mainJson) as CardCount[],
    side: JSON.parse(record.sideJson) as CardCount[],
    isPublic: record.isPublic,
    createdAt: record.createdAt,
  };
}

export type ListedDeck = ReturnType<typeof parseDeckRecord> & {
  userId: string | null;
  creatorName: string;
};

function listedDeck(
  record: Parameters<typeof parseDeckRecord>[0] & {
    userId: string | null;
    user: { name: string } | null;
  },
): ListedDeck {
  return {
    ...parseDeckRecord(record),
    userId: record.userId,
    creatorName: record.user?.name ?? "Unknown",
  };
}

export async function listDecksForUser(userId: string) {
  const decks = await prisma.deck.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    include: { user: { select: { name: true } } },
  });
  return decks.map(listedDeck);
}

/** Public decks for the Decks tab and the home-page count. */
export async function listDecks() {
  const decks = await prisma.deck.findMany({
    where: { isPublic: true },
    orderBy: { createdAt: "desc" },
    take: 30,
    include: { user: { select: { name: true } } },
  });
  return decks.map(listedDeck);
}

export async function getDeck(id: string) {
  const deck = await prisma.deck.findUnique({ where: { id } });
  if (!deck) {
    return null;
  }
  return { ...parseDeckRecord(deck), userId: deck.userId };
}
