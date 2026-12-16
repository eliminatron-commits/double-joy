// Ziehen per Griff (E13): eigene Umsetzung auf Pointer Events, erprobt in Chromium mit echter
// Touch-Eingabe und in WebKit. Die Regeln dahinter:
// - Aufgenommen wird nur über einen Griff mit festem `touch-action: none` (im CSS, nie zur Laufzeit
//   geändert): iOS entscheidet beim Aufsetzen des Fingers, ob gescrollt wird; was danach kommt, zählt nicht.
// - Kein setPointerCapture: Touch-Zeiger sind ohnehin an das Ziel des pointerdown gebunden, und
//   nachgebildete Ereignisse in WebKit-Tests lassen sich nicht einfangen.
// - Das Ziel unter dem Finger liefert document.elementFromPoint (der Chip lässt Treffer durch).
// - Die nicht passiven Touch-Listener hängen ab dem Einbinden am Container: WebKit ignoriert
//   preventDefault aus Listenern, die erst während einer Geste dazukommen.
// - Je Bild bewegt sich nur der Chip; nichts hängt von der Länge der Listen ab.

/** Auf diese Elemente und ihre Attribute stützt sich das Ziehen. */
export const DRAG_ITEM = '[data-drag-id]';
export const DRAG_HANDLE = '[data-drag-handle]';
export const DROP_TARGET = '[data-drop-id]';

/** Breite der Zone am oberen und unteren Rand des Scrollbereichs, in der automatisch gescrollt wird. */
export const EDGE_PX = 56;
/** Höchste Scrollstrecke je Bild. */
export const MAX_EDGE_STEP = 24;
/** Erst nach dieser Strecke scrollt der Rand mit, damit ein Griff am Rand nicht sofort losläuft. */
export const ARM_DISTANCE = 24;
/** Abstand des Chips über dem Finger, damit der Finger den Namen nicht verdeckt. */
export const CHIP_GAP = 28;
/** Nach dem Loslassen wird so lange kein Tippen ausgelöst. */
const SUPPRESS_CLICK_MS = 350;

export type DragPhase = 'idle' | 'dragging';

/**
 * Scrollschritt für ein Bild: negativ nahe dem oberen Rand, positiv nahe dem unteren, sonst 0.
 * Je näher am Rand, desto schneller, höchstens MAX_EDGE_STEP.
 */
export function edgeScrollStep(y: number, top: number, bottom: number, edge = EDGE_PX): number {
  if (bottom - top <= edge * 2) return 0;
  if (y < top + edge) return -Math.min(MAX_EDGE_STEP, Math.ceil((top + edge - y) / 4));
  if (y > bottom - edge) return Math.min(MAX_EDGE_STEP, Math.ceil((y - (bottom - edge)) / 4));
  return 0;
}

/**
 * Lage des Namens-Chips: mittig über dem Finger, seitlich im Bildschirm gehalten. Ist über dem
 * Finger kein Platz, rutscht er darunter.
 */
export function chipPosition(
  x: number,
  y: number,
  width: number,
  height: number,
  viewportWidth: number,
  margin = 8,
): { left: number; top: number } {
  const left = Math.max(margin, Math.min(x - width / 2, viewportWidth - width - margin));
  const above = y - CHIP_GAP - height;
  return { left, top: above >= margin ? above : y + CHIP_GAP };
}

export interface DragOptions {
  /** Der Gast mit dieser Kennung wurde auf dem Ziel mit dieser Kennung abgelegt. */
  onDrop(itemId: string, dropId: string): void;
  /** Ein Zieh-Vorgang beginnt. */
  onStart?(itemId: string): void;
  /** Ein Zieh-Vorgang ist vorbei (nach onDrop oder nach einem Abbruch). */
  onEnd?(): void;
}

export interface Drag {
  /** Svelte-Attachment für den Container, der Griffe und Ziele enthält. */
  attach(node: HTMLElement): () => void;
  readonly phase: DragPhase;
}

export function createDrag(options: DragOptions): Drag {
  let phase: DragPhase = 'idle';
  let root: HTMLElement | null = null;
  let pointerId = -1;
  let item: HTMLElement | null = null;
  let itemId = '';
  /** Ablagefläche, auf der der Griff aufgenommen wurde. */
  let originDropId: string | undefined;
  let chip: HTMLElement | null = null;
  let chipWidth = 0;
  let chipHeight = 0;
  let over: HTMLElement | null = null;
  let scroller: HTMLElement | null = null;
  let scrollTop = 0;
  let scrollBottom = 0;
  let scrollArmed = false;
  let frame = 0;
  let startX = 0;
  let startY = 0;
  let x = 0;
  let y = 0;
  let suppressClickUntil = 0;

  function hitTest(): HTMLElement | null {
    const target = document.elementFromPoint(x, y)?.closest<HTMLElement>(DROP_TARGET) ?? null;
    return target && root?.contains(target) ? target : null;
  }

  function place(): void {
    if (!chip) return;
    const { left, top } = chipPosition(x, y, chipWidth, chipHeight, window.innerWidth);
    chip.style.transform = `translate3d(${left}px, ${top}px, 0)`;
  }

  function tick(): void {
    frame = requestAnimationFrame(tick);
    place();
    const target = hitTest();
    if (target !== over) {
      over?.removeAttribute('data-drag-over');
      over = target;
      over?.setAttribute('data-drag-over', '');
    }
    if (scrollArmed && scroller) {
      const step = edgeScrollStep(y, scrollTop, scrollBottom);
      if (step !== 0) scroller.scrollTop += step;
    }
  }

  function onPointerMove(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return;
    x = event.clientX;
    y = event.clientY;
    if (!scrollArmed && Math.hypot(x - startX, y - startY) > ARM_DISTANCE) scrollArmed = true;
  }

  function onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return;
    x = event.clientX;
    y = event.clientY;
    const dropId = hitTest()?.dataset.dropId;
    const id = itemId;
    const origin = originDropId;
    finish();
    // Zurück auf den Ursprung (oder nur angetippt) ist ein Abbruch: Hätte das andere Gerät den Gast
    // inzwischen umgesetzt, bräche ein Schreiben dessen Änderung ohne Absicht des Nutzers.
    if (dropId !== undefined && dropId !== origin) options.onDrop(id, dropId);
    options.onEnd?.();
  }

  // Der Browser hat die Geste übernommen (Systemgeste, Anruf …): abbrechen.
  function onPointerCancel(event: PointerEvent): void {
    if (event.pointerId !== pointerId) return;
    cancel();
  }

  function onVisibility(): void {
    if (document.hidden) cancel();
  }

  function cancel(): void {
    if (phase === 'idle') return;
    finish();
    options.onEnd?.();
  }

  function finish(): void {
    cancelAnimationFrame(frame);
    window.removeEventListener('pointermove', onPointerMove, true);
    window.removeEventListener('pointerup', onPointerUp, true);
    window.removeEventListener('pointercancel', onPointerCancel, true);
    document.removeEventListener('visibilitychange', onVisibility);
    chip?.remove();
    chip = null;
    over?.removeAttribute('data-drag-over');
    over = null;
    item?.removeAttribute('data-drag-origin');
    item = null;
    scroller = null;
    pointerId = -1;
    phase = 'idle';
    suppressClickUntil = performance.now() + SUPPRESS_CLICK_MS;
  }

  function onPointerDown(event: PointerEvent): void {
    if (phase !== 'idle' || !event.isPrimary || event.button !== 0) return;
    const handle = (event.target as Element | null)?.closest(DRAG_HANDLE);
    const row = handle?.closest<HTMLElement>(DRAG_ITEM);
    if (!row || !root?.contains(row)) return;
    // Keine Textauswahl und kein Fokuswechsel durch den Griff.
    event.preventDefault();

    phase = 'dragging';
    item = row;
    itemId = row.dataset.dragId ?? '';
    originDropId = row.closest<HTMLElement>(DROP_TARGET)?.dataset.dropId;
    pointerId = event.pointerId;
    startX = x = event.clientX;
    startY = y = event.clientY;
    scrollArmed = false;
    scroller = row.closest<HTMLElement>('[data-scroll]');
    if (scroller) {
      const rect = scroller.getBoundingClientRect();
      scrollTop = rect.top;
      scrollBottom = rect.bottom;
    }

    chip = document.createElement('div');
    chip.className = 'drag-chip';
    chip.setAttribute('aria-hidden', 'true');
    chip.textContent = row.dataset.dragLabel ?? '';
    document.body.append(chip);
    chipWidth = chip.offsetWidth;
    chipHeight = chip.offsetHeight;
    place();
    row.setAttribute('data-drag-origin', '');

    window.addEventListener('pointermove', onPointerMove, true);
    window.addEventListener('pointerup', onPointerUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    document.addEventListener('visibilitychange', onVisibility);
    options.onStart?.(itemId);
    frame = requestAnimationFrame(tick);
  }

  // Während des Ziehens scrollt nichts; der Griff verhindert das schon, dies ist die zweite Sicherung.
  function onTouchMove(event: TouchEvent): void {
    if (phase === 'dragging' && event.cancelable) event.preventDefault();
  }

  // Das Loslassen nach einem Ziehen ist kein Tippen.
  function onTouchEnd(event: TouchEvent): void {
    if (performance.now() < suppressClickUntil && event.cancelable) event.preventDefault();
  }

  function onClickCapture(event: MouseEvent): void {
    if (performance.now() < suppressClickUntil) {
      event.preventDefault();
      event.stopPropagation();
    }
  }

  function onBlockedDefault(event: Event): void {
    if (phase !== 'idle') event.preventDefault();
  }

  return {
    attach(node: HTMLElement): () => void {
      root = node;
      node.addEventListener('pointerdown', onPointerDown);
      node.addEventListener('touchmove', onTouchMove, { passive: false });
      node.addEventListener('touchend', onTouchEnd, { passive: false });
      window.addEventListener('click', onClickCapture, true);
      document.addEventListener('contextmenu', onBlockedDefault);
      document.addEventListener('selectstart', onBlockedDefault);
      return () => {
        if (phase !== 'idle') finish();
        node.removeEventListener('pointerdown', onPointerDown);
        node.removeEventListener('touchmove', onTouchMove);
        node.removeEventListener('touchend', onTouchEnd);
        window.removeEventListener('click', onClickCapture, true);
        document.removeEventListener('contextmenu', onBlockedDefault);
        document.removeEventListener('selectstart', onBlockedDefault);
        root = null;
      };
    },
    get phase() {
      return phase;
    },
  };
}
