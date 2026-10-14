/**
 * The signed-in account, or null. Call this from server code that needs
 * the user id (the deck save will). Do not import it from a Client Component.
 */

import "server-only";
import { prisma } from "@/lib/prisma";
import { readSessionUserId } from "@/lib/session";

export type CurrentUser = {
  id: string;
  name: string;
  email: string;
  reputation: number;
  createdAt: Date;
};

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const userId = await readSessionUserId();
  if (!userId) {
    return null;
  }
  return prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, email: true, reputation: true, createdAt: true },
  });
}
