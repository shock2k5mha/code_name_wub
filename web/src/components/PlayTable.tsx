"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  animateFlight,
  captureFrames,
  deriveEffects,
  placeFloaters,
  type Floater,
} from "@/components/board-motion";
import { DRILL_PLAYER, DRILL_RIVAL } from "@/lib/game/demo";
import {
  apply,
  attackNumbers,
  commitOptions,
  createEnhanceDrill,
  createGame,
  getCard,
  legalBlitzes,
  legalBlocks,
  legalEnhances,
  legalResponsePlays,
  type GameState,
  type Seat as SeatIndex,
} from "@/lib/game/engine";
import type { Card } from "@/lib/types";

type Preview = {
  card: Card;
  top: number;
  left: number;
  right: number;
};

type Player = GameState["players"][number];
type Instance = Player["hand"][number];

type CardAction = {
  key: string;
  label: string;
  className: string;
  onClick: () => void;
};

export function PlayTable() {
  const [game, setGame] = useState<GameState | null>(null);
  const [commits, setCommits] = useState<string[]>([]);
  const [mulliganPicks, setMulliganPicks] = useState<string[]>([]);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [shake, setShake] = useState(false);
  const [discardSeat, setDiscardSeat] = useState<SeatIndex | null>(null);
  const frames = useRef<Map<string, { rect: DOMRect; zone: string }>>(new Map());
  const pending = useRef(game);

  function showCard(cardId: string, event: React.MouseEvent) {
    const card = getCard(cardId);
    if (!card) {
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    setPreview({ card, top: box.top, left: box.left, right: box.right });
  }

  function act(next: GameState) {
    frames.current = captureFrames();
    pending.current = game;
    setGame(next);
    setCommits([]);
    setMulliganPicks([]);
    setPreview(null);
    setDiscardSeat(null);
  }

  useLayoutEffect(() => {
    if (!game) {
      return;
    }
    const previous = frames.current;
    frames.current = captureFrames();
    const flights = animateFlight(previous);
    const source = pending.current;
    pending.current = null;
    const effects = source ? deriveEffects(source, game) : [];
    const placed = placeFloaters(effects);
    const board = document.querySelector<HTMLElement>("[data-play-board]");
    if (board) {
      board.dataset.flights = String(flights);
    }
    setFloaters(placed);
    setShake(placed.some((floater) => floater.tone === "hit"));
    if (placed.length === 0) {
      return;
    }
    const timer = window.setTimeout(() => {
      setFloaters([]);
      setShake(false);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [game]);

  if (!game) {
    return (
      <div>
        <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Play test</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Play table</h1>
        <p className="mt-3 max-w-2xl text-sm text-zinc-400">
          The drill puts Scout&apos;s Downtime in hand. Playing it opens a response
          window that can gain 1 health. Positional Advantage has two Blitzes that
          resolve one at a time before any Enhance. Privileged Upbringing is ready
          after that. The full opening follows setup, choosing cards to mulligan, and
          the first-turn attack restriction.
        </p>
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => act(createEnhanceDrill(DRILL_PLAYER, DRILL_RIVAL))}
            className="rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950"
          >
            Start enhance drill
          </button>
          <button
            type="button"
            onClick={() => act(createGame(DRILL_PLAYER, DRILL_RIVAL, 0))}
            className="rounded-md border border-white/15 px-4 py-2 text-sm text-zinc-100"
          >
            Start a full opening
          </button>
        </div>
      </div>
    );
  }

  const numbers = attackNumbers(game);
  const enhances = legalEnhances(game);
  const blitzes = legalBlitzes(game);
  const responses = legalResponsePlays(game);
  const blocks = legalBlocks(game);
  const needed = game.check ? game.check.difficulty - game.check.checkValue : 0;
  const commitIds = new Set(commitOptions(game).map((option) => option.uid));
  const canPlay = game.step === "combat" && !game.check;
  const hotUid = floaters.find((floater) => floater.uid)?.uid ?? null;
  const held = game.check
    ? game.players[game.check.seat].removed.find((card) => card.uid === game.check?.cardUid)
    : undefined;

  const actions = new Map<string, CardAction[]>();
  function addAction(uid: string, action: CardAction) {
    const list = actions.get(uid) ?? [];
    list.push(action);
    actions.set(uid, list);
  }
  for (const choice of responses) {
    addAction(choice.uid, {
      key: choice.ability.id,
      label: choice.ability.text,
      className: "bg-violet-300 text-zinc-950",
      onClick: () =>
        act(apply(game, { type: "response", abilityId: choice.ability.id, uid: choice.uid })),
    });
  }
  for (const choice of blitzes) {
    addAction(choice.uid, {
      key: choice.ability.id,
      label: choice.ability.text,
      className: "bg-orange-300 text-zinc-950",
      onClick: () =>
        act(apply(game, { type: "blitz", abilityId: choice.ability.id, uid: choice.uid })),
    });
  }
  for (const choice of enhances) {
    addAction(choice.uid, {
      key: choice.ability.id,
      label: choice.ability.text,
      className: "bg-cyan-300 text-zinc-950",
      onClick: () =>
        act(apply(game, { type: "enhance", abilityId: choice.ability.id, uid: choice.uid })),
    });
  }
  for (const card of blocks) {
    const printed = getCard(card.cardId);
    addAction(card.uid, {
      key: "block",
      label: printed?.blockZone ? `Block (${printed.blockZone})` : "Block",
      className: "bg-slate-200 text-zinc-950",
      onClick: () => act(apply(game, { type: "block", uid: card.uid })),
    });
  }

  function toggleCommit(uid: string) {
    setCommits((current) =>
      current.includes(uid) ? current.filter((item) => item !== uid) : [...current, uid],
    );
  }

  const hover = {
    onHover: showCard,
    onLeave: () => setPreview(null),
  };

  const seatProps = (seat: SeatIndex) => ({
    seat,
    player: game.players[seat],
    active: game.active === seat,
    hotUid,
    lifeTone: lifeToneFor(floaters, seat),
    attackUid: game.attackUid,
    mulligan: game.step === "mulligan" && game.mulliganSeat === seat,
    mulliganPicks,
    onToggleMulligan: (uid: string) =>
      setMulliganPicks((current) =>
        current.includes(uid) ? current.filter((item) => item !== uid) : [...current, uid],
      ),
    canPlay: canPlay && game.active === seat,
    actions,
    commitIds: game.check?.seat === seat ? commitIds : new Set<string>(),
    commits,
    onToggleCommit: toggleCommit,
    onPlay: (uid: string) => act(apply(game, { type: "play", uid })),
    onOpenDiscard: () => setDiscardSeat(seat),
    ...hover,
  });

  return (
    <div className="play-screen">
      <div className="flex shrink-0 items-end justify-between gap-3 px-4 pt-3">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Play test</p>
          <h1 className="text-2xl font-semibold text-white">
            Turn {game.turn} · {game.step}
            {game.winner != null ? ` · ${game.players[game.winner].name} wins` : ""}
          </h1>
        </div>
        <button
          type="button"
          onClick={() => act(createGame(DRILL_PLAYER, DRILL_RIVAL, 0))}
          className="text-sm text-zinc-400 hover:text-white"
        >
          Reset drill
        </button>
      </div>

      <HandRow edge="top" {...seatProps(1)} />

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
      <div
        data-play-board=""
        className={`play-board relative ${shake ? "board-shake" : ""}`}
      >
        {shake ? <div className="board-flash pointer-events-none absolute inset-0 z-10 rounded-2xl" /> : null}
        <Seat {...seatProps(1)} />

        <div className="relative space-y-3 border-y border-white/10 bg-black/30 px-4 py-3">
          {held && game.check ? (
            <div className="pointer-events-none absolute left-1/2 top-0 z-30 -translate-x-1/2 -translate-y-[70%]">
              <div data-uid={held.uid} data-seat={game.check.seat} data-zone="check" className="board-card card-spotlight w-20">
                <CardFace name={getCard(held.cardId)?.name ?? "Card"} imageUrl={getCard(held.cardId)?.imageUrl} dim={false} />
              </div>
            </div>
          ) : null}
          {numbers ? (
            <p className="text-sm text-orange-200">
              Attack speed {numbers.speed}, damage {numbers.damage}, zone {numbers.zone}. Priority:{" "}
              {game.players[game.priority].name}.
            </p>
          ) : (
            <p className="text-sm text-zinc-500">
              Priority: {game.players[game.priority].name}.
            </p>
          )}

          {game.check ? (
            <div>
              <p className="font-semibold text-amber-100">
                Check a {game.check.checkValue} against {game.check.difficulty}. Commit exactly {needed}.
              </p>
              <div className="mt-2 flex gap-2">
                <button
                  type="button"
                  onClick={() => act(apply(game, { type: "commit", uids: commits }))}
                  className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950"
                >
                  Commit and pass
                </button>
                <button
                  type="button"
                  onClick={() => act(apply(game, { type: "fail-check" }))}
                  className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
                >
                  Fail the check
                </button>
              </div>
            </div>
          ) : null}

          {game.step === "mulligan" ? (
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm text-zinc-300">
                {game.players[game.mulliganSeat].name} selects cards to mulligan.
              </p>
              <button type="button" onClick={() => act(apply(game, { type: "keep" }))} className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950">
                Keep the hand
              </button>
              <button
                type="button"
                disabled={mulliganPicks.length === 0}
                onClick={() => act(apply(game, { type: "mulligan", uids: mulliganPicks }))}
                className="rounded-md border border-white/15 px-3 py-1.5 text-sm disabled:opacity-40"
              >
                Mulligan {mulliganPicks.length} selected
              </button>
            </div>
          ) : null}

          {game.step === "ready" || game.step === "draw" ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "continue" }))}
              className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950"
            >
              Continue {game.step} step
            </button>
          ) : null}

          {game.step === "response" && !game.check ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "pass" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              {game.players[game.priority].name} passes
            </button>
          ) : null}

          {game.step === "blitz" && !game.check ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "pass" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              Done with Blitz
            </button>
          ) : null}

          {game.step === "enhance" && !game.check ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "pass" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              {game.players[game.priority].name} passes
            </button>
          ) : null}

          {game.step === "block" && !game.check ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "skip-block" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              Do not block
            </button>
          ) : null}

          {game.step === "combat" && !game.check && game.winner == null ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "end-combat" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              End the combat phase
            </button>
          ) : null}
        </div>

        <Seat {...seatProps(0)} />
      </div>

      <section className="mt-4">
        <h2 className="text-sm uppercase tracking-wide text-zinc-500">Log</h2>
        <ol className="mt-2 max-h-28 space-y-1 overflow-y-auto text-sm text-zinc-300">
          {game.log.map((line, index) => (
            <li key={`${index}-${line}`} className={index === 0 ? "log-line-new" : undefined}>
              {line}
            </li>
          ))}
        </ol>
      </section>
      </div>

      <HandRow edge="bottom" {...seatProps(0)} />

      {discardSeat != null ? (
        <DiscardDialog
          name={game.players[discardSeat].name}
          cards={game.players[discardSeat].discard}
          onClose={() => setDiscardSeat(null)}
          onHover={showCard}
          onLeave={() => setPreview(null)}
        />
      ) : null}
      {preview ? <HoverCard preview={preview} /> : null}
      {floaters.map((floater) => (
        <span
          key={floater.id}
          className={`floater pointer-events-none fixed z-50 ${
            floater.tone === "hit" ? "text-red-400" : floater.tone === "heal" ? "text-emerald-400" : "text-orange-300"
          }`}
          style={{ left: floater.x, top: floater.y }}
        >
          {floater.text}
        </span>
      ))}
    </div>
  );
}

function lifeToneFor(floaters: Floater[], seat: SeatIndex): "heal" | "hit" | null {
  const tone = floaters.find((floater) => floater.seat === seat)?.tone;
  return tone === "heal" || tone === "hit" ? tone : null;
}

function HandRow({
  edge,
  seat,
  player,
  attackUid,
  hotUid,
  mulligan,
  mulliganPicks,
  onToggleMulligan,
  canPlay,
  actions,
  onPlay,
  onHover,
  onLeave,
}: {
  edge: "top" | "bottom";
  seat: SeatIndex;
  player: Player;
  attackUid: string | null;
  hotUid: string | null;
  mulligan: boolean;
  mulliganPicks: string[];
  onToggleMulligan: (uid: string) => void;
  canPlay: boolean;
  actions: Map<string, CardAction[]>;
  onPlay: (uid: string) => void;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const handMid = (player.hand.length - 1) / 2;
  return (
    <div className={`hand-dock shrink-0 ${edge === "top" ? "hand-dock-top" : "hand-dock-bottom"}`}>
      {player.hand.map((card, index) => (
        <BoardCard
          key={card.uid}
          seat={seat}
          zone="hand"
          card={card}
          fan={(index - handMid) * 4}
          stack={index + 1}
          zoomOrigin={edge === "bottom" ? "bottom center" : "top center"}
          attack={card.uid === attackUid}
          impact={card.uid === hotUid}
          actions={actions.get(card.uid) ?? []}
          playable={canPlay}
          selectable={mulligan}
          selected={mulliganPicks.includes(card.uid)}
          note={mulligan && mulliganPicks.includes(card.uid) ? "Mulligan" : undefined}
          onToggle={() => onToggleMulligan(card.uid)}
          onPlay={() => onPlay(card.uid)}
          onHover={onHover}
          onLeave={onLeave}
        />
      ))}
    </div>
  );
}

function Seat({
  seat,
  player,
  active,
  attackUid,
  hotUid,
  lifeTone,
  actions,
  commitIds,
  commits,
  onToggleCommit,
  onOpenDiscard,
  onHover,
  onLeave,
}: {
  seat: SeatIndex;
  player: Player;
  active: boolean;
  attackUid: string | null;
  hotUid: string | null;
  lifeTone: "heal" | "hit" | null;
  actions: Map<string, CardAction[]>;
  commitIds: Set<string>;
  commits: string[];
  onToggleCommit: (uid: string) => void;
  onOpenDiscard: () => void;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const character = getCard(player.characterId);
  return (
    <section className={`py-3 ${active ? "bg-amber-300/5" : ""}`}>
      <div className="mb-2 flex flex-wrap items-baseline gap-x-3">
        <h2 className="text-lg font-semibold text-white">
          {player.name}
          {active ? " · your turn" : ""}
        </h2>
        <p className="text-sm text-zinc-400">
          {player.health}/{player.maxHealth} health · {player.momentum.length} momentum
        </p>
      </div>
      <div className="mat">
        <div className="mat-pool">
          {player.cardPool.map((card) => (
            <BoardCard
              key={card.uid}
              seat={seat}
              zone="pool"
              card={card}
              attack={card.uid === attackUid}
              impact={card.uid === hotUid}
              actions={actions.get(card.uid) ?? []}
              onHover={onHover}
              onLeave={onLeave}
            />
          ))}
          <span className="mat-label">Card pool</span>
        </div>
        <div className="mat-body">
          <div className="mat-stage">
            <div className="mat-character">
              <CharacterCard
                seat={seat}
                name={character?.name ?? "Character"}
                imageUrl={character?.imageUrl}
                cardId={player.characterId}
                committed={player.characterCommitted}
                health={player.health}
                maxHealth={player.maxHealth}
                lifeTone={lifeTone}
                actions={actions.get(`character-${seat}`) ?? []}
                selectable={commitIds.has("character")}
                selected={commits.includes("character")}
                onToggle={() => onToggleCommit("character")}
                onHover={onHover}
                onLeave={onLeave}
              />
              <span className="mat-label">Character</span>
            </div>
            {player.stage.map((card) => (
              <BoardCard
                key={card.uid}
                seat={seat}
                zone="stage"
                card={card}
                attack={card.uid === attackUid}
                impact={card.uid === hotUid}
                actions={actions.get(card.uid) ?? []}
                committed={card.committed}
                selectable={commitIds.has(card.uid)}
                selected={commits.includes(card.uid)}
                onToggle={() => onToggleCommit(card.uid)}
                onHover={onHover}
                onLeave={onLeave}
              />
            ))}
            {player.momentum.map((card) => (
              <BoardCard
                key={card.uid}
                seat={seat}
                zone="momentum"
                card={card}
                onHover={onHover}
                onLeave={onLeave}
              />
            ))}
            <span className="mat-label">Stage</span>
          </div>
          <div className="mat-side">
            <div className="mat-pile">
              {player.discard.length > 0 ? (
                <DiscardPile
                  seat={seat}
                  cards={player.discard}
                  onOpen={onOpenDiscard}
                  onHover={onHover}
                  onLeave={onLeave}
                />
              ) : null}
              <span className={`mat-label ${player.discard.length === 0 ? "mat-label-center" : ""}`}>
                Discard pile
              </span>
            </div>
            <div className="mat-pile">
              <DeckPile seat={seat} count={player.deck.length} />
              <span className="mat-label">Deck</span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

function BoardCard({
  seat,
  zone,
  card,
  fan,
  stack = 1,
  zoomOrigin,
  attack = false,
  impact = false,
  note,
  committed = false,
  actions = [],
  playable = false,
  selectable = false,
  selected = false,
  onPlay,
  onToggle,
  onHover,
  onLeave,
}: {
  seat: SeatIndex;
  zone: string;
  card: Instance;
  fan?: number;
  stack?: number;
  zoomOrigin?: string;
  attack?: boolean;
  impact?: boolean;
  note?: string;
  committed?: boolean;
  actions?: CardAction[];
  playable?: boolean;
  selectable?: boolean;
  selected?: boolean;
  onPlay?: () => void;
  onToggle?: () => void;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const printed = getCard(card.cardId);
  const ring = attack
    ? "ring-2 ring-orange-300"
    : selected
      ? "ring-2 ring-amber-300"
      : selectable
        ? "ring-2 ring-amber-300/40"
        : "";
  return (
    <div
      className={fan != null ? "hand-slot" : "board-card w-28"}
      style={fan != null ? ({ "--stack": stack } as React.CSSProperties) : undefined}
      onMouseEnter={(event) => {
        if (fan != null) {
          onLeave();
          return;
        }
        onHover(card.cardId, event);
      }}
      onMouseMove={(event) => {
        if (fan == null) {
          onHover(card.cardId, event);
        }
      }}
      onMouseLeave={onLeave}
    >
      {fan != null ? (
        <button
          type="button"
          aria-label={printed?.name ?? card.cardId}
          disabled={!playable && !selectable}
          onClick={selectable ? onToggle : onPlay}
          className="hand-hit disabled:cursor-default"
        />
      ) : null}
      {fan != null ? (
        <div
          data-uid={card.uid}
          data-seat={seat}
          data-zone={zone}
          style={{ "--fan": `${fan}deg`, "--zoom-origin": zoomOrigin ?? "bottom center" } as React.CSSProperties}
          className={`hand-zoom relative rounded-md ${ring} ${impact ? "card-impact" : ""}`}
        >
          <CardFace name={printed?.name ?? card.cardId} imageUrl={printed?.imageUrl} dim={false} />
          {note ? (
            <span className="absolute inset-x-0 bottom-0 rounded-b-md bg-black/75 py-0.5 text-center text-[10px] uppercase tracking-wide text-zinc-200">
              {note}
            </span>
          ) : null}
        </div>
      ) : (
        <button
          type="button"
          data-uid={card.uid}
          data-seat={seat}
          data-zone={zone}
          aria-label={printed?.name ?? card.cardId}
          disabled={!playable && !selectable}
          onClick={selectable ? onToggle : onPlay}
          className={`card-hitbox relative block rounded-md disabled:cursor-default ${committed ? "h-16 w-[5.6rem]" : "w-16"} ${ring} ${impact ? "card-impact" : ""}`}
        >
          <span className={committed ? "absolute left-1/2 top-1/2 block w-16 -translate-x-1/2 -translate-y-1/2 rotate-90" : "block"}>
            <CardFace name={printed?.name ?? card.cardId} imageUrl={printed?.imageUrl} dim={false} />
            {note ? (
              <span className="absolute inset-x-0 bottom-0 rounded-b-md bg-black/75 py-0.5 text-center text-[10px] uppercase tracking-wide text-zinc-200">
                {note}
              </span>
            ) : null}
          </span>
        </button>
      )}
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          onClick={action.onClick}
          className={`card-action mt-1 w-full rounded px-1.5 py-1 text-left text-[11px] font-semibold leading-snug ${action.className}`}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

function CharacterCard({
  seat,
  name,
  imageUrl,
  cardId,
  committed,
  health,
  maxHealth,
  lifeTone,
  actions = [],
  selectable,
  selected,
  onToggle,
  onHover,
  onLeave,
}: {
  seat: SeatIndex;
  name: string;
  imageUrl?: string;
  cardId: string;
  committed: boolean;
  health: number;
  maxHealth: number;
  lifeTone: "heal" | "hit" | null;
  actions?: CardAction[];
  selectable: boolean;
  selected: boolean;
  onToggle: () => void;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const ring = selected ? "ring-2 ring-amber-300" : selectable ? "ring-2 ring-amber-300/40" : "";
  const pulse = lifeTone === "heal" ? "life-heal" : lifeTone === "hit" ? "life-hit" : "";
  return (
    <div
      data-character={seat}
      className="w-28"
      onMouseEnter={(event) => onHover(cardId, event)}
      onMouseMove={(event) => onHover(cardId, event)}
      onMouseLeave={onLeave}
    >
      <button
        type="button"
        aria-label={name}
        disabled={!selectable}
        onClick={onToggle}
        className={`relative block rounded-md disabled:cursor-default ${committed ? "h-20 w-28" : "w-20"} ${ring} ${pulse}`}
      >
        <span className={committed ? "absolute left-1/2 top-1/2 block w-20 -translate-x-1/2 -translate-y-1/2 rotate-90" : "block"}>
          <CardFace name={name} imageUrl={imageUrl} dim={false} />
        </span>
        <span className="absolute inset-x-0 bottom-0 z-10 rounded-b-md bg-black/75 py-0.5 text-center text-[10px] text-zinc-100">
          {health}/{maxHealth}
        </span>
      </button>
      {actions.map((action) => (
        <button
          key={action.key}
          type="button"
          onClick={action.onClick}
          className={`card-action mt-1 w-full rounded px-1.5 py-1 text-left text-[11px] font-semibold leading-snug ${action.className}`}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

function DeckPile({ seat, count }: { seat: SeatIndex; count: number }) {
  return (
    <div data-deck={seat} className="relative h-full min-h-24 w-full" aria-label={`${count} cards in deck`}>
      <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-md bg-amber-950 ring-1 ring-amber-100/15" />
      <div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded-md bg-amber-900 ring-1 ring-amber-100/20" />
      <div className="absolute inset-0 grid place-items-center rounded-md bg-gradient-to-br from-amber-600 to-amber-950 text-xs font-bold text-amber-50 ring-1 ring-amber-100/40">
        {count}
      </div>
    </div>
  );
}

function DiscardPile({
  seat,
  cards,
  onOpen,
  onHover,
  onLeave,
}: {
  seat: SeatIndex;
  cards: Instance[];
  onOpen: () => void;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const top = cards[cards.length - 1];
  const printed = getCard(top.cardId);
  const name = printed?.name ?? top.cardId;
  return (
    <button
      type="button"
      data-uid={top.uid}
      data-seat={seat}
      data-zone="discard"
      aria-label={`${name}, top of ${cards.length} in the discard`}
      onClick={onOpen}
      onMouseEnter={(event) => onHover(top.cardId, event)}
      onMouseMove={(event) => onHover(top.cardId, event)}
      onMouseLeave={onLeave}
      className="board-card relative block w-full"
    >
      <CardFace name={name} imageUrl={printed?.imageUrl} dim={false} />
      <span className="absolute right-1 top-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-zinc-100">
        {cards.length}
      </span>
    </button>
  );
}

function DiscardDialog({
  name,
  cards,
  onClose,
  onHover,
  onLeave,
}: {
  name: string;
  cards: Instance[];
  onClose: () => void;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/70 p-6" onClick={onClose}>
      <div
        role="dialog"
        aria-label={`${name} discard`}
        className="max-h-[80vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-white/10 bg-zinc-900 p-5 shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-white">
            {name} discard · {cards.length}
          </h2>
          <button type="button" onClick={onClose} className="text-sm text-zinc-400 hover:text-white">
            Close
          </button>
        </div>
        <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(7rem,1fr))] gap-3">
          {[...cards].reverse().map((card) => {
            const printed = getCard(card.cardId);
            const cardName = printed?.name ?? card.cardId;
            return (
              <button
                key={card.uid}
                type="button"
                aria-label={cardName}
                className="block w-full"
                onMouseEnter={(event) => onHover(card.cardId, event)}
                onMouseMove={(event) => onHover(card.cardId, event)}
                onMouseLeave={onLeave}
              >
                <CardFace name={cardName} imageUrl={printed?.imageUrl} dim={false} />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function CardFace({ name, imageUrl, dim }: { name: string; imageUrl?: string; dim: boolean }) {
  if (!imageUrl) {
    return (
      <span className="flex aspect-[5/7] w-full items-center justify-center rounded-md bg-black/40 p-1 text-center text-[10px] text-zinc-300">
        {name}
      </span>
    );
  }
  return (
    // Preview is hosted by UVS Ultra; we only store the URL.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={imageUrl}
      alt={name}
      className={`aspect-[5/7] w-full rounded-md bg-black/40 object-contain ${dim ? "opacity-45" : ""}`}
    />
  );
}

function HoverCard({ preview }: { preview: Preview }) {
  const width = 256;
  const height = Math.round((width * 7) / 5);
  const gap = 12;
  const roomRight = preview.right + gap + width <= window.innerWidth - 8;
  const roomLeft = preview.left - gap - width >= 8;
  let left = roomRight ? preview.right + gap : preview.left - gap - width;
  let top = Math.min(Math.max(preview.top, 8), window.innerHeight - height - 8);
  if (!roomRight && !roomLeft) {
    left = Math.min(Math.max(preview.left, 8), window.innerWidth - width - 8);
    top = Math.max(8, preview.top - height - gap);
  }
  return (
    <div className="pointer-events-none fixed z-[80] w-64" style={{ left, top }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={preview.card.imageUrl}
        alt={preview.card.name}
        className="aspect-[5/7] w-full rounded-md bg-black/40 object-contain shadow-2xl"
      />
    </div>
  );
}
