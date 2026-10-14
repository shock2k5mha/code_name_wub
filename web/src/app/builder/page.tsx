/**
 * Deck builder. Requires a signed-in account so each change can be saved
 * onto that user. `?id=` reopens one of their decks.
 */

import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import { connection } from "next/server";
import { DeckBuilder } from "@/components/DeckBuilder";
import { getCurrentUser } from "@/lib/current-user";
import { parseDeckRecord } from "@/lib/decks";
import { prisma } from "@/lib/prisma";

export default function BuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading builder…</p>}>
      <BuilderBody searchParams={searchParams} />
    </Suspense>
  );
}

async function BuilderBody({
  searchParams,
}: {
  searchParams: Promise<{ id?: string }>;
}) {
  await connection();
  const user = await getCurrentUser();
  const { id } = await searchParams;
  if (!user) {
    const next = id ? `/builder?id=${id}` : "/builder";
    redirect(`/login?next=${encodeURIComponent(next)}`);
  }

  if (!id) {
    return <DeckBuilder />;
  }

  const record = await prisma.deck.findUnique({ where: { id } });
  if (!record || record.userId !== user.id) {
    notFound();
  }

  const deck = parseDeckRecord(record);
  return (
    <DeckBuilder
      initial={{
        id: deck.id,
        name: deck.name,
        characterId: deck.characterId,
        primarySymbol: deck.primarySymbol,
        main: deck.main,
        side: deck.side,
        isPublic: deck.isPublic,
      }}
    />
  );
}
