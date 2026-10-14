/**
 * Shared checks for creating and updating a deck. A draft may omit the
 * starting character and the symbol; the builder's validator still flags that.
 */

import { getCard } from "@/lib/cards";
import { SYMBOLS, type CardCount, type SymbolName } from "@/lib/types";

export type DeckWrite = {
  name: string;
  characterId: string;
  primarySymbol: SymbolName | "";
  main: CardCount[];
  side: CardCount[];
  isPublic: boolean;
};

function parseCounts(value: unknown): CardCount[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const counts: CardCount[] = [];
  for (const entry of value) {
    if (
      !entry ||
      typeof entry !== "object" ||
      typeof (entry as CardCount).id !== "string" ||
      typeof (entry as CardCount).count !== "number" ||
      !Number.isInteger((entry as CardCount).count) ||
      (entry as CardCount).count < 1
    ) {
      return null;
    }
    if (!getCard((entry as CardCount).id)) {
      return null;
    }
    counts.push({
      id: (entry as CardCount).id,
      count: (entry as CardCount).count,
    });
  }
  return counts;
}

export function parseDeckWrite(body: unknown): DeckWrite | { error: string } {
  if (!body || typeof body !== "object") {
    return { error: "Deck is invalid" };
  }
  const record = body as Record<string, unknown>;
  const name = typeof record.name === "string" ? record.name.trim() : "";
  const characterId = typeof record.characterId === "string" ? record.characterId : "";
  const primarySymbol = record.primarySymbol;
  const main = parseCounts(record.main);
  const side = parseCounts(record.side);

  if (!name) {
    return { error: "Name is required" };
  }
  if (characterId) {
    const character = getCard(characterId);
    if (!character || character.type !== "character") {
      return { error: "Starting character is invalid" };
    }
  }
  if (
    primarySymbol !== "" &&
    (typeof primarySymbol !== "string" || !SYMBOLS.includes(primarySymbol as SymbolName))
  ) {
    return { error: "Primary symbol is invalid" };
  }
  if (!main || !side) {
    return { error: "Deck lists are invalid" };
  }
  const isPublic = record.isPublic === true;

  return {
    name,
    characterId,
    primarySymbol: primarySymbol as SymbolName | "",
    main,
    side,
    isPublic,
  };
}

export function isDeckWrite(value: DeckWrite | { error: string }): value is DeckWrite {
  return !("error" in value);
}
