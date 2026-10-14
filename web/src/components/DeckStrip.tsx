"use client";

/**
 * Horizontal deck catalog. Each slide is one of the signed-in user's decks.
 * The arrows move the row by about one viewport of cards.
 */

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type DeckSlide = {
  id: string;
  name: string;
  characterName: string;
  imageUrl: string;
  primarySymbol: string;
  mainCount: number;
};

export function DeckStrip({ decks }: { decks: DeckSlide[] }) {
  const scroller = useRef<HTMLUListElement>(null);
  const [atStart, setAtStart] = useState(true);
  const [atEnd, setAtEnd] = useState(true);

  function updateEdges() {
    const el = scroller.current;
    if (!el) {
      return;
    }
    setAtStart(el.scrollLeft <= 1);
    setAtEnd(el.scrollLeft + el.clientWidth >= el.scrollWidth - 1);
  }

  useEffect(() => {
    updateEdges();
  }, [decks]);

  function slide(direction: -1 | 1) {
    const el = scroller.current;
    if (!el) {
      return;
    }
    el.scrollBy({ left: direction * Math.max(el.clientWidth * 0.8, 220), behavior: "smooth" });
  }

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-white">Your decks</h2>
        <div className="flex gap-2">
          <button
            type="button"
            aria-label="Previous decks"
            disabled={atStart}
            onClick={() => slide(-1)}
            className="rounded-full border border-white/15 px-3 py-1 text-sm text-zinc-200 hover:border-amber-300/50 disabled:opacity-30"
          >
            ‹
          </button>
          <button
            type="button"
            aria-label="Next decks"
            disabled={atEnd}
            onClick={() => slide(1)}
            className="rounded-full border border-white/15 px-3 py-1 text-sm text-zinc-200 hover:border-amber-300/50 disabled:opacity-30"
          >
            ›
          </button>
        </div>
      </div>
      <ul
        ref={scroller}
        onScroll={updateEdges}
        className="flex gap-4 overflow-x-auto scroll-smooth pb-2 [scrollbar-width:thin]"
      >
        {decks.map((deck) => (
          <li key={deck.id} className="w-44 shrink-0">
            <Link
              href={`/decks/${deck.id}`}
              className="block rounded-xl border border-white/10 bg-white/5 p-2 hover:border-amber-300/40"
            >
              {/* Character art is hosted by UVS Ultra. */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={deck.imageUrl}
                alt=""
                className="aspect-[5/7] w-full rounded-lg bg-black/40 object-contain"
              />
              <p className="mt-2 truncate text-sm font-medium text-zinc-100">{deck.name}</p>
              <p className="truncate text-xs text-zinc-500">
                {deck.characterName} · {deck.primarySymbol}
              </p>
              <p className="text-xs text-amber-200">{deck.mainCount} main</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
