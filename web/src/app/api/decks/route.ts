/**
 * GET  /api/decks  — the 30 newest shared decks, as raw database rows.
 * POST /api/decks  — create a deck for the signed-in user and return { id }.
 *
 * The builder posts here on the first change, then patches /api/decks/[id].
 * A draft may have no character yet. parseDeckWrite still rejects unknown cards.
 */

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { isDeckWrite, parseDeckWrite } from "@/lib/deck-write";
import { prisma } from "@/lib/prisma";

export async function GET() {
  const decks = await prisma.deck.findMany({
    where: { isPublic: true },
    orderBy: { createdAt: "desc" },
    take: 30,
  });
  return NextResponse.json(decks);
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save a deck" }, { status: 401 });
  }

  const parsed = parseDeckWrite(await request.json());
  if (!isDeckWrite(parsed)) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const deck = await prisma.deck.create({
    data: {
      name: parsed.name,
      characterId: parsed.characterId,
      primarySymbol: parsed.primarySymbol,
      mainJson: JSON.stringify(parsed.main),
      sideJson: JSON.stringify(parsed.side),
      isPublic: parsed.isPublic,
      userId: user.id,
    },
  });

  return NextResponse.json({ id: deck.id });
}
