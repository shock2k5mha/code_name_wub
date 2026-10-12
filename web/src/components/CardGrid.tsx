/**
 * Responsive grid of card tiles. Each tile links to that card's page.
 * TODO: Nothing renders this yet. Mount it from app/cards/page.tsx, and add
 * app/cards/[id]/page.tsx so the href below stops 404ing.
 */

import { CardTile } from "@/components/CardTile";
import type { Card } from "@/lib/types";

export function CardGrid({ cards }: { cards: Card[] }) {
  if (cards.length === 0) {
    return (
      <p className="rounded-lg border border-white/10 bg-white/5 px-4 py-8 text-center text-zinc-400">
        No cards match those filters.
      </p>
    );
  }

  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {cards.map((card) => (
        <li key={card.id}>
          <CardTile card={card} href={`/cards/${card.id}`} />
        </li>
      ))}
    </ul>
  );
}
