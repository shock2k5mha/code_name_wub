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

  const [brokenId, setBrokenId] = useState<string | null>(null);
  const item = items[index] ?? items[0];
  if (!item) {
    return null;
  }
  const photo = item.imageUrl && brokenId !== item.id ? item.imageUrl : undefined;

  return (
    <section className="rounded-xl border border-white/10 bg-white/5 p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-amber-300/80">{kicker}</p>
      <h2 className="mt-1 text-lg font-semibold text-white">{title}</h2>
      <a
        href={item.href}
        target="_blank"
        rel="noopener noreferrer"
        className="mt-4 block overflow-hidden rounded-lg hover:bg-white/5"
      >
        <span className="relative block">
          {photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={photo}
              alt=""
              className="aspect-video w-full bg-zinc-800 object-cover"
              onError={() => setBrokenId(item.id)}
            />
          ) : (
            <span className="flex aspect-video items-center justify-center bg-zinc-800 px-8">
              <span className="text-center text-base font-medium text-zinc-100">{item.title}</span>
            </span>
          )}
          <SourceMark source={platformLabel(item.href)} />
        </span>
        <span className="block p-2">
          <p className="text-base font-medium text-zinc-50">{item.title}</p>
          <p className="mt-1 text-sm text-zinc-400">{item.detail}</p>
        </span>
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

/** The site the link opens, not the account that posted it. */
function platformLabel(href: string): string {
  try {
    const host = new URL(href).hostname.replace(/^www\./, "");
    if (host === "x.com" || host === "twitter.com") {
      return "X";
    }
    if (host === "uvsgames.com" || host.endsWith(".uvsgames.com")) {
      return "UVS Games";
    }
    return host;
  } catch {
    return "Link";
  }
}

function SourceMark({ source }: { source: string }) {
  return (
    <span className="absolute top-2 right-2 rounded-md bg-black/75 px-2 py-1 text-[11px] font-medium tracking-wide text-zinc-100">
      {source}
    </span>
  );
}
