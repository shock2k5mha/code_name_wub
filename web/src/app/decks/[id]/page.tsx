/**
 * One shared deck. getDeck() parses the JSON columns into main and side.
 *
 * TODO:
 * - Render each entry with CardTile (name, image, count) instead of a text row.
 * - Show checkDeckLegality(deck) the same way the builder's checklist does.
 * - Mount DeckBuilder with initial={deck} so this URL is editable, or link
 *   to /builder once that page exists. Save already redirects here.
 */

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCard } from "@/lib/cards";
import { getDeck } from "@/lib/decks";
import type { CardCount } from "@/lib/types";

function copies(list: CardCount[]): number {
  return list.reduce((sum, entry) => sum + entry.count, 0);
}

export default function DeckPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading deck…</p>}>
      <DeckBody params={params} />
    </Suspense>
  );
}

async function DeckBody({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const deck = await getDeck(id);
  if (!deck) {
    notFound();
  }

  const character = getCard(deck.characterId);

  return (
    <div>
      <Link href="/decks" className="text-sm text-zinc-400 hover:text-white">
        All decks
      </Link>
      <p className="mt-4 text-sm uppercase tracking-[0.2em] text-amber-300/80">
        {deck.primarySymbol}
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
        {deck.name}
      </h1>
      <p className="mt-2 text-zinc-400">
        {character?.name ?? "Unknown character"} · {copies(deck.main)} main ·{" "}
        {copies(deck.side)} side
      </p>
      <p className="mt-3 max-w-2xl text-sm text-zinc-500">
        Skeleton. The lists below are the saved ids. Fill in the TODOs at the
        top of this file to turn them into cards and a legality check.
      </p>

      <DeckZone title="Main deck" list={deck.main} />
      <DeckZone title="Sideboard" list={deck.side} />
    </div>
  );
}

function DeckZone({ title, list }: { title: string; list: CardCount[] }) {
  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-white">{title}</h2>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">Empty.</p>
      ) : (
        <ul className="mt-3 divide-y divide-white/10 rounded-xl border border-white/10">
          {list.map((entry) => {
            const card = getCard(entry.id);
            return (
              <li
                key={entry.id}
                className="flex items-center justify-between px-4 py-2 text-sm"
              >
                <span className="text-zinc-100">{card?.name ?? entry.id}</span>
                <span className="text-amber-200">×{entry.count}</span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
