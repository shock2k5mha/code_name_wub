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

export function frameClass(type: Card["type"]): string {
  switch (type) {
    case "character":
      return "border-amber-400/80 bg-gradient-to-b from-amber-950 to-zinc-950";
    case "foundation":
      return "border-slate-400/70 bg-gradient-to-b from-slate-800 to-zinc-950";
    case "attack":
      return "border-rose-400/80 bg-gradient-to-b from-rose-950 to-zinc-950";
    case "action":
      return "border-cyan-400/70 bg-gradient-to-b from-cyan-950 to-zinc-950";
    case "asset":
      return "border-violet-400/70 bg-gradient-to-b from-violet-950 to-zinc-950";
    case "backup":
      return "border-orange-400/70 bg-gradient-to-b from-orange-950 to-zinc-950";
    case "arena":
      return "border-emerald-400/70 bg-gradient-to-b from-emerald-950 to-zinc-950";
    case "token":
      return "border-zinc-400/70 bg-gradient-to-b from-zinc-800 to-zinc-950";
  }
}
