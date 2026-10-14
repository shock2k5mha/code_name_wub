/**
 * GET   /api/decks/:id — one saved deck, or 404.
 * PATCH /api/decks/:id — replace the lists for the owner.
 *
 * In this Next.js version, route params are a Promise, so we await them.
 */

import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/current-user";
import { isDeckWrite, parseDeckWrite } from "@/lib/deck-write";
import { prisma } from "@/lib/prisma";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const deck = await prisma.deck.findUnique({ where: { id } });
  if (!deck || !deck.isPublic) {
    const user = await getCurrentUser();
    if (!deck || deck.userId !== user?.id) {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
  }
  return NextResponse.json(deck);
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: "Sign in to save a deck" }, { status: 401 });
  }

  const { id } = await context.params;
  const existing = await prisma.deck.findUnique({ where: { id } });
  if (!existing || existing.userId !== user.id) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const parsed = parseDeckWrite(await request.json());
  if (!isDeckWrite(parsed)) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  await prisma.deck.update({
    where: { id },
    data: {
      name: parsed.name,
      characterId: parsed.characterId,
      primarySymbol: parsed.primarySymbol,
      mainJson: JSON.stringify(parsed.main),
      sideJson: JSON.stringify(parsed.side),
      isPublic: parsed.isPublic,
    },
  });

  return NextResponse.json({ id });
}
