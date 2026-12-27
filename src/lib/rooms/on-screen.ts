/** Tiles just past the edge already move, so none starts in view. */
const MARGIN = "80px";

let observer: IntersectionObserver | null = null;

/**
 * Ref for a tile: marks it `data-off` while it is off the screen, where its animations hold still (rooms.css). A full room has more than
 * twenty tiles with several animations each. The browser works on all of them in every frame Buddy moves, also on those no one sees.
 */
export function pauseOffScreen(tile: HTMLElement | null) {
  if (!tile) return;
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) e.target.toggleAttribute("data-off", !e.isIntersecting);
    },
    { rootMargin: MARGIN },
  );
  const seen = observer;
  seen.observe(tile);
  return () => seen.unobserve(tile);
}
