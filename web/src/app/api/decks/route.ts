/**
 * GET  /api/decks  — the 30 newest shared decks, as raw database rows.
 * POST /api/decks  — save a deck and return { id }.
 *
 * The deck builder posts here, then sends the browser to /decks/[id].
 * parseCounts rejects unknown card ids and counts that are not positive integers.
 *
 * TODO: The pages at /decks and /decks/[id] are skeletons. They read SQLite
 * through lib/decks.ts. This route stays the JSON save/list API.
 */

import { NextResponse } from "next/server";
import { getCard } from "@/lib/cards";
import { prisma } from "@/lib/prisma";
import { SYMBOLS, type CardCount, type SymbolName } from "@/lib/types";

function parseCounts(value: unknown): CardCount[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const counts: CardCount[] = [];
  for (const entry of value) {
    if (
      !entry ||
      typeof entry !== "object" ||
      typeof (entry as CardCount).id !== "string" ||
      typeof (entry as CardCount).count !== "number" ||
      !Number.isInteger((entry as CardCount).count) ||
      (entry as CardCount).count < 1
    ) {
      return null;
    }
    if (!getCard((entry as CardCount).id)) {
      return null;
    }
    counts.push({
      id: (entry as CardCount).id,
      count: (entry as CardCount).count,
    });
  }
  return counts;
}

export async function GET() {
  const decks = await prisma.deck.findMany({
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return NextResponse.json(decks);
}

export async function POST(request: Request) {
  const body = (await request.json()) as Record<string, unknown>;
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const characterId =
    typeof body.characterId === "string" ? body.characterId : "";
  const primarySymbol = body.primarySymbol;
  const main = parseCounts(body.main);
  const side = parseCounts(body.side);
  const character = getCard(characterId);

  if (!name) {
    return NextResponse.json({ error: "Name is required" }, { status: 400 });
  }
  if (!character || character.type !== "character") {
    return NextResponse.json({ error: "Starting character is invalid" }, { status: 400 });
  }
  if (typeof primarySymbol !== "string" || !SYMBOLS.includes(primarySymbol as SymbolName)) {
    return NextResponse.json({ error: "Primary symbol is invalid" }, { status: 400 });
  }
  if (!main || !side) {
    return NextResponse.json({ error: "Deck lists are invalid" }, { status: 400 });
  }

  const deck = await prisma.deck.create({
    data: {
      name,
      characterId,
      primarySymbol,
      mainJson: JSON.stringify(main),
      sideJson: JSON.stringify(side),
    },
  });

  return NextResponse.json({ id: deck.id });
}
