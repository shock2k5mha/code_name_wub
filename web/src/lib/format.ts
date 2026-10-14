/**
 * Display helpers for card tiles. Real cards use imageUrl from UVS Ultra.
 * The color frame still marks the card type.
 */

import type { Card } from "@/lib/types";

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function typeLabel(type: Card["type"]): string {
  return type[0].toUpperCase() + type.slice(1);
}

/** Text color for a card type, used by the builder's ratio. */
export function typeAccent(type: Card["type"]): string {
  switch (type) {
    case "character":
      return "text-amber-300";
    case "foundation":
      return "text-slate-300";
    case "attack":
      return "text-orange-300";
    case "action":
      return "text-cyan-300";
    case "asset":
      return "text-green-300";
    case "backup":
      return "text-purple-300";
    case "arena":
      return "text-emerald-300";
    case "token":
      return "text-zinc-300";
  }
}

/** Background fill for a card-type row in the deck drawer. */
export function typeFill(type: Card["type"]): string {
  switch (type) {
    case "character":
      return "bg-amber-900/90 text-amber-50";
    case "foundation":
      return "bg-slate-700/90 text-slate-50";
    case "attack":
      return "bg-orange-900/90 text-orange-50";
    case "action":
      return "bg-cyan-900/90 text-cyan-50";
    case "asset":
      return "bg-green-900/90 text-green-50";
    case "backup":
      return "bg-purple-900/90 text-purple-50";
    case "arena":
      return "bg-emerald-900/90 text-emerald-50";
    case "token":
      return "bg-zinc-700/90 text-zinc-50";
  }
}

export function frameClass(type: Card["type"]): string {
  switch (type) {
    case "character":
      return "border-amber-400/80 bg-gradient-to-b from-amber-950 to-zinc-950";
    case "foundation":
      return "border-slate-400/70 bg-gradient-to-b from-slate-800 to-zinc-950";
    case "attack":
      return "border-orange-400/80 bg-gradient-to-b from-orange-950 to-zinc-950";
    case "action":
      return "border-cyan-400/70 bg-gradient-to-b from-cyan-950 to-zinc-950";
    case "asset":
      return "border-green-400/70 bg-gradient-to-b from-green-950 to-zinc-950";
    case "backup":
      return "border-purple-400/70 bg-gradient-to-b from-purple-950 to-zinc-950";
    case "arena":
      return "border-emerald-400/70 bg-gradient-to-b from-emerald-950 to-zinc-950";
    case "token":
      return "border-zinc-400/70 bg-gradient-to-b from-zinc-800 to-zinc-950";
  }
}
