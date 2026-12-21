// Motiv „Bronzetrommel“: das Schlagfell einer Đông-Sơn-Trommel geht über schwarzem Lack auf wie eine Sonne.
// Aufbau wie beim Vorbild von innen nach außen: Stern, Kreise mit Punkt, Mäander, Lạc-Vögel, Zahnkränze.

import { sequence } from './motif-lotus';

type Ctx = CanvasRenderingContext2D;

const CENTER = { x: 540, y: 1530 };
const RADIUS = 536;
const TURN = Math.PI * 2;

function ground(ctx: Ctx): void {
  const lacquer = ctx.createRadialGradient(CENTER.x, CENTER.y, 300, CENTER.x, CENTER.y, 1500);
  lacquer.addColorStop(0, '#5a1c12');
  lacquer.addColorStop(0.45, '#2c0f0b');
  lacquer.addColorStop(1, '#140706');
  ctx.fillStyle = lacquer;
  ctx.fillRect(0, 0, 1080, 1512);
  // Blattgoldstaub, zur Trommel hin dichter.
  const next = sequence(19);
  for (let i = 0; i < 900; i += 1) {
    const x = next() * 1080;
    const y = Math.sqrt(next()) * 1180;
    const size = 0.5 + next() ** 3 * 2.6;
    ctx.fillStyle = `rgb(236 200 116 / ${0.1 + next() * 0.5})`;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TURN);
    ctx.fill();
  }
}

/** Bronze mit Glanzlicht von oben links. */
function metal(ctx: Ctx): CanvasGradient {
  const gradient = ctx.createLinearGradient(-RADIUS, -RADIUS, RADIUS, 0);
  gradient.addColorStop(0, '#c2913c');
  gradient.addColorStop(0.34, '#fbe6a8');
  gradient.addColorStop(0.55, '#d9ab54');
  gradient.addColorStop(1, '#9a6c26');
  return gradient;
}

function ring(ctx: Ctx, radius: number, width: number): void {
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(0, 0, radius, 0, TURN);
  ctx.stroke();
}

function teeth(ctx: Ctx, inner: number, outer: number, count: number, inward: boolean): void {
  const [base, tip] = inward ? [outer, inner] : [inner, outer];
  ctx.beginPath();
  for (let i = 0; i < count; i += 1) {
    const a = (i / count) * TURN;
    const step = TURN / count;
    ctx.moveTo(Math.cos(a) * base, Math.sin(a) * base);
    ctx.lineTo(Math.cos(a + step / 2) * tip, Math.sin(a + step / 2) * tip);
    ctx.lineTo(Math.cos(a + step) * base, Math.sin(a + step) * base);
    ctx.closePath();
  }
  ctx.fill();
}

/** Kreise mit Punkt, durch Tangenten verbunden – das häufigste Band auf den Trommeln. */
function circles(ctx: Ctx, radius: number, size: number, count: number): void {
  ctx.lineWidth = 2;
  const step = TURN / count;
  for (let i = 0; i < count; i += 1) {
    const [x, y] = [Math.cos(i * step) * radius, Math.sin(i * step) * radius];
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TURN);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x, y, size * 0.32, 0, TURN);
    ctx.fill();
    const a = i * step;
    const b = a + step;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * (radius + size), Math.sin(a) * (radius + size));
    ctx.lineTo(Math.cos(b) * (radius - size), Math.sin(b) * (radius - size));
    ctx.stroke();
  }
}

/** Ein Mäander-Band aus gegenläufigen Haken. */
function meander(ctx: Ctx, inner: number, outer: number, count: number): void {
  const at = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  const step = TURN / count;
  const h = outer - inner;
  ctx.lineWidth = 2.6;
  for (let i = 0; i < count; i += 1) {
    const a = i * step;
    ctx.beginPath();
    ctx.moveTo(...at(a, inner));
    ctx.lineTo(...at(a, outer));
    ctx.lineTo(...at(a + step * 0.78, outer));
    ctx.lineTo(...at(a + step * 0.78, inner + h * 0.3));
    ctx.lineTo(...at(a + step * 0.34, inner + h * 0.3));
    ctx.lineTo(...at(a + step * 0.34, inner + h * 0.62));
    ctx.lineTo(...at(a + step * 0.54, inner + h * 0.62));
    ctx.stroke();
  }
}

/** Lạc-Vogel in Aufsicht, Schnabel nach rechts; Einheit ist die halbe Länge. */
function bird(ctx: Ctx, size: number, bronze: CanvasGradient): void {
  ctx.save();
  ctx.scale(size, size);
  ctx.lineJoin = 'round';
  ctx.beginPath();
  // Schnabel, Kopf, Schopf
  ctx.moveTo(1, 0.02);
  ctx.lineTo(0.52, -0.07);
  ctx.quadraticCurveTo(0.4, -0.13, 0.3, -0.1);
  ctx.quadraticCurveTo(0.12, -0.25, -0.1, -0.2);
  ctx.quadraticCurveTo(0.08, -0.12, 0.16, -0.05);
  // oberer Flügel
  ctx.lineTo(0.02, -0.08);
  ctx.lineTo(-0.36, -0.66);
  ctx.quadraticCurveTo(-0.44, -0.34, -0.3, -0.07);
  // Schwanz
  ctx.lineTo(-0.94, -0.19);
  ctx.quadraticCurveTo(-1.02, 0, -0.94, 0.17);
  ctx.lineTo(-0.3, 0.07);
  // unterer Flügel
  ctx.quadraticCurveTo(-0.44, 0.34, -0.36, 0.66);
  ctx.lineTo(0.04, 0.1);
  ctx.quadraticCurveTo(0.3, 0.1, 0.5, 0.06);
  ctx.closePath();
  ctx.restore();
  ctx.fill();
  // Federn als ausgesparte Linien, Auge als Punkt.
  ctx.save();
  ctx.scale(size, size);
  ctx.strokeStyle = '#3a160d';
  ctx.lineWidth = 0.028;
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 3; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-0.27 + i * 0.07, side * 0.1);
      ctx.lineTo(-0.38 + i * 0.045, side * (0.6 - i * 0.1));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-0.36, side * 0.03);
    ctx.lineTo(-0.94, side * 0.07);
    ctx.stroke();
  }
  ctx.fillStyle = '#3a160d';
  ctx.beginPath();
  ctx.arc(0.41, -0.035, 0.035, 0, TURN);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = bronze;
}

function star(ctx: Ctx, radius: number, rays: number): void {
  const inner = radius * 0.36;
  ctx.beginPath();
  for (let i = 0; i < rays * 2; i += 1) {
    const a = (i / (rays * 2)) * TURN - Math.PI / 2;
    const r = i % 2 === 0 ? radius : inner;
    ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  ctx.closePath();
  ctx.fill();
  // Zwischen den Strahlen verschachtelte Winkel, wie Pfauenfedern.
  ctx.lineWidth = 2.4;
  for (let i = 0; i < rays; i += 1) {
    const a = ((i + 0.5) / rays) * TURN - Math.PI / 2;
    const half = TURN / rays / 2;
    for (const [from, reach] of [
      [0.52, 0.5],
      [0.66, 0.62],
      [0.8, 0.7],
    ] as const) {
      ctx.beginPath();
      ctx.moveTo(Math.cos(a - half * reach) * radius * 0.98, Math.sin(a - half * reach) * radius * 0.98);
      ctx.lineTo(Math.cos(a) * radius * from, Math.sin(a) * radius * from);
      ctx.lineTo(Math.cos(a + half * reach) * radius * 0.98, Math.sin(a + half * reach) * radius * 0.98);
      ctx.stroke();
    }
  }
}

export function drawDrum(ctx: Ctx): void {
  ground(ctx);

  ctx.save();
  ctx.beginPath();
  ctx.rect(46, 46, 988, 1420);
  ctx.clip();
  const glow = ctx.createRadialGradient(CENTER.x, CENTER.y, RADIUS * 0.9, CENTER.x, CENTER.y, RADIUS * 1.35);
  glow.addColorStop(0, 'rgb(240 170 70 / 0.42)');
  glow.addColorStop(1, 'rgb(240 170 70 / 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 700, 1080, 812);

  ctx.translate(CENTER.x, CENTER.y);
  const face = ctx.createRadialGradient(-120, -220, 60, 0, 0, RADIUS);
  face.addColorStop(0, '#6a3517');
  face.addColorStop(1, '#32140c');
  ctx.fillStyle = face;
  ctx.beginPath();
  ctx.arc(0, 0, RADIUS, 0, TURN);
  ctx.fill();

  const bronze = metal(ctx);
  ctx.fillStyle = bronze;
  ctx.strokeStyle = bronze;
  const r = (part: number) => RADIUS * part;
  ring(ctx, r(0.992), 9);
  teeth(ctx, r(0.93), r(0.972), 120, false);
  ring(ctx, r(0.926), 2.4);
  circles(ctx, r(0.898), r(0.019), 96);
  ring(ctx, r(0.87), 2.4);
  teeth(ctx, r(0.824), r(0.866), 108, true);
  ring(ctx, r(0.816), 4);
  const birds = 14;
  for (let i = 0; i < birds; i += 1) {
    const a = ((i + 0.5) / birds) * TURN - Math.PI / 2;
    ctx.save();
    ctx.rotate(a);
    ctx.translate(0, -r(0.722));
    bird(ctx, r(0.142), bronze);
    ctx.restore();
  }
  ring(ctx, r(0.628), 4);
  circles(ctx, r(0.6), r(0.018), 66);
  ring(ctx, r(0.572), 2.4);
  meander(ctx, r(0.5), r(0.555), 44);
  ring(ctx, r(0.484), 2.4);
  teeth(ctx, r(0.44), r(0.478), 60, true);
  ring(ctx, r(0.43), 4);
  star(ctx, r(0.4), 14);
  ctx.restore();

  ctx.strokeStyle = '#d9ad58';
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, 1012, 1444);
  ctx.lineWidth = 1;
  ctx.strokeRect(46, 46, 988, 1420);
}
