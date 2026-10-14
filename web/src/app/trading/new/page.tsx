/**
 * Pick a catalog card, then post a sale or a buy request.
 * Sales ask for a camera photo before the post is saved.
 */

import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { redirect } from "next/navigation";
import { TradePostForm } from "@/components/CardCamera";
import { filterCards, getCard } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";

export default function NewTradePage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; card?: string; intent?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading the post form…</p>}>
      <NewTrade searchParams={searchParams} />
    </Suspense>
  );
}

async function NewTrade({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; card?: string; intent?: string }>;
}) {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const params = await searchParams;
  const query = params.q?.trim() ?? "";
  const intent = params.intent === "buy" ? "buy" : "sell";
  const selected = params.card ? getCard(params.card) : undefined;
  const matches = query ? filterCards({ q: query }).slice(0, 8) : [];

  return (
    <div>
      <Link href="/trading" className="text-sm text-zinc-400 hover:text-white">
        Back to trading
      </Link>
      <h1 className="mt-3 text-3xl font-semibold text-white">New post</h1>
      <form className="mt-6 flex flex-wrap gap-2" action="/trading/new" method="get">
        <input type="hidden" name="intent" value={intent} />
        {selected ? <input type="hidden" name="card" value={selected.id} /> : null}
        <input
          name="q"
          defaultValue={query}
          placeholder="Search the catalog"
          className="w-full max-w-sm rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-sm text-white"
        />
        <button type="submit" className="rounded-md border border-white/15 px-3 py-2 text-sm">
          Search
        </button>
      </form>
      <div className="mt-4 flex gap-3 text-sm">
        <Link
          href={`/trading/new?intent=sell${query ? `&q=${encodeURIComponent(query)}` : ""}${selected ? `&card=${selected.id}` : ""}`}
          className={intent === "sell" ? "text-amber-200" : "text-zinc-400 hover:text-white"}
        >
          Selling
        </Link>
        <Link
          href={`/trading/new?intent=buy${query ? `&q=${encodeURIComponent(query)}` : ""}${selected ? `&card=${selected.id}` : ""}`}
          className={intent === "buy" ? "text-amber-200" : "text-zinc-400 hover:text-white"}
        >
          Buying
        </Link>
      </div>
      {matches.length > 0 ? (
        <ul className="mt-4 grid gap-2 sm:grid-cols-2">
          {matches.map((card) => (
            <li key={card.id}>
              <Link
                href={`/trading/new?intent=${intent}&card=${card.id}&q=${encodeURIComponent(query)}`}
                className={`block rounded-lg border px-3 py-2 text-sm ${selected?.id === card.id ? "border-amber-300 text-white" : "border-white/10 text-zinc-300 hover:text-white"}`}
              >
                {card.name}
              </Link>
            </li>
          ))}
        </ul>
      ) : null}
      {selected ? <TradePostForm cardId={selected.id} cardName={selected.name} intent={intent} /> : (
        <p className="mt-6 text-sm text-zinc-400">Search for a card, then choose it.</p>
      )}
    </div>
  );
}
