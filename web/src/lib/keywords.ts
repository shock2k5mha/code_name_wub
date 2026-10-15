/**
 * UniVersus keyword abilities. Traits on a card also include names like
 * Punch and Weapon, so the library keyword filter uses this list only.
 */

import type { Card } from "@/lib/types";

const KEYWORDS = [
  "Breaker",
  "Charge",
  "Combo",
  "Deadlock",
  "Deflect",
  "Desperation",
  "Echo",
  "Elusive",
  "EX",
  "Flash",
  "Frenzy",
  "Fury",
  "Gauge",
  "Multiple",
  "Powerful",
  "Reversal",
  "Safe",
  "Shift",
  "Stun",
  "Taunt",
  "Terrain",
  "Tension",
  "Throw",
  "Unique",
  "XP",
] as const;

const PATTERNS = KEYWORDS.map((keyword) => ({
  keyword,
  pattern: new RegExp(`\\b${keyword}\\b`),
}));

/** Keywords printed on the card, including combined lines like "Deadlock Stun". */
export function keywordsOn(card: Card): string[] {
  const sources = [...(card.traits ?? [])];
  for (const line of card.effect.split("\n")) {
    const trimmed = line.trim();
    if (/^[A-Za-z][A-Za-z ]{0,24}(?::\s*\d+)?$/.test(trimmed)) {
      sources.push(trimmed);
    }
  }
  return PATTERNS.flatMap(({ keyword, pattern }) =>
    sources.some((source) => pattern.test(source)) ? [keyword] : [],
  );
}
