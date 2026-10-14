/**
 * One trade post and its private thread.
 * Messages stay between the poster and one other player.
 */

import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { MessageForm } from "@/components/CardCamera";
import { getCurrentUser } from "@/lib/current-user";
import { cancelPost, completeTrade } from "@/lib/trading-actions";
import { getPost, threadMessages, threadPartners } from "@/lib/trading";

export default function TradePostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ with?: string }>;
}) {
  return (
    <Suspense fallback={<p className="text-sm text-zinc-500">Loading the post…</p>}>
      <TradeDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

function ProofShot({ src }: { src: string }) {
  return (
    <div className="mt-6">
      <h3 className="text-sm font-semibold text-white">Photo of the card</h3>
      {/* The seller captured this still in the browser. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="Seller's photo of the card" className="mt-2 aspect-[5/7] w-48 rounded-md object-contain" />
    </div>
  );
}

async function TradeDetail({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ with?: string }>;
}) {
  await connection();
  const [{ id }, query, user] = await Promise.all([params, searchParams, getCurrentUser()]);
  const loaded = await getPost(id);
  if (!loaded) {
    notFound();
  }
  const { post, card } = loaded;
  const partners = user?.id === post.userId ? await threadPartners(post.id) : [];
  const withUserId =
    user && user.id !== post.userId
      ? user.id
      : partners.some((partner) => partner.id === query.with)
        ? query.with
        : partners[0]?.id;
  const messages = user && withUserId ? await threadMessages(post.id, withUserId) : [];
  const talkingTo = partners.find((partner) => partner.id === withUserId);
  const canReadThread = Boolean(user && withUserId && (user.id === post.userId || user.id === withUserId));

  return (
    <div>
      <Link href="/trading" className="text-sm text-zinc-400 hover:text-white">
        Back to trading
      </Link>
      <div className="mt-4 flex flex-wrap gap-4">
        {card?.imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={card.imageUrl} alt={card.name} className="aspect-[5/7] w-36 rounded-md bg-black/40 object-contain" />
        ) : null}
        <div>
          <p className="text-xs uppercase tracking-wide text-amber-200">
            {post.intent === "sell" ? "Selling" : "Buying"} · {post.status}
          </p>
          <h1 className="mt-1 text-3xl font-semibold text-white">{card?.name ?? post.cardId}</h1>
          <p className="mt-2 text-sm text-zinc-300">
            ×{post.quantity}
            {post.priceNote ? ` · ${post.priceNote}` : ""}
          </p>
          {post.note ? <p className="mt-2 max-w-xl text-sm text-zinc-400">{post.note}</p> : null}
          <p className="mt-3 text-sm text-zinc-500">
            {post.user.name} · {post.user.reputation} rep
          </p>
        </div>
      </div>

      {user?.id === post.userId && post.status === "open" ? (
        <form action={cancelPost} className="mt-4">
          <input type="hidden" name="postId" value={post.id} />
          <button type="submit" className="text-sm text-zinc-400 hover:text-white">
            Cancel post
          </button>
        </form>
      ) : null}

      <section className="mt-8 max-w-xl">
        <h2 className="text-lg font-semibold text-white">Private messages</h2>
        {!user ? (
          <p className="mt-3 text-sm text-zinc-400">
            <Link href="/login" className="text-amber-200 hover:text-white">
              Sign in
            </Link>{" "}
            to talk about this card.
          </p>
        ) : (
          <>
            {user.id === post.userId && partners.length > 1 ? (
              <ul className="mt-3 flex flex-wrap gap-2 text-sm">
                {partners.map((partner) => (
                  <li key={partner.id}>
                    <Link
                      href={`/trading/${post.id}?with=${partner.id}`}
                      className={partner.id === withUserId ? "text-amber-200" : "text-zinc-400 hover:text-white"}
                    >
                      {partner.name}
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
            {canReadThread ? (
              <ol className="mt-4 space-y-3">
                {messages.length === 0 ? <li className="text-sm text-zinc-500">No messages yet.</li> : null}
                {messages.map((message) => (
                  <li key={message.id} className="rounded-lg border border-white/10 px-3 py-2">
                    <p className="text-xs text-zinc-500">{message.sender.name}</p>
                    <p className="text-sm text-zinc-100">{message.body}</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-zinc-500">Nobody has written in yet.</p>
            )}
            {post.status === "open" && withUserId ? (
              <MessageForm postId={post.id} withUserId={withUserId} />
            ) : null}
            {user.id === post.userId && post.status === "open" && withUserId && messages.length > 0 ? (
              <form action={completeTrade} className="mt-4">
                <input type="hidden" name="postId" value={post.id} />
                <input type="hidden" name="partnerId" value={withUserId} />
                <button type="submit" className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950">
                  Complete trade with {talkingTo?.name ?? "this player"}
                </button>
              </form>
            ) : null}
            {post.intent === "sell" && post.proofData && user.id === post.userId ? (
              <ProofShot src={post.proofData} />
            ) : null}
            {post.intent === "sell" && post.proofData && user.id !== post.userId && messages.length > 0 ? (
              <ProofShot src={post.proofData} />
            ) : null}
            {post.intent === "sell" && post.proofData && user.id !== post.userId && messages.length === 0 ? (
              <p className="mt-4 text-sm text-zinc-500">The seller attached a photo. It appears here after you send a message.</p>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
