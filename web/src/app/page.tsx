/**
 * Hub home. Card and set counts come from the static catalog.
 * News and tournament panes rotate items from UVS Games and @UniVersusCCG.
 */

import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { RevolvingPane } from "@/components/RevolvingPane";
import { cards, getSets } from "@/lib/cards";
import { listDecks } from "@/lib/decks";
import { loadFeeds } from "@/lib/feeds";

export default function HomePage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading the hub…</p>}>
      <Home />
    </Suspense>
  );
}

async function Home() {
  await connection();
  const [sets, decks, feeds] = await Promise.all([
    Promise.resolve(getSets()),
    listDecks(),
    loadFeeds(),
  ]);

  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">
        Universus fan play hub
      </p>
      <h1 className="mt-2 max-w-2xl text-4xl font-semibold tracking-tight text-white">
        Card list, deck builder, shareable lists.
      </h1>
      <p className="mt-4 max-w-2xl text-zinc-400">
        The catalog runs from the 2021 My Hero Academia set through the newest
        UVS Ultra releases. A barebones play table is up for testing the rules.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link
          href="/cards"
          className="rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200"
        >
          Browse the library
        </Link>
        <Link
          href="/play"
          className="rounded-md border border-white/15 px-4 py-2 text-sm text-zinc-100 hover:border-amber-300/50"
        >
          Open the play table
        </Link>
      </div>

      <div className="mt-8 grid gap-4 lg:grid-cols-2">
        <RevolvingPane
          kicker="News"
          title="Releases and updates"
          items={feeds.news}
        />
        <RevolvingPane
          kicker="Tournaments"
          title="Results from @UniVersusCCG"
          items={feeds.tournaments}
        />
      </div>

      <dl className="mt-12 grid grid-cols-2 gap-4 sm:grid-cols-3">
        <Stat label="Cards revealed" value={cards.length} />
        <Stat label="Decks shared" value={decks.length} />
        <Stat label="Sets in sample" value={sets.length} />
      </dl>

      <h2 className="mt-12 text-lg font-semibold text-white">Set releases</h2>
      <ul className="mt-4 max-h-96 divide-y divide-white/10 overflow-y-auto rounded-xl border border-white/10">
        {sets.map((set) => (
          <li key={set.code} className="flex items-center justify-between gap-4 px-4 py-3">
            <div>
              <p className="font-medium text-zinc-100">{set.name}</p>
              <p className="text-sm text-zinc-500">{set.code}</p>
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
