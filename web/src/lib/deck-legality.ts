/**
 * Construction checks for the builder's live checklist.
 * This is not a full Universus rules engine. It only checks:
 * one starting character, 60+ cards in the main deck, at most 4 copies
 * of a card across main + sideboard, a sideboard of 0 or 10, every
 * card sharing the deck's primary symbol, and a printed difficulty on
 * every main deck and side deck card.
 * The builder does not edit the sideboard yet. That editor is planned;
 * these checks already expect a sideboard of 0 or 10.
 */

import { getCard } from "@/lib/cards";
import { SYMBOLS, type Card, type CardCount, type DeckPayload, type LegalityCheck, type SymbolName } from "@/lib/types";

export const MIN_MAIN = 60;
export const MAX_COPIES = 4;
export const SIDEBOARD_SIZE = 10;

function totalCopies(list: CardCount[]): number {
  return list.reduce((sum, entry) => sum + entry.count, 0);
}

/** Copy limit applies to main and sideboard together. */
function combinedCounts(main: CardCount[], side: CardCount[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const entry of [...main, ...side]) {
    counts.set(entry.id, (counts.get(entry.id) ?? 0) + entry.count);
  }
  return counts;
}

/** Printed resource symbols plus attuned symbols. */
export function resourceSymbols(card: Card): SymbolName[] {
  return [...new Set([...(card.symbols ?? []), ...(card.attunedSymbols ?? [])])];
}

/**
 * Symbols that make this deck legal. Empty when the character is missing
 * or no one symbol covers the character and every card. An empty deck
 * is viable on every resource symbol printed on the character.
 */
export function viableDeckSymbols(deck: DeckPayload): SymbolName[] {
  const character = getCard(deck.characterId);
  if (!character || character.type !== "character") {
    return [];
  }
  const cards = [...deck.main, ...deck.side]
    .map((entry) => getCard(entry.id))
    .filter((card): card is Card => Boolean(card));
  const onCharacter = new Set(resourceSymbols(character));
  return SYMBOLS.filter((symbol) => {
    if (!onCharacter.has(symbol)) {
      return false;
    }
    return cards.every((card) => resourceSymbols(card).includes(symbol));
  });
}

function sharesPrimary(cardId: string, primary: SymbolName): boolean {
  const card = getCard(cardId);
  if (!card) {
    return false;
  }
  return card.symbols.includes(primary) || (card.attunedSymbols ?? []).includes(primary);
}

export function checkDeckLegality(deck: DeckPayload): LegalityCheck[] {
  const character = getCard(deck.characterId);
  const mainCount = totalCopies(deck.main);
  const sideCount = totalCopies(deck.side);
  const copyMap = combinedCounts(deck.main, deck.side);
  const overCopy = [...copyMap.entries()].filter(([, count]) => count > MAX_COPIES);
  const primary = deck.primarySymbol;
  const symbolReady = primary !== "";
  const listed = [...deck.main, ...deck.side]
    .map((entry) => getCard(entry.id))
    .filter((card): card is NonNullable<typeof card> => Boolean(card));
  const symbolOffenders = symbolReady
    ? listed.filter((card) => !sharesPrimary(card.id, primary))
    : [];
  const missingDifficulty = listed.filter((card) => typeof card.difficulty !== "number");

  const characterOk = Boolean(character && character.type === "character");
  const characterHasSymbol = Boolean(
    symbolReady && character?.symbols.includes(primary),
  );

  return [
    {
      id: "character",
      label: "Starting character",
      ok: characterOk,
      detail: characterOk
        ? character!.name
        : "Pick one starting character.",
    },
    {
      id: "primary",
      label: "Primary symbol",
      ok: characterHasSymbol,
      detail: characterHasSymbol
        ? `${deck.primarySymbol} is on ${character!.name}`
        : "The character must include the deck’s primary symbol.",
    },
    {
      id: "main-size",
      label: `Main deck ${MIN_MAIN}+`,
      ok: mainCount >= MIN_MAIN,
      detail: `${mainCount}/${MIN_MAIN}`,
    },
    {
      id: "copies",
      label: `Max ${MAX_COPIES} copies`,
      ok: overCopy.length === 0,
      detail:
        overCopy.length === 0
          ? "OK"
          : overCopy
              .map(([id, count]) => `${getCard(id)?.name ?? id} ×${count}`)
              .join(", "),
    },
    {
      id: "sideboard",
      label: `Sideboard 0 or ${SIDEBOARD_SIZE}`,
      ok: sideCount === 0 || sideCount === SIDEBOARD_SIZE,
      detail: `${sideCount} cards`,
    },
    {
      id: "difficulty",
      label: "Printed difficulty",
      ok: missingDifficulty.length === 0,
      detail:
        missingDifficulty.length === 0
          ? "Every main deck and side deck card has a printed difficulty."
          : missingDifficulty.map((card) => card.name).join(", "),
    },
    {
      id: "symbols",
      label: "Primary symbol on every card",
      ok: symbolReady && symbolOffenders.length === 0,
      detail: !symbolReady
        ? "Choose a symbol."
        : symbolOffenders.length === 0
          ? "OK"
          : symbolOffenders.map((card) => card.name).join(", "),
    },
  ];
}

export function isLegal(deck: DeckPayload): boolean {
  return checkDeckLegality(deck).every((check) => check.ok);
}
/**
 * TODO: Fold this into checkDeckLegality. A card can also be legal if it
 * matches a symbol printed on the starting character, even when that is
 * not the primary. Nothing calls this yet.
 */
export function hasAttunedSymbol(
  cardSymbols: SymbolName[],
  characterSymbols: SymbolName[],
): boolean {
  return cardSymbols.some((symbol) => characterSymbols.includes(symbol));
}

