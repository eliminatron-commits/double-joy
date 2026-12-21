// Wischen über das Monatsblatt blättert: nach links in den nächsten Monat, nach rechts in den vorigen.
// Nur passive Lauscher; dass der Browser waagerechte Bewegungen nicht selbst nutzt, regelt `touch-action`.

/** Vom linken Rand aus führt dieselbe Bewegung zurück (swipe-back.ts). */
const EDGE = 24;
const DISTANCE = 48;

export function swipeMonth(node: HTMLElement, onswipe: (delta: 1 | -1) => void) {
  let start: { x: number; y: number } | undefined;

  function ontouchstart(event: TouchEvent): void {
    const touch = event.touches[0];
    start =
      event.touches.length === 1 && touch && touch.clientX > EDGE ? { x: touch.clientX, y: touch.clientY } : undefined;
  }

  function ontouchend(event: TouchEvent): void {
    const touch = event.changedTouches[0];
    if (start && touch) {
      const dx = touch.clientX - start.x;
      if (Math.abs(dx) > DISTANCE && Math.abs(dx) > Math.abs(touch.clientY - start.y) * 1.5) onswipe(dx < 0 ? 1 : -1);
    }
    start = undefined;
  }

  node.addEventListener('touchstart', ontouchstart, { passive: true });
  node.addEventListener('touchend', ontouchend, { passive: true });
  return {
    destroy() {
      node.removeEventListener('touchstart', ontouchstart);
      node.removeEventListener('touchend', ontouchend);
    },
  };
}
