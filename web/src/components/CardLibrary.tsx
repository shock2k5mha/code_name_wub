"use client";

/**
 * Card library. Filters the static catalog in the browser: the name box
 * narrows the list on each keystroke, and each dropdown is one printed stat.
 * Images come from card.imageUrl. Only a page of them is mounted at a time;
 * scrolling to the end mounts the next page.
 */

import { useEffect, useMemo, useRef, useState } from "react";
import { cards, catalogKeywords, filterCards, getSets, type CardFilters } from "@/lib/cards";
import { keywordRule } from "@/lib/game/keyword-rules";
import type { PrintedKeyword } from "@/lib/types";
import { typeAccent, typeLabel } from "@/lib/format";
import type { Card } from "@/lib/types";

const PAGE_SIZE = 12;

type SortMode = "set" | "name";
type KeywordMatch = "all" | "any";

const SET_ORDER = new Map<string, number>();
for (const card of cards) {
  if (!SET_ORDER.has(card.set)) {
    SET_ORDER.set(card.set, SET_ORDER.size);
  }
}

function compareCards(left: Card, right: Card, sort: SortMode): number {
  if (sort === "name") {
    return left.name.localeCompare(right.name, "en", { numeric: true });
  }
  const setDelta = (SET_ORDER.get(left.set) ?? 0) - (SET_ORDER.get(right.set) ?? 0);
  if (setDelta !== 0) {
    return setDelta;
  }
  return left.number.localeCompare(right.number, "en", { numeric: true });
}

const NUMBER_STATS = [
  { key: "difficulty", label: "Difficulty" },
  { key: "check", label: "Check" },
  { key: "block", label: "Block" },
  { key: "speed", label: "Speed" },
  { key: "damage", label: "Damage" },
  { key: "vitality", label: "Vitality" },
  { key: "handSize", label: "Hand size" },
] as const;

type NumberStat = (typeof NUMBER_STATS)[number]["key"];

type LibraryState = {
  q: string;
  set: string;
  type: string;
  rarity: string;
  symbol: string;
  difficulty: string;
  check: string;
  block: string;
  blockZone: string;
  speed: string;
  damage: string;
  vitality: string;
  handSize: string;
};

const INITIAL: LibraryState = {
  q: "",
  set: "all",
  type: "all",
  rarity: "all",
  symbol: "all",
  difficulty: "all",
  check: "all",
  block: "all",
  blockZone: "all",
  speed: "all",
  damage: "all",
  vitality: "all",
  handSize: "all",
};

function distinctStrings(pick: (card: Card) => string | undefined): string[] {
  const values = new Set<string>();
  for (const card of cards) {
    const value = pick(card);
    if (value) {
      values.add(value);
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

function distinctNumbers(pick: (card: Card) => number | undefined): number[] {
  const values = new Set<number>();
  for (const card of cards) {
    const value = pick(card);
    if (value != null) {
      values.add(value);
    }
  }
  return [...values].sort((a, b) => a - b);
}

function toFilters(state: LibraryState): CardFilters {
  const filters: CardFilters = {
    q: state.q,
    set: state.set as CardFilters["set"],
    type: state.type as CardFilters["type"],
    rarity: state.rarity as CardFilters["rarity"],
    symbol: state.symbol as CardFilters["symbol"],
    blockZone: state.blockZone as CardFilters["blockZone"],
  };
  for (const stat of NUMBER_STATS) {
    const selected = state[stat.key];
    filters[stat.key] = selected === "all" ? "all" : Number(selected);
  }
  return filters;
}

export function CardLibrary() {
  const [state, setState] = useState<LibraryState>(INITIAL);
  const [sort, setSort] = useState<SortMode>("set");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordMatch, setKeywordMatch] = useState<KeywordMatch>("all");
  const [keywordQuery, setKeywordQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [selected, setSelected] = useState<Card | null>(null);
  const sentinel = useRef<HTMLDivElement>(null);

  const filtered = useMemo(() => {
    const filters = toFilters(state);
    filters.keywords = keywords;
    filters.keywordMatch = keywordMatch;
    return filterCards(filters).sort((left, right) => compareCards(left, right, sort));
  }, [state, sort, keywords, keywordMatch]);
  const shown = filtered.slice(0, visible);
  const hasMore = shown.length < filtered.length;

  useEffect(() => {
    setVisible(PAGE_SIZE);
  }, [state, sort, keywords, keywordMatch]);

  useEffect(() => {
    const node = sentinel.current;
    if (!node || !hasMore) {
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) {
        setVisible((count) => count + PAGE_SIZE);
      }
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMore, filtered]);

  function setField(key: keyof LibraryState, value: string) {
    setState((current) => ({ ...current, [key]: value }));
  }

  const sets = getSets();
  const selectedSet = sets.find((set) => set.code === state.set);
  const types = distinctStrings((card) => card.type);
  const rarities = distinctStrings((card) => card.rarity);
  const symbols = [...new Set(cards.flatMap((card) => card.symbols))].sort();
  const numberOptions = Object.fromEntries(
    NUMBER_STATS.map((stat) => [stat.key, distinctNumbers((card) => card[stat.key])]),
  ) as Record<NumberStat, number[]>;

  return (
    <div>
      <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">
        Card library
      </p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight text-white">
        {selectedSet ? selectedSet.name : "Cards"}
      </h1>
      <p className="mt-3 text-sm text-zinc-400">
        {shown.length} of {filtered.length} cards
        {filtered.length !== cards.length ? ` · ${cards.length} in the catalog` : ""}
      </p>

      <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-4">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400 sm:col-span-2 lg:col-span-4">
          Card name
          <input
            value={state.q}
            onChange={(event) => setField("q", event.target.value)}
            placeholder="Search as you type"
            className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white outline-none focus:border-amber-300"
          />
        </label>

        <FilterSelect
          label="Set"
          value={state.set}
          onChange={(value) => setField("set", value)}
          options={sets.map((set) => ({ value: set.code, label: set.name }))}
        />
        <FilterSelect
          label="Type"
          value={state.type}
          onChange={(value) => setField("type", value)}
          options={types.map((type) => ({ value: type, label: labelOf(type) }))}
        />
        <FilterSelect
          label="Rarity"
          value={state.rarity}
          onChange={(value) => setField("rarity", value)}
          options={rarities.map((rarity) => ({
            value: rarity,
            label: labelOf(rarity),
          }))}
        />
        <FilterSelect
          label="Symbol"
          value={state.symbol}
          onChange={(value) => setField("symbol", value)}
          options={symbols.map((symbol) => ({ value: symbol, label: symbol }))}
        />
        {NUMBER_STATS.flatMap((stat) => {
          const select = (
            <FilterSelect
              key={stat.key}
              label={stat.label}
              value={state[stat.key]}
              onChange={(value) => setField(stat.key, value)}
              options={numberOptions[stat.key].map((value) => ({
                value: String(value),
                label: String(value),
              }))}
            />
          );
          if (stat.key !== "block") {
            return [select];
          }
          return [
            select,
            <FilterSelect
              key="blockZone"
              label="Block zone"
              value={state.blockZone}
              onChange={(value) => setField("blockZone", value)}
              options={[
                { value: "high", label: "High" },
                { value: "mid", label: "Mid" },
                { value: "low", label: "Low" },
              ]}
            />,
          ];
        })}
        <KeywordFilter
          query={keywordQuery}
          selected={keywords}
          match={keywordMatch}
          onQuery={setKeywordQuery}
          onAdd={(keyword) => {
            setKeywords((current) => (current.includes(keyword) ? current : [...current, keyword]));
            setKeywordQuery("");
          }}
          onRemove={(keyword) => setKeywords((current) => current.filter((item) => item !== keyword))}
          onMatch={setKeywordMatch}
        />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4">
        <p className="text-xs uppercase tracking-wide text-zinc-400">Sort</p>
        <SortButton active={sort === "set"} onClick={() => setSort("set")}>
          Set number
        </SortButton>
        <SortButton active={sort === "name"} onClick={() => setSort("name")}>
          Card name
        </SortButton>
      </div>
      </div>

      {shown.length === 0 ? (
        <p className="mt-8 rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-zinc-400">
          No cards match that name and those stats.
        </p>
      ) : (
        <ul className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {shown.map((card) => (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => setSelected(card)}
                className="group w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
              >
                <figure>
                  {/* Preview is hosted by UVS Ultra; we only store the URL. */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={card.imageUrl}
                    alt=""
                    className="aspect-[5/7] w-full rounded-lg bg-black/40 object-contain group-hover:outline group-hover:outline-2 group-hover:outline-amber-300"
                  />
                  <figcaption className="mt-2 text-sm text-zinc-200">
                    {card.name}
                  </figcaption>
                </figure>
              </button>
            </li>
          ))}
        </ul>
      )}

      {selected ? (
        <CardDetail card={selected} onClose={() => setSelected(null)} />
      ) : null}

      {hasMore ? (
        <div ref={sentinel} className="py-8 text-center text-sm text-zinc-500">
          Loading more cards…
        </div>
      ) : filtered.length > 0 ? (
        <p className="py-8 text-center text-sm text-zinc-500">
          End of the list.
        </p>
      ) : null}
    </div>
  );
}

function SortButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-md px-3 py-2 text-sm ${
        active ? "bg-amber-300 font-semibold text-zinc-950" : "border border-white/15 text-zinc-200 hover:text-white"
      }`}
    >
      {children}
    </button>
  );
}

function KeywordFilter({
  query,
  selected,
  match,
  onQuery,
  onAdd,
  onRemove,
  onMatch,
}: {
  query: string;
  selected: string[];
  match: KeywordMatch;
  onQuery: (value: string) => void;
  onAdd: (keyword: string) => void;
  onRemove: (keyword: string) => void;
  onMatch: (match: KeywordMatch) => void;
}) {
  const needle = query.trim().toLowerCase();
  const suggestions =
    needle.length === 0
      ? []
      : catalogKeywords
          .filter((keyword) => !selected.includes(keyword) && keyword.toLowerCase().includes(needle))
          .slice(0, 8);

  function addFromQuery() {
    const exact = catalogKeywords.find((keyword) => keyword.toLowerCase() === needle);
    const next = exact && !selected.includes(exact) ? exact : suggestions[0];
    if (next) {
      onAdd(next);
    }
  }

  return (
    <div className="sm:col-span-2 lg:col-span-4">
      <div className="flex flex-col gap-2 lg:flex-row lg:items-end">
        <label className="relative flex min-w-0 flex-1 flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
          Keywords
          <input
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                addFromQuery();
              }
            }}
            placeholder="Add a keyword"
            role="combobox"
            aria-expanded={suggestions.length > 0}
            aria-autocomplete="list"
            className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white outline-none focus:border-amber-300"
          />
          {suggestions.length > 0 ? (
            <ul className="absolute top-full z-20 mt-1 w-full overflow-hidden rounded-md border border-white/10 bg-zinc-950 py-1 shadow-lg">
              {suggestions.map((keyword) => (
                <li key={keyword}>
                  <button
                    type="button"
                    onClick={() => onAdd(keyword)}
                    className="w-full px-3 py-1.5 text-left text-sm normal-case tracking-normal text-zinc-100 hover:bg-white/10"
                  >
                    {keyword}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </label>
        <div className="flex shrink-0 gap-2">
          <SortButton active={match === "all"} onClick={() => onMatch("all")}>
            All of them
          </SortButton>
          <SortButton active={match === "any"} onClick={() => onMatch("any")}>
            At least 1
          </SortButton>
        </div>
      </div>
      {selected.length > 0 ? (
        <ul className="mt-2 flex flex-wrap gap-2">
          {selected.map((keyword) => (
            <li key={keyword}>
              <button
                type="button"
                onClick={() => onRemove(keyword)}
                className="rounded-full border border-white/15 px-2.5 py-1 text-xs normal-case tracking-normal text-zinc-100 hover:border-amber-300"
              >
                {keyword} ×
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function FilterSelect({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <label className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
      {label}
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white"
      >
        <option value="all">Any</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </label>
  );
}

function labelOf(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

const STATS: { key: NumberStat; label: string; signed?: boolean }[] = [
  { key: "difficulty", label: "Difficulty" },
  { key: "check", label: "Check" },
  { key: "block", label: "Block", signed: true },
  { key: "speed", label: "Speed" },
  { key: "damage", label: "Damage" },
  { key: "vitality", label: "Vitality" },
  { key: "handSize", label: "Hand size" },
];

export function CardDetail({ card, onClose }: { card: Card; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const node = dialog.current;
    if (!node) {
      return;
    }
    // Wait past Strict Mode's immediate effect cleanup, then open once.
    let alive = true;
    queueMicrotask(() => {
      if (alive && !node.open) {
        node.showModal();
      }
    });
    return () => {
      alive = false;
      if (node.open) {
        node.close();
      }
    };
  }, []);

  const printed = STATS.flatMap((stat) => {
    const value = card[stat.key];
    if (value == null) {
      return [];
    }
    let text = stat.signed && value > 0 ? `+${value}` : String(value);
    if (stat.key === "block" && card.blockZone) {
      text = `${text} ${labelOf(card.blockZone)}`;
    }
    return [{ label: stat.label, text }];
  });
  if (card.attackZone) {
    printed.push({ label: "Attack zone", text: labelOf(card.attackZone) });
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby="card-detail-title"
      onClose={onClose}
      onClick={(event) => {
        if (event.target === dialog.current) {
          onClose();
        }
      }}
      className="card-detail"
    >
      <div className="flex flex-col md:flex-row">
        <div className="shrink-0 bg-black/40 p-4 md:w-[420px] md:p-6">
          {/* Preview is hosted by UVS Ultra; we only store the URL. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={card.imageUrl}
            alt={card.name}
            className="mx-auto w-full max-w-md rounded-lg object-contain"
          />
        </div>
        <div className="relative min-w-0 flex-1 p-5 md:p-6">
          <button
            type="button"
            onClick={onClose}
            className="absolute top-4 right-4 rounded-md px-2 py-1 text-sm text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            Close
          </button>
          <p className={`text-xs uppercase tracking-[0.16em] ${typeAccent(card.type)}`}>
            {typeLabel(card.type)} · {labelOf(card.rarity)}
          </p>
          <h2 id="card-detail-title" className="mt-2 pr-16 text-2xl font-semibold text-white">
            {card.name}
          </h2>
          <p className="mt-1 text-sm text-zinc-400">
            {card.setName} · #{card.number}
          </p>

          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
            <Detail label="Symbols" value={card.symbols.join(", ") || "None"} />
            {card.attunedSymbols?.length ? (
              <Detail label="Attuned" value={card.attunedSymbols.join(", ")} />
            ) : null}
            {card.keywords?.length ? (
              <Detail label="Keywords" value={card.keywords.map(keywordLabel).join(", ")} />
            ) : null}
            {card.traits?.length ? (
              <Detail label="Traits" value={card.traits.join(", ")} />
            ) : null}
            {printed.map((stat) => (
              <Detail key={stat.label} label={stat.label} value={stat.text} />
            ))}
          </dl>

          <h3 className="mt-6 text-xs uppercase tracking-wide text-zinc-500">Effect</h3>
          <p className="mt-2 text-base leading-relaxed whitespace-pre-line text-zinc-100">
            {card.effect}
          </p>
        </div>
      </div>
    </dialog>
  );
}

function keywordLabel(keyword: PrintedKeyword): string {
  const name = keyword.deadlock ? `Deadlock ${keyword.name}` : keyword.name;
  const rating = keyword.rating != null ? `: ${keyword.rating}` : "";
  const requirement = keyword.requirement ? ` (${keyword.requirement})` : "";
  const rule = keywordRule(keyword.name);
  const kind = rule ? rule.kind[0].toUpperCase() + rule.kind.slice(1) : "";
  const printed = `${name}${rating}${requirement}`;
  return kind ? `${printed} · ${kind}` : printed;
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-zinc-500">{label}</dt>
      <dd className="mt-0.5 text-zinc-100">{value}</dd>
    </div>
  );
}
