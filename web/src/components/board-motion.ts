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

export type CardFrame = { rect: DOMRect; zone: string };

export function captureFrames(): Map<string, CardFrame> {
  const frames = new Map<string, CardFrame>();
  document.querySelectorAll<HTMLElement>("[data-uid]").forEach((node) => {
    const uid = node.dataset.uid;
    if (uid) {
      frames.set(uid, { rect: node.getBoundingClientRect(), zone: node.dataset.zone ?? "" });
    }
  });
  return frames;
}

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

/** Slides cards from their previous spot. New cards deal in from that seat's deck. */
export function animateFlight(previous: Map<string, CardFrame>): number {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    return 0;
  }
  const nodes = [...document.querySelectorAll<HTMLElement>("[data-uid]")];
  const newcomers: HTMLElement[] = [];
  let count = 0;
  for (const node of nodes) {
    const uid = node.dataset.uid;
    const from = uid ? previous.get(uid) : undefined;
    if (!from) {
      newcomers.push(node);
      continue;
    }
    const box = node.getBoundingClientRect();
    const dx = from.rect.left - box.left;
    const dy = from.rect.top - box.top;
    if (Math.hypot(dx, dy) < 4) {
      continue;
    }
    if (from.zone !== (node.dataset.zone ?? "")) {
      fly(node, dx, dy);
    } else {
      slide(node, dx, dy);
    }
    count += 1;
  }
  if (newcomers.length > 0 && newcomers.length <= 4) {
    for (const node of newcomers) {
      dealIn(node);
      count += 1;
    }
  }
  return count;
}

function slide(node: HTMLElement, dx: number, dy: number) {
  cancelFlight(node);
  node.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "translate(0px, 0px)" }], {
    duration: 180,
    easing: "ease-out",
  });
}

function fly(node: HTMLElement, dx: number, dy: number) {
  cancelFlight(node);
  const distance = Math.hypot(dx, dy);
  const lift = Math.min(56, 18 + distance * 0.08);
  const tilt = dx >= 0 ? -8 : 8;
  node.style.zIndex = "40";
  const animation = node.animate(
    [
      {
        transform: `translate(${dx}px, ${dy}px) rotate(${tilt}deg) scale(1.04)`,
        filter: "drop-shadow(0 16px 14px rgba(0,0,0,.55))",
      },
      {
        transform: `translate(${dx * 0.42}px, ${dy * 0.42 - lift}px) rotate(${-tilt / 2}deg) scale(1.16)`,
        filter: "drop-shadow(0 28px 18px rgba(0,0,0,.45))",
        offset: 0.58,
      },
      {
        transform: "translate(0px, 0px) rotate(0deg) scale(1)",
        filter: "drop-shadow(0 0 0 transparent)",
      },
    ],
    { duration: Math.min(640, Math.max(380, distance * 0.42)), easing: "cubic-bezier(.18,.85,.28,1)" },
  );
  animation.onfinish = () => {
    node.style.zIndex = "";
  };
}

function dealIn(node: HTMLElement) {
  cancelFlight(node);
  const seat = node.dataset.seat;
  const deck = seat != null ? document.querySelector<HTMLElement>(`[data-deck="${seat}"]`) : null;
  const box = node.getBoundingClientRect();
  const origin = deck?.getBoundingClientRect();
  const dx = origin ? origin.left - box.left : 0;
  const dy = origin ? origin.top - box.top : -24;
  node.style.zIndex = "40";
  const animation = node.animate(
    [
      { transform: `translate(${dx}px, ${dy}px) scale(0.45) rotateY(70deg)`, opacity: 0.15 },
      { transform: "translate(0px, -10px) scale(1.08) rotateY(0deg)", opacity: 1, offset: 0.72 },
      { transform: "translate(0px, 0px) scale(1) rotateY(0deg)", opacity: 1 },
    ],
    { duration: 460, easing: "cubic-bezier(.16,.84,.32,1)" },
  );
  animation.onfinish = () => {
    node.style.zIndex = "";
  };
}

function cancelFlight(node: HTMLElement) {
  for (const animation of node.getAnimations()) {
    const name = "animationName" in animation ? animation.animationName : "";
    if (name) {
      continue;
    }
    animation.cancel();
  }
}

function signed(value: number): string {
  return value > 0 ? `+${value}` : `${value}`;
}
