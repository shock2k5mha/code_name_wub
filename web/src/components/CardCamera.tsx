"use client";

import { useRef, useState } from "react";
import { useActionState } from "react";
import { createPost, sendMessage, type TradeFormState } from "@/lib/trading-actions";

/**
 * Sale posts include a still from the camera so the other player can see the card.
 * Phones prefer the back camera. A laptop webcam is the fallback.
 */
export function TradePostForm({
  cardId,
  cardName,
  intent,
}: {
  cardId: string;
  cardName: string;
  intent: "sell" | "buy";
}) {
  const [state, action, pending] = useActionState(createPost, {} as TradeFormState);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [proof, setProof] = useState("");
  const [cameraError, setCameraError] = useState("");

  async function openCamera() {
    setCameraError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" } },
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setCameraError("The camera did not open. Allow camera access and try again.");
    }
  }

  function takePhoto() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) {
      setCameraError("Wait for the camera preview, then take the photo.");
      return;
    }
    const scale = Math.min(1, 480 / video.videoWidth);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const context = canvas.getContext("2d");
    if (!context) {
      return;
    }
    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    setProof(canvas.toDataURL("image/jpeg", 0.7));
    for (const track of streamRef.current?.getTracks() ?? []) {
      track.stop();
    }
    streamRef.current = null;
  }

  return (
    <form action={action} className="mt-6 max-w-lg space-y-4">
      <input type="hidden" name="cardId" value={cardId} />
      <input type="hidden" name="intent" value={intent} />
      <input type="hidden" name="proof" value={proof} />
      <p className="text-sm text-zinc-300">
        {intent === "sell" ? "Selling" : "Buying"} {cardName}
      </p>
      <label className="block text-sm text-zinc-300">
        Quantity
        <input
          name="quantity"
          type="number"
          min={1}
          max={12}
          defaultValue={1}
          className="mt-1 w-24 rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-white"
        />
      </label>
      <label className="block text-sm text-zinc-300">
        Price or trade
        <input
          name="priceNote"
          maxLength={80}
          placeholder="15, or trade for a foundation"
          className="mt-1 w-full rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-white"
        />
      </label>
      <label className="block text-sm text-zinc-300">
        Note
        <textarea
          name="note"
          maxLength={280}
          rows={3}
          className="mt-1 w-full rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-white"
        />
      </label>
      {intent === "sell" ? (
        <div className="rounded-xl border border-white/10 p-3">
          <p className="text-sm text-zinc-300">
            Photograph the card you are selling. The picture stays in the private thread.
          </p>
          <video ref={videoRef} autoPlay playsInline muted className="mt-3 aspect-[5/7] w-full max-w-xs rounded-md bg-black" />
          {proof ? (
            // The still is a data URL from this page's camera, not a remote image.
            // eslint-disable-next-line @next/next/no-img-element
            <img src={proof} alt="Photo of the card" className="mt-3 aspect-[5/7] w-full max-w-xs rounded-md object-contain" />
          ) : null}
          <div className="mt-3 flex gap-2">
            <button type="button" onClick={openCamera} className="rounded-md border border-white/15 px-3 py-1.5 text-sm">
              Open camera
            </button>
            <button type="button" onClick={takePhoto} className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950">
              Take photo
            </button>
          </div>
          {cameraError ? <p className="mt-2 text-sm text-red-300">{cameraError}</p> : null}
        </div>
      ) : null}
      {state.error ? <p className="text-sm text-red-300">{state.error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-amber-300 px-4 py-2 text-sm font-semibold text-zinc-950 disabled:opacity-50"
      >
        Post {intent === "sell" ? "sale" : "request"}
      </button>
    </form>
  );
}

export function MessageForm({
  postId,
  withUserId,
}: {
  postId: string;
  withUserId: string;
}) {
  const [state, action, pending] = useActionState(sendMessage, {} as TradeFormState);
  return (
    <form action={action} className="mt-4 space-y-2">
      <input type="hidden" name="postId" value={postId} />
      <input type="hidden" name="withUserId" value={withUserId} />
      <textarea
        name="body"
        required
        maxLength={1000}
        rows={3}
        placeholder="Price, condition, shipping"
        className="w-full rounded-md border border-white/15 bg-zinc-900 px-3 py-2 text-sm text-white"
      />
      {state.error ? <p className="text-sm text-red-300">{state.error}</p> : null}
      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-amber-300 px-3 py-1.5 text-sm font-semibold text-zinc-950 disabled:opacity-50"
      >
        Send
      </button>
    </form>
  );
}
