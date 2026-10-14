/**
 * Public sell and buy feed, plus the signed-in player's collection.
 * Search matches the card name on open posts.
 */

import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { filterCards } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";
import { addOwned } from "@/lib/trading-actions";
import { listOpenPosts, listOwned, type TradeIntent } from "@/lib/trading";

export default function TradingPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; intent?: string; tab?: string; find?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading trades…</p>}>
      <TradingBoard searchParams={searchParams} />
    </Suspense>
  );
}

function intentOf(value: string | undefined): TradeIntent | "all" {
  if (value === "sell" || value === "buy") {
    return value;
  }
  return "all";
}

async function TradingBoard({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; intent?: string; tab?: string; find?: string }>;
}) {
  await connection();
  const params = await searchParams;
  const user = await getCurrentUser();
  const query = params.q?.trim() ?? "";
  const intent = intentOf(params.intent);
  const collection = params.tab === "collection";
  const [posts, owned] = await Promise.all([
    listOpenPosts(query, intent),
    user ? listOwned(user.id) : Promise.resolve([]),
  ]);
  const found = collection && params.find ? filterCards({ q: params.find }).slice(0, 8) : [];

  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Trading</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">Cards for sale and cards wanted</h1>
      <p className="mt-3 max-w-2xl text-sm text-zinc-400">
        Add the copies you own, then post a sale or a buy request. A finished purchase or trade gives both players +1 reputation.
        {user ? ` Your reputation is ${user.reputation}.` : ""}
      </p>

      <div className="mt-6 flex flex-wrap gap-2">
        <Tab href="/trading" active={!collection}>
          Feed
        </Tab>
        <Tab href="/trading?tab=collection" active={collection}>
          Collection
        </Tab>
        {user ? (
          <Link href="/trading/new" className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950">
            New post
          </Link>
        ) : (
          <Link href="/login" className="rounded-md border border-white/15 px-3 py-1.5 text-sm text-zinc-100">
            Sign in to post
          </Link>
        )}
      </div>

      {collection ? (
        <section className="mt-8">
          {user ? (
            <>
              <form className="flex flex-wrap gap-2" action="/trading" method="get">
                <input type="hidden" name="tab" value="collection" />
                <input
                  name="find"
                  defaultValue={params.find ?? ""}
                  placeholder="Card name to add"
                  className="w-full max-w-sm rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-sm text-white"
                />
                <button type="submit" className="rounded-md border border-white/15 px-3 py-2 text-sm">
                  Find
                </button>
              </form>
              {found.length > 0 ? (
                <ul className="mt-4 grid gap-3 sm:grid-cols-2">
                  {found.map((card) => (
                    <li key={card.id} className="flex items-center gap-3 rounded-xl border border-white/10 p-3">
                      <CardThumb name={card.name} imageUrl={card.imageUrl} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm text-white">{card.name}</p>
                        <p className="text-xs uppercase text-zinc-500">{card.set}</p>
                      </div>
                      <form action={addOwned}>
                        <input type="hidden" name="cardId" value={card.id} />
                        <button type="submit" className="rounded-md bg-amber-300 px-2 py-1 text-xs font-semibold text-zinc-950">
                          Add
                        </button>
                      </form>
                    </li>
                  ))}
                </ul>
              ) : null}
              <h2 className="mt-8 text-lg font-semibold text-white">Cards you own</h2>
              {owned.length === 0 ? (
                <p className="mt-3 text-sm text-zinc-400">Nothing in your collection yet.</p>
              ) : (
                <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {owned.map((card) => (
                    <li key={card.cardId} className="rounded-xl border border-white/10 p-3">
                      <CardThumb name={card.cardName} imageUrl={card.imageUrl} />
                      <p className="mt-2 text-sm text-white">
                        {card.cardName} <span className="text-zinc-400">×{card.quantity}</span>
                      </p>
                      <Link
                        href={`/trading/new?card=${card.cardId}&intent=sell`}
                        className="mt-2 inline-block text-sm text-amber-200 hover:text-white"
                      >
                        Sell a copy
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </>
          ) : (
            <p className="mt-4 text-sm text-zinc-400">
              <Link href="/login" className="text-amber-200 hover:text-white">
                Sign in
              </Link>{" "}
              to record the cards you own.
            </p>
          )}
        </section>
      ) : (
        <section className="mt-8">
          <form className="flex flex-wrap gap-2" action="/trading" method="get">
            <input
              name="q"
              defaultValue={query}
              placeholder="Search posted cards"
              className="w-full max-w-sm rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-sm text-white"
            />
            {intent !== "all" ? <input type="hidden" name="intent" value={intent} /> : null}
            <button type="submit" className="rounded-md border border-white/15 px-3 py-2 text-sm">
              Search
            </button>
          </form>
          <div className="mt-4 flex gap-2 text-sm">
            <Filter href={feedHref(query, "all")} active={intent === "all"}>
              All
            </Filter>
            <Filter href={feedHref(query, "sell")} active={intent === "sell"}>
              Selling
            </Filter>
            <Filter href={feedHref(query, "buy")} active={intent === "buy"}>
              Buying
            </Filter>
          </div>
          {posts.length === 0 ? (
            <p className="mt-8 rounded-xl border border-dashed border-white/15 px-4 py-8 text-zinc-400">
              No open posts match that search.
            </p>
          ) : (
            <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {posts.map((post) => (
                <li key={post.id}>
                  <Link href={`/trading/${post.id}`} className="block rounded-xl border border-white/10 p-3 hover:border-amber-300/40">
                    <CardThumb name={post.cardName} imageUrl={post.imageUrl} />
                    <p className="mt-2 text-sm font-semibold text-white">{post.cardName}</p>
                    <p className="text-xs uppercase tracking-wide text-amber-200">
                      {post.intent === "sell" ? "Selling" : "Buying"} ×{post.quantity}
                      {post.hasProof ? " · photo" : ""}
                    </p>
                    {post.priceNote ? <p className="mt-1 text-sm text-zinc-300">{post.priceNote}</p> : null}
                    <p className="mt-2 text-xs text-zinc-500">
                      {post.sellerName} · {post.sellerReputation} rep
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

function feedHref(query: string, intent: TradeIntent | "all"): string {
  const params = new URLSearchParams();
  if (query) {
    params.set("q", query);
  }
  if (intent !== "all") {
    params.set("intent", intent);
  }
  const search = params.toString();
  return search ? `/trading?${search}` : "/trading";
}

function Tab({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link
      href={href}
      className={`rounded-md px-3 py-1.5 text-sm ${active ? "bg-white/10 text-white" : "text-zinc-400 hover:text-white"}`}
    >
      {children}
    </Link>
  );
}

function Filter({ href, active, children }: { href: string; active: boolean; children: string }) {
  return (
    <Link href={href} className={active ? "text-amber-200" : "text-zinc-400 hover:text-white"}>
      {children}
    </Link>
  );
}

function CardThumb({ name, imageUrl }: { name: string; imageUrl?: string }) {
  if (!imageUrl) {
    return <div className="flex aspect-[5/7] w-24 items-center justify-center rounded-md bg-zinc-800 text-xs text-zinc-400">{name}</div>;
  }
  return (
    // Catalog art is hosted by UVS Ultra.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={imageUrl} alt={name} className="aspect-[5/7] w-24 rounded-md bg-black/40 object-contain" />
  );
}
