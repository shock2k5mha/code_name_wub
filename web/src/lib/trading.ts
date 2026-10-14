/**
 * Collection, public sell/buy posts, and the private thread on each post.
 * Card names come from the catalog. Reputation lives on the user.
 */

import { getCard } from "@/lib/cards";
import { prisma } from "@/lib/prisma";

export type TradeIntent = "sell" | "buy";

export type TradeListing = {
  id: string;
  cardId: string;
  cardName: string;
  imageUrl?: string;
  intent: TradeIntent;
  quantity: number;
  note: string;
  priceNote: string;
  status: string;
  hasProof: boolean;
  createdAt: Date;
  sellerId: string;
  sellerName: string;
  sellerReputation: number;
};

export type OwnedCopy = {
  cardId: string;
  cardName: string;
  imageUrl?: string;
  quantity: number;
};

function asIntent(value: string): TradeIntent {
  return value === "buy" ? "buy" : "sell";
}

export async function listOpenPosts(query: string, intent: TradeIntent | "all"): Promise<TradeListing[]> {
  const posts = await prisma.tradePost.findMany({
    where: {
      status: "open",
      ...(intent === "all" ? {} : { intent }),
    },
    include: { user: { select: { id: true, name: true, reputation: true } } },
    orderBy: { createdAt: "desc" },
    take: 80,
  });
  const needle = query.trim().toLowerCase();
  return posts.flatMap((post) => {
    const card = getCard(post.cardId);
    const name = card?.name ?? post.cardId;
    if (needle && !name.toLowerCase().includes(needle)) {
      return [];
    }
    return [
      {
        id: post.id,
        cardId: post.cardId,
        cardName: name,
        imageUrl: card?.imageUrl,
        intent: asIntent(post.intent),
        quantity: post.quantity,
        note: post.note,
        priceNote: post.priceNote,
        status: post.status,
        hasProof: Boolean(post.proofData),
        createdAt: post.createdAt,
        sellerId: post.user.id,
        sellerName: post.user.name,
        sellerReputation: post.user.reputation,
      },
    ];
  });
}

export async function listOwned(userId: string): Promise<OwnedCopy[]> {
  const rows = await prisma.ownedCard.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
  });
  return rows.map((row) => {
    const card = getCard(row.cardId);
    return {
      cardId: row.cardId,
      cardName: card?.name ?? row.cardId,
      imageUrl: card?.imageUrl,
      quantity: row.quantity,
    };
  });
}

export async function getPost(id: string) {
  const post = await prisma.tradePost.findUnique({
    where: { id },
    include: { user: { select: { id: true, name: true, reputation: true } } },
  });
  if (!post) {
    return null;
  }
  const card = getCard(post.cardId);
  return { post, card };
}

export async function threadPartners(postId: string): Promise<{ id: string; name: string; reputation: number }[]> {
  const rows = await prisma.tradeMessage.findMany({
    where: { postId },
    distinct: ["withUserId"],
    select: { withUserId: true },
  });
  if (rows.length === 0) {
    return [];
  }
  return prisma.user.findMany({
    where: { id: { in: rows.map((row) => row.withUserId) } },
    select: { id: true, name: true, reputation: true },
    orderBy: { name: "asc" },
  });
}

export async function threadMessages(postId: string, withUserId: string) {
  return prisma.tradeMessage.findMany({
    where: { postId, withUserId },
    include: { sender: { select: { id: true, name: true } } },
    orderBy: { createdAt: "asc" },
  });
}
