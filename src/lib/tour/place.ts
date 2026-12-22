export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Size {
  w: number;
  h: number;
}
export interface Placement {
  /** Top left of Buddy and his card. */
  x: number;
  y: number;
  /** The lit area. Null when there is nothing to light. */
  hole: Box | null;
  /** Which end of the card Buddy stands on, and so which way he looks: toward the lit area. */
  buddy: "left" | "right";
}

const EDGE = 12;
const GAP = 18;
const PAD = 8;
/** Less light than this doesn't show what the part is. */
const SLIVER = 120;
/** Narrower than this the card sits along the bottom of the screen. */
const PHONE = 768;

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(Math.max(lo, hi), v));

/**
 * Where Buddy's card goes: beside the lit part when there is room, else under or over it, else along the bottom with
 * the light stopping above the card. `lift` is how much of `size` is Buddy standing on top of the card.
 */
export function placeTour(target: Box | null, view: Size, size: Size, lift: number): Placement {
  if (!target) return { x: (view.w - size.w) / 2, y: Math.max(EDGE, (view.h - size.h) / 2), hole: null, buddy: "left" };

  const left = clamp(target.x - PAD, 4, view.w);
  const top = clamp(target.y - PAD, 4, view.h);
  const right = clamp(target.x + target.w + PAD, left, view.w - 4);
  const bottom = clamp(target.y + target.h + PAD, top, view.h - 4);
  const hole = { x: left, y: top, w: right - left, h: bottom - top };
  const alongX = clamp(left + hole.w / 2 - size.w / 2, EDGE, view.w - EDGE - size.w);
  const alongY = clamp(top + hole.h / 2 - size.h / 2, EDGE, view.h - EDGE - size.h);

  if (view.w >= PHONE) {
    if (right + GAP + size.w <= view.w - EDGE) return { x: right + GAP, y: alongY, hole, buddy: "left" };
    if (left - GAP - size.w >= EDGE) return { x: left - GAP - size.w, y: alongY, hole, buddy: "right" };
  }
  if (bottom + GAP + size.h <= view.h - EDGE) return { x: alongX, y: bottom + GAP, hole, buddy: "left" };
  if (top - GAP - size.h >= EDGE) return { x: alongX, y: top - GAP - size.h, hole, buddy: "left" };

  const y = Math.max(EDGE, view.h - EDGE - size.h);
  const x = (view.w - size.w) / 2;
  const lit = Math.max(0, Math.min(bottom, y + lift - GAP / 2) - top);
  // A page too short to scroll can leave the part behind the card. Then the card goes to the top instead.
  const under = EDGE + size.h + GAP / 2;
  const from = Math.max(top, under);
  if (lit < SLIVER && bottom - from > lit) return { x, y: EDGE, hole: { ...hole, y: from, h: bottom - from }, buddy: "left" };
  return { x, y, hole: { ...hole, h: lit }, buddy: "left" };
}

/** How far to scroll so the target can be seen: centred when it fits, else from its top. */
export function scrollFor(target: Box, view: Size, scrollY: number, max: number): number {
  const phone = view.w < PHONE;
  const top = phone || target.h > view.h - 160 ? 20 : (view.h - target.h) / 2;
  return clamp(scrollY + target.y - top, 0, max);
}
