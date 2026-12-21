// Wischen vom linken Rand führt zurück, wie in jeder iPhone-App. Die installierte App hat keinen
// Browserverlauf, deshalb bringt iOS die Geste hier nicht selbst mit.

const EDGE = 24;
const DISTANCE = 64;

export function swipeBack(node: HTMLElement, onback: (() => void) | undefined) {
  let action = onback;
  let start: { x: number; y: number } | undefined;

  function ontouchstart(event: TouchEvent): void {
    const touch = event.touches[0];
    // Formulare liegen im DOM innerhalb der Seite: Ein Wischen dort darf sie nicht samt Eingaben schließen.
    const inDialog = (event.target as Element).closest('dialog') !== null;
    start =
      action && !inDialog && event.touches.length === 1 && touch && touch.clientX <= EDGE
        ? { x: touch.clientX, y: touch.clientY }
        : undefined;
  }

  function ontouchend(event: TouchEvent): void {
    const touch = event.changedTouches[0];
    if (start && touch) {
      const dx = touch.clientX - start.x;
      if (dx > DISTANCE && dx > Math.abs(touch.clientY - start.y) * 1.5) action?.();
    }
    start = undefined;
  }

  node.addEventListener('touchstart', ontouchstart, { passive: true });
  node.addEventListener('touchend', ontouchend, { passive: true });
  return {
    update(next: (() => void) | undefined) {
      action = next;
    },
    destroy() {
      node.removeEventListener('touchstart', ontouchstart);
      node.removeEventListener('touchend', ontouchend);
    },
  };
}
