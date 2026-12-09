/**
 * A playable slice of the UniVersus match rules.
 * Setup, mulligan, start phase, playing a card, checks, the attack
 * sequence, and the end phase are implemented. Encoded abilities in
 * abilities.ts are the card text the engine can carry out.
 */

import {
  abilitiesFor,
  responsesFor,
  type BlitzResult,
  type EncodedAbility,
  type ResponseResult,
} from "@/lib/game/abilities";
import {
  desperationDifficulty,
  enhanceGrants,
  liveKeyword,
  responseGrants,
} from "@/lib/game/keyword-grants";
import { getCard } from "@/lib/cards";
import type { Card, CardCount } from "@/lib/types";

export type Seat = 0 | 1;
export type Zone = "high" | "mid" | "low";
export type Step =
  | "mulligan"
  | "ready"
  | "draw"
  | "combat"
  | "response"
  | "blitz"
  | "enhance"
  | "block"
  | "end"
  | "over";

export type CardInstance = {
  uid: string;
  cardId: string;
  committed: boolean;
  /** Committed by a Stun effect. Cleared when the card readies. */
  stunned: boolean;
  dealtDamage: boolean;
  speedMod: number;
  damageMod: number;
};

export type PlayerState = {
  name: string;
  characterId: string;
  health: number;
  maxHealth: number;
  handSize: number;
  wentFirst: boolean;
  /** True until this player finishes their first turn. Attacks are illegal then. */
  openingTurn: boolean;
  characterCommitted: boolean;
  deck: CardInstance[];
  hand: CardInstance[];
  discard: CardInstance[];
  momentum: CardInstance[];
  stage: CardInstance[];
  cardPool: CardInstance[];
  removed: CardInstance[];
};

export type CheckState = {
  seat: Seat;
  cardUid: string;
  kind: "play" | "block";
  difficulty: number;
  checkedUid: string;
  checkValue: number;
};

export type GameEvent =
  | {
      type: "played";
      seat: Seat;
      uid: string;
      cardId: string;
      cardType: Card["type"];
    }
  | { type: "blocked"; seat: Seat; uid: string; cardId: string }
  | { type: "before-damage"; seat: Seat; uid: string; cardId: string }
  | { type: "damage-taken"; seat: Seat; amount: number }
  | { type: "health-changed"; seat: Seat; amount: number }
  | { type: "check-failed"; seat: Seat; kind: "play" | "block"; cardId: string };

/** Where the game goes when a response window closes. */
type Resume = "enhance" | "combat" | "window" | "end-combat" | "begin-damage" | "damage";

export type PendingChoice =
  | { type: "stun"; seat: Seat; count: number }
  | {
      type: "momentum";
      seat: Seat;
      stat: "speed" | "damage";
      rating: number;
      max: number;
      abilityId: string;
      uid: string;
    };

type ResponseFrame = {
  event: GameEvent;
  resume: Resume;
  passed: boolean;
  priority: Seat;
};

export type GameState = {
  players: [PlayerState, PlayerState];
  active: Seat;
  turn: number;
  step: Step;
  priority: Seat;
  passed: boolean;
  /** Open response windows, innermost last. Empty when nobody can respond. */
  windows: ResponseFrame[];
  attackUid: string | null;
  blockResult: "none" | "partial" | "complete" | null;
  check: CheckState | null;
  usedAbilities: string[];
  /** Damage waiting for the next attack each seat plays. */
  nextAttackDamage: [number, number];
  /** Added to that player's next check to play a card. Negative makes the check harder. */
  playCheckMod: [number, number];
  /** The attack that already had a Deflect played against it. */
  deflectedAttackUid: string | null;
  /** A keyword cost or result waiting for the player to choose. */
  choice: PendingChoice | null;
  log: string[];
  winner: Seat | null;
  mulliganSeat: Seat;
  /** First player may mulligan a second time if the new hand has no foundations. */
  firstPlayerMayMulliganAgain: boolean;
};

export type GameAction =
  | { type: "mulligan"; uids: string[] }
  | { type: "keep" }
  | { type: "continue" }
  | { type: "play"; uid: string }
  | { type: "commit"; uids: string[] }
  | { type: "fail-check" }
  | { type: "pass" }
  | { type: "enhance"; abilityId: string; uid: string }
  | { type: "stun"; uids: string[] }
  | { type: "spend-momentum"; count: number }
  | { type: "blitz"; abilityId: string; uid: string }
  | { type: "response"; abilityId: string; uid: string }
  | { type: "block"; uid: string }
  | { type: "skip-block" }
  | { type: "end-combat" };

export type DeckLoad = {
  name: string;
  characterId: string;
  main: CardCount[];
};

let uidCounter = 1;

function nextUid(): string {
  uidCounter += 1;
  return `g${uidCounter}`;
}

function instance(cardId: string): CardInstance {
  return {
    uid: nextUid(),
    cardId,
    committed: false,
    stunned: false,
    dealtDamage: false,
    speedMod: 0,
    damageMod: 0,
  };
}

function shuffle<T>(list: T[]): T[] {
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    const current = copy[index];
    copy[index] = copy[swap];
    copy[swap] = current;
  }
  return copy;
}

function clone(state: GameState): GameState {
  return structuredClone(state);
}

function log(state: GameState, message: string, seat: Seat = state.active) {
  state.log = [`${state.players[seat].name}: ${message}`, ...state.log].slice(0, 40);
}

function rival(seat: Seat): Seat {
  return seat === 0 ? 1 : 0;
}

function cardOf(instanceCard: CardInstance): Card | undefined {
  return getCard(instanceCard.cardId);
}

function cycleIfEmpty(player: PlayerState) {
  if (player.deck.length > 0 || player.discard.length === 0) {
    return;
  }
  player.deck = shuffle(player.discard);
  player.discard = [];
}

function draw(player: PlayerState, count: number) {
  for (let drawn = 0; drawn < count; drawn += 1) {
    cycleIfEmpty(player);
    const next = player.deck.shift();
    if (!next) {
      return;
    }
    player.hand.push(next);
  }
}

function drawUp(player: PlayerState) {
  const missing = player.handSize - player.hand.length;
  if (missing > 0) {
    draw(player, missing);
  }
}

function makePlayer(load: DeckLoad, wentFirst: boolean): PlayerState {
  const character = getCard(load.characterId);
  const copies: CardInstance[] = [];
  for (const entry of load.main) {
    for (let count = 0; count < entry.count; count += 1) {
      copies.push(instance(entry.id));
    }
  }
  return {
    name: load.name,
    characterId: load.characterId,
    health: character?.vitality ?? 20,
    maxHealth: character?.vitality ?? 20,
    handSize: character?.handSize ?? 6,
    wentFirst,
    openingTurn: true,
    characterCommitted: wentFirst,
    deck: shuffle(copies),
    hand: [],
    discard: [],
    momentum: [],
    stage: [],
    cardPool: [],
    removed: [],
  };
}

function findIn(list: CardInstance[], uid: string): CardInstance | undefined {
  return list.find((card) => card.uid === uid);
}

function takeFrom(list: CardInstance[], uid: string): CardInstance | undefined {
  const index = list.findIndex((card) => card.uid === uid);
  if (index < 0) {
    return undefined;
  }
  return list.splice(index, 1)[0];
}

export function attackOf(state: GameState): CardInstance | undefined {
  if (!state.attackUid) {
    return undefined;
  }
  return findIn(state.players[state.active].cardPool, state.attackUid);
}

export function attackNumbers(state: GameState): { speed: number; damage: number; zone: Zone } | null {
  const attack = attackOf(state);
  const printed = attack ? cardOf(attack) : undefined;
  if (!attack || !printed) {
    return null;
  }
  return {
    speed: Math.max(0, (printed.speed ?? 0) + attack.speedMod),
    damage: Math.max(0, (printed.damage ?? 0) + attack.damageMod),
    zone: printed.attackZone ?? "mid",
  };
}

/** Continuous keywords on the current attack that change how it plays. */
export function attackLabels(state: GameState): string[] {
  const attack = attackOf(state);
  const printed = attack ? cardOf(attack) : undefined;
  if (!printed) {
    return [];
  }
  const rivalFoundations = foundationCount(state.players[rival(state.active)]);
  const labels: string[] = [];
  if (liveKeyword(printed, "Throw", rivalFoundations)) {
    labels.push("Throw");
  }
  if (liveKeyword(printed, "Flash", rivalFoundations)) {
    labels.push("Flash");
  }
  return labels;
}

function blockIsValid(attackZone: Zone, blockZone: Zone): boolean {
  if (attackZone === "mid") {
    return true;
  }
  if (attackZone === "high") {
    return blockZone === "high" || blockZone === "mid";
  }
  return blockZone === "low" || blockZone === "mid";
}

function beginTurn(state: GameState) {
  const player = state.players[state.active];
  if (player.openingTurn && player.wentFirst) {
    state.step = "combat";
    log(state, "skips the Start Phase and cannot attack this turn.");
    return;
  }
  state.step = "ready";
}

function clearPool(state: GameState) {
  const player = state.players[state.active];
  const built: string[] = [];
  const discarded: string[] = [];
  for (const card of player.cardPool) {
    const printed = cardOf(card);
    const name = printed?.name ?? "a card";
    if (printed?.type === "foundation" || printed?.type === "asset" || printed?.type === "backup") {
      card.committed = false;
      card.stunned = false;
      player.stage.push(card);
      built.push(name);
      continue;
    }
    player.discard.push(card);
    discarded.push(name);
  }
  player.cardPool = [];
  if (built.length > 0) {
    log(state, `builds ${built.join(", ")}.`);
  }
  if (discarded.length > 0) {
    log(state, `discards ${discarded.join(", ")}.`);
  }
}

function finishTurn(state: GameState) {
  const player = state.players[state.active];
  clearPool(state);
  player.openingTurn = false;
  state.attackUid = null;
  state.blockResult = null;
  state.check = null;
  state.active = rival(state.active);
  state.turn += 1;
  log(state, "turn begins.");
  beginTurn(state);
}

function checkCard(state: GameState, seat: Seat): { checked: CardInstance; value: number } | null {
  const player = state.players[seat];
  cycleIfEmpty(player);
  const checked = player.deck.shift();
  if (!checked) {
    return null;
  }
  player.discard.push(checked);
  return { checked, value: cardOf(checked)?.check ?? 0 };
}

function progressive(player: PlayerState): number {
  return player.cardPool.length;
}

function succeedPlay(state: GameState, card: CardInstance) {
  const player = state.players[state.active];
  const printed = cardOf(card);
  player.cardPool.push(card);
  state.check = null;
  log(state, `plays ${printed?.name ?? "a card"}.`);
  const cardType = printed?.type ?? "foundation";
  if (cardType === "attack") {
    state.attackUid = card.uid;
    state.blockResult = null;
    const waiting = state.nextAttackDamage[state.active];
    if (waiting !== 0) {
      card.damageMod += waiting;
      state.nextAttackDamage[state.active] = 0;
      log(state, `the attack gets ${waiting} damage.`);
    }
  }
  emit(state, {
    type: "played",
    seat: state.active,
    uid: card.uid,
    cardId: card.cardId,
    cardType,
  }, cardType === "attack" ? "enhance" : "combat");
}

function startEnhance(state: GameState) {
  state.priority = state.active;
  state.passed = false;
  state.usedAbilities = [];
  log(state, "the Enhance step begins.");
  if (blitzesOnAttack(state).length > 0) {
    state.step = "blitz";
    return;
  }
  openEnhancePriority(state);
}

function openEnhancePriority(state: GameState) {
  const attack = attackOf(state);
  const printed = attack ? cardOf(attack) : undefined;
  const rivalFoundations = foundationCount(state.players[rival(state.active)]);
  if (liveKeyword(printed, "Flash", rivalFoundations)) {
    state.step = "block";
    state.passed = false;
    log(state, "Flash skips the Enhance step.");
    return;
  }
  state.step = "enhance";
  state.priority = state.active;
  state.passed = false;
  log(state, "Enhance abilities may be played.");
}

function applyResume(state: GameState, resume: Resume) {
  if (resume === "window") {
    return;
  }
  if (resume === "enhance") {
    startEnhance(state);
    return;
  }
  if (resume === "end-combat") {
    endCombat(state);
    return;
  }
  if (resume === "begin-damage") {
    beginDamage(state);
    return;
  }
  if (resume === "damage") {
    applyDamage(state);
    return;
  }
  state.step = "combat";
  state.passed = false;
}

function endCombat(state: GameState) {
  log(state, "the Combat Phase ends.");
  state.windows = [];
  finishTurn(state);
}

export type ResponseChoice = {
  ability: EncodedAbility & { kind: "response" };
  uid: string;
  name: string;
  seat: Seat;
};

function triggerMatches(
  ability: EncodedAbility & { kind: "response" },
  event: GameEvent,
  source: { uid: string; zone: "stage" | "cardPool" | "character" | "hand" },
  owner: Seat,
): boolean {
  const trigger = ability.trigger;
  if (trigger.event !== event.type) {
    return false;
  }
  if (trigger.you && event.seat !== owner) {
    return false;
  }
  if (trigger.rival && event.seat === owner) {
    return false;
  }
  if (trigger.zone && trigger.zone !== source.zone) {
    return false;
  }
  const causedBy =
    event.type === "played" || event.type === "blocked" || event.type === "before-damage"
      ? event.uid
      : null;
  if (trigger.self && source.uid !== causedBy) {
    return false;
  }
  if (trigger.another && source.uid === causedBy) {
    return false;
  }
  if (trigger.cardType && (event.type !== "played" || trigger.cardType !== event.cardType)) {
    return false;
  }
  if (trigger.trait) {
    const cardId =
      event.type === "played" || event.type === "blocked" || event.type === "before-damage"
        ? event.cardId
        : "";
    const traits = getCard(cardId)?.traits ?? [];
    if (!traits.includes(trigger.trait)) {
      return false;
    }
  }
  return true;
}

/** In-play responses whose trigger matches this event. */
export function legalResponses(state: GameState, event: GameEvent): ResponseChoice[] {
  const choices: ResponseChoice[] = [];
  const attack = attackOf(state);
  for (const seat of [0, 1] as const) {
    const player = state.players[seat];
    const sources: { uid: string; cardId: string; committed: boolean; zone: "stage" | "cardPool" | "character" | "hand" }[] = [
      ...player.stage.map((card) => ({
        uid: card.uid,
        cardId: card.cardId,
        committed: card.committed,
        zone: "stage" as const,
      })),
      ...player.cardPool.map((card) => ({
        uid: card.uid,
        cardId: card.cardId,
        committed: card.committed,
        zone: "cardPool" as const,
      })),
      ...player.hand.map((card) => ({
        uid: card.uid,
        cardId: card.cardId,
        committed: false,
        zone: "hand" as const,
      })),
      {
        uid: `character-${seat}`,
        cardId: player.characterId,
        committed: player.characterCommitted,
        zone: "character" as const,
      },
    ];
    for (const source of sources) {
      if (source.committed) {
        continue;
      }
      const printed = getCard(source.cardId);
      const listening = [
        ...responsesFor(event.type).filter(
          (ability): ability is EncodedAbility & { kind: "response" } =>
            ability.kind === "response" && ability.cardId === source.cardId,
        ),
        ...(printed ? responseGrants(printed).filter((ability) => ability.trigger.event === event.type) : []),
      ];
      for (const ability of listening) {
        if (state.usedAbilities.includes(ability.id + source.uid)) {
          continue;
        }
        if (ability.deadlock && foundationCount(state.players[rival(seat)]) <= 10) {
          continue;
        }
        if (
          ability.result.type === "deflect" &&
          attack &&
          state.deflectedAttackUid === attack.uid
        ) {
          continue;
        }
        if (ability.result.type === "build-armor" && !armorFoundationInDiscard(player)) {
          continue;
        }
        if (!triggerMatches(ability, event, source, seat)) {
          continue;
        }
        choices.push({
          ability,
          uid: source.uid,
          name: printed?.name ?? source.cardId,
          seat,
        });
      }
    }
  }
  return choices;
}

function armorFoundationInDiscard(player: PlayerState): boolean {
  return player.discard.some((card) => {
    const printed = cardOf(card);
    return printed?.type === "foundation" && printed.traits?.includes("Armor");
  });
}

export function legalResponsePlays(state: GameState): ResponseChoice[] {
  const frame = state.windows.at(-1);
  if (state.step !== "response" || !frame) {
    return [];
  }
  return legalResponses(state, frame.event).filter((choice) => choice.seat === state.priority);
}

function emit(state: GameState, event: GameEvent, resume: Resume) {
  if (legalResponses(state, event).length === 0) {
    applyResume(state, resume);
    return;
  }
  state.windows.push({ event, resume, passed: false, priority: event.seat });
  state.step = "response";
  state.priority = event.seat;
  state.passed = false;
  log(state, "a response window opens.");
  settleResponses(state);
}

function settleResponses(state: GameState) {
  let guard = 0;
  while (state.step === "response" && state.windows.length > 0 && guard < 8) {
    guard += 1;
    if (legalResponsePlays(state).length > 0) {
      return;
    }
    passResponse(state);
  }
}

function closeResponse(state: GameState) {
  const frame = state.windows.pop();
  if (!frame) {
    state.step = "combat";
    return;
  }
  if (state.windows.length > 0) {
    const outer = state.windows[state.windows.length - 1];
    state.step = "response";
    state.priority = outer.priority;
    state.passed = outer.passed;
    return;
  }
  applyResume(state, frame.resume);
}

function passResponse(state: GameState) {
  const frame = state.windows[state.windows.length - 1];
  if (!frame) {
    return;
  }
  if (frame.passed) {
    log(state, "the response window closes.");
    closeResponse(state);
    return;
  }
  frame.passed = true;
  frame.priority = rival(state.priority);
  state.passed = true;
  state.priority = frame.priority;
}

function grantHealth(state: GameState, seat: Seat, amount: number) {
  state.players[seat].health += amount;
  log(state, `gains ${amount} health.`, seat);
  emit(state, { type: "health-changed", seat, amount }, "window");
}

function beginDamage(state: GameState) {
  const attack = attackOf(state);
  if (!attack) {
    applyDamage(state);
    return;
  }
  emit(
    state,
    { type: "before-damage", seat: state.active, uid: attack.uid, cardId: attack.cardId },
    "damage",
  );
}

function applyDamage(state: GameState) {
  const numbers = attackNumbers(state);
  const defender = state.players[rival(state.active)];
  const attack = attackOf(state);
  if (!numbers || !attack) {
    state.step = "combat";
    return;
  }
  let damage = numbers.damage;
  const throwLive = liveKeyword(cardOf(attack), "Throw", foundationCount(defender));
  if (state.blockResult === "complete") {
    damage = throwLive ? Math.ceil(numbers.damage / 2) : 0;
  } else if (state.blockResult === "partial") {
    damage = Math.ceil(numbers.damage / 2);
  }
  attack.dealtDamage = damage > 0;
  defender.health = Math.max(0, defender.health - damage);
  log(
    state,
    damage > 0
      ? `the attack deals ${damage} damage.`
      : "the attack deals no damage.",
  );
  if (defender.health <= 0) {
    state.winner = state.active;
    state.step = "over";
    log(state, "wins the game.");
    return;
  }
  state.attackUid = null;
  state.blockResult = null;
  if (damage > 0) {
    emit(state, { type: "damage-taken", seat: rival(state.active), amount: damage }, "combat");
    return;
  }
  state.step = "combat";
}

function isFoundation(card: CardInstance): boolean {
  return cardOf(card)?.type === "foundation";
}

function foundationCount(player: PlayerState): number {
  return player.stage.filter(isFoundation).length;
}

function readyCommitters(state: GameState, seat: Seat): { uid: string; name: string }[] {
  const player = state.players[seat];
  const options: { uid: string; name: string }[] = [];
  if (!player.characterCommitted) {
    options.push({
      uid: "character",
      name: getCard(player.characterId)?.name ?? "Character",
    });
  }
  for (const card of player.stage) {
    if (!card.committed && isFoundation(card)) {
      options.push({ uid: card.uid, name: cardOf(card)?.name ?? card.cardId });
    }
  }
  return options;
}

export function legalBlitzes(state: GameState): { ability: EncodedAbility; uid: string; name: string }[] {
  if (state.step !== "blitz") {
    return [];
  }
  return blitzesOnAttack(state);
}

function blitzesOnAttack(state: GameState): { ability: EncodedAbility; uid: string; name: string }[] {
  const attack = attackOf(state);
  if (!attack || state.check || state.winner != null) {
    return [];
  }
  const name = cardOf(attack)?.name ?? attack.cardId;
  const choices: { ability: EncodedAbility; uid: string; name: string }[] = [];
  for (const ability of abilitiesFor(attack.cardId)) {
    if (ability.kind !== "blitz" || state.usedAbilities.includes(ability.id + attack.uid)) {
      continue;
    }
    choices.push({ ability, uid: attack.uid, name });
  }
  return choices;
}

function applyBlitz(state: GameState, original: GameState, abilityId: string, uid: string): GameState {
  const choice = legalBlitzes(state).find(
    (option) => option.ability.id === abilityId && option.uid === uid,
  );
  const attack = attackOf(state);
  if (!choice || !attack || attack.uid !== uid || choice.ability.kind !== "blitz") {
    return original;
  }
  log(state, `plays ${choice.ability.text}`);
  resolveBlitz(state, choice.ability.result, attack);
  state.usedAbilities.push(choice.ability.id + uid);
  if (blitzesOnAttack(state).length === 0) {
    openEnhancePriority(state);
  }
  return state;
}

function resolveBlitz(state: GameState, result: BlitzResult, attack: CardInstance) {
  const player = state.players[state.active];
  const rivalSeat = rival(state.active);
  const rivalPlayer = state.players[rivalSeat];
  if (result.type === "unique-pool-names-damage") {
    const names = new Set(player.cardPool.map((card) => cardOf(card)?.name ?? card.cardId));
    attack.damageMod += names.size;
    log(state, `the attack gets +${names.size} damage.`);
    return;
  }
  if (result.type === "rival-hand-damage") {
    attack.damageMod += rivalPlayer.hand.length;
    log(state, `the attack gets +${rivalPlayer.hand.length} damage.`);
    return;
  }
  const attacks = player.cardPool.filter((card) => cardOf(card)?.type === "attack");
  if (attacks.length !== 1) {
    log(state, "the Blitz condition is not met.");
    return;
  }
  const foundation = rivalPlayer.stage.find(isFoundation);
  if (!foundation) {
    log(state, "the rival has no foundation to add.");
    return;
  }
  takeFrom(rivalPlayer.stage, foundation.uid);
  rivalPlayer.hand.push(foundation);
  log(state, `adds ${cardOf(foundation)?.name ?? "a foundation"} from stage to hand.`, rivalSeat);
}

export function legalEnhances(state: GameState): { ability: EncodedAbility; uid: string; name: string }[] {
  if (state.step !== "enhance" || state.check || state.winner != null) {
    return [];
  }
  const player = state.players[state.priority];
  const choices: { ability: EncodedAbility; uid: string; name: string }[] = [];
  const sources = [...player.stage];
  const attack = attackOf(state);
  if (attack && state.priority === state.active) {
    sources.push(attack);
  }
  for (const card of sources) {
    if (card.committed) {
      continue;
    }
    const printed = cardOf(card);
    const asAttack = attack?.uid === card.uid;
    const abilities = [
      ...abilitiesFor(card.cardId),
      ...(printed ? enhanceGrants(printed, asAttack) : []),
    ];
    for (const ability of abilities) {
      if (ability.kind !== "enhance" || state.usedAbilities.includes(ability.id + card.uid)) {
        continue;
      }
      if (ability.deadlock && foundationCount(state.players[rival(state.priority)]) <= 10) {
        continue;
      }
      if (
        (ability.grant?.type === "powerful" || ability.grant?.type === "ex") &&
        player.momentum.length < 1
      ) {
        continue;
      }
      choices.push({
        ability,
        uid: card.uid,
        name: printed?.name ?? card.cardId,
      });
    }
  }
  return choices;
}

export function legalBlocks(state: GameState): CardInstance[] {
  if (state.step !== "block") {
    return [];
  }
  const numbers = attackNumbers(state);
  if (!numbers) {
    return [];
  }
  const defender = state.players[rival(state.active)];
  return defender.hand.filter((card) => {
    const printed = cardOf(card);
    if (!printed || printed.block == null) {
      return false;
    }
    return blockIsValid(numbers.zone, printed.blockZone ?? "mid");
  });
}

export function createGame(first: DeckLoad, second: DeckLoad, firstSeat: Seat = 0): GameState {
  const players: [PlayerState, PlayerState] = [
    makePlayer(first, firstSeat === 0),
    makePlayer(second, firstSeat === 1),
  ];
  for (const player of players) {
    drawUp(player);
  }
  const state: GameState = {
    players,
    active: firstSeat,
    turn: 1,
    step: "mulligan",
    priority: firstSeat,
    passed: false,
    windows: [],
    attackUid: null,
    blockResult: null,
    check: null,
    usedAbilities: [],
    nextAttackDamage: [0, 0],
    playCheckMod: [0, 0],
    deflectedAttackUid: null,
    choice: null,
    log: ["Both players draw their opening hands. Mulligan, starting with the first player."],
    winner: null,
    mulliganSeat: firstSeat,
    firstPlayerMayMulliganAgain: false,
  };
  return state;
}

/**
 * A combat already in progress, with Privileged Upbringing ready in the
 * stage, so the encoded enhance can be tried without playing a full opening.
 */
export function createEnhanceDrill(first: DeckLoad, second: DeckLoad): GameState {
  const state = createGame(first, second, 0);
  state.step = "combat";
  state.mulliganSeat = 0;
  state.firstPlayerMayMulliganAgain = false;
  const player = state.players[0];
  const rivalPlayer = state.players[1];
  player.openingTurn = false;
  player.wentFirst = false;
  player.characterCommitted = false;
  rivalPlayer.openingTurn = false;
  const foundation = instance("tk802-070");
  player.stage.push(foundation);
  for (let extra = 0; extra < 2; extra += 1) {
    const ready = player.deck.find((card) => cardOf(card)?.type === "foundation");
    if (!ready) {
      break;
    }
    takeFrom(player.deck, ready.uid);
    player.stage.push(ready);
  }
  player.hand.unshift(instance("aot01-347"));
  const attack = player.deck.find((card) => cardOf(card)?.type === "attack") ?? player.hand.find((card) => cardOf(card)?.type === "attack");
  if (attack) {
    takeFrom(player.deck, attack.uid);
    takeFrom(player.hand, attack.uid);
    player.hand.unshift(attack);
  }
  player.hand.unshift(instance("aot01-033"));
  const rivalFoundation = rivalPlayer.deck.find((card) => cardOf(card)?.type === "foundation");
  if (rivalFoundation) {
    takeFrom(rivalPlayer.deck, rivalFoundation.uid);
    rivalPlayer.stage.push(rivalFoundation);
  }
  state.log = [
    `${player.name}: Scout's Downtime is in hand. Playing it opens its Response. Positional Advantage has two Blitzes. Privileged Upbringing is ready for an Enhance.`,
    ...state.log,
  ];
  return state;
}

export function apply(current: GameState, action: GameAction): GameState {
  if (current.winner != null || current.step === "over") {
    return current;
  }
  const state = clone(current);

  if (state.choice) {
    if (state.choice.type === "stun" && action.type === "stun") {
      return applyStun(state, action.uids);
    }
    if (state.choice.type === "momentum" && action.type === "spend-momentum") {
      return applySpendMomentum(state, action.count);
    }
    return current;
  }

  if (action.type === "mulligan" || action.type === "keep") {
    return applyMulligan(state, action.type, action.type === "mulligan" ? action.uids : []);
  }
  if (state.step === "mulligan") {
    return current;
  }
  if (state.windows.length > 0) {
    if (action.type === "pass") {
      passResponse(state);
      settleResponses(state);
      return state;
    }
    if (action.type === "response") {
      return applyResponse(state, current, action.abilityId, action.uid);
    }
    return current;
  }
  if (action.type === "continue") {
    return applyContinue(state);
  }
  if (action.type === "play") {
    return applyPlay(state, action.uid);
  }
  if (action.type === "commit") {
    return applyCommit(state, action.uids);
  }
  if (action.type === "fail-check") {
    return applyFail(state);
  }
  if (state.step === "blitz") {
    if (action.type === "pass") {
      openEnhancePriority(state);
      return state;
    }
    if (action.type === "blitz") {
      return applyBlitz(state, current, action.abilityId, action.uid);
    }
    return current;
  }
  if (action.type === "pass") {
    return applyPass(state);
  }
  if (action.type === "enhance") {
    return applyEnhance(state, action.abilityId, action.uid);
  }
  if (action.type === "block") {
    return applyBlock(state, action.uid);
  }
  if (action.type === "skip-block") {
    state.blockResult = "none";
    log(state, "the attack is not blocked.");
    beginDamage(state);
    return state;
  }
  if (action.type === "end-combat") {
    if (state.step !== "combat" || state.check) {
      return current;
    }
    endCombat(state);
    return state;
  }
  return current;
}

function applyMulligan(state: GameState, choice: "mulligan" | "keep", uids: string[]): GameState {
  const seat = state.mulliganSeat;
  const player = state.players[seat];
  if (choice === "mulligan") {
    const unique = new Set(uids);
    const returning = player.hand.filter((card) => unique.has(card.uid));
    if (returning.length === 0) {
      return state;
    }
    for (const card of returning) {
      takeFrom(player.hand, card.uid);
    }
    // Bottom, then draw, then shuffle. The returned cards stay under the draw.
    player.deck.push(...returning);
    draw(player, returning.length);
    player.deck = shuffle(player.deck);
    const foundations = player.hand.some((card) => cardOf(card)?.type === "foundation");
    if (player.wentFirst && !state.firstPlayerMayMulliganAgain && !foundations) {
      state.firstPlayerMayMulliganAgain = true;
      log(state, "mulligans and may do so once more, because the new hand has no foundations.", seat);
      return state;
    }
    log(state, `mulligans ${returning.length}.`, seat);
  } else {
    log(state, "keeps.", seat);
  }
  state.firstPlayerMayMulliganAgain = false;
  const next = rival(seat);
  if (state.players[next].wentFirst === false && seat === state.players.findIndex((item) => item.wentFirst)) {
    state.mulliganSeat = next;
    return state;
  }
  state.step = "combat";
  beginTurn(state);
  return state;
}

function applyContinue(state: GameState): GameState {
  if (state.check || state.step === "enhance" || state.step === "block" || state.step === "combat") {
    return state;
  }
  if (state.step === "ready") {
    const player = state.players[state.active];
    player.characterCommitted = false;
    for (const card of player.stage) {
      card.committed = false;
      card.stunned = false;
    }
    log(state, "readies.");
    state.step = "draw";
    return state;
  }
  if (state.step === "draw") {
    const before = state.players[state.active].hand.length;
    drawUp(state.players[state.active]);
    const drawn = state.players[state.active].hand.length - before;
    log(state, drawn > 0 ? `draws ${drawn}.` : "is already at hand size.");
    state.step = "combat";
    return state;
  }
  return state;
}

function applyPlay(state: GameState, uid: string): GameState {
  if (state.step !== "combat" || state.check) {
    return state;
  }
  const player = state.players[state.active];
  const card = findIn(player.hand, uid);
  const printed = card ? cardOf(card) : undefined;
  if (!card || !printed) {
    return state;
  }
  if (printed.type === "attack" && player.openingTurn) {
    log(state, "cannot attack on their first turn.");
    return state;
  }
  if (printed.type !== "attack" && printed.type !== "foundation" && printed.type !== "asset" && printed.type !== "action") {
    log(state, "cannot play that card from hand yet.");
    return state;
  }
  const checked = checkCard(state, state.active);
  if (!checked) {
    log(state, "has no cards left to check.");
    return state;
  }
  const replaced = desperationDifficulty(
    printed,
    player.health,
    player.maxHealth,
    foundationCount(state.players[rival(state.active)]),
  );
  const difficulty = (replaced ?? printed.difficulty ?? 0) + progressive(player);
  const modifier = state.playCheckMod[state.active];
  state.playCheckMod[state.active] = 0;
  const value = checked.value + modifier;
  takeFrom(player.hand, uid);
  if (replaced != null) {
    log(state, `Desperation sets the difficulty to ${replaced}.`);
  }
  if (modifier !== 0) {
    log(state, `the check gets ${modifier}.`);
  }
  logCheck(state, { checked: checked.checked, value }, difficulty);
  if (value >= difficulty) {
    succeedPlay(state, card);
    return state;
  }
  state.check = {
    seat: state.active,
    cardUid: uid,
    kind: "play",
    difficulty,
    checkedUid: checked.checked.uid,
    checkValue: value,
  };
  player.removed.push(card);
  return state;
}

function logCheck(
  state: GameState,
  checked: { checked: CardInstance; value: number },
  difficulty: number,
) {
  const name = cardOf(checked.checked)?.name ?? "a card";
  log(state, `checks ${name}, a ${checked.value}, against difficulty ${difficulty}.`);
}

function heldCard(state: GameState): CardInstance | undefined {
  if (!state.check) {
    return undefined;
  }
  return findIn(state.players[state.check.seat].removed, state.check.cardUid);
}

function applyCommit(state: GameState, uids: string[]): GameState {
  if (!state.check) {
    return state;
  }
  const shortfall = state.check.difficulty - state.check.checkValue;
  const unique = [...new Set(uids)];
  if (unique.length !== shortfall) {
    log(state, `must commit exactly ${shortfall} to pass the check.`);
    return state;
  }
  const player = state.players[state.check.seat];
  for (const uid of unique) {
    if (uid === "character") {
      if (player.characterCommitted) {
        return state;
      }
      continue;
    }
    const card = findIn(player.stage, uid);
    if (!card || card.committed || !isFoundation(card)) {
      log(state, "can only commit foundations and the character.");
      return state;
    }
  }
  for (const uid of unique) {
    if (uid === "character") {
      player.characterCommitted = true;
    } else {
      const card = findIn(player.stage, uid);
      if (card) {
        card.committed = true;
      }
    }
  }
  const card = heldCard(state);
  if (!card) {
    return state;
  }
  takeFrom(player.removed, card.uid);
  if (state.check.kind === "block") {
    return resolveBlock(state, card);
  }
  succeedPlay(state, card);
  return state;
}

function applyFail(state: GameState): GameState {
  if (!state.check) {
    return state;
  }
  const player = state.players[state.check.seat];
  const card = heldCard(state);
  if (card) {
    takeFrom(player.removed, card.uid);
    player.discard.push(card);
  }
  const kind = state.check.kind;
  const seat = state.check.seat;
  const cardId = card?.cardId ?? "";
  state.check = null;
  log(state, "fails the check.");
  if (kind === "block") {
    state.blockResult = "none";
    beginDamage(state);
    return state;
  }
  emit(state, { type: "check-failed", seat, kind: "play", cardId }, "end-combat");
  return state;
}

function applyPass(state: GameState): GameState {
  if (state.step !== "enhance") {
    return state;
  }
  if (state.passed && state.priority !== state.active) {
    state.step = "block";
    state.passed = false;
    log(state, "the Block step begins.");
    return state;
  }
  if (state.passed && state.priority === state.active) {
    state.step = "block";
    state.passed = false;
    log(state, "the Block step begins.");
    return state;
  }
  state.passed = true;
  state.priority = rival(state.priority);
  return state;
}

function applyResponse(state: GameState, original: GameState, abilityId: string, uid: string): GameState {
  const choice = legalResponsePlays(state).find(
    (option) => option.ability.id === abilityId && option.uid === uid,
  );
  if (!choice) {
    return original;
  }
  const owner = state.players[choice.seat];
  const characterUid = `character-${choice.seat}`;
  const source =
    uid === characterUid
      ? null
      : findIn(owner.stage, uid) ?? findIn(owner.cardPool, uid) ?? findIn(owner.hand, uid);
  if (uid !== characterUid && !source) {
    return original;
  }
  if (choice.ability.commitSelf) {
    if (uid === characterUid) {
      owner.characterCommitted = true;
    } else if (source) {
      source.committed = true;
    }
  }
  state.usedAbilities.push(choice.ability.id + uid);
  log(state, `plays ${choice.ability.text}`);
  const frame = state.windows[state.windows.length - 1];
  if (frame) {
    frame.passed = false;
    frame.priority = rival(state.priority);
  }
  state.passed = false;
  state.priority = rival(state.priority);
  resolveResponse(state, choice.seat, uid, choice.ability.result);
  settleResponses(state);
  return state;
}

function resolveResponse(state: GameState, seat: Seat, uid: string, result: ResponseResult) {
  if (result.type === "health" && result.amount !== 0) {
    grantHealth(state, seat, result.amount);
    return;
  }
  if (result.type === "clear-self") {
    const player = state.players[seat];
    const card = takeFrom(player.cardPool, uid);
    if (!card) {
      return;
    }
    player.discard.push(card);
    log(state, `clears ${cardOf(card)?.name ?? "a card"}.`, seat);
    return;
  }
  if (result.type === "next-attack-damage") {
    const rivalSeat = rival(seat);
    state.nextAttackDamage[rivalSeat] += result.amount;
    log(state, `the next attack gets ${result.amount} damage.`, rivalSeat);
    return;
  }
  if (result.type === "breaker") {
    const rivalSeat = rival(seat);
    state.playCheckMod[rivalSeat] -= result.rating;
    log(
      state,
      `the next check to play a card gets -${result.rating}.`,
      rivalSeat,
    );
    return;
  }
  if (result.type === "deflect") {
    const player = state.players[seat];
    const card = takeFrom(player.hand, uid);
    const attack = attackOf(state);
    if (!card || !attack) {
      return;
    }
    player.cardPool.push(card);
    attack.damageMod -= result.rating;
    state.deflectedAttackUid = attack.uid;
    log(state, `the attack gets -${result.rating} damage.`, state.active);
    return;
  }
  const player = state.players[seat];
  const index = player.discard.findIndex((card) => {
    const printed = cardOf(card);
    return printed?.type === "foundation" && printed.traits?.includes("Armor");
  });
  if (index < 0) {
    log(state, "has no Armor foundation to build.", seat);
    return;
  }
  const [card] = player.discard.splice(index, 1);
  card.committed = false;
  player.stage.push(card);
  log(state, `builds ${cardOf(card)?.name ?? "a foundation"}.`, seat);
}

function applyEnhance(state: GameState, abilityId: string, uid: string): GameState {
  const choice = legalEnhances(state).find(
    (option) => option.ability.id === abilityId && option.uid === uid,
  );
  if (!choice || state.priority !== ownerOf(state, uid)) {
    return state;
  }
  const owner = state.players[state.priority];
  const source = findIn(owner.stage, uid) ?? (state.priority === state.active ? attackOf(state) : undefined);
  const attack = attackOf(state);
  if (!source || !attack || source.uid !== uid || choice.ability.kind !== "enhance") {
    return state;
  }
  if (choice.ability.deadlock && foundationCount(state.players[rival(state.priority)]) <= 10) {
    return state;
  }
  const grant = choice.ability.grant;
  if (grant?.type === "stun") {
    state.usedAbilities.push(choice.ability.id + uid);
    log(state, `plays ${choice.ability.text}`);
    const rivalSeat = rival(state.priority);
    const ready = readyFoundations(state, rivalSeat);
    if (ready.length <= grant.rating) {
      stunFoundations(state, ready);
      passEnhance(state);
      return state;
    }
    state.choice = { type: "stun", seat: rivalSeat, count: grant.rating };
    return state;
  }
  if (grant?.type === "powerful" || grant?.type === "ex") {
    const momentum = owner.momentum.length;
    if (momentum < 1) {
      return state;
    }
    log(state, `plays ${choice.ability.text}`);
    if (momentum === 1) {
      spendMomentum(state, owner, 1, attack, grant.type === "powerful" ? "damage" : "speed", grant.rating);
      state.usedAbilities.push(choice.ability.id + uid);
      passEnhance(state);
      return state;
    }
    state.choice = {
      type: "momentum",
      seat: state.priority,
      stat: grant.type === "powerful" ? "damage" : "speed",
      rating: grant.rating,
      max: momentum,
      abilityId: choice.ability.id,
      uid,
    };
    return state;
  }
  if (choice.ability.commitSelf) {
    source.committed = true;
  }
  attack.speedMod += choice.ability.speed;
  attack.damageMod += choice.ability.damage;
  state.usedAbilities.push(choice.ability.id + uid);
  passEnhance(state);
  log(state, `plays ${choice.ability.text}`);
  return state;
}

function ownerOf(state: GameState, uid: string): Seat | null {
  if (state.players[0].stage.some((card) => card.uid === uid) || state.players[0].cardPool.some((card) => card.uid === uid)) {
    return 0;
  }
  if (state.players[1].stage.some((card) => card.uid === uid) || state.players[1].cardPool.some((card) => card.uid === uid)) {
    return 1;
  }
  return null;
}

function applyBlock(state: GameState, uid: string): GameState {
  if (state.step !== "block" || state.check) {
    return state;
  }
  const defenderSeat = rival(state.active);
  const defender = state.players[defenderSeat];
  const card = findIn(defender.hand, uid);
  const printed = card ? cardOf(card) : undefined;
  const numbers = attackNumbers(state);
  if (!card || !printed || !numbers || !blockIsValid(numbers.zone, printed.blockZone ?? "mid")) {
    return state;
  }
  const checked = checkCard(state, defenderSeat);
  if (!checked) {
    log(state, "has no cards left to check.");
    return state;
  }
  const difficulty = numbers.speed + (printed.block ?? 0) + progressive(defender);
  takeFrom(defender.hand, uid);
  if (checked.value >= difficulty) {
    return resolveBlock(state, card);
  }
  defender.removed.push(card);
  state.check = {
    seat: defenderSeat,
    cardUid: uid,
    kind: "block",
    difficulty,
    checkedUid: checked.checked.uid,
    checkValue: checked.value,
  };
  log(state, `checks a ${checked.value} against block difficulty ${difficulty}.`);
  return state;
}

function resolveBlock(state: GameState, card: CardInstance): GameState {
  const defender = state.players[rival(state.active)];
  const printed = cardOf(card);
  const numbers = attackNumbers(state);
  defender.cardPool.push(card);
  state.check = null;
  const blockZone = printed?.blockZone ?? "mid";
  const matches = numbers ? blockZone === numbers.zone : true;
  state.blockResult = matches ? "complete" : "partial";
  log(
    state,
    matches
      ? `${printed?.name ?? "The block"} completely blocks the attack.`
      : `${printed?.name ?? "The block"} partially blocks the attack.`,
  );
  emit(
    state,
    { type: "blocked", seat: rival(state.active), uid: card.uid, cardId: card.cardId },
    "begin-damage",
  );
  return state;
}

export function commitOptions(state: GameState): { uid: string; name: string }[] {
  if (state.choice?.type === "stun") {
    return readyFoundations(state, state.choice.seat).map((card) => ({
      uid: card.uid,
      name: cardOf(card)?.name ?? card.cardId,
    }));
  }
  if (!state.check) {
    return [];
  }
  return readyCommitters(state, state.check.seat);
}

function readyFoundations(state: GameState, seat: Seat): CardInstance[] {
  return state.players[seat].stage.filter((card) => !card.committed && isFoundation(card));
}

function stunFoundations(state: GameState, cards: CardInstance[]) {
  for (const card of cards) {
    card.committed = true;
    card.stunned = true;
  }
  const names = cards.map((card) => cardOf(card)?.name ?? "a foundation");
  log(
    state,
    names.length > 0 ? `stuns ${names.join(", ")}.` : "has no foundation to stun.",
    state.choice?.type === "stun" ? state.choice.seat : rival(state.priority),
  );
}

function passEnhance(state: GameState) {
  state.passed = false;
  state.priority = rival(state.priority);
}

function applyStun(state: GameState, uids: string[]): GameState {
  const choice = state.choice;
  if (!choice || choice.type !== "stun") {
    return state;
  }
  const unique = [...new Set(uids)];
  if (unique.length !== choice.count) {
    log(state, `must stun exactly ${choice.count} foundations.`, choice.seat);
    return state;
  }
  const ready = readyFoundations(state, choice.seat);
  const chosen = unique.map((uid) => ready.find((card) => card.uid === uid));
  if (chosen.some((card) => !card)) {
    log(state, "can only stun ready foundations.", choice.seat);
    return state;
  }
  stunFoundations(state, chosen.filter((card): card is CardInstance => Boolean(card)));
  state.choice = null;
  state.priority = choice.seat;
  state.passed = false;
  return state;
}

function spendMomentum(
  state: GameState,
  player: PlayerState,
  count: number,
  attack: CardInstance,
  stat: "speed" | "damage",
  rating: number,
) {
  const spent = player.momentum.splice(0, count);
  player.discard.push(...spent);
  const bonus = count * rating;
  if (stat === "speed") {
    attack.speedMod += bonus;
  } else {
    attack.damageMod += bonus;
  }
  log(state, `discards ${count} momentum. The attack gets +${bonus} ${stat}.`);
}

function applySpendMomentum(state: GameState, count: number): GameState {
  const choice = state.choice;
  const attack = attackOf(state);
  if (!choice || choice.type !== "momentum" || !attack || count < 1 || count > choice.max) {
    return state;
  }
  const player = state.players[choice.seat];
  spendMomentum(state, player, count, attack, choice.stat, choice.rating);
  state.usedAbilities.push(choice.abilityId + choice.uid);
  state.choice = null;
  passEnhance(state);
  return state;
}

export { getCard };
