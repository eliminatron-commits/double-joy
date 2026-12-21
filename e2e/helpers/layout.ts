import { expect, type Page } from '@playwright/test';
import { expectAccessible } from './a11y';

export interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/** Sicherheitsabstände der 440×956-Klasse (Punkte). */
export const SAFE_AREA = {
  portrait: { top: 62, right: 0, bottom: 34, left: 0 },
  landscape: { top: 20, right: 62, bottom: 21, left: 62 },
} satisfies Record<string, Insets>;

/**
 * Simuliert die Safe Area: überschreibt die vier Variablen der App und legt Dynamic Island und
 * Home-Indikator als Überlagerung auf die Seite. Playwright kann env(safe-area-inset-*) nicht setzen.
 */
export async function simulateSafeArea(page: Page, orientation: 'portrait' | 'landscape' = 'portrait'): Promise<void> {
  const insets = SAFE_AREA[orientation];
  await page.evaluate(
    ({ insets, orientation }) => {
      document.getElementById('safe-area-sim')?.remove();
      const root = document.createElement('div');
      root.id = 'safe-area-sim';
      const island =
        orientation === 'portrait'
          ? 'top:11px;left:50%;width:126px;height:37px;margin-left:-63px;'
          : 'left:11px;top:50%;width:37px;height:126px;margin-top:-63px;';
      root.innerHTML = `
        <style>
          :root{--safe-top:${insets.top}px!important;--safe-right:${insets.right}px!important;
                --safe-bottom:${insets.bottom}px!important;--safe-left:${insets.left}px!important;}
          #safe-area-sim *{position:fixed;pointer-events:none;z-index:2147483647;background:#000;}
        </style>
        <div data-sim="island" style="${island}border-radius:19px;"></div>
        <div data-sim="indicator" style="bottom:8px;left:50%;width:140px;height:5px;margin-left:-70px;border-radius:3px;"></div>`;
      document.body.append(root);
    },
    { insets, orientation },
  );
}

/**
 * Prüft, dass unter Dynamic Island und Home-Indikator weder ein Bedienelement noch Text liegt
 * und dass nichts seitlich aus dem Bildschirm läuft.
 */
export async function expectNothingCovered(page: Page): Promise<void> {
  const problems = await page.evaluate(() => {
    const found: string[] = [];
    const interactive = 'button, a[href], input, select, textarea, [role="radio"], [role="switch"], [role="tab"]';
    const describe = (el: Element) =>
      `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : ''} „${(el.textContent ?? '').trim().slice(0, 30)}“`;

    for (const sim of document.querySelectorAll<HTMLElement>('#safe-area-sim [data-sim]')) {
      const rect = sim.getBoundingClientRect();
      for (let x = rect.left + 1; x < rect.right; x += 6) {
        for (let y = rect.top + 1; y < rect.bottom; y += 3) {
          const under = document.elementsFromPoint(x, y).find((el) => !el.closest('#safe-area-sim'));
          if (!under) continue;
          const control = under.closest(interactive);
          if (control) found.push(`${sim.dataset.sim} verdeckt Bedienelement ${describe(control)}`);
          const hasOwnText = [...under.childNodes].some(
            (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
          );
          if (hasOwnText) {
            // Nur melden, wenn der Text selbst (nicht bloß die Fläche des Elements) unter der Überlagerung liegt.
            const range = document.createRange();
            range.selectNodeContents(under);
            const hit = [...range.getClientRects()].some(
              (r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom,
            );
            if (hit) found.push(`${sim.dataset.sim} verdeckt Text ${describe(under)}`);
          }
        }
      }
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      found.push(`Seite ist breiter als der Bildschirm (${document.documentElement.scrollWidth} > ${window.innerWidth})`);
    }
    return [...new Set(found)];
  });
  expect(problems).toEqual([]);
}

/** Alle sichtbaren Bedienelemente sind mindestens 44 × 44 Punkte groß. */
export async function expectTapTargets(page: Page): Promise<void> {
  const tooSmall = await page.evaluate(() => {
    const selector = 'button, a[href], input, select, textarea, [role="radio"], [role="switch"]';
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>(selector)) {
      if (el.closest('#safe-area-sim')) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none') continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      if (rect.width < 43.5 || rect.height < 43.5) {
        const label = el.getAttribute('aria-label') ?? (el.textContent ?? '').trim().slice(0, 30);
        out.push(`${el.tagName.toLowerCase()} „${label}“ ${Math.round(rect.width)}×${Math.round(rect.height)}`);
      }
    }
    return out;
  });
  expect(tooSmall).toEqual([]);
}

/** iOS zoomt die Seite, wenn ein Eingabefeld kleiner als 16 px schreibt. */
export async function expectInputFontSizes(page: Page): Promise<void> {
  const tooSmall = await page.evaluate(() => {
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('input, select, textarea')) {
      if (['checkbox', 'radio', 'file', 'date'].includes((el as HTMLInputElement).type)) continue;
      const size = Number.parseFloat(getComputedStyle(el).fontSize);
      if (size < 16) out.push(`${el.tagName.toLowerCase()}#${el.id} ${size}px`);
    }
    return out;
  });
  expect(tooSmall).toEqual([]);
}

/** Getippter Text hebt sich vom Feld ab (axe prüft nur Beschriftungen, nicht den Inhalt von Eingaben). */
export async function expectInputContrast(page: Page): Promise<void> {
  const weak = await page.evaluate(() => {
    const rgba = (color: string): number[] => (color.match(/[\d.]+/g) ?? []).map(Number);
    const luminance = ([r, g, b]: number[]): number => {
      const [x, y, z] = [r!, g!, b!].map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * x! + 0.7152 * y! + 0.0722 * z!;
    };
    const out: string[] = [];
    for (const el of document.querySelectorAll<HTMLElement>('input, select, textarea')) {
      if (['checkbox', 'radio', 'file'].includes((el as HTMLInputElement).type)) continue;
      let node: Element | null = el;
      while (node && (rgba(getComputedStyle(node).backgroundColor)[3] ?? 1) === 0) node = node.parentElement;
      const back = luminance(rgba(node ? getComputedStyle(node).backgroundColor : 'rgb(255,255,255)'));
      const text = luminance(rgba(getComputedStyle(el).color));
      const ratio = (Math.max(back, text) + 0.05) / (Math.min(back, text) + 0.05);
      if (ratio < 4.5) out.push(`${el.tagName.toLowerCase()} „${el.getAttribute('aria-label') ?? el.id}“ ${ratio.toFixed(1)}`);
    }
    return out;
  });
  expect(weak).toEqual([]);
}

/** Der Lack des Kopfbands (--c-lack). */
const LACK = 'rgb(122, 18, 22)';

/** Hinter Uhr und Dynamic Island liegt auf jedem Bildschirm und Sheet das tiefrote Band. */
export async function expectBandBehindStatusBar(page: Page): Promise<void> {
  const colors = await page.evaluate(() => {
    const top = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--safe-top')) || 0;
    const y = Math.max(2, top / 2);
    return [20, window.innerWidth / 2, window.innerWidth - 20].map((x) => {
      const el = document.elementsFromPoint(x, y).find((e) => !e.closest('#safe-area-sim'));
      let node: Element | null = el ?? null;
      while (node) {
        const bg = getComputedStyle(node).backgroundColor;
        if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') return bg;
        node = node.parentElement;
      }
      return 'none';
    });
  });
  expect(colors).toEqual([LACK, LACK, LACK]);
}

/**
 * iOS 26 zeichnet in der installierten App die obere Kante (Statusleiste und etwa 40 pt darunter) weich,
 * außer WebKit findet dort einen Farbgeber: Vom Treffer 4 px unter der Mitte der Kante aufwärts ein
 * fixed- oder sticky-Vorfahr, mindestens 90 % so breit und höchstens 5 % höher als das Fenster; die erste
 * feste Hintergrundfarbe auf dem Weg (Kasten über 10 px) gibt die Farbe, ein backdrop-filter macht Glas.
 * Hier muss das das Rot des Bands sein. Mit black-translucent bleibt die Unschärfe auf iOS 26.2 trotzdem
 * (Gerät, 18.12.2026, so belassen); die Prüfung hält die Voraussetzung für eine Statusleiste „default“ fest.
 */
export async function expectSolidTopEdge(page: Page): Promise<void> {
  const edge = await page.evaluate(() => {
    const hit = document.elementsFromPoint(window.innerWidth / 2, 4).find((e) => !e.closest('#safe-area-sim'));
    let color: string | undefined;
    // Streng oberhalb des Treffers: ob WebKit das getroffene Element selbst mitzählt, ist nicht belegt.
    for (let node = hit ?? null; node; node = node.parentElement) {
      const style = getComputedStyle(node);
      const rect = node.getBoundingClientRect();
      if (style.backdropFilter && style.backdropFilter !== 'none') return { color: 'glass', container: false };
      const bg = style.backgroundColor;
      if (!color && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent' && rect.width > 10 && rect.height > 10) color = bg;
      if (
        node !== hit &&
        (style.position === 'fixed' || style.position === 'sticky') &&
        rect.width >= window.innerWidth * 0.9 &&
        rect.height <= window.innerHeight * 1.05
      ) {
        return { color: color ?? 'none', container: true };
      }
    }
    return { color: color ?? 'none', container: false };
  });
  expect(edge).toEqual({ color: LACK, container: true });
}

/**
 * Wartet, bis laufende Übergänge (z. B. das Einblenden eines Sheets) beendet sind. Was endlos läuft
 * (Wasser, Laternen) oder am Scrollen hängt (Lackbild), endet nie und zählt nicht.
 */
export async function settled(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const ends = (animation: Animation) =>
      animation.timeline instanceof DocumentTimeline && Number.isFinite(animation.effect?.getComputedTiming().endTime);
    await Promise.all(
      document
        .getAnimations()
        .filter(ends)
        .map((animation) => animation.finished.catch(() => undefined)),
    );
  });
}

/**
 * Alle Prüfungen eines Bildschirms in einem Aufruf – am ruhenden Bild: Überdeckung, rotes Band,
 * Tap-Ziele, abgeschnittener Text, Schriftgröße und Kontrast der Eingaben und Barrierefreiheit (axe, WCAG 2.1 AA).
 */
export async function expectScreenOk(page: Page): Promise<void> {
  await settled(page);
  await expectNothingCovered(page);
  await expectBandBehindStatusBar(page);
  await expectSolidTopEdge(page);
  await expectTapTargets(page);
  await expectNoClippedText(page);
  await expectInputFontSizes(page);
  await expectInputContrast(page);
  await expectAccessible(page);
}

/** Kein Text ist abgeschnitten (weder durch überlaufende Kästen noch am Bildschirmrand). */
export async function expectNoClippedText(page: Page): Promise<void> {
  const clipped = await page.evaluate(() => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    while (walker.nextNode()) {
      const el = walker.currentNode as HTMLElement;
      if (el.closest('#safe-area-sim') || el.closest('svg')) continue;
      const hasOwnText = [...el.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && (node.textContent ?? '').trim() !== '',
      );
      if (!hasOwnText) continue;
      const style = getComputedStyle(el);
      if (style.visibility === 'hidden' || style.display === 'none' || el.classList.contains('visually-hidden')) continue;
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 || rect.height === 0) continue;
      const text = (el.textContent ?? '').trim().slice(0, 40);
      if (el.scrollWidth > el.clientWidth + 1 && style.overflowX !== 'visible') {
        out.push(`abgeschnitten: „${text}“ (${el.scrollWidth} > ${el.clientWidth})`);
      }
      // In einer waagerecht wischbaren Leiste (Filter, Karten) darf Inhalt außerhalb liegen.
      const inRail = (node: Element | null): boolean =>
        node !== null && (['auto', 'scroll'].includes(getComputedStyle(node).overflowX) && node.scrollWidth > node.clientWidth + 1 || inRail(node.parentElement));
      if ((rect.right > window.innerWidth + 1 || rect.left < -1) && !inRail(el.parentElement)) {
        out.push(`ragt aus dem Bildschirm: „${text}“`);
      }
    }
    return out;
  });
  expect(clipped).toEqual([]);
}

/** Bildschirmfoto unter test-results/screens/, mit simulierter Safe Area. */
export async function shoot(page: Page, name: string): Promise<void> {
  // Am ruhenden Bild: Ein Foto mitten im Einblenden eines Sheets taugt nicht für die Sichtprüfung.
  await settled(page);
  await page.screenshot({ path: `test-results/screens/${name}.png`, scale: 'css' });
}
