/**
 * Keyword abilities the match can carry out from the printed keyword,
 * using the rating stored on the card.
 */

import type { EncodedAbility } from "@/lib/game/abilities";
import type { Card, PrintedKeyword } from "@/lib/types";

function named(card: Card, name: string): { keyword: PrintedKeyword; index: number }[] {
  return (card.keywords ?? []).flatMap((keyword, index) =>
    keyword.name.toLowerCase() === name.toLowerCase() ? [{ keyword, index }] : [],
  );
}

/** A deadlock keyword is live only while the rival has 11 or more foundations. */
export function keywordIsLive(keyword: PrintedKeyword, rivalFoundations: number): boolean {
  return !keyword.deadlock || rivalFoundations > 10;
}

export function liveKeyword(
  card: Card | undefined,
  name: string,
  rivalFoundations: number,
): PrintedKeyword | undefined {
  if (!card) {
    return undefined;
  }
  return named(card, name).find(({ keyword }) => keywordIsLive(keyword, rivalFoundations))?.keyword;
}

/**
 * While the player is at desperation (half health or less), a Desperation
 * rating replaces the printed difficulty before other modifiers.
 */
export function desperationDifficulty(
  card: Card,
  health: number,
  maxHealth: number,
  rivalFoundations: number,
): number | undefined {
  if (health * 2 > maxHealth) {
    return undefined;
  }
  const keyword = named(card, "Desperation").find(({ keyword: printed }) =>
    keywordIsLive(printed, rivalFoundations),
  )?.keyword;
  return keyword?.rating;
}

export function enhanceGrants(card: Card, asAttack: boolean): EncodedAbility[] {
  const grants: EncodedAbility[] = [];
  for (const { keyword, index } of named(card, "Stun")) {
    if (keyword.rating == null) {
      continue;
    }
    grants.push({
      id: `kw-${card.id}-stun-${index}`,
      cardId: card.id,
      kind: "enhance",
      commitSelf: false,
      deadlock: keyword.deadlock,
      speed: 0,
      damage: 0,
      grant: { type: "stun", rating: keyword.rating },
      text: `Stun: Your rival commits ${keyword.rating} foundation${keyword.rating === 1 ? "" : "s"}.`,
    });
  }
  if (!asAttack) {
    return grants;
  }
  for (const name of ["Powerful", "EX"] as const) {
    for (const { keyword, index } of named(card, name)) {
      if (keyword.rating == null) {
        continue;
      }
      const stat = name === "Powerful" ? "damage" : "speed";
      grants.push({
        id: `kw-${card.id}-${name.toLowerCase()}-${index}`,
        cardId: card.id,
        kind: "enhance",
        commitSelf: false,
        deadlock: keyword.deadlock,
        speed: 0,
        damage: 0,
        grant: { type: name === "Powerful" ? "powerful" : "ex", rating: keyword.rating },
        text: `${name}: Discard 1 or more momentum. This attack gets +${keyword.rating} ${stat} for each card discarded.`,
      });
    }
  }
  return grants;
}

export function responseGrants(card: Card): Extract<EncodedAbility, { kind: "response" }>[] {
  const grants: Extract<EncodedAbility, { kind: "response" }>[] = [];
  for (const { keyword, index } of named(card, "Breaker")) {
    if (keyword.rating == null) {
      continue;
    }
    grants.push({
      id: `kw-${card.id}-breaker-${index}`,
      cardId: card.id,
      kind: "response",
      commitSelf: false,
      deadlock: keyword.deadlock,
      trigger: { event: "blocked", self: true, you: true, zone: "cardPool" },
      result: { type: "breaker", rating: keyword.rating },
      text: `Breaker: After you block with this card, your rival's next check to play a card gets -${keyword.rating}.`,
    });
  }
  for (const { keyword, index } of named(card, "Deflect")) {
    if (keyword.rating == null) {
      continue;
    }
    grants.push({
      id: `kw-${card.id}-deflect-${index}`,
      cardId: card.id,
      kind: "response",
      commitSelf: false,
      deadlock: keyword.deadlock,
      trigger: { event: "before-damage", rival: true, zone: "hand" },
      result: { type: "deflect", rating: keyword.rating },
      text: `Deflect: Before the damage step, that attack gets -${keyword.rating} damage. Add this card to your card pool.`,
    });
  }
  return grants;
}
