/**
 * Cards the match engine can resolve. The catalog effect is still the
 * printed sentence; this list is the instruction the engine runs.
 * Add a card here once its costs and results fit the engine.
 *
 * Responses name the event they answer. The engine groups them by that
 * event once, so a play only looks at responses listening for a play.
 */

import type { CardType } from "@/lib/types";

export type GameEventType = "played" | "blocked" | "before-damage" | "damage-taken" | "health-changed" | "check-failed" | "check-passed" | "discarded" | "drawn" | "moved" | "played-another" | "built-foundation" | "built-asset" | "built-backup" | "played-attack" | "played-foundation" | "played-action" | "left-card-pool" | "entered-card-pool" | "entered-stage" | "entered-hand" | "entered-discard-pile" | "entered-deck" | "entered-rfg";

export type ResponseTrigger = {
  event: GameEventType;
  /** The ability is printed on the card that caused the event. */
  self?: boolean;
  /** The player who owns this ability caused the event. */
  you?: boolean;
  /** A different card caused the event. */
  another?: boolean;
  cardType?: CardType;
  /** The card that caused the event has this trait. */
  trait?: string;
  /** The ability's card has to be in this zone. */
  zone?: "cardPool" | "stage" | "hand";
  /** The other player caused the event. */
  rival?: boolean;
};

export type ResponseResult =
  | { type: "health"; amount: number }
  | { type: "clear-self" }
  | { type: "next-attack-damage"; amount: number }
  | { type: "build-armor" }
  | { type: "breaker"; rating: number }
  | { type: "deflect"; rating: number };

/** An enhance the keyword itself grants, instead of a printed speed and damage change. */
export type EnhanceGrant =
  | { type: "stun"; rating: number }
  | { type: "powerful"; rating: number }
  | { type: "ex"; rating: number };

type AbilityBase = {
  id: string;
  cardId: string;
  /** Commit the card this ability is printed on. */
  commitSelf: boolean;
  /** Playable only while the rival has 11 or more foundations. */
  deadlock?: boolean;
  text: string;
};

export type BlitzResult =
  | { type: "unique-pool-names-damage" }
  | { type: "rival-hand-damage" }
  | { type: "only-attack-rival-foundation-to-hand" };

export type EncodedAbility = AbilityBase &
  (
    | { kind: "enhance"; speed: number; damage: number; grant?: EnhanceGrant }
    | { kind: "response"; trigger: ResponseTrigger; result: ResponseResult }
    | { kind: "blitz"; result: BlitzResult }
  );

export const ABILITIES: EncodedAbility[] = [
  {
    id: "tk802-070-enhance",
    cardId: "tk802-070",
    kind: "enhance",
    commitSelf: true,
    speed: 1,
    damage: 1,
    text: "Enhance Commit: This attack gets +1 speed and +1 damage.",
  },
  {
    id: "aot01-192-enhance",
    cardId: "aot01-192",
    kind: "enhance",
    commitSelf: true,
    speed: 2,
    damage: 0,
    text: "Enhance Commit: This attack gets +2 speed.",
  },
  {
    id: "aot01-347-response",
    cardId: "aot01-347",
    kind: "response",
    commitSelf: false,
    trigger: { event: "played", self: true, cardType: "foundation" },
    result: { type: "health", amount: 1 },
    text: "Response: After you play this foundation, gain 1 health.",
  },
  {
    id: "tk802-016-response",
    cardId: "tk802-016",
    kind: "response",
    commitSelf: false,
    trigger: { event: "played", you: true, another: true, trait: "Punch", zone: "cardPool" },
    result: { type: "clear-self" },
    text: "Response [Card Pool]: After you play another Punch, clear this card from your card pool.",
  },
  {
    id: "mha09-012-response",
    cardId: "mha09-012",
    kind: "response",
    commitSelf: true,
    trigger: { event: "blocked", you: true, trait: "Armor" },
    result: { type: "next-attack-damage", amount: -3 },
    text: "Response Commit: After you block with an Armor card, your rival's next attack gets -3 damage.",
  },
  {
    id: "mha09-001-response",
    cardId: "mha09-001",
    kind: "response",
    commitSelf: true,
    trigger: { event: "damage-taken", you: true },
    result: { type: "build-armor" },
    text: "Response Commit: After you take damage, build 1 Armor foundation from your discard pile.",
  },
  {
    id: "mha09-006-blitz",
    cardId: "mha09-006",
    kind: "blitz",
    commitSelf: false,
    result: { type: "unique-pool-names-damage" },
    text: "Blitz: This attack gets +X damage. X equals the number of differently named cards in your card pool.",
  },
  {
    id: "aot01-033-blitz-foundation",
    cardId: "aot01-033",
    kind: "blitz",
    commitSelf: false,
    result: { type: "only-attack-rival-foundation-to-hand" },
    text: "Blitz: If this is the only attack in your card pool, your rival adds 1 foundation from their stage to their hand.",
  },
  {
    id: "aot01-033-blitz-hand",
    cardId: "aot01-033",
    kind: "blitz",
    commitSelf: false,
    result: { type: "rival-hand-damage" },
    text: "Blitz: This attack gets +1 damage for each card in your rival's hand.",
  },
];

const responsesByEvent = new Map<GameEventType, EncodedAbility[]>();
for (const ability of ABILITIES) {
  if (ability.kind !== "response") {
    continue;
  }
  const list = responsesByEvent.get(ability.trigger.event) ?? [];
  list.push(ability);
  responsesByEvent.set(ability.trigger.event, list);
}

export function abilitiesFor(cardId: string): EncodedAbility[] {
  return ABILITIES.filter((ability) => ability.cardId === cardId);
}

/** Responses listening for this event. Empty when nothing is encoded for it. */
export function responsesFor(event: GameEventType): EncodedAbility[] {
  return responsesByEvent.get(event) ?? [];
}
