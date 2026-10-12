"use client";

/**
 * Deck builder. The parent page loads the catalog on the server and passes
 * it in as `cards`. Edits stay in React state until "Save & share" POSTs
 * to /api/decks.
 *
 * TODO: Mount this from app/builder/page.tsx (new deck) and from
 * app/decks/[id]/page.tsx (pass the saved deck as `initial`). Save already
 * navigates to /decks/[id], which is only a read-only skeleton.
 *
 * `zone` chooses whether Add writes to the main deck or the sideboard.
 * The 4-copy cap counts both lists together.
 */

import Link from "next/link";
import { useMemo, useState } from "react";
import { CardTile } from "@/components/CardTile";
import { checkDeckLegality, MAX_COPIES } from "@/lib/deck-legality";
import type { Card, CardCount, DeckPayload, SymbolName } from "@/lib/types";

type Zone = "main" | "side";

/** Add or remove copies. Drops the row when the count hits 0. */
function upsert(list: CardCount[], id: string, delta: number): CardCount[] {
  const next = list.map((entry) => ({ ...entry }));
  const found = next.find((entry) => entry.id === id);
  if (!found) {
    if (delta <= 0) {
      return next;
    }
    next.push({ id, count: delta });
    return next;
  }
  found.count += delta;
  return next.filter((entry) => entry.count > 0);
}

function countIn(list: CardCount[], id: string): number {
  return list.find((entry) => entry.id === id)?.count ?? 0;
}

export function DeckBuilder({
  cards,
  initial,
}: {
  cards: Card[];
  initial?: DeckPayload;
}) {
  const characters = cards.filter((card) => card.type === "character");
  const [name, setName] = useState(initial?.name ?? "Untitled deck");
  const [characterId, setCharacterId] = useState(initial?.characterId ?? "");
  const [primarySymbol, setPrimarySymbol] = useState<SymbolName | "">(
    initial?.primarySymbol ?? "",
  );
  const [main, setMain] = useState<CardCount[]>(initial?.main ?? []);
  const [side, setSide] = useState<CardCount[]>(initial?.side ?? []);
  const [zone, setZone] = useState<Zone>("main");
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const character = cards.find((card) => card.id === characterId);
  const payload: DeckPayload = {
    name,
    characterId,
    primarySymbol: (primarySymbol || "All") as SymbolName,
    main,
    side,
  };
  const checks = checkDeckLegality({
    ...payload,
    primarySymbol: primarySymbol || ("All" as SymbolName),
  });

  const pool = useMemo(() => {
    return cards.filter((card) => {
      if (card.type === "character") {
        return false;
      }
      if (primarySymbol && !card.symbols.includes(primarySymbol)) {
        return false;
      }
      if (query && !card.name.toLowerCase().includes(query.toLowerCase())) {
        return false;
      }
      return true;
    });
  }, [cards, primarySymbol, query]);

  function addCard(id: string, amount = 1) {
    const current = countIn(main, id) + countIn(side, id);
    const room = MAX_COPIES - current;
    const delta = Math.min(amount, room);
    if (delta <= 0) {
      return;
    }
    if (zone === "main") {
      setMain((list) => upsert(list, id, delta));
    } else {
      setSide((list) => upsert(list, id, delta));
    }
  }

  function removeFrom(target: Zone, id: string) {
    if (target === "main") {
      setMain((list) => upsert(list, id, -1));
    } else {
      setSide((list) => upsert(list, id, -1));
    }
  }

  async function save() {
    setError("");
    if (!characterId || !primarySymbol) {
      setError("Pick a character and primary symbol first.");
      return;
    }
    setSaving(true);
    try {
      const response = await fetch("/api/decks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          characterId,
          primarySymbol,
          main,
          side,
        }),
      });
      if (!response.ok) {
        const body = (await response.json()) as { error?: string };
        throw new Error(body.error ?? "Could not save deck");
      }
      const created = (await response.json()) as { id: string };
      window.location.href = `/decks/${created.id}`;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save deck");
      setSaving(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div>
        <div className="mb-6 grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
            Deck name
            <input
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
            />
          </label>
          <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
            Starting character
            <select
              value={characterId}
              onChange={(event) => {
                const next = characters.find((card) => card.id === event.target.value);
                setCharacterId(event.target.value);
                if (next && !next.symbols.includes(primarySymbol as SymbolName)) {
                  setPrimarySymbol(next.symbols[0]);
                }
              }}
              className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
            >
              <option value="">Choose character</option>
              {characters.map((card) => (
                <option key={card.id} value={card.id}>
                  {card.name}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
            Primary symbol
            <select
              value={primarySymbol}
              onChange={(event) => setPrimarySymbol(event.target.value as SymbolName)}
              disabled={!character}
              className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white disabled:opacity-40"
            >
              <option value="">Choose symbol</option>
              {character?.symbols.map((symbol) => (
                <option key={symbol} value={symbol}>
                  {symbol}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
            Adding to
            <select
              value={zone}
              onChange={(event) => setZone(event.target.value as Zone)}
              className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
            >
              <option value="main">Main deck</option>
              <option value="side">Sideboard</option>
            </select>
          </label>
        </div>

        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter pool"
          className="mb-4 w-full rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
        />

        {!primarySymbol ? (
          <p className="rounded-lg border border-amber-300/30 bg-amber-300/10 px-4 py-6 text-amber-100">
            Pick your colors first. Choose a character and a primary symbol and the
            pool becomes addable.
          </p>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {pool.map((card) => {
              const used = countIn(main, card.id) + countIn(side, card.id);
              return (
                <li key={card.id} className="relative">
                  <CardTile card={card} />
                  <div className="mt-2 flex gap-2">
                    <button
                      type="button"
                      onClick={() => addCard(card.id, 1)}
                      disabled={used >= MAX_COPIES}
                      className="flex-1 rounded-md bg-amber-300 px-2 py-1 text-xs font-semibold text-zinc-950 disabled:opacity-40"
                    >
                      Add {used}/{MAX_COPIES}
                    </button>
                    <button
                      type="button"
                      onClick={() => addCard(card.id, MAX_COPIES)}
                      disabled={used >= MAX_COPIES}
                      className="rounded-md border border-white/15 px-2 py-1 text-xs text-zinc-200"
                    >
                      +4
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <aside className="h-fit rounded-xl border border-white/10 bg-white/5 p-4 lg:sticky lg:top-6">
        <h2 className="font-semibold text-white">Legality</h2>
        <ul className="mt-3 space-y-2 text-sm">
          {checks.map((check) => (
            <li key={check.id} className="flex gap-2">
              <span className={check.ok ? "text-emerald-400" : "text-rose-400"}>
                {check.ok ? "OK" : "!"}
              </span>
              <span>
                <span className="text-zinc-200">{check.label}</span>
                <span className="block text-xs text-zinc-400">{check.detail}</span>
              </span>
            </li>
          ))}
        </ul>

        <h3 className="mt-6 text-sm font-semibold text-zinc-200">
          Main {main.reduce((sum, entry) => sum + entry.count, 0)}
        </h3>
        <DeckLines
          cards={cards}
          list={main}
          onRemove={(id) => removeFrom("main", id)}
        />
        <h3 className="mt-4 text-sm font-semibold text-zinc-200">
          Side {side.reduce((sum, entry) => sum + entry.count, 0)}
        </h3>
        <DeckLines
          cards={cards}
          list={side}
          onRemove={(id) => removeFrom("side", id)}
        />

        {error ? <p className="mt-4 text-sm text-rose-400">{error}</p> : null}
        <button
          type="button"
          onClick={save}
          disabled={saving}
          className="mt-4 w-full rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200 disabled:opacity-50"
        >
          {saving ? "Saving…" : "Save & share"}
        </button>
        <p className="mt-3 text-xs text-zinc-500">
          Guests can share a URL. No account required.
        </p>
      </aside>
    </div>
  );
}

function DeckLines({
  cards,
  list,
  onRemove,
}: {
  cards: Card[];
  list: CardCount[];
  onRemove: (id: string) => void;
}) {
  if (list.length === 0) {
    return <p className="text-xs text-zinc-500">Empty</p>;
  }
  return (
    <ul className="mt-1 space-y-1 text-sm">
      {list.map((entry) => {
        const card = cards.find((item) => item.id === entry.id);
        return (
          <li key={entry.id} className="flex items-center justify-between gap-2">
            <Link href={`/cards/${entry.id}`} className="truncate text-zinc-300 hover:text-white">
              {entry.count}× {card?.name ?? entry.id}
            </Link>
            <button
              type="button"
              onClick={() => onRemove(entry.id)}
              className="text-xs text-zinc-500 hover:text-rose-300"
            >
              −
            </button>
          </li>
        );
      })}
    </ul>
  );
}
