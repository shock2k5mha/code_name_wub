"use server";

/**
 * Collection edits, sell/buy posts, private messages, and completed trades.
 * A completed trade gives both people +1 reputation.
 */

import { redirect } from "next/navigation";
import { getCard } from "@/lib/cards";
import { getCurrentUser } from "@/lib/current-user";
import { prisma } from "@/lib/prisma";

export type TradeFormState = { error?: string };

function text(formData: FormData, key: string): string {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function quantityOf(formData: FormData): number | null {
  const raw = Number(text(formData, "quantity"));
  if (!Number.isInteger(raw) || raw < 1 || raw > 12) {
    return null;
  }
  return raw;
}

export async function addOwned(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const cardId = text(formData, "cardId");
  if (!getCard(cardId)) {
    redirect("/trading?tab=collection");
  }
  await prisma.ownedCard.upsert({
    where: { userId_cardId: { userId: user.id, cardId } },
    create: { userId: user.id, cardId, quantity: 1 },
    update: { quantity: { increment: 1 } },
  });
  redirect("/trading?tab=collection");
}

export async function createPost(
  _state: TradeFormState,
  formData: FormData,
): Promise<TradeFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Sign in to post a card." };
  }
  const cardId = text(formData, "cardId");
  const intent = text(formData, "intent");
  const note = text(formData, "note");
  const priceNote = text(formData, "priceNote");
  const quantity = quantityOf(formData);
  const proof = text(formData, "proof");
  if (!getCard(cardId) || (intent !== "sell" && intent !== "buy")) {
    return { error: "Choose a card from the catalog." };
  }
  if (quantity == null) {
    return { error: "Quantity has to be from 1 to 12." };
  }
  if (note.length > 280 || priceNote.length > 80) {
    return { error: "Shorten the note or the price." };
  }
  if (intent === "sell") {
    if (!proof.startsWith("data:image/jpeg;base64,")) {
      return { error: "Take a photo of the card before posting a sale." };
    }
    if (proof.length > 200_000) {
      return { error: "That photo is too large. Hold the card closer and try again." };
    }
    const owned = await prisma.ownedCard.findUnique({
      where: { userId_cardId: { userId: user.id, cardId } },
    });
    if (!owned || owned.quantity < quantity) {
      return { error: "Add the card to your collection before selling it." };
    }
  }

  const post = await prisma.tradePost.create({
    data: {
      userId: user.id,
      cardId,
      intent,
      quantity,
      note,
      priceNote,
      proofData: intent === "sell" ? proof : null,
    },
    select: { id: true },
  });
  redirect(`/trading/${post.id}`);
}

export async function sendMessage(
  _state: TradeFormState,
  formData: FormData,
): Promise<TradeFormState> {
  const user = await getCurrentUser();
  if (!user) {
    return { error: "Sign in to send a message." };
  }
  const postId = text(formData, "postId");
  const body = text(formData, "body");
  const requestedWith = text(formData, "withUserId");
  if (body.length < 1 || body.length > 1000) {
    return { error: "Write a message up to 1000 characters." };
  }
  const post = await prisma.tradePost.findUnique({ where: { id: postId } });
  if (!post || post.status !== "open") {
    return { error: "That post is no longer open." };
  }
  const withUserId = user.id === post.userId ? requestedWith : user.id;
  if (!withUserId || withUserId === post.userId) {
    return { error: "Choose who you are writing to." };
  }
  if (user.id === post.userId) {
    const existing = await prisma.tradeMessage.findFirst({
      where: { postId, withUserId },
      select: { id: true },
    });
    if (!existing) {
      return { error: "Wait for them to start the conversation." };
    }
  }
  await prisma.tradeMessage.create({
    data: { postId, withUserId, senderId: user.id, body },
  });
  const query = user.id === post.userId ? `?with=${withUserId}` : "";
  redirect(`/trading/${postId}${query}`);
}

export async function completeTrade(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const postId = text(formData, "postId");
  const partnerId = text(formData, "partnerId");
  const post = await prisma.tradePost.findUnique({ where: { id: postId } });
  if (!post || post.userId !== user.id || post.status !== "open") {
    redirect(post ? `/trading/${postId}` : "/trading");
  }
  if (!partnerId || partnerId === user.id) {
    redirect(`/trading/${postId}`);
  }
  const talked = await prisma.tradeMessage.findFirst({
    where: { postId, withUserId: partnerId },
    select: { id: true },
  });
  if (!talked) {
    redirect(`/trading/${postId}?with=${partnerId}`);
  }
  const partner = await prisma.user.findUnique({ where: { id: partnerId }, select: { id: true } });
  if (!partner) {
    redirect(`/trading/${postId}`);
  }

  await prisma.$transaction(async (tx) => {
    await tx.tradePost.update({
      where: { id: postId },
      data: { status: "completed", partnerId, completedAt: new Date() },
    });
    await tx.user.update({ where: { id: user.id }, data: { reputation: { increment: 1 } } });
    await tx.user.update({ where: { id: partnerId }, data: { reputation: { increment: 1 } } });
    if (post.intent === "sell") {
      const owned = await tx.ownedCard.findUnique({
        where: { userId_cardId: { userId: user.id, cardId: post.cardId } },
      });
      if (owned) {
        const next = owned.quantity - post.quantity;
        if (next <= 0) {
          await tx.ownedCard.delete({ where: { id: owned.id } });
        } else {
          await tx.ownedCard.update({ where: { id: owned.id }, data: { quantity: next } });
        }
      }
      await tx.ownedCard.upsert({
        where: { userId_cardId: { userId: partnerId, cardId: post.cardId } },
        create: { userId: partnerId, cardId: post.cardId, quantity: post.quantity },
        update: { quantity: { increment: post.quantity } },
      });
    } else {
      await tx.ownedCard.upsert({
        where: { userId_cardId: { userId: user.id, cardId: post.cardId } },
        create: { userId: user.id, cardId: post.cardId, quantity: post.quantity },
        update: { quantity: { increment: post.quantity } },
      });
    }
  });
  redirect(`/trading/${postId}?with=${partnerId}`);
}

export async function cancelPost(formData: FormData) {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  const postId = text(formData, "postId");
  await prisma.tradePost.updateMany({
    where: { id: postId, userId: user.id, status: "open" },
    data: { status: "cancelled" },
  });
  redirect(`/trading/${postId}`);
}
