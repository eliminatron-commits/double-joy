// Touch-Eingabe für das Ziehen im Tischplan, auf zwei Wegen (erprobt in spikes/drag):
// - echt über CDP (Input.dispatchTouchEvent): nur Chromium, prüft Scrollen und Gestenentscheid
//   des Browsers mit;
// - nachgebildet aus der Seite heraus: Pointer Events mit pointerType "touch" plus passende
//   Touch Events. Läuft auch in WebKit, prüft aber nur die Zustandsmaschine und die Treffer der
//   App, nicht das native Scrollen.
import type { JSHandle, Locator, Page } from '@playwright/test';

export interface Point {
  x: number;
  y: number;
}

export async function center(locator: Locator): Promise<Point> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Element ohne Box');
  return { x: Math.round(box.x + box.width / 2), y: Math.round(box.y + box.height / 2) };
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function lerp(from: Point, to: Point, step: number, steps: number): Point {
  return { x: from.x + ((to.x - from.x) * step) / steps, y: from.y + ((to.y - from.y) * step) / steps };
}

// ───────────────────────────── echt (Chromium, CDP) ─────────────────────────────

export interface RealTouch {
  start(point: Point): Promise<void>;
  move(point: Point): Promise<void>;
  moveTo(from: Point, to: Point, steps?: number, stepMs?: number): Promise<void>;
  end(): Promise<void>;
  cancel(): Promise<void>;
  /** Finger auf, in Schritten zum Ziel, loslassen. */
  drag(from: Point, to: Point, steps?: number): Promise<void>;
  /** Schnelles Wischen. */
  swipe(from: Point, to: Point, steps?: number, stepMs?: number): Promise<void>;
}

export async function realTouch(page: Page): Promise<RealTouch> {
  const cdp = await page.context().newCDPSession(page);
  const send = async (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', points: Point[]): Promise<void> => {
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: points.map((point) => ({ x: point.x, y: point.y, id: 1, radiusX: 10, radiusY: 10, force: 1 })),
    });
  };
  const touch: RealTouch = {
    start: (point) => send('touchStart', [point]),
    move: (point) => send('touchMove', [point]),
    async moveTo(from, to, steps = 12, stepMs = 16) {
      for (let step = 1; step <= steps; step += 1) {
        await send('touchMove', [lerp(from, to, step, steps)]);
        await sleep(stepMs);
      }
    },
    end: () => send('touchEnd', []),
    cancel: () => send('touchCancel', []),
    async drag(from, to, steps = 12) {
      await send('touchStart', [from]);
      await sleep(30);
      await touch.moveTo(from, to, steps);
      await sleep(50);
      await send('touchEnd', []);
    },
    async swipe(from, to, steps = 8, stepMs = 12) {
      await send('touchStart', [from]);
      await touch.moveTo(from, to, steps, stepMs);
      await send('touchEnd', []);
    },
  };
  return touch;
}

// ───────────────────────────── nachgebildet (WebKit und Chromium) ─────────────────────────────

type SynthType = 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel';

interface SynthState {
  fire(type: SynthType, x: number, y: number): { pointerPrevented: boolean; touchPrevented: boolean | null };
}

export interface SynthTouch {
  down(point: Point): Promise<void>;
  /** Liefert, ob die letzte touchmove-Bewegung vom Scrollen abgehalten wurde. */
  moveTo(from: Point, to: Point, steps?: number, stepMs?: number): Promise<boolean | null>;
  up(point: Point): Promise<void>;
  cancel(point: Point): Promise<void>;
  drag(from: Point, to: Point): Promise<void>;
}

/**
 * Nachgebildete Touch-Zeiger. Der Zustand (das implizit eingefangene Ziel des pointerdown) liegt
 * in einem Objekt der Seite, auf das nur dieser Test einen Verweis hat – kein Haken am window.
 */
export async function synthTouch(page: Page): Promise<SynthTouch> {
  const handle: JSHandle<SynthState> = await page.evaluateHandle(() => {
    const id = 41;
    let captured: Element | null = null;
    // Playwrights WebKit kennt `new Touch()` nicht; dort helfen die alten document.createTouch*.
    const legacy = document as unknown as {
      createTouch?: (...args: unknown[]) => Touch;
      createTouchList?: (...touches: Touch[]) => TouchList;
    };
    let useLegacy = false;
    const makeTouch = (target: Element, x: number, y: number): Touch => {
      try {
        return new Touch({ identifier: id, target, clientX: x, clientY: y, pageX: x + scrollX, pageY: y + scrollY });
      } catch {
        useLegacy = true;
        return legacy.createTouch!(window, target, id, x + scrollX, y + scrollY, x, y);
      }
    };
    const list = (touches: Touch[]): Touch[] =>
      useLegacy ? (legacy.createTouchList!(...touches) as unknown as Touch[]) : touches;
    const touchType = {
      pointerdown: 'touchstart',
      pointermove: 'touchmove',
      pointerup: 'touchend',
      pointercancel: 'touchcancel',
    } as const;

    return {
      fire(type: SynthType, x: number, y: number) {
        const hit = document.elementFromPoint(x, y) ?? document.body;
        // Ein echter Touch-Zeiger bleibt beim Ziel des pointerdown.
        if (type === 'pointerdown') captured = hit;
        const target = captured?.isConnected ? captured : hit;
        const pointer = new PointerEvent(type, {
          bubbles: true,
          cancelable: type !== 'pointercancel',
          composed: true,
          pointerId: id,
          pointerType: 'touch',
          isPrimary: true,
          button: type === 'pointermove' ? -1 : 0,
          buttons: type === 'pointerup' || type === 'pointercancel' ? 0 : 1,
          clientX: x,
          clientY: y,
          width: 20,
          height: 20,
          pressure: type === 'pointerup' ? 0 : 0.5,
        });
        target.dispatchEvent(pointer);
        let touchPrevented: boolean | null = null;
        if (typeof TouchEvent === 'function') {
          const kind = touchType[type];
          const touch = makeTouch(target, x, y);
          const active = kind === 'touchend' || kind === 'touchcancel' ? [] : [touch];
          const event = new TouchEvent(kind, {
            bubbles: true,
            cancelable: kind !== 'touchcancel',
            composed: true,
            touches: list(active),
            targetTouches: list(active),
            changedTouches: list([touch]),
          });
          target.dispatchEvent(event);
          touchPrevented = event.defaultPrevented;
        }
        if (type === 'pointerup' || type === 'pointercancel') captured = null;
        return { pointerPrevented: pointer.defaultPrevented, touchPrevented };
      },
    };
  });

  const fire = (type: SynthType, point: Point) =>
    handle.evaluate((state, [kind, x, y]) => state.fire(kind, x, y), [type, point.x, point.y] as const);

  const synth: SynthTouch = {
    async down(point) {
      await fire('pointerdown', point);
    },
    async moveTo(from, to, steps = 10, stepMs = 16) {
      let prevented: boolean | null = null;
      for (let step = 1; step <= steps; step += 1) {
        prevented = (await fire('pointermove', lerp(from, to, step, steps))).touchPrevented;
        await sleep(stepMs);
      }
      return prevented;
    },
    async up(point) {
      await fire('pointerup', point);
    },
    async cancel(point) {
      await fire('pointercancel', point);
    },
    async drag(from, to) {
      await synth.down(from);
      await synth.moveTo(from, to);
      await synth.up(to);
    },
  };
  return synth;
}
