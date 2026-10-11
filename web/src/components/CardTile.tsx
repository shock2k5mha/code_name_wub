/**
 * One card on screen. Pass `href` to make the whole tile a link
 * (library). Omit it when the tile sits inside another control (builder).
 */

import Link from "next/link";
import { frameClass, initials, typeLabel } from "@/lib/format";
import type { Card } from "@/lib/types";

export function CardTile({
  card,
  href,
}: {
  card: Card;
  href?: string;
}) {
  const body = (
    <article
      className={`flex h-full flex-col overflow-hidden rounded-xl border-2 ${frameClass(card.type)} p-3 shadow-lg shadow-black/40`}
    >
      <div className="mb-3 flex aspect-[5/7] items-center justify-center overflow-hidden rounded-lg bg-black/40 text-3xl font-bold tracking-widest text-white/80">
        {card.imageUrl ? (
          // Preview is hosted by UVS Ultra; we only store the URL.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={card.imageUrl}
            alt={card.name}
            className="h-full w-full object-contain"
          />
        ) : (
          initials(card.name)
        )}
      </div>
      <p className="text-[11px] uppercase tracking-wide text-zinc-400">
        {card.set} · {typeLabel(card.type)} · {card.rarity}
      </p>
      <h3 className="mt-1 font-semibold leading-snug text-zinc-50">{card.name}</h3>
      <p className="mt-2 line-clamp-3 text-xs text-zinc-400">{card.effect}</p>
      <p className="mt-auto pt-3 text-xs text-amber-200/80">
        {card.symbols.join(" · ")}
        {card.vitality != null ? ` · ${card.vitality} vit` : ""}
        {card.difficulty != null ? ` · d${card.difficulty}` : ""}
        {card.block != null ? ` · ${card.block > 0 ? `+${card.block}` : card.block} block` : ""}
        {card.damage != null ? ` · ${card.damage} dmg` : ""}
      </p>
    </article>
  );

  if (!href) {
    return body;
  }

  return (
    <Link href={href} className="block h-full transition hover:-translate-y-0.5">
      {body}
    </Link>
  );
}
