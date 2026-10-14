/**
 * Local test decks for the signed-in account and two dummy players.
 * Run from web/: node --env-file=.env scripts/seed-test-decks.mjs
 */
import { randomBytes, scryptSync } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const cards = JSON.parse(readFileSync(new URL("../src/data/cards.json", import.meta.url), "utf8"));
const DUMMY_PASSWORD = "playtest";

function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64);
  return `${salt}:${derived.toString("hex")}`;
}

function byId(id) {
  return cards.find((card) => card.id === id);
}

function shares(card, symbol) {
  return card.symbols?.includes(symbol) || card.attunedSymbols?.includes(symbol);
}

function buildDeck(characterId, name) {
  const character = byId(characterId);
  if (!character || character.type !== "character") {
    throw new Error(`Missing character ${characterId}`);
  }
  const symbol = character.symbols.find((entry) => entry !== "All") ?? character.symbols[0];
  const pool = cards.filter(
    (card) =>
      card.type !== "character" &&
      card.type !== "token" &&
      shares(card, symbol) &&
      card.id !== characterId,
  );
  const main = [];
  let total = 0;
  for (const card of pool) {
    if (total >= 60) break;
    const count = Math.min(4, 60 - total);
    main.push({ id: card.id, count });
    total += count;
  }
  if (total < 60) {
    throw new Error(`${name} only found ${total} cards for ${symbol}`);
  }
  return {
    name,
    characterId,
    primarySymbol: symbol,
    mainJson: JSON.stringify(main),
    sideJson: "[]",
    isPublic: true,
  };
}

async function ensureUser(email, name) {
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return existing;
  return prisma.user.create({
    data: { email, name, passwordHash: hashPassword(DUMMY_PASSWORD) },
  });
}

const kevin = await prisma.user.findFirst({
  where: { OR: [{ email: "shock2k5kid@gmail.com" }, { name: "Shock2k5" }] },
});
const rina = await ensureUser("rina.park@example.com", "Rina Park");
const marco = await ensureUser("marco.diaz@example.com", "Marco Diaz");

const plans = [
  kevin
    ? { user: kevin, deck: buildDeck("mha09-001", "Test: Armored All Might") }
    : null,
  kevin ? { user: kevin, deck: buildDeck("tk802-001", "Test: Alisa Bosconovitch") } : null,
  { user: rina, deck: buildDeck("mha09-002", "Test: Izuku Midoriya") },
  { user: marco, deck: buildDeck("aot01-001", "Test: Annie Leonhart") },
].filter(Boolean);

for (const plan of plans) {
  const already = await prisma.deck.findFirst({
    where: { userId: plan.user.id, name: plan.deck.name },
  });
  if (already) {
    console.log(`kept ${plan.deck.name} for ${plan.user.name}`);
    continue;
  }
  await prisma.deck.create({
    data: { ...plan.deck, userId: plan.user.id },
  });
  console.log(`created ${plan.deck.name} for ${plan.user.name}`);
}

if (!kevin) {
  console.log("Shock2k5 was not in the database, so only the dummy accounts got decks.");
}

await prisma.$disconnect();
