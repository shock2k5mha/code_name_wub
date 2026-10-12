/**
 * Shared deck list. Rows come from SQLite through listDecks(), not from
 * GET /api/decks (that route is for the builder's save call).
 *
 * TODO: Show the character image, a legality badge from checkDeckLegality,
 * and a working "New deck" link once app/builder/page.tsx exists.
 */

import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getCard } from "@/lib/cards";
import { listDecks } from "@/lib/decks";
import type { CardCount } from "@/lib/types";

function copies(list: CardCount[]): number {
  return list.reduce((sum, entry) => sum + entry.count, 0);
}

export default function DecksPage() {
  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">
        Shared decks
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
        Lists people have saved
      </h1>
      <p className="mt-3 max-w-2xl text-sm text-zinc-400">
        Skeleton. Each row is a saved deck. Open one to see the lists, then
        fill in the TODOs in this file.
      </p>
      <Suspense fallback={<p className="mt-8 text-sm text-zinc-500">Loading decks…</p>}>
        <DeckList />
      </Suspense>
    </div>
  );
}

async function DeckList() {
  // SQLite is per request. connection() keeps that read out of the prerender.
  await connection();
  const decks = await listDecks();

  if (decks.length === 0) {
    return (
      <p className="mt-8 rounded-xl border border-dashed border-white/15 px-4 py-8 text-zinc-400">
        No decks yet. Saving from the deck builder will land them here.
      </p>
    );
  }

  return (
    <ul className="mt-8 divide-y divide-white/10 rounded-xl border border-white/10">
      {decks.map((deck) => {
        const character = getCard(deck.characterId);
        return (
          <li key={deck.id}>
            <Link
              href={`/decks/${deck.id}`}
              className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-white/5"
            >
              <div>
                <p className="font-medium text-zinc-100">{deck.name}</p>
                <p className="text-sm text-zinc-500">
                  {character?.name ?? "Unknown character"} · {deck.primarySymbol}
                </p>
              </div>
              <p className="text-sm text-amber-200">
                {copies(deck.main)} main
                {deck.side.length > 0 ? ` · ${copies(deck.side)} side` : ""}
              </p>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
