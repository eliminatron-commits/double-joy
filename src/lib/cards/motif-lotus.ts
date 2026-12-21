// Motiv „Lotus“: heller Perlmuttgrund wie das Điệp-Papier der Đông-Hồ-Holzschnitte, darunter ein Lotusteich.
// Alles ist gerechnet, nicht fotografiert: Die Karte bleibt in jeder Größe scharf und braucht keine Bilddatei.

type Ctx = CanvasRenderingContext2D;

/** Feste Folge statt Zufall, damit Vorschau und verschicktes Bild dieselben Flitter zeigen. */
export function sequence(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1_664_525 + 1_013_904_223) % 4_294_967_296;
    return state / 4_294_967_296;
  };
}

const GOLD = '#b8892f';

function paper(ctx: Ctx): void {
  const ground = ctx.createRadialGradient(540, 560, 120, 540, 700, 1100);
  ground.addColorStop(0, '#fffaf0');
  ground.addColorStop(1, '#f3e4cd');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, 1080, 1512);
  const next = sequence(7);
  for (let i = 0; i < 1500; i += 1) {
    const x = next() * 1080;
    const y = next() * 1512;
    const size = 0.6 + next() * 2.2;
    ctx.fillStyle = next() > 0.35 ? `rgb(255 255 255 / ${0.3 + next() * 0.5})` : `rgb(200 160 74 / ${0.12 + next() * 0.3})`;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(next() * Math.PI);
    ctx.fillRect(-size, -size / 3, size * 2, size / 1.5);
    ctx.restore();
  }
}

/** Blütenblatt vom Ansatz (0,0) nach oben; `bend` neigt die Spitze zur Seite. */
function petalPath(length: number, width: number, bend: number): Path2D {
  const path = new Path2D();
  path.moveTo(0, 0);
  path.bezierCurveTo(-width * 0.95, -length * 0.22, -width * 0.9 + bend * 0.4, -length * 0.74, bend, -length);
  path.bezierCurveTo(width * 0.9 + bend * 0.4, -length * 0.74, width * 0.95, -length * 0.22, 0, 0);
  path.closePath();
  return path;
}

interface PetalTone {
  base: string;
  middle: string;
  tip: string;
}

const TONES = {
  back: { base: '#e79a94', middle: '#c9505a', tip: '#8f1b2c' },
  side: { base: '#fbd9cf', middle: '#e58a8a', tip: '#b32c3e' },
  front: { base: '#fff4ec', middle: '#f6b9b1', tip: '#c43a4b' },
} satisfies Record<string, PetalTone>;

function petal(ctx: Ctx, angle: number, length: number, width: number, bend: number, tone: PetalTone): void {
  ctx.save();
  ctx.rotate((angle * Math.PI) / 180);
  const path = petalPath(length, width, bend);
  const fill = ctx.createLinearGradient(0, 0, bend, -length);
  fill.addColorStop(0, tone.base);
  fill.addColorStop(0.55, tone.middle);
  fill.addColorStop(1, tone.tip);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.strokeStyle = 'rgb(130 24 40 / 0.22)';
  ctx.lineWidth = Math.max(0.8, length * 0.006);
  for (let i = -3; i <= 3; i += 1) {
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(i * width * 0.3, -length * 0.3, i * width * 0.26 + bend * 0.5, -length * 0.72, bend + i * width * 0.02, -length);
    ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = Math.max(1.4, length * 0.011);
  ctx.lineJoin = 'round';
  ctx.stroke(path);
  ctx.restore();
}

function flower(ctx: Ctx, x: number, y: number, size: number, tilt: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((tilt * Math.PI) / 180);
  for (const [angle, length, bend] of [
    [-48, 0.94, -6],
    [48, 0.94, 6],
    [-25, 1.02, -3],
    [25, 1.02, 3],
    [0, 1.06, 0],
  ] as const) {
    petal(ctx, angle, size * length, size * 0.27, (bend * size) / 100, TONES.back);
  }
  // Fruchtstand mit Staubfäden zwischen hinteren und vorderen Blättern.
  ctx.fillStyle = '#e2b13e';
  ctx.beginPath();
  ctx.ellipse(0, -size * 0.5, size * 0.17, size * 0.07, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e9c25a';
  ctx.lineWidth = size * 0.012;
  for (let i = -8; i <= 8; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i * size * 0.018, -size * 0.4);
    ctx.lineTo(i * size * 0.031, -size * (0.63 - Math.abs(i) * 0.008));
    ctx.stroke();
  }
  for (const [angle, length, width, bend, tone] of [
    [-84, 0.88, 0.23, -16, TONES.side],
    [84, 0.88, 0.23, 16, TONES.side],
    [-60, 0.92, 0.26, -10, TONES.side],
    [60, 0.92, 0.26, 10, TONES.side],
    [-36, 0.86, 0.27, -5, TONES.front],
    [36, 0.86, 0.27, 5, TONES.front],
    [-13, 0.77, 0.27, -1, TONES.front],
    [15, 0.74, 0.27, 1, TONES.front],
  ] as const) {
    petal(ctx, angle, size * length, size * width, (bend * size) / 100, tone);
  }
  ctx.restore();
}

function bud(ctx: Ctx, x: number, y: number, size: number, tilt: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((tilt * Math.PI) / 180);
  petal(ctx, -11, size * 0.94, size * 0.27, -size * 0.02, TONES.back);
  petal(ctx, 11, size * 0.94, size * 0.27, size * 0.02, TONES.back);
  petal(ctx, 0, size, size * 0.3, 0, TONES.side);
  petal(ctx, -16, size * 0.62, size * 0.22, size * 0.04, TONES.front);
  petal(ctx, 16, size * 0.58, size * 0.22, -size * 0.04, TONES.front);
  ctx.restore();
}

function stem(ctx: Ctx, from: readonly [number, number], bend: number, to: readonly [number, number], width: number): void {
  ctx.lineCap = 'round';
  for (const [color, size] of [
    [GOLD, width + 3],
    ['#2c6a57', width],
  ] as const) {
    ctx.strokeStyle = color;
    ctx.lineWidth = size;
    ctx.beginPath();
    ctx.moveTo(...from);
    ctx.quadraticCurveTo((from[0] + to[0]) / 2 + bend, (from[1] + to[1]) / 2, ...to);
    ctx.stroke();
  }
}

/** Schildblatt in Aufsicht, zur Ellipse verkürzt, mit gewelltem Rand und Adern aus der Mitte. */
function leaf(ctx: Ctx, x: number, y: number, rx: number, ry: number, tilt: number, dark: string, light: string): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate((tilt * Math.PI) / 180);
  const at = (angle: number, scale = 1): [number, number] => {
    const wave = 1 + 0.035 * Math.sin(angle * 9 + x) + 0.02 * Math.sin(angle * 5);
    return [Math.cos(angle) * rx * wave * scale, Math.sin(angle) * ry * wave * scale];
  };
  const path = new Path2D();
  for (let i = 0; i <= 96; i += 1) {
    const point = at((i / 96) * Math.PI * 2);
    if (i === 0) path.moveTo(...point);
    else path.lineTo(...point);
  }
  path.closePath();
  const fill = ctx.createRadialGradient(0, -ry * 0.1, ry * 0.1, 0, 0, rx);
  fill.addColorStop(0, light);
  fill.addColorStop(1, dark);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.save();
  ctx.clip(path);
  ctx.strokeStyle = 'rgb(236 214 150 / 0.5)';
  ctx.lineWidth = 1.6;
  for (let i = 0; i < 18; i += 1) {
    const angle = (i / 18) * Math.PI * 2 + 0.1;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(...at(angle + 0.09, 0.6), ...at(angle, 1));
    ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = '#e6c979';
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.035, ry * 0.05, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 2.6;
  ctx.stroke(path);
  ctx.restore();
}

/** Rahmen mit eingezogenen Ecken. */
function framePath(inset: number, notch: number): Path2D {
  const path = new Path2D();
  const [l, t, r, b] = [inset, inset, 1080 - inset, 1512 - inset];
  path.moveTo(l + notch, t);
  path.lineTo(r - notch, t);
  path.arc(r, t, notch, Math.PI, Math.PI / 2, true);
  path.lineTo(r, b - notch);
  path.arc(r, b, notch, -Math.PI / 2, Math.PI, true);
  path.lineTo(l + notch, b);
  path.arc(l, b, notch, 0, -Math.PI / 2, true);
  path.lineTo(l, t + notch);
  path.arc(l, t, notch, Math.PI / 2, 0, true);
  path.closePath();
  return path;
}

/** Der Teich mit Blüten und Blättern, noch ohne Rahmen. */
function pond(ctx: Ctx): void {
  // Wasser: feine Goldwellen auf hellem Jade.
  const water = ctx.createLinearGradient(0, 1230, 0, 1455);
  water.addColorStop(0, 'rgb(43 117 97 / 0)');
  water.addColorStop(1, 'rgb(43 117 97 / 0.34)');
  ctx.fillStyle = water;
  ctx.fillRect(0, 1230, 1080, 282);
  ctx.strokeStyle = 'rgb(184 137 47 / 0.5)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  for (let i = 0; i < 9; i += 1) {
    const y = 1290 + i * 19;
    for (let x = 57; x <= 1023; x += 6) {
      const py = y + Math.sin(x / 46 + i * 1.9) * 3.4;
      if (x === 57) ctx.moveTo(x, py);
      else ctx.lineTo(x, py);
    }
  }
  ctx.stroke();

  stem(ctx, [330, 1455], -46, [318, 1256], 11);
  stem(ctx, [600, 1455], 30, [640, 1160], 12);
  stem(ctx, [820, 1455], 40, [886, 1206], 9);
  stem(ctx, [150, 1455], -30, [142, 1190], 9);

  leaf(ctx, 905, 1330, 190, 72, -9, '#174a3e', '#4a9079');
  leaf(ctx, 150, 1352, 210, 78, 8, '#1b5446', '#57a088');
  leaf(ctx, 470, 1368, 150, 50, -4, '#143f35', '#3c7f69');
  bud(ctx, 142, 1200, 128, -8);
  bud(ctx, 888, 1216, 112, 11);
  flower(ctx, 318, 1282, 180, -7);
  flower(ctx, 640, 1208, 224, 4);
  leaf(ctx, 700, 1428, 250, 82, 3, '#174a3e', '#4a9079');
  leaf(ctx, 320, 1446, 190, 58, -3, '#1b5446', '#57a088');
}

export function drawLotus(ctx: Ctx): void {
  paper(ctx);
  const inner = framePath(56, 44);

  // Auf eigener Leinwand gezeichnet und einmal zugeschnitten: Ein Zuschnitt, der bei jedem Strich gilt,
  // macht das Zeichnen um ein Vielfaches langsamer.
  const layer = document.createElement('canvas');
  layer.width = 1080;
  layer.height = 1512;
  const art = layer.getContext('2d')!;
  pond(art);
  art.globalCompositeOperation = 'destination-in';
  art.fillStyle = GOLD;
  art.fill(inner);
  ctx.drawImage(layer, 0, 0);

  ctx.strokeStyle = GOLD;
  ctx.lineWidth = 4;
  ctx.stroke(framePath(40, 46));
  ctx.lineWidth = 1.4;
  ctx.stroke(inner);
}
