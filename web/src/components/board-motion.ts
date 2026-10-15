import { attackNumbers, type GameState, type Seat } from "@/lib/game/engine";

export type BoardEffect =
  | { kind: "stats"; uid: string; speed: number; damage: number }
  | { kind: "health"; seat: Seat; delta: number };

export type Floater = {
  id: number;
  text: string;
  x: number;
  y: number;
  tone: "buff" | "heal" | "hit";
  uid?: string;
  seat?: Seat;
};

let floaterId = 1;

export function deriveEffects(previous: GameState, next: GameState): BoardEffect[] {
  const effects: BoardEffect[] = [];
  for (const seat of [0, 1] as const) {
    const delta = next.players[seat].health - previous.players[seat].health;
    if (delta !== 0) {
      effects.push({ kind: "health", seat, delta });
    }
  }
  if (previous.attackUid && previous.attackUid === next.attackUid) {
    const before = attackNumbers(previous);
    const after = attackNumbers(next);
    if (before && after) {
      const speed = after.speed - before.speed;
      const damage = after.damage - before.damage;
      if (speed !== 0 || damage !== 0) {
        effects.push({ kind: "stats", uid: previous.attackUid, speed, damage });
      }
    }
  }
  return effects;
}

export function placeFloaters(effects: BoardEffect[]): Floater[] {
  const placed: Floater[] = [];
  for (const effect of effects) {
    const anchor =
      effect.kind === "health"
        ? document.querySelector<HTMLElement>(`[data-character="${effect.seat}"]`)
        : document.querySelector<HTMLElement>(`[data-uid="${effect.uid}"]`);
    if (!anchor) {
      continue;
    }
    const box = anchor.getBoundingClientRect();
    if (effect.kind === "health") {
      placed.push({
        id: floaterId++,
        text: effect.delta > 0 ? `+${effect.delta}` : `${effect.delta}`,
        x: box.left + box.width / 2,
        y: box.top + 8,
        tone: effect.delta > 0 ? "heal" : "hit",
        seat: effect.seat,
      });
      continue;
    }
    const parts: string[] = [];
    if (effect.speed !== 0) {
      parts.push(`${signed(effect.speed)} speed`);
    }
    if (effect.damage !== 0) {
      parts.push(`${signed(effect.damage)} damage`);
    }
    placed.push({
      id: floaterId++,
      text: parts.join("  "),
      x: box.left + box.width / 2,
      y: box.top,
      tone: "buff",
      uid: effect.uid,
    });
  }
  return placed;
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}
