// Geometrie des Lacktabletts. Winkel im Uhrzeigersinn ab 12 Uhr, Radien in den Einheiten der Zeichnung.

import type { IconName } from '../../lib/ui/Icon.svelte';

export interface TraySlice {
  key: string;
  color: string;
  /** Zeichen der Kategorie, dasselbe wie in der Liste darunter. */
  icon?: IconName;
  /** Planbetrag und bezahlter Betrag in derselben Währung. */
  plan: number;
  paid: number;
}

export interface TraySegment {
  key: string;
  color: string;
  icon?: IconName;
  /** Winkel des Fachs samt halbem Steg auf beiden Seiten. */
  from: number;
  to: number;
  well: string;
  /** Radius, bis zu dem das Gold reicht; am inneren Rand, solange nichts bezahlt ist. */
  level: number;
  over: boolean;
}

export const INNER = 53;
export const OUTER = 95;
/** Die Zeichen sitzen nahe dem Außenrand; schmalere Bögen als `SIGN_ROOM` fassen keines. */
const SIGN_RADIUS = 83;
const SIGN_ROOM = 22;
/** Steg zwischen zwei Fächern, als Breite am äußeren Rand. */
const GAP = 2.4;

function point(angle: number, radius: number): string {
  return `${(Math.sin(angle) * radius).toFixed(2)} ${(-Math.cos(angle) * radius).toFixed(2)}`;
}

function sector(from: number, to: number, inner: number, outer: number): string {
  const large = to - from > Math.PI ? 1 : 0;
  // Der Steg ist überall gleich breit: Innen ist der Winkel dafür größer als außen.
  const outerPad = GAP / 2 / outer;
  const innerPad = GAP / 2 / inner;
  return (
    `M${point(from + outerPad, outer)}A${outer} ${outer} 0 ${large} 1 ${point(to - outerPad, outer)}` +
    `L${point(to - innerPad, inner)}A${inner} ${inner} 0 ${large} 0 ${point(from + innerPad, inner)}Z`
  );
}

/** Radius, bis zu dem ein Ring gefüllt ist, damit die Fläche dem Anteil entspricht. */
export function fillRadius(share: number): number {
  const part = Math.min(1, Math.max(0, share));
  return Math.sqrt(INNER ** 2 + part * (OUTER ** 2 - INNER ** 2));
}

/** Mitte für das Zeichen eines Fachs; undefined, wenn das Fach dafür zu schmal ist. */
export function signPoint({ from, to }: { from: number; to: number }): { x: number; y: number } | undefined {
  if ((to - from) * SIGN_RADIUS < SIGN_ROOM) return undefined;
  const middle = (from + to) / 2;
  return { x: Math.sin(middle) * SIGN_RADIUS, y: -Math.cos(middle) * SIGN_RADIUS };
}

export function traySegments(slices: readonly TraySlice[]): TraySegment[] {
  // Was ohne Plan bezahlt ist, bekommt ein Fach in Höhe der Zahlung: Es fehlt sonst im Bild.
  const weighted = slices
    .map((slice) => ({ ...slice, weight: slice.plan > 0 ? slice.plan : slice.paid }))
    .filter((slice) => slice.weight > 0);
  const total = weighted.reduce((sum, slice) => sum + slice.weight, 0);
  // Ein Fach ist nie schmaler als sein Steg erlaubt.
  const least = (GAP * 2) / INNER;
  const wide = weighted.filter((slice) => (slice.weight / total) * Math.PI * 2 > least);
  const spare = Math.PI * 2 - (weighted.length - wide.length) * least;
  const wideTotal = wide.reduce((sum, slice) => sum + slice.weight, 0);

  let angle = 0;
  return weighted.map((slice) => {
    const span = wide.includes(slice) ? (slice.weight / wideTotal) * spare : least;
    const from = angle;
    // Ein einziges Fach wäre ein voller Kreis; dafür kennt SVG keinen Bogen.
    const to = Math.min(angle + span, from + Math.PI * 2 - 0.001);
    angle += span;
    return {
      key: slice.key,
      color: slice.color,
      icon: slice.icon,
      from,
      to,
      well: sector(from, to, INNER, OUTER),
      level: fillRadius(slice.plan > 0 ? slice.paid / slice.plan : 1),
      over: slice.plan > 0 && slice.paid > slice.plan,
    };
  });
}
