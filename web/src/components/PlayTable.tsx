"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { LayoutGroup, MotionConfig, motion } from "motion/react";
import { deriveEffects, placeFloaters, type Floater } from "@/components/board-motion";
import { DRILL_PLAYER, DRILL_RIVAL } from "@/lib/game/demo";
import type { CardCount } from "@/lib/types";
import {
  apply,
  attackLabels,
  attackNumbers,
  commitOptions,
  createEnhanceDrill,
  createGame,
  getCard,
  legalBlitzes,
  legalBlocks,
  legalEnhances,
  legalResponsePlays,
  type DeckLoad,
  type GameState,
  type Seat as SeatIndex,
} from "@/lib/game/engine";
type Player = GameState["players"][number];
type Instance = Player["hand"][number];

export type SavedDeck = {
  id: string;
  name: string;
  characterId: string;
  characterName: string;
  imageUrl: string;
  main: CardCount[];
};

type CardAction = {
  key: string;
  label: string;
  className: string;
  onClick: () => void;
};

const cardZoom = { duration: 0.7, ease: "easeInOut" as const };
const layoutMove = { layout: { duration: 0.5, ease: [0.22, 1, 0.36, 1] as const } };
const handSpring = { type: "spring" as const, stiffness: 300, damping: 25 };

type HandTarget = { x: number; y: number; rotate: number; scale: number; opacity: number; zIndex: number };

function handTarget(index: number, count: number, hoveredIndex: number | null, edge: "top" | "bottom"): HandTarget {
  const mid = (count - 1) / 2;
  const offset = index - mid;
  const restRotate = offset * 5;
  const restY = (edge === "bottom" ? 1 : -1) * offset * offset * 2.2;
  if (hoveredIndex == null) {
    return { x: 0, y: restY, rotate: restRotate, scale: 1, opacity: 1, zIndex: index + 1 };
  }
  const distance = index - hoveredIndex;
  if (distance === 0) {
    return { x: 0, y: edge === "bottom" ? -72 : 72, rotate: 0, scale: 1.5, opacity: 1, zIndex: count + 10 };
  }
  const direction = Math.sign(distance);
  return {
    x: direction * (48 / Math.abs(distance)),
    y: restY,
    rotate: restRotate,
    scale: 1,
    opacity: 1,
    zIndex: index + 1,
  };
}

function visibleCardIds(game: GameState): string[] {
  const ids: string[] = [];
  for (const player of game.players) {
    for (const card of [...player.hand, ...player.cardPool, ...player.stage, ...player.momentum, ...player.discard]) {
      ids.push(card.uid);
    }
  }
  if (game.check) {
    ids.push(game.check.cardUid);
  }
  return ids;
}

function loadOf(deck: SavedDeck): DeckLoad {
  return { name: deck.name, characterId: deck.characterId, main: deck.main };
}

function deckReady(deck: SavedDeck | undefined): boolean {
  return Boolean(deck?.characterId && deck.main.some((entry) => entry.count > 0));
}

function defaultDeckId(decks: SavedDeck[], skipId = ""): string {
  return (
    decks.find((deck) => deckReady(deck) && deck.id !== skipId)?.id ??
    decks.find((deck) => deck.id !== skipId)?.id ??
    ""
  );
}

function DeckChoice({
  label,
  decks,
  deckId,
  onChange,
}: {
  label: string;
  decks: SavedDeck[];
  deckId: string;
  onChange: (id: string) => void;
}) {
  const chosen = decks.find((deck) => deck.id === deckId);
  return (
    <div className="flex items-end gap-4">
      {chosen?.imageUrl ? (
        // Preview is hosted by UVS Ultra.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={chosen.imageUrl}
          alt={chosen.characterName}
          className="h-40 w-28 rounded-md bg-black/40 object-contain"
        />
      ) : null}
      <label className="flex min-w-64 flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
        {label}
        <select
          value={deckId}
          onChange={(event) => onChange(event.target.value)}
          className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white"
        >
          {decks.map((deck) => (
            <option key={deck.id} value={deck.id}>
              {deck.name}
              {deck.characterName ? ` · ${deck.characterName}` : " · no character"}
            </option>
          ))}
        </select>
        {chosen?.characterName ? (
          <span className="normal-case tracking-normal text-zinc-500">{chosen.characterName}</span>
        ) : (
          <span className="normal-case tracking-normal text-rose-300">
            This deck needs a starting character.
          </span>
        )}
      </label>
    </div>
  );
}

export function PlayTable({ decks, signedIn }: { decks: SavedDeck[]; signedIn: boolean }) {
  const [game, setGame] = useState<GameState | null>(null);
  const [deckId, setDeckId] = useState(() => defaultDeckId(decks));
  const [rivalId, setRivalId] = useState(() => {
    const first = defaultDeckId(decks);
    return defaultDeckId(decks, first) || first;
  });
  const [match, setMatch] = useState<{ hero: DeckLoad; rival: DeckLoad } | null>(null);
  const [commits, setCommits] = useState<string[]>([]);
  const [mulliganPicks, setMulliganPicks] = useState<string[]>([]);
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [shake, setShake] = useState(false);
  const [discardSeat, setDiscardSeat] = useState<SeatIndex | null>(null);
  const [zoomedUid, setZoomedUid] = useState<string | null>(null);
  const seen = useRef(new Set<string>());
  const pending = useRef(game);

  function showCard() {}

  function begin(hero: DeckLoad, rival: DeckLoad, drill: boolean) {
    setMatch({ hero, rival });
    act(drill ? createEnhanceDrill(hero, rival) : createGame(hero, rival, 0));
  }

  function act(next: GameState) {
    pending.current = game;
    setGame(next);
    setCommits([]);
    setMulliganPicks([]);
    setDiscardSeat(null);
    setZoomedUid(null);
  }

  useEffect(() => {
    function onPointerDown(event: PointerEvent) {
      const target = event.target;
      if (!(target instanceof Element) || !target.closest(".board-card")) {
        setZoomedUid(null);
      }
    }
    window.addEventListener("pointerdown", onPointerDown);
    return () => window.removeEventListener("pointerdown", onPointerDown);
  }, []);

  useLayoutEffect(() => {
    if (!game) {
      return;
    }
    const source = pending.current;
    pending.current = null;
    const effects = source ? deriveEffects(source, game) : [];
    const placed = placeFloaters(effects);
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

  const liveIds = game ? visibleCardIds(game) : [];
  const liveKey = liveIds.join("\n");
  const newcomers = liveIds.filter((id) => !seen.current.has(id));
  const dealing = newcomers.length > 0 && newcomers.length <= 4 ? new Set(newcomers) : new Set<string>();

  useEffect(() => {
    seen.current = new Set(liveKey ? liveKey.split("\n") : []);
  }, [liveKey]);

  const chosen = decks.find((deck) => deck.id === deckId);
  const rival = decks.find((deck) => deck.id === rivalId);
  const ready = deckReady(chosen) && deckReady(rival);

  if (!game) {
    return (
      <div>
        <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Play test</p>
        <h1 className="mt-2 text-3xl font-semibold text-white">Play table</h1>
        <p className="mt-3 max-w-2xl text-sm text-zinc-400">
          Choose a saved deck for each player. Player 1 goes first.
        </p>
        {decks.length > 0 ? (
          <div className="mt-6 flex flex-wrap items-end gap-8">
            <DeckChoice label="Player 1" decks={decks} deckId={deckId} onChange={setDeckId} />
            <DeckChoice label="Player 2" decks={decks} deckId={rivalId} onChange={setRivalId} />
          </div>
        ) : (
          <p className="mt-6 max-w-xl text-sm text-zinc-400">
            {signedIn ? (
              <>
                You have not saved a deck yet.{" "}
                <Link href="/builder" className="text-amber-200 hover:text-amber-100">
                  Build one
                </Link>{" "}
                before starting a game.
              </>
            ) : (
              <>
                <Link href="/login" className="text-amber-200 hover:text-amber-100">
                  Sign in
                </Link>{" "}
                to play one of your decks.
              </>
            )}
          </p>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            disabled={!ready || !chosen || !rival}
            onClick={() => chosen && rival && begin(loadOf(chosen), loadOf(rival), false)}
            className="rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-40"
          >
            Start game
          </button>
          <button
            type="button"
            onClick={() => begin(DRILL_PLAYER, DRILL_RIVAL, true)}
            className="rounded-md border border-white/15 px-4 py-2 text-sm text-zinc-100"
          >
            Start enhance drill
          </button>
        </div>
      </div>
    );
  }

  const numbers = attackNumbers(game);
  const labels = attackLabels(game);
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
    onLeave: () => {},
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
    commitIds: game.check?.seat === seat || game.choice?.type === "stun" && game.choice.seat === seat ? commitIds : new Set<string>(),
    commits,
    onToggleCommit: toggleCommit,
    onPlay: (uid: string) => act(apply(game, { type: "play", uid })),
    onOpenDiscard: () => setDiscardSeat(seat),
    zoomedUid,
    onZoom: (uid: string) => setZoomedUid((current) => (current === uid ? null : uid)),
    dealing,
    ...hover,
  });

  return (
    <MotionConfig reducedMotion="user">
    <LayoutGroup>
    <div className="play-screen">
      <div className="play-hud">
        <h1 className="text-sm font-semibold text-white">
          Turn {game.turn} · {game.step}
          {game.winner != null ? ` · ${game.players[game.winner].name} wins` : ""}
        </h1>
        <button
          type="button"
          onClick={() =>
            act(createGame(match?.hero ?? DRILL_PLAYER, match?.rival ?? DRILL_RIVAL, 0))
          }
          className="text-sm text-zinc-400 hover:text-white"
        >
          Reset game
        </button>
      </div>

      <div className="play-mats">
      <motion.div
        data-play-board=""
        className="play-board relative"
        animate={shake ? { x: [0, -8, 7, -4, 3, 0] } : { x: 0 }}
        transition={{ duration: 0.42 }}
      >
        {shake ? (
          <motion.div
            className="pointer-events-none absolute inset-0 z-10 rounded-2xl"
            initial={{ backgroundColor: "rgba(248,113,113,0.32)" }}
            animate={{ backgroundColor: "rgba(248,113,113,0)" }}
            transition={{ duration: 0.42 }}
          />
        ) : null}
        <Seat {...seatProps(1)} />

        <div className="play-controls relative space-y-2 border-y border-white/10 bg-black/30">
          {held && game.check ? (
            <div className="pointer-events-none absolute left-1/2 top-0 z-30 -translate-x-1/2 -translate-y-[70%]">
              <motion.div
                layoutId={held.uid}
                transition={layoutMove}
                data-uid={held.uid}
                data-seat={game.check.seat}
                data-zone="check"
                className="board-card card-spotlight w-20"
              >
                <CardFace name={getCard(held.cardId)?.name ?? "Card"} imageUrl={getCard(held.cardId)?.imageUrl} dim={false} />
              </motion.div>
            </div>
          ) : null}
          {numbers ? (
            <p className="text-sm text-orange-200">
              Attack speed {numbers.speed}, damage {numbers.damage}, zone {numbers.zone}
              {labels.length > 0 ? ` · ${labels.join(" · ")}` : ""}. Priority:{" "}
              {game.players[game.priority].name}.
            </p>
          ) : (
            <p className="text-sm text-zinc-500">
              Priority: {game.players[game.priority].name}.
            </p>
          )}
          {([0, 1] as const)
            .filter((seat) => game.playCheckMod[seat] !== 0)
            .map((seat) => (
              <p key={seat} className="text-sm text-amber-200">
                {game.players[seat].name}&apos;s next check to play a card gets {game.playCheckMod[seat]}.
              </p>
            ))}
          <p className="play-log">{game.log[0]}</p>

          {game.choice?.type === "stun" ? (
            <div>
              <p className="font-semibold text-amber-100">
                {game.players[game.choice.seat].name} chooses {game.choice.count} ready foundation
                {game.choice.count === 1 ? "" : "s"} to stun.
              </p>
              <button
                type="button"
                disabled={commits.length !== game.choice.count}
                onClick={() => act(apply(game, { type: "stun", uids: commits }))}
                className="mt-2 rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950 disabled:opacity-40"
              >
                Stun selected
              </button>
            </div>
          ) : null}

          {game.choice?.type === "momentum" ? (
            <div>
              <p className="font-semibold text-amber-100">
                Discard momentum. Each card gives +{game.choice.rating} {game.choice.stat}.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                {Array.from({ length: game.choice.max }, (_, index) => index + 1).map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => act(apply(game, { type: "spend-momentum", count }))}
                    className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950"
                  >
                    Discard {count}
                  </button>
                ))}
              </div>
            </div>
          ) : null}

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

          {game.step === "response" && !game.check && !game.choice ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "pass" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              {game.players[game.priority].name} passes
            </button>
          ) : null}

          {game.step === "blitz" && !game.check && !game.choice ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "pass" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              Done with Blitz
            </button>
          ) : null}

          {game.step === "enhance" && !game.check && !game.choice ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "pass" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              {game.players[game.priority].name} passes
            </button>
          ) : null}

          {game.step === "block" && !game.check && !game.choice ? (
            <button
              type="button"
              onClick={() => act(apply(game, { type: "skip-block" }))}
              className="rounded-md border border-white/15 px-3 py-1.5 text-sm"
            >
              Do not block
            </button>
          ) : null}

          {game.step === "combat" && !game.check && !game.choice && game.winner == null ? (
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
      </motion.div>
      </div>

      <HandRow edge="top" {...seatProps(1)} />
      <HandRow edge="bottom" {...seatProps(0)} />

      {discardSeat != null ? (
        <DiscardDialog
          name={game.players[discardSeat].name}
          cards={game.players[discardSeat].discard}
          onClose={() => setDiscardSeat(null)}
          onHover={showCard}
          onLeave={() => {}}
        />
      ) : null}
      {floaters.map((floater) => (
        <motion.span
          key={floater.id}
          className={`floater pointer-events-none fixed z-50 ${
            floater.tone === "hit" ? "text-red-400" : floater.tone === "heal" ? "text-emerald-400" : "text-orange-300"
          }`}
          style={{ left: floater.x, top: floater.y }}
          initial={{ opacity: 0, y: 10, scale: 0.55, x: "-50%" }}
          animate={{ opacity: [0, 1, 0], y: [10, -8, -52], scale: [0.55, 1.18, 1] }}
          transition={{ duration: 0.86, times: [0, 0.18, 1], ease: "easeOut" }}
        >
          {floater.text}
        </motion.span>
      ))}
    </div>
    </LayoutGroup>
    </MotionConfig>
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
  dealing,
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
  dealing: Set<string>;
  onLeave: () => void;
}) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  return (
    <div className={`hand-dock ${edge === "top" ? "hand-dock-top" : "hand-dock-bottom"}`}>
      {player.hand.map((card, index) => (
        <HandCard
          key={card.uid}
          seat={seat}
          card={card}
          index={index}
          count={player.hand.length}
          hoveredIndex={hoveredIndex}
          edge={edge}
          setHoveredIndex={setHoveredIndex}
          attack={card.uid === attackUid}
          impact={card.uid === hotUid}
          actions={actions.get(card.uid) ?? []}
          playable={canPlay}
          selectable={mulligan}
          selected={mulliganPicks.includes(card.uid)}
          note={mulligan && mulliganPicks.includes(card.uid) ? "Mulligan" : undefined}
          deal={dealing.has(card.uid)}
          onToggle={() => onToggleMulligan(card.uid)}
          onPlay={() => onPlay(card.uid)}
          onLeave={onLeave}
        />
      ))}
    </div>
  );
}

function HandCard({
  seat,
  card,
  index,
  count,
  hoveredIndex,
  edge,
  setHoveredIndex,
  attack,
  impact,
  actions,
  playable,
  selectable,
  selected,
  note,
  deal,
  onToggle,
  onPlay,
  onLeave,
}: {
  seat: SeatIndex;
  card: Instance;
  index: number;
  count: number;
  hoveredIndex: number | null;
  edge: "top" | "bottom";
  setHoveredIndex: (index: number | null | ((current: number | null) => number | null)) => void;
  attack: boolean;
  impact: boolean;
  actions: CardAction[];
  playable: boolean;
  selectable: boolean;
  selected: boolean;
  note?: string;
  deal: boolean;
  onToggle: () => void;
  onPlay: () => void;
  onLeave: () => void;
}) {
  const printed = getCard(card.cardId);
  const target = handTarget(index, count, hoveredIndex, edge);
  const ring = attack ? "ring-2 ring-orange-300" : selected ? "ring-2 ring-amber-300" : "";
  return (
    <div
      className="hand-slot"
      style={{ zIndex: target.zIndex }}
      onMouseEnter={() => {
        setHoveredIndex(index);
        onLeave();
      }}
      onMouseLeave={() => setHoveredIndex((current) => (current === index ? null : current))}
      onClick={() => {
        if (selectable) {
          onToggle();
        } else if (playable) {
          onPlay();
        }
      }}
    >
      <button
        type="button"
        aria-label={printed?.name ?? card.cardId}
        disabled={!playable && !selectable}
        onClick={selectable ? onToggle : onPlay}
        className="hand-hit disabled:cursor-default"
      />
      <div data-uid={card.uid} data-seat={seat} data-zone="hand" className={`hand-zoom relative rounded-md ${ring}`}>
        <motion.div
          initial={deal ? { opacity: 0, scale: 0.6, x: 0, y: 0, rotate: target.rotate } : false}
          animate={{ x: target.x, y: target.y, rotate: target.rotate, scale: target.scale, opacity: target.opacity }}
          transition={handSpring}
          style={{ originX: 0.5, originY: edge === "bottom" ? 1 : 0 }}
        >
          <CardFace name={printed?.name ?? card.cardId} imageUrl={printed?.imageUrl} dim={false} />
          {note ? (
            <span className="absolute inset-x-0 bottom-0 rounded-b-md bg-black/75 py-0.5 text-center text-[10px] uppercase tracking-wide text-zinc-200">
              {note}
            </span>
          ) : null}
          {impact ? (
            <motion.span
              className="pointer-events-none absolute inset-0 rounded-md"
              initial={{ opacity: 0.85 }}
              animate={{ opacity: 0 }}
              transition={{ duration: 0.62, ease: "easeOut" }}
            />
          ) : null}
        </motion.div>
      </div>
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
  zoomedUid,
  onZoom,
  dealing,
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
  zoomedUid: string | null;
  onZoom: (uid: string) => void;
  dealing: Set<string>;
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const character = getCard(player.characterId);
  return (
    <section className={`seat ${active ? "bg-amber-300/5" : ""}`}>
      <div className="flex shrink-0 items-baseline gap-x-3 px-0.5">
        <h2 className="text-sm font-semibold text-white">
          {player.name}
          {active ? " · your turn" : ""}
        </h2>
        <p className="text-xs text-zinc-400">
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
              zoomed={zoomedUid === card.uid}
              onZoom={() => onZoom(card.uid)}
              deal={dealing.has(card.uid)}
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
            <div className="mat-foundations">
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
                  zoomed={zoomedUid === card.uid}
                  onZoom={() => onZoom(card.uid)}
                  deal={dealing.has(card.uid)}
                  onHover={onHover}
                  onLeave={onLeave}
                />
              ))}
            </div>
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
            {player.momentum.length > 0 ? (
              <div className="mat-pile">
                <MomentumPile seat={seat} cards={player.momentum} onHover={onHover} onLeave={onLeave} />
                <span className="mat-label">Momentum</span>
              </div>
            ) : null}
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
  zoomed = false,
  onZoom,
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
  deal = false,
  onHover,
  onLeave,
}: {
  seat: SeatIndex;
  zone: string;
  card: Instance;
  zoomed?: boolean;
  onZoom?: () => void;
  deal?: boolean;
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
  const face = (
    <>
      <CardFace name={printed?.name ?? card.cardId} imageUrl={printed?.imageUrl} dim={false} />
      {note ? (
        <span className="absolute inset-x-0 bottom-0 rounded-b-md bg-black/75 py-0.5 text-center text-[10px] uppercase tracking-wide text-zinc-200">
          {note}
        </span>
      ) : null}
      {impact ? (
        <motion.span
          className="pointer-events-none absolute inset-0 rounded-md"
          initial={{ boxShadow: "0 0 0 0 rgba(251,146,60,0.85)" }}
          animate={{ boxShadow: "0 0 0 18px rgba(251,146,60,0)" }}
          transition={{ duration: 0.62, ease: "easeOut" }}
        />
      ) : null}
    </>
  );
  return (
    <div
      className={`board-card w-28${zoomed ? " is-zoomed" : ""}`}
      onMouseEnter={(event) => onHover(card.cardId, event)}
      onMouseMove={(event) => onHover(card.cardId, event)}
      onMouseLeave={onLeave}
    >
        <motion.div
          layoutId={card.uid}
          transition={layoutMove}
          data-uid={card.uid}
          data-seat={seat}
          data-zone={zone}
          className={`card-hitbox relative ${committed ? "h-16 w-[5.6rem]" : "w-16"} ${ring}`}
        >
          <motion.button
            type="button"
            aria-label={printed?.name ?? card.cardId}
            initial={deal ? { opacity: 0.2, scale: 0.45 } : false}
            animate={{ opacity: 1, scale: zoomed ? 2 : 1 }}
            transition={cardZoom}
            onClick={() => {
              onZoom?.();
              if (selectable) {
                onToggle?.();
              } else if (playable) {
                onPlay?.();
              }
            }}
            className={`block h-full w-full rounded-md ${playable || selectable ? "" : "cursor-default"}`}
          >
            <span className={committed ? "absolute left-1/2 top-1/2 block h-[155%] w-auto -translate-x-1/2 -translate-y-1/2 rotate-90" : "block"}>
              {face}
            </span>
          </motion.button>
        </motion.div>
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
  const [raised, setRaised] = useState(false);
  const ring = selected ? "ring-2 ring-amber-300" : selectable ? "ring-2 ring-amber-300/40" : "";
  const glow =
    lifeTone === "heal"
      ? ["0 0 0 0 rgba(74,222,128,0.8)", "0 0 0 16px rgba(74,222,128,0)"]
      : lifeTone === "hit"
        ? ["0 0 0 0 rgba(248,113,113,0.9)", "0 0 0 16px rgba(248,113,113,0)"]
        : "0 0 0 0 rgba(0,0,0,0)";
  return (
    <div
      data-character={seat}
      className="h-full w-auto"
      onMouseEnter={(event) => {
        setRaised(true);
        onHover(cardId, event);
      }}
      onMouseMove={(event) => onHover(cardId, event)}
      onMouseLeave={() => {
        setRaised(false);
        onLeave();
      }}
    >
      <motion.button
        type="button"
        aria-label={name}
        disabled={!selectable}
        onClick={onToggle}
        animate={{ scale: raised ? 2 : 1, boxShadow: glow }}
        transition={cardZoom}
        className={`relative block rounded-md disabled:cursor-default ${committed ? "h-20 w-28" : "w-20"} ${ring}`}
      >
        <span className={committed ? "absolute left-1/2 top-1/2 block h-[155%] w-auto -translate-x-1/2 -translate-y-1/2 rotate-90" : "block"}>
          <CardFace name={name} imageUrl={imageUrl} dim={false} />
        </span>
        <span className="absolute inset-x-0 bottom-0 z-10 rounded-b-md bg-black/75 py-0.5 text-center text-[10px] text-zinc-100">
          {health}/{maxHealth}
        </span>
      </motion.button>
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
    <div data-deck={seat} className="pile-face relative" aria-label={`${count} cards in deck`}>
      <div className="absolute inset-0 translate-x-1 translate-y-1 rounded-md bg-amber-950 ring-1 ring-amber-100/15" />
      <div className="absolute inset-0 translate-x-0.5 translate-y-0.5 rounded-md bg-amber-900 ring-1 ring-amber-100/20" />
      <div className="absolute inset-0 grid place-items-center rounded-md bg-gradient-to-br from-amber-600 to-amber-950 text-xs font-bold text-amber-50 ring-1 ring-amber-100/40">
        {count}
      </div>
    </div>
  );
}

function MomentumPile({
  seat,
  cards,
  onHover,
  onLeave,
}: {
  seat: SeatIndex;
  cards: Instance[];
  onHover: (cardId: string, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const top = cards[cards.length - 1];
  const printed = getCard(top.cardId);
  const name = printed?.name ?? top.cardId;
  return (
    <motion.div
      layoutId={top.uid}
      transition={layoutMove}
      data-uid={top.uid}
      data-seat={seat}
      data-zone="momentum"
      aria-label={`${name}, top of ${cards.length} in momentum`}
      onMouseEnter={(event) => onHover(top.cardId, event)}
      onMouseMove={(event) => onHover(top.cardId, event)}
      onMouseLeave={onLeave}
      className="pile-face board-card relative"
    >
      <CardFace name={name} imageUrl={printed?.imageUrl} dim={false} />
      <span className="absolute right-1 top-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-zinc-100">
        {cards.length}
      </span>
    </motion.div>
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
    <motion.button
      type="button"
      layoutId={top.uid}
      transition={layoutMove}
      data-uid={top.uid}
      data-seat={seat}
      data-zone="discard"
      aria-label={`${name}, top of ${cards.length} in the discard`}
      onClick={onOpen}
      onMouseEnter={(event) => onHover(top.cardId, event)}
      onMouseMove={(event) => onHover(top.cardId, event)}
      onMouseLeave={onLeave}
      className="pile-face board-card relative block"
    >
      <CardFace name={name} imageUrl={printed?.imageUrl} dim={false} />
      <span className="absolute right-1 top-1 rounded bg-black/80 px-1 text-[10px] font-semibold text-zinc-100">
        {cards.length}
      </span>
    </motion.button>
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

