"use client";

/**
 * Deck builder. The catalog is one list of card art, sorted by name.
 * The main-character slot stays empty until one is chosen. Each change is
 * saved to the signed-in account. The right drawer is the current list.
 * The bottom bar stays on screen.
 */

import { useEffect, useMemo, useRef, useState, type Dispatch, type SetStateAction } from "react";
import { CardDetail } from "@/components/CardLibrary";
import { cards as catalog, filterCards, type CardFilters } from "@/lib/cards";
import { checkDeckLegality, MAX_COPIES, resourceSymbols, viableDeckSymbols } from "@/lib/deck-legality";
import { typeAccent, typeFill, typeLabel } from "@/lib/format";
import type { Card, CardCount, CardType, DeckPayload, SymbolName } from "@/lib/types";

const SECTIONS: CardType[] = [
  "character",
  "attack",
  "foundation",
  "asset",
  "backup",
  "action",
  "arena",
  "token",
];

const RATIO: CardType[] = ["attack", "foundation", "asset", "backup", "action"];

type Draft = DeckPayload & { id?: string };

type Preview = {
  card: Card;
  x: number;
  y: number;
  /** Drawer previews sit beside the list so they stay off the copy buttons. */
  anchor: "cursor" | "drawer";
};

function upsert(list: CardCount[], id: string, delta: number): CardCount[] {
  const next = list.map((entry) => ({ ...entry }));
  const found = next.find((entry) => entry.id === id);
  if (!found) {
    if (delta <= 0) {
      return next;
    }
    next.push({ id, count: delta });
    return next;
  }
  found.count += delta;
  return next.filter((entry) => entry.count > 0);
}

function countIn(list: CardCount[], id: string): number {
  return list.find((entry) => entry.id === id)?.count ?? 0;
}

function copies(list: CardCount[]): number {
  return list.reduce((sum, entry) => sum + entry.count, 0);
}

export function DeckBuilder({ initial }: { initial?: Draft }) {
  const [name, setName] = useState(initial?.name ?? "Untitled deck");
  const [characterId, setCharacterId] = useState(initial?.characterId ?? "");
  const [primarySymbol, setPrimarySymbol] = useState<SymbolName | "">(
    initial?.primarySymbol ?? "",
  );
  const [main, setMain] = useState<CardCount[]>(initial?.main ?? []);
  // Sideboard editor comes later. This list stays empty until then.
  const [side, setSide] = useState<CardCount[]>(initial?.side ?? []);
  const [isPublic, setIsPublic] = useState(initial?.isPublic ?? false);
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [saveError, setSaveError] = useState("");
  const [preview, setPreview] = useState<Preview | null>(null);
  const [detail, setDetail] = useState<Card | null>(null);
  const deckId = useRef(initial?.id);
  const saveQueue = useRef(Promise.resolve());
  const draftRef = useRef<DeckPayload>({
    name: initial?.name ?? "Untitled deck",
    characterId: initial?.characterId ?? "",
    primarySymbol: initial?.primarySymbol ?? "",
    main: initial?.main ?? [],
    side: initial?.side ?? [],
    isPublic: initial?.isPublic ?? false,
  });

  const character = catalog.find((card) => card.id === characterId);
  const draft: DeckPayload = { name, characterId, primarySymbol, main, side, isPublic };
  const checks = checkDeckLegality(draft);

  const pool = useMemo(() => {
    const matched = filterCards(toCardFilters(query, filters));
    return matched.filter((card) => {
      if (!matchesCompare(card.speed, filters.speed)) {
        return false;
      }
      if (!matchesCompare(card.damage, filters.damage)) {
        return false;
      }
      if (!matchesCompare(card.vitality, filters.vitality)) {
        return false;
      }
      if (!matchesCompare(card.handSize, filters.handSize)) {
        return false;
      }
      return true;
    });
  }, [query, filters]);

  useEffect(() => {
    const viable = viableDeckSymbols(draftRef.current);
    if (viable.length === 0 || viable.includes(draftRef.current.primarySymbol as SymbolName)) {
      return;
    }
    commit({ primarySymbol: viable[0] });
  }, [characterId, main, side]);

  const catalogCards = useMemo(
    () =>
      [...pool].sort((a, b) => {
        const byName = a.name.localeCompare(b.name, "en", { numeric: true, sensitivity: "base" });
        if (byName !== 0) {
          return byName;
        }
        return a.number.localeCompare(b.number, "en", { numeric: true });
      }),
    [pool],
  );

  function commit(next: Partial<DeckPayload>) {
    const saved: DeckPayload = { ...draftRef.current, ...next };
    draftRef.current = saved;
    setName(saved.name);
    setCharacterId(saved.characterId);
    setPrimarySymbol(saved.primarySymbol);
    setMain(saved.main);
    setSide(saved.side);
    setIsPublic(saved.isPublic);
    queueSave(saved);
  }

  function queueSave(payload: DeckPayload) {
    setStatus("saving");
    setSaveError("");
    saveQueue.current = saveQueue.current.then(() => persist(payload)).catch(() => {
      setStatus("error");
    });
  }

  async function persist(payload: DeckPayload) {
    const response = await fetch(
      deckId.current ? `/api/decks/${deckId.current}` : "/api/decks",
      {
        method: deckId.current ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          name: payload.name.trim() || "Untitled deck",
        }),
      },
    );
    if (!response.ok) {
      const body = (await response.json()) as { error?: string };
      setSaveError(body.error ?? "Could not save deck");
      setStatus("error");
      return;
    }
    if (!deckId.current) {
      const created = (await response.json()) as { id: string };
      deckId.current = created.id;
      window.history.replaceState(null, "", `/builder?id=${created.id}`);
    }
    setStatus("saved");
  }

  function chooseCharacter(card: Card) {
    const symbol = card.symbols.includes(primarySymbol as SymbolName)
      ? primarySymbol
      : card.symbols[0];
    commit({ characterId: card.id, primarySymbol: symbol });
  }

  function addCard(card: Card) {
    if (card.type === "character") {
      chooseCharacter(card);
      return;
    }
    const owned = countIn(main, card.id) + countIn(side, card.id);
    if (owned >= MAX_COPIES) {
      return;
    }
    commit({ main: upsert(main, card.id, 1) });
  }

  function removeCard(id: string) {
    commit({ main: upsert(main, id, -1) });
  }

  function addCopy(id: string) {
    const card = catalog.find((item) => item.id === id);
    if (card) {
      addCard(card);
    }
  }

  function showPreview(card: Card, event: React.MouseEvent) {
    setPreview({ card, x: event.clientX, y: event.clientY, anchor: "cursor" });
  }

  function showDrawerPreview(card: Card, event: React.MouseEvent) {
    setPreview({ card, x: event.clientX, y: event.clientY, anchor: "drawer" });
  }

  const mainCount = copies(main);
  const byType = Object.fromEntries(
    RATIO.map((type) => [
      type,
      main.reduce((sum, entry) => {
        const card = catalog.find((item) => item.id === entry.id);
        return card?.type === type ? sum + entry.count : sum;
      }, 0),
    ]),
  ) as Record<(typeof RATIO)[number], number>;

  return (
    <div className="pb-24 md:pr-80">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-sm uppercase tracking-[0.2em] text-amber-300/80">Deck builder</p>
          <input
            value={name}
            onChange={(event) => commit({ name: event.target.value })}
            aria-label="Deck name"
            className="mt-2 bg-transparent text-3xl font-semibold tracking-tight text-white outline-none"
          />
        </div>
        <p className="text-sm text-zinc-500">
          {status === "saving" ? "Saving…" : status === "saved" ? "Saved" : status === "error" ? saveError : ""}
        </p>
      </div>
      <label className="mt-3 flex w-fit items-center gap-2 text-sm text-zinc-300">
        <input
          type="checkbox"
          checked={isPublic}
          onChange={(event) => commit({ isPublic: event.target.checked })}
          className="accent-amber-300"
        />
        Public
      </label>

      <section className="mt-6">
        <h2 className="text-sm uppercase tracking-wide text-zinc-400">Main character</h2>
        {character ? (
          <div className="mt-3 flex flex-wrap items-end gap-4">
            <CardFace card={character} onHover={showPreview} onLeave={() => setPreview(null)} />
            <div>
              <p className="font-medium text-white">{character.name}</p>
              <label className="mt-3 flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
                Deck symbol
                <select
                  value={primarySymbol}
                  onChange={(event) =>
                    commit({ primarySymbol: event.target.value as SymbolName })
                  }
                  className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white"
                >
                  {(viableDeckSymbols(draft).length > 0 ? viableDeckSymbols(draft) : resourceSymbols(character)).map((symbol) => (
                    <option key={symbol} value={symbol}>
                      {symbol}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                onClick={() => commit({ characterId: "", primarySymbol: "" })}
                className="mt-3 text-sm text-zinc-400 hover:text-white"
              >
                Clear character
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-3 flex h-56 w-40 flex-col items-center justify-center rounded-xl border border-dashed border-amber-300/40 px-3 text-center">
            <p className="text-sm font-medium text-amber-100">Choose a starting character</p>
            <p className="mt-2 text-xs text-zinc-500">Required. Pick one from the Characters section.</p>
          </div>
        )}
      </section>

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

      <DeckDrawer
        character={character}
        main={main}
        onAdd={addCopy}
        onRemove={removeCard}
        onClearCharacter={() => commit({ characterId: "", primarySymbol: "" })}
        onHover={showDrawerPreview}
        onLeave={() => setPreview(null)}
      />

      <label className="mt-8 flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400">
        Card name
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter the catalog"
          className="max-w-md rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white outline-none focus:border-amber-300"
        />
      </label>

      <CatalogFilters filters={filters} onChange={setFilters} />

      {catalogCards.length === 0 ? (
        <p className="mt-6 rounded-xl border border-dashed border-white/15 px-4 py-8 text-center text-zinc-400">
          No cards match those filters.
        </p>
      ) : (
      <ul className="mt-6 flex flex-wrap gap-3">
        {catalogCards.map((card) => {
          const owned =
            card.type === "character"
              ? characterId === card.id
                ? 1
                : 0
              : countIn(main, card.id);
          return (
            <li key={card.id}>
              <button
                type="button"
                onClick={() => addCard(card)}
                onContextMenu={(event) => {
                  event.preventDefault();
                  setPreview(null);
                  setDetail(card);
                }}
                onMouseEnter={(event) => showPreview(card, event)}
                onMouseMove={(event) => showPreview(card, event)}
                onMouseLeave={() => setPreview(null)}
                className="relative w-28 text-left"
              >
                <CardImage card={card} />
                {owned > 0 ? (
                  <span className="absolute right-1 top-1 rounded-full bg-black/80 px-2 py-0.5 text-xs text-amber-200">
                    ×{owned}
                  </span>
                ) : null}
                <span className="mt-1 block truncate text-xs text-zinc-300">{card.name}</span>
              </button>
            </li>
          );
        })}
      </ul>
      )}

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-zinc-950/95 px-4 py-3 backdrop-blur">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-6">
          <Stat label="Symbol" value={primarySymbol || "—"} />
          <Stat label="Cards" value={String(mainCount)} />
          <div>
            <p className="text-[10px] uppercase tracking-wide text-zinc-500">
              Attacks : Foundations : Assets : Backups : Actions
            </p>
            <p className="mt-1 text-lg font-semibold">
              {RATIO.map((type, index) => (
                <span key={type}>
                  {index > 0 ? <span className="text-zinc-600"> : </span> : null}
                  <span className={typeAccent(type)}>{byType[type]}</span>
                </span>
              ))}
            </p>
          </div>
        </div>
      </div>

      {preview && !detail ? <Blowup preview={preview} /> : null}
      {detail ? <CardDetail card={detail} onClose={() => setDetail(null)} /> : null}
    </div>
  );
}

const NUMBER_STATS = [
  { key: "difficulty", label: "Difficulty" },
  { key: "check", label: "Check" },
  { key: "block", label: "Block" },
] as const;

type NumberStat = (typeof NUMBER_STATS)[number]["key"];

type CompareOp = "gt" | "eq" | "lt";

type CompareFilter = {
  op: CompareOp;
  value: string;
};

type CatalogFilterState = {
  set: string;
  type: string;
  rarity: string;
  symbol: string;
  attunedSymbol: string;
  difficulty: string;
  check: string;
  block: string;
  blockZone: string;
  speed: CompareFilter;
  damage: CompareFilter;
  vitality: CompareFilter;
  handSize: CompareFilter;
};

const EMPTY_COMPARE: CompareFilter = { op: "eq", value: "" };

const EMPTY_FILTERS: CatalogFilterState = {
  set: "all",
  type: "all",
  rarity: "all",
  symbol: "all",
  attunedSymbol: "all",
  difficulty: "all",
  check: "all",
  block: "all",
  blockZone: "all",
  speed: EMPTY_COMPARE,
  damage: EMPTY_COMPARE,
  vitality: EMPTY_COMPARE,
  handSize: EMPTY_COMPARE,
};

function matchesCompare(value: number | undefined, filter: CompareFilter): boolean {
  const text = filter.value.trim();
  if (!text) {
    return true;
  }
  const target = Number(text);
  if (!Number.isFinite(target) || value == null) {
    return false;
  }
  if (filter.op === "gt") {
    return value > target;
  }
  if (filter.op === "lt") {
    return value < target;
  }
  return value === target;
}

function compareIsActive(filter: CompareFilter): boolean {
  const target = Number(filter.value.trim());
  return filter.value.trim() !== "" && Number.isFinite(target);
}

function toCardFilters(query: string, filters: CatalogFilterState): CardFilters {
  const next: CardFilters = {
    q: query,
    set: filters.set as CardFilters["set"],
    type: filters.type as CardFilters["type"],
    rarity: filters.rarity as CardFilters["rarity"],
    symbol: filters.symbol as CardFilters["symbol"],
    attunedSymbol: filters.attunedSymbol as CardFilters["attunedSymbol"],
    blockZone: filters.blockZone as CardFilters["blockZone"],
  };
  for (const stat of NUMBER_STATS) {
    const selected = filters[stat.key];
    next[stat.key] = selected === "all" ? "all" : Number(selected);
  }
  return next;
}

function distinctStrings(pick: (card: Card) => string | undefined): string[] {
  const values = new Set<string>();
  for (const card of catalog) {
    const value = pick(card);
    if (value) {
      values.add(value);
    }
  }
  return [...values].sort((a, b) => a.localeCompare(b));
}

function distinctNumbers(pick: (card: Card) => number | undefined): number[] {
  const values = new Set<number>();
  for (const card of catalog) {
    const value = pick(card);
    if (value != null) {
      values.add(value);
    }
  }
  return [...values].sort((a, b) => a - b);
}

function titleCase(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function CatalogFilters({
  filters,
  onChange,
}: {
  filters: CatalogFilterState;
  onChange: Dispatch<SetStateAction<CatalogFilterState>>;
}) {
  const active =
    [filters.set, filters.type, filters.rarity, filters.symbol, filters.attunedSymbol, filters.difficulty, filters.check, filters.block, filters.blockZone].filter(
      (value) => value !== "all",
    ).length +
    [filters.speed, filters.damage, filters.vitality, filters.handSize].filter(compareIsActive).length;
  const sets = useMemo(() => {
    const byCode = new Map<string, string>();
    for (const card of catalog) {
      byCode.set(card.set, card.setName);
    }
    return [...byCode.entries()].map(([code, name]) => ({ code, name }));
  }, []);
  const types = useMemo(() => distinctStrings((card) => card.type), []);
  const rarities = useMemo(() => distinctStrings((card) => card.rarity), []);
  const symbols = useMemo(
    () => [...new Set(catalog.flatMap((card) => card.symbols))].sort(),
    [],
  );
  const attunedSymbols = useMemo(
    () => [...new Set(catalog.flatMap((card) => card.attunedSymbols ?? []))].sort(),
    [],
  );
  const numberOptions = useMemo(
    () =>
      Object.fromEntries(
        NUMBER_STATS.map((stat) => [stat.key, distinctNumbers((card) => card[stat.key])]),
      ) as Record<NumberStat, number[]>,
    [],
  );

  function setField(
    key: "set" | "type" | "rarity" | "symbol" | "attunedSymbol" | "blockZone" | NumberStat,
    value: string,
  ) {
    onChange((current) => {
      const next = { ...current, [key]: value };
      if (key === "type" && value !== "character") {
        next.vitality = EMPTY_COMPARE;
        next.handSize = EMPTY_COMPARE;
      }
      if (key === "type" && value !== "attack") {
        next.speed = EMPTY_COMPARE;
        next.damage = EMPTY_COMPARE;
      }
      return next;
    });
  }

  function setCompare(
    key: "speed" | "damage" | "vitality" | "handSize",
    patch: Partial<CompareFilter>,
  ) {
    onChange((current) => ({ ...current, [key]: { ...current[key], ...patch } }));
  }

  return (
    <details className="mt-3 max-w-3xl rounded-xl border border-white/10 bg-white/5">
      <summary className="cursor-pointer list-none px-4 py-3 text-xs uppercase tracking-wide text-zinc-300 [&::-webkit-details-marker]:hidden">
        Filters{active > 0 ? ` · ${active}` : ""}
      </summary>
      <div className="grid gap-3 border-t border-white/10 p-4 sm:grid-cols-2 lg:grid-cols-4">
        <FilterSelect
          label="Set"
          value={filters.set}
          onChange={(value) => setField("set", value)}
          options={sets.map((set) => ({ value: set.code, label: set.name }))}
        />
        <FilterSelect
          label="Type"
          value={filters.type}
          onChange={(value) => setField("type", value)}
          options={types.map((type) => ({ value: type, label: titleCase(type) }))}
        />
        <FilterSelect
          label="Rarity"
          value={filters.rarity}
          onChange={(value) => setField("rarity", value)}
          options={rarities.map((rarity) => ({ value: rarity, label: titleCase(rarity) }))}
        />
        <FilterSelect
          label="Symbol"
          value={filters.symbol}
          onChange={(value) => setField("symbol", value)}
          options={symbols.map((symbol) => ({ value: symbol, label: symbol }))}
        />
        <FilterSelect
          label="Attuned symbol"
          value={filters.attunedSymbol}
          onChange={(value) => setField("attunedSymbol", value)}
          options={attunedSymbols.map((symbol) => ({ value: symbol, label: symbol }))}
        />
        {NUMBER_STATS.flatMap((stat) => {
          const select = (
            <FilterSelect
              key={stat.key}
              label={stat.label}
              value={filters[stat.key]}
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
              value={filters.blockZone}
              onChange={(value) => setField("blockZone", value)}
              options={[
                { value: "high", label: "High" },
                { value: "mid", label: "Mid" },
                { value: "low", label: "Low" },
              ]}
            />,
          ];
        })}
        {filters.type === "character" ? (
          <>
            <CompareStat
              label="Vitality"
              filter={filters.vitality}
              onChange={(patch) => setCompare("vitality", patch)}
            />
            <CompareStat
              label="Hand size"
              filter={filters.handSize}
              onChange={(patch) => setCompare("handSize", patch)}
            />
          </>
        ) : null}
        {filters.type === "attack" ? (
          <>
            <CompareStat
              label="Speed"
              filter={filters.speed}
              onChange={(patch) => setCompare("speed", patch)}
            />
            <CompareStat
              label="Damage"
              filter={filters.damage}
              onChange={(patch) => setCompare("damage", patch)}
            />
          </>
        ) : null}
      </div>
    </details>
  );
}

function CompareStat({
  label,
  filter,
  onChange,
}: {
  label: string;
  filter: CompareFilter;
  onChange: (patch: Partial<CompareFilter>) => void;
}) {
  return (
    <div className="flex flex-col gap-1 text-xs uppercase tracking-wide text-zinc-400 sm:col-span-2">
      <span>{label}</span>
      <div className="flex gap-2">
        <select
          aria-label={`${label} comparison`}
          value={filter.op}
          onChange={(event) => onChange({ op: event.target.value as CompareOp })}
          className="rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white"
        >
          <option value="gt">Greater than</option>
          <option value="eq">Equal to</option>
          <option value="lt">Less than</option>
        </select>
        <input
          aria-label={label}
          value={filter.value}
          onChange={(event) => onChange({ value: event.target.value })}
          inputMode="numeric"
          className="w-full rounded-md border border-white/10 bg-black/40 px-3 py-2 text-sm normal-case tracking-normal text-white outline-none focus:border-amber-300"
        />
      </div>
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

function DeckDrawer({
  character,
  main,
  onAdd,
  onRemove,
  onClearCharacter,
  onHover,
  onLeave,
}: {
  character: Card | undefined;
  main: CardCount[];
  onAdd: (id: string) => void;
  onRemove: (id: string) => void;
  onClearCharacter: () => void;
  onHover: (card: Card, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  const rows = main
    .map((entry) => ({ entry, card: catalog.find((item) => item.id === entry.id) }))
    .filter((row): row is { entry: CardCount; card: Card } => Boolean(row.card));

  return (
    <aside className="mt-8 rounded-xl border border-white/10 bg-zinc-950 md:fixed md:bottom-16 md:right-0 md:top-20 md:z-30 md:mt-0 md:w-72 md:overflow-y-auto md:rounded-none md:border-y-0 md:border-r-0">
      <div className="border-b border-white/10 px-3 py-2">
        <h2 className="text-sm font-semibold text-white">In this deck</h2>
      </div>
      <ul className="divide-y divide-white/10">
        <li className="px-3 py-2">
          <p className="text-[10px] uppercase tracking-wide text-amber-300">Character</p>
          {character ? (
            <DrawerRow
              card={character}
              count={1}
              onRemove={onClearCharacter}
              onHover={onHover}
              onLeave={onLeave}
            />
          ) : (
            <p className="mt-2 text-sm text-zinc-500">No character yet.</p>
          )}
        </li>
        {SECTIONS.filter((type) => type !== "character").map((type) => {
          const group = rows.filter((row) => row.card.type === type);
          if (group.length === 0) {
            return null;
          }
          return (
            <li key={type} className="px-3 py-2">
              <p className={`text-[10px] uppercase tracking-wide ${typeAccent(type)}`}>
                {`${typeLabel(type)}s`}
              </p>
              {group.map((row) => (
                <DrawerRow
                  key={row.card.id}
                  card={row.card}
                  count={row.entry.count}
                  onAdd={() => onAdd(row.card.id)}
                  onRemove={() => onRemove(row.card.id)}
                  onHover={onHover}
                  onLeave={onLeave}
                />
              ))}
            </li>
          );
        })}
      </ul>
    </aside>
  );
}

function DrawerRow({
  card,
  count,
  onAdd,
  onRemove,
  onHover,
  onLeave,
}: {
  card: Card;
  count: number;
  onAdd?: () => void;
  onRemove: () => void;
  onHover: (card: Card, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  return (
    <div
      className={`mt-1 flex items-center gap-1 rounded-md px-2 py-1 ${typeFill(card.type)}`}
      onMouseEnter={(event) => onHover(card, event)}
      onMouseMove={(event) => onHover(card, event)}
      onMouseLeave={onLeave}
    >
      <p className="min-w-0 flex-1 truncate text-left text-sm">{card.name}</p>
      <p className="shrink-0 text-sm tabular-nums">{count}</p>
      {onAdd ? (
        <CopyButton
          label={`Add one ${card.name}`}
          disabled={count >= MAX_COPIES}
          onClick={onAdd}
        >
          <PlusIcon />
        </CopyButton>
      ) : null}
      <CopyButton label={`Remove one ${card.name}`} onClick={onRemove}>
        <MinusIcon />
      </CopyButton>
    </div>
  );
}

function CopyButton({
  label,
  disabled = false,
  onClick,
  children,
}: {
  label: string;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="grid size-5 shrink-0 place-items-center rounded text-current opacity-80 hover:bg-black/30 hover:opacity-100 disabled:cursor-not-allowed disabled:opacity-30"
    >
      {children}
    </button>
  );
}

function PlusIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
      <path d="M8 2.5v11M2.5 8h11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function MinusIcon() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true" className="size-3.5">
      <path d="M2.5 8h11" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CardFace({
  card,
  onHover,
  onLeave,
}: {
  card: Card;
  onHover: (card: Card, event: React.MouseEvent) => void;
  onLeave: () => void;
}) {
  return (
    <div
      className="w-40"
      onMouseEnter={(event) => onHover(card, event)}
      onMouseMove={(event) => onHover(card, event)}
      onMouseLeave={onLeave}
    >
      <CardImage card={card} />
    </div>
  );
}

function CardImage({ card, className = "" }: { card: Card; className?: string }) {
  return (
    // Preview is hosted by UVS Ultra.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={card.imageUrl}
      alt={card.name}
      className={`aspect-[5/7] w-full rounded-md bg-black/40 object-contain ${className}`}
    />
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-[10px] uppercase tracking-wide text-zinc-500">{label}</p>
      <p className="text-lg font-semibold text-white">{value}</p>
    </div>
  );
}

function Blowup({ preview }: { preview: Preview }) {
  const width = 256;
  const height = Math.round((width * 7) / 5);
  const drawerWidth = 288;
  let left = Math.min(preview.x + 16, window.innerWidth - width - 8);
  let top = Math.min(Math.max(preview.y - 180, 8), window.innerHeight - height - 8);
  if (preview.anchor === "drawer") {
    if (window.innerWidth >= 768) {
      left = Math.max(8, window.innerWidth - drawerWidth - width - 12);
    } else {
      left = 8;
      top = Math.max(8, preview.y - height - 12);
    }
  }
  return (
    <div className="pointer-events-none fixed z-50 w-64" style={{ left, top }}>
      <CardImage card={preview.card} />
    </div>
  );
}
