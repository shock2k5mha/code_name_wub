/**
 * Signed-in account. Profile and match stats are placeholders.
 * The deck row is the lists saved with this user's id.
 */

import { Suspense } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { DeckStrip, type DeckSlide } from "@/components/DeckStrip";
import { getCard } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";
import { listDecksForUser } from "@/lib/decks";
import { initials } from "@/lib/format";
import type { CardCount } from "@/lib/types";

function copies(list: CardCount[]): number {
  return list.reduce((sum, entry) => sum + entry.count, 0);
}

export default function AccountPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading account…</p>}>
      <AccountBody />
    </Suspense>
  );
}

async function AccountBody() {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const decks = await listDecksForUser(user.id);
  const slides: DeckSlide[] = decks.flatMap((deck) => {
    const character = getCard(deck.characterId);
    if (!character?.imageUrl) {
      return [];
    }
    return [
      {
        id: deck.id,
        name: deck.name,
        characterName: character.name,
        imageUrl: character.imageUrl,
        primarySymbol: deck.primarySymbol,
        mainCount: copies(deck.main),
      },
    ];
  });
  const joined = user.createdAt.toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });

  return (
    <div>
      <div className="flex items-center gap-5">
        <div
          aria-hidden
          className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-2 border-amber-300 bg-zinc-900 text-2xl font-semibold text-amber-100"
        >
          {initials(user.name)}
        </div>
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Account</p>
          <h1 className="mt-1 text-3xl font-semibold tracking-tight text-white">{user.name}</h1>
          <p className="mt-1 text-sm text-zinc-400">{user.email}</p>
          <p className="mt-1 text-sm text-zinc-500">Member since {joined}</p>
          <p className="mt-1 text-sm text-amber-200">Trade reputation {user.reputation}</p>
        </div>
      </div>

      <section className="mt-10">
        {slides.length === 0 ? (
          <div>
            <h2 className="text-lg font-semibold text-white">Your decks</h2>
            <p className="mt-3 rounded-xl border border-dashed border-white/15 px-4 py-8 text-zinc-400">
              No decks yet. Saved lists will show up here.
            </p>
          </div>
        ) : (
          <DeckStrip decks={slides} />
        )}
      </section>

      <section className="mt-10">
        <div className="flex items-baseline gap-3">
          <h2 className="text-lg font-semibold text-white">Online matches</h2>
          <p className="text-xs uppercase tracking-wide text-zinc-500">Placeholder</p>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label="Wins" value="—" />
          <Stat label="Losses" value="—" />
          <Stat label="Win rate" value="—" />
          <Stat label="Rating" value="—" />
        </dl>
      </section>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-5">
      <dt className="text-xs uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold text-white">{value}</dd>
    </div>
  );
}
