/**
 * One shared deck. Anyone with the URL can read it. The owner also gets
 * a link back into the builder.
 */

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { getCard } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";
import { checkDeckLegality } from "@/lib/deck-legality";
import { getDeck } from "@/lib/decks";
import { typeAccent, typeLabel } from "@/lib/format";
import type { Card, CardCount, CardType } from "@/lib/types";

const TYPE_ORDER: CardType[] = [
  "attack",
  "foundation",
  "asset",
  "backup",
  "action",
  "arena",
  "token",
];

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
  const [deck, user] = await Promise.all([getDeck(id), getCurrentUser()]);
  if (!deck) {
    notFound();
  }

  if (!deck.isPublic && user?.id !== deck.userId) {
    notFound();
  }

  const character = deck.characterId ? getCard(deck.characterId) : undefined;
  const owned = user?.id === deck.userId;
  const checks = checkDeckLegality(deck);

  return (
    <div>
      <Link href="/decks" className="text-sm text-zinc-400 hover:text-white">
        All decks
      </Link>
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-wrap items-end gap-4">
          {character ? (
            <div className="w-28 shrink-0">
              <CardArt card={character} />
            </div>
          ) : (
            <div className="flex h-40 w-28 items-center justify-center rounded-md border border-dashed border-amber-300/40 px-2 text-center text-xs text-zinc-500">
              No character
            </div>
          )}
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">
              {deck.primarySymbol || "No symbol"}
            </p>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
              {deck.name}
            </h1>
            <p className="mt-2 text-zinc-400">
              {character?.name ?? "No starting character"} · {copies(deck.main)} main ·{" "}
              {copies(deck.side)} side
            </p>
          </div>
        </div>
        {owned ? (
          <Link
            href={`/builder?id=${deck.id}`}
            className="rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200"
          >
            Edit deck
          </Link>
        ) : null}
      </div>

      <ul className="mt-6 flex flex-wrap gap-2">
        {checks.map((check) => (
          <li
            key={check.id}
            className={`rounded-full border px-3 py-1 text-xs ${
              check.ok
                ? "border-emerald-400/30 text-emerald-200"
                : "border-rose-400/40 text-rose-200"
            }`}
            title={check.detail}
          >
            {check.ok ? "✓" : "✗"} {check.label}
            <span className="text-zinc-400"> · {check.detail}</span>
          </li>
        ))}
      </ul>

      <DeckZone title="Main deck" list={deck.main} />
      <DeckZone title="Sideboard" list={deck.side} />
    </div>
  );
}

function DeckZone({ title, list }: { title: string; list: CardCount[] }) {
  const groups = TYPE_ORDER.map((type) => ({
    type,
    cards: list
      .map((entry) => ({ entry, card: getCard(entry.id) }))
      .filter((row): row is { entry: CardCount; card: Card } => row.card?.type === type)
      .sort((a, b) => a.card.name.localeCompare(b.card.name, "en", { numeric: true })),
  })).filter((group) => group.cards.length > 0);

  const unknown = list.filter((entry) => !getCard(entry.id));

  return (
    <section className="mt-8">
      <h2 className="text-lg font-semibold text-white">
        {title}
        <span className="ml-2 text-sm font-normal text-zinc-500">{copies(list)}</span>
      </h2>
      {groups.length === 0 && unknown.length === 0 ? (
        <p className="mt-3 text-sm text-zinc-500">Empty.</p>
      ) : (
        groups.map((group) => (
          <div key={group.type} className="mt-5">
            <h3 className={`text-xs uppercase tracking-wide ${typeAccent(group.type)}`}>
              {`${typeLabel(group.type)}s`}
            </h3>
            <ul className="mt-3 flex flex-wrap gap-3">
              {group.cards.map(({ entry, card }) => (
                <li key={entry.id} className="w-28">
                  <div className="relative">
                    <CardArt card={card} />
                    <span className="absolute right-1 top-1 rounded-full bg-black/80 px-2 py-0.5 text-xs text-amber-200">
                      ×{entry.count}
                    </span>
                  </div>
                  <p className="mt-1 truncate text-xs text-zinc-300">{card.name}</p>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
      {unknown.length > 0 ? (
        <ul className="mt-3 text-sm text-zinc-500">
          {unknown.map((entry) => (
            <li key={entry.id}>
              {entry.id} ×{entry.count}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}

function CardArt({ card }: { card: Card }) {
  return (
    // Preview is hosted by UVS Ultra.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={card.imageUrl}
      alt={card.name}
      className="aspect-[5/7] w-full rounded-md bg-black/40 object-contain"
    />
  );
}
