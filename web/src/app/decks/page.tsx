/**
 * Deck lists. Decks is every public deck. My decks is the signed-in
 * user's own lists, public and private, and the tab is omitted when
 * nobody is signed in.
 */

import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { getCard } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";
import { listDecks, listDecksForUser, type ListedDeck } from "@/lib/decks";

export default function DecksPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading decks…</p>}>
      <DeckBoard searchParams={searchParams} />
    </Suspense>
  );
}

async function DeckBoard({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>;
}) {
  await connection();
  const [{ tab }, user] = await Promise.all([searchParams, getCurrentUser()]);
  const mine = tab === "mine" && Boolean(user);
  const decks = mine && user ? await listDecksForUser(user.id) : await listDecks();

  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Decks</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
        {mine ? "My decks" : "Public decks"}
      </h1>
      <div className="mt-6 flex gap-2">
        <Tab href="/decks" active={!mine}>
          Decks
        </Tab>
        {user ? (
          <Tab href="/decks?tab=mine" active={mine}>
            My decks
          </Tab>
        ) : null}
      </div>

      {decks.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-white/15 px-4 py-8 text-zinc-400">
          {mine
            ? "You have not saved a deck yet."
            : "No public decks yet."}
        </p>
      ) : (
        <ul className="mt-8 grid gap-4 lg:grid-cols-2">
          {decks.map((deck) => (
            <li key={deck.id}>
              <DeckCard deck={deck} showVisibility={mine} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Tab({
  href,
  active,
  children,
}: {
  href: string;
  active: boolean;
  children: string;
}) {
  return (
    <Link
      href={href}
      className={`rounded-md px-4 py-2 text-sm ${
        active
          ? "bg-amber-300 font-semibold text-zinc-950"
          : "border border-white/15 text-zinc-200 hover:border-amber-300/50"
      }`}
      aria-current={active ? "page" : undefined}
    >
      {children}
    </Link>
  );
}

function DeckCard({ deck, showVisibility }: { deck: ListedDeck; showVisibility: boolean }) {
  const character = deck.characterId ? getCard(deck.characterId) : undefined;

  return (
    <Link
      href={`/decks/${deck.id}`}
      className="flex overflow-hidden rounded-xl border border-white/10 bg-white/5 hover:border-amber-300/40"
    >
      {character ? (
        // Preview is hosted by UVS Ultra.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={character.imageUrl}
          alt={character.name}
          className="h-36 w-24 shrink-0 bg-black/40 object-contain"
        />
      ) : (
        <div className="flex h-36 w-24 shrink-0 items-center justify-center bg-black/40 px-2 text-center text-xs text-zinc-500">
          No character
        </div>
      )}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-1 px-4 py-3">
        <p className="truncate text-lg font-semibold text-white">{deck.name}</p>
        <p className="text-sm text-zinc-400">
          Ranked win rate <span className="text-zinc-100">—</span>
        </p>
        <p className="truncate text-sm text-zinc-400">{deck.creatorName}</p>
        {showVisibility ? (
          <p className="text-xs uppercase tracking-wide text-zinc-500">
            {deck.isPublic ? "Public" : "Private"}
          </p>
        ) : null}
      </div>
    </Link>
  );
}
