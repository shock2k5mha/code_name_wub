/**
 * Hub home. Card and set counts come from the static catalog.
 * "Decks shared" is a live query against SQLite.
 */

import Link from "next/link";
import { cards, getSets } from "@/lib/cards";
import { listDecks } from "@/lib/decks";

// Uncomment to skip static caching and always read the deck count from SQLite.
// export const dynamic = "force-dynamic";

export default async function HomePage() {
  const sets = getSets();
  const decks = await listDecks();

  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">
        Universus fan play hub
      </p>
      <h1 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight text-white">
        Card list, deck builder, shareable lists.
      </h1>
      <p className="mt-4 max-w-2xl text-zinc-400">
        Browse one real set to start (Challenger: My Hero Academia Final Battle),
        check Standard-shaped legality as you go, and share a URL. Simulator
        and ranked play come after this hub is real.
      </p>
      {/* TODO: /cards and /builder are not pages yet. Wire them before treating the home CTAs as live. */}
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/cards"
          className="rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200"
        >
          Browse the library
        </Link>
        <Link
          href="/builder"
          className="rounded-md border border-white/15 px-4 py-2 text-sm text-zinc-100 hover:border-amber-300/50"
        >
          Open deck builder
        </Link>
      </div>

      <dl className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Cards revealed" value={cards.length} />
        <Stat label="Decks shared" value={decks.length} />
        <Stat label="Sets in sample" value={sets.length} />
      </dl>

      <h2 className="mt-12 text-lg font-semibold text-white">Set releases</h2>
      <ul className="mt-4 divide-y divide-white/10 rounded-xl border border-white/10">
        {sets.map((set) => (
          <li key={set.code} className="flex items-center justify-between px-4 py-3">
            <div>
              <p className="font-medium text-zinc-100">
                {set.code}: {set.name}
              </p>
              <p className="text-sm text-zinc-500">From UVS Ultra</p>
            </div>
            <p className="text-sm text-amber-200">{set.count} cards</p>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-white/10 bg-white/5 px-4 py-5">
      <dt className="text-xs uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-1 text-3xl font-semibold text-white">{value}</dd>
    </div>
  );
}
