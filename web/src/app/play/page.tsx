import { Suspense } from "react";
import { connection } from "next/server";
import { PlayTable, type SavedDeck } from "@/components/PlayTable";
import { getCard } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";
import { listDecksForUser } from "@/lib/decks";

export default function PlayPage() {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading decks…</p>}>
      <PlayStart />
    </Suspense>
  );
}

async function PlayStart() {
  await connection();
  const user = await getCurrentUser();
  const records = user ? await listDecksForUser(user.id) : [];
  const decks: SavedDeck[] = records.map((deck) => {
    const character = deck.characterId ? getCard(deck.characterId) : undefined;
    return {
      id: deck.id,
      name: deck.name,
      characterId: character?.type === "character" ? character.id : "",
      characterName: character?.type === "character" ? character.name : "",
      imageUrl: character?.type === "character" ? character.imageUrl : "",
      main: deck.main,
    };
  });
  return <PlayTable decks={decks} signedIn={Boolean(user)} />;
}
