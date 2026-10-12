/**
 * Filter form for the card library. Submitting reloads the page with
 * ?q=&type=&set=&symbol= so the server can filter the catalog.
 * TODO: No page reads those params. app/cards/page.tsx should pass them
 * into filterCards() from lib/cards.ts and render this form plus CardGrid.
 */

import { CARD_TYPES, SYMBOLS } from "@/lib/types";

export function LibraryFilters({
  sets,
  q,
  type,
  set,
  symbol,
}: {
  sets: { code: string; name: string }[];
  q: string;
  type: string;
  set: string;
  symbol: string;
}) {
  return (
    <form className="mb-8 grid gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:grid-cols-2 lg:grid-cols-4">
      <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
        Search
        <input
          name="q"
          defaultValue={q}
          placeholder="Name or effect"
          className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white outline-none focus:border-amber-300"
        />
      </label>
      <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
        Type
        <select
          name="type"
          defaultValue={type}
          className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
        >
          <option value="all">All types</option>
          {CARD_TYPES.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
        Set
        <select
          name="set"
          defaultValue={set}
          className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
        >
          <option value="all">All sets</option>
          {sets.map((entry) => (
            <option key={entry.code} value={entry.code}>
              {entry.code} {entry.name}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
        Symbol
        <select
          name="symbol"
          defaultValue={symbol}
          className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm text-white"
        >
          <option value="all">All symbols</option>
          {SYMBOLS.map((value) => (
            <option key={value} value={value}>
              {value}
            </option>
          ))}
        </select>
      </label>
      <button
        type="submit"
        className="sm:col-span-2 lg:col-span-4 rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 hover:bg-amber-200"
      >
        Filter
      </button>
    </form>
  );
}
