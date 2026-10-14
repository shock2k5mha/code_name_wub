"use client";

import { useEffect, useState } from "react";
import type { FeedItem } from "@/lib/feeds";

export function RevolvingPane({
  kicker,
  title,
  items,
}: {
  kicker: string;
  title: string;
  items: FeedItem[];
}) {
  const [index, setIndex] = useState(0);
  const count = items.length;

  useEffect(() => {
    if (count < 2) {
      return;
    }
    const timer = window.setInterval(() => {
      setIndex((current) => (current + 1) % count);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [count]);

  const item = items[index] ?? items[0];
  if (!item) {
    return null;
  }

  return (
    <section className="rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-amber-300/80">{kicker}</p>
      <h2 className="mt-1 text-lg font-semibold text-white">{title}</h2>
      <a href={item.href} className="mt-4 block rounded-lg hover:bg-white/5">
        <p className="text-base font-medium text-zinc-50">{item.title}</p>
        <p className="mt-1 text-sm text-zinc-400">
          {item.detail} · {item.source}
        </p>
      </a>
      {count > 1 ? (
        <div className="mt-4 flex gap-2">
          {items.map((entry, entryIndex) => (
            <button
              key={entry.id}
              type="button"
              aria-label={`Show item ${entryIndex + 1}`}
              onClick={() => setIndex(entryIndex)}
              className={`h-2 w-2 rounded-full ${entryIndex === index ? "bg-amber-300" : "bg-white/20"}`}
            />
          ))}
        </div>
      ) : null}
    </section>
  );
}
