"""Bewegliche Teile des Lackbilds: zwei Dschunken, Mond, Laterne, Kopfstreifen, Glanzlichter, Eierschalen-Grund."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as nd
import lackbild as L
from lackbild import fbm, smooth, ramp, mix, hexc, rng
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
S = 4
def save(rgb, a, name, q=84):
    im = np.clip(rgb, 0, 1) if a is None else np.concatenate([np.clip(rgb, 0, 1), np.clip(a, 0, 1)[..., None]], -1)
    i = Image.fromarray((im * 255 + .5).astype(np.uint8)); i.save(f'{OUT}/{name}.png'); i.save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=85)
    print(name, i.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KiB')
def bez(p0, p1, p2, n=24):
    t = np.linspace(0, 1, n)[:, None]; return ((1 - t)**2 * np.array(p0) + 2 * t * (1 - t) * np.array(p1) + t**2 * np.array(p2)).tolist()
def poly(size, pts):
    im = Image.new('L', (size[0] * S, size[1] * S)); ImageDraw.Draw(im).polygon([(x * S, y * S) for x, y in pts], fill=255)
    return np.asarray(im.resize(size, Image.LANCZOS), np.float32) / 255
def line(size, pts, w):
    im = Image.new('L', (size[0] * S, size[1] * S)); ImageDraw.Draw(im).line([(x * S, y * S) for x, y in pts], fill=255, width=int(w * S), joint='curve')
    return np.asarray(im.resize(size, Image.LANCZOS), np.float32) / 255

def eggshell(shape, seed, cell=9):
    """Eierschalen-Einlage: unregelmäßige Splitter mit dunklen Fugen (Voronoi)."""
    from scipy.spatial import cKDTree
    h, w = shape; r = rng(seed); n = int(h * w / cell**2)
    p = r.random((n, 2)) * [h, w]; y, x = np.mgrid[0:h, 0:w]; q = np.c_[y.ravel(), x.ravel()] + np.c_[fbm(14, 14, seed, 3, .5, shape).ravel(), fbm(14, 14, seed + 5, 3, .5, shape).ravel()] * 9
    d, i = cKDTree(p).query(q, k=2); gap = (d[:, 1] - d[:, 0]).reshape(shape); tone = r.random(n)[i[:, 0]].reshape(shape)
    col = ramp(.35 + .5 * tone + .15 * fbm(40, 40, seed + 9, 3, .5, shape), [(0, '#cdbb9d'), (.5, '#ece0c9'), (1, '#fffaf0')])
    return col, smooth(.35, 1.5, gap)

def junk(kind, seed):
    """Dschunke, Bug rechts. Drei gelattete Segel, Rumpf, Laterne am Heck."""
    sz = (452, 400); shape = (sz[1], sz[0]); gold, gc = L.goldleaf(seed); gold = gold[200:200 + sz[1], 300:300 + sz[0]]; gc = gc[200:200 + sz[1], 300:300 + sz[0]]
    egg, joint = eggshell(shape, seed)
    rgb = np.zeros((*shape, 3), np.float32); a = np.zeros(shape, np.float32)
    def put(col, m):
        nonlocal rgb, a
        col = np.broadcast_to(np.asarray(col, np.float32), rgb.shape); rgb = col * m[..., None] + rgb * (1 - m[..., None]); a = m + a * (1 - m)
    dark = hexc('#1c0a08'); rimc = hexc('#f0ca78'); y, x = np.mgrid[0:sz[1], 0:sz[0]].astype(np.float32)
    # Masten
    for mx, t in ((118, 96), (212, 26), (310, 118)): put(dark, line(sz, [(mx, 318), (mx + 4, t)], 4.5))
    def sail(mx, top, bot, wl, wr, lean):
        """Fächersegel: Vorliek leicht gewölbt, Achterliek weit ausgestellt, Latten strahlen zum Mast."""
        lu = bez((mx - wl * .30 + lean, top + 16), (mx - wl * 1.15, (top + bot) / 2), (mx - wl * .85, bot)); le = bez((mx + wr * .98, bot - 14), (mx + wr * 1.22, (top + bot) / 2 - 8), (mx + wr * .34 + lean, top))
        m = poly(sz, lu + le); shade = np.clip((x - (mx - wl)) / (wl + wr), 0, 1)
        if kind == 'schale':
            c = mix(np.broadcast_to(hexc('#6a4a34'), egg.shape), egg, joint) * (1.02 - .30 * (1 - shade))[..., None]
        else:
            red = ramp(fbm(80, 30, seed + 3, 4, .5, shape), [(0, '#6d1213'), (.5, '#a3221d'), (1, '#cf4a2a')]); c = mix(red, gold, gc * smooth(.40, .56, fbm(60, 42, seed + 8, 4, .5, shape) + .16 * shade)) * (1.06 - .34 * (1 - shade))[..., None]
        put(c, m); n = 6
        lu, le = np.array(lu), np.array(le[::-1])
        for k in range(0, n + 1):
            f = k / n; i, j = lu[int(f * 23)], le[int(f * 23)]; sag = 5 * np.sin(f * 3.1)
            put(dark if kind == 'schale' else hexc('#35100c'), line(sz, bez(i, (i + j) / 2 + [0, sag], j), 2.6) * .92)
            put(rimc, line(sz, [(px, py - 1.7) for px, py in bez(i, (i + j) / 2 + [0, sag], j)], 1.0) * .8)
        put(rimc, line(sz, lu.tolist(), 1.4) * .9); put(rimc, line(sz, le.tolist(), 1.4) * .9)
    sail(118, 104, 288, 46, 50, 4); sail(310, 128, 290, 36, 48, 6); sail(212, 34, 294, 58, 66, 6)
    # Rumpf: hohes Heck links, geschwungener Bug rechts
    deck = bez((44, 270), (120, 330), (250, 322)) + bez((250, 322), (340, 318), (392, 282)); keel = bez((372, 338), (330, 366), (230, 368)) + bez((230, 368), (110, 370), (66, 338))
    hull = poly(sz, deck + keel); wood = ramp(np.clip(fbm(170, 7, seed + 20, 4, .5, shape) * .9 + (y - 300) / -260, 0, 1), [(0, '#120605'), (.5, '#36120d'), (1, '#6e2a18')])
    put(wood, hull); put(gold, line(sz, [(px, py + 2) for px, py in deck], 4.2) * np.clip(gc + .2, 0, 1)); put(rimc, line(sz, [(px, py + 17) for px, py in deck[3:-3]], 1.3) * .7)
    # Kajüte mit warmem Licht
    cab = poly(sz, bez((78, 306), (92, 268), (136, 274)) + [(158, 318), (90, 318)]); put(wood * 1.25, cab); put(hexc('#ffc466'), poly(sz, [(106, 292), (124, 290), (126, 306), (108, 307)]))
    # Laterne am Bug
    put(dark, line(sz, [(384, 290), (396, 236)], 3)); put(dark, line(sz, [(396, 236), (406, 240)], 2.4))
    g = np.exp(-(((x - 406) / 17)**2 + ((y - 256) / 18)**2)); lant = smooth(1.05, .9, ((x - 406) / 10)**2 + ((y - 256) / 12.5)**2)
    put(ramp(np.clip(1.1 - ((x - 406)**2 + (y - 256)**2) / 150, 0, 1), [(0, '#c22a1c'), (.6, '#ff8a3c'), (1, '#ffe7a8')]), lant)
    aa = np.maximum(a, g * .55) * smooth(354, 351, y); rgb = np.where((a > .02)[..., None], rgb, hexc('#ffb257')); return rgb, aa

def moon(sz=264):
    egg, j = eggshell((sz, sz), 77, 13); y, x = np.mgrid[0:sz, 0:sz]; r = np.hypot(x - sz / 2 + .5, y - sz / 2 + .5) / (sz / 2)
    c = mix(np.broadcast_to(hexc('#b58d58'), egg.shape), egg, j) * (1.04 - .16 * r**3)[..., None]
    mare = smooth(.52, .66, fbm(90, 80, 91, 4, .5, (sz, sz))); c = mix(c, c * hexc('#dcc29a'), mare * .8)
    return c, smooth(1.0, .985, r)

def lantern(w=120, h=150):
    """Schwimmende Laterne (hoa đăng): Lotusschale mit Kerzenlicht."""
    sz = (w, h); y, x = np.mgrid[0:h, 0:w].astype(np.float32); cx, cy = w / 2, 74
    rgb = np.broadcast_to(hexc('#ffb04d'), (h, w, 3)).copy(); a = np.exp(-(((x - cx) / 27)**2 + ((y - cy + 4) / 27)**2)) * .62
    def put(c, m):
        nonlocal rgb, a
        c = np.broadcast_to(np.asarray(c, np.float32), rgb.shape); rgb = c * m[..., None] + rgb * (1 - m[..., None]); a = m + a * (1 - m)
    def petal(ang, ln, wd, c0, c1):
        t = np.radians(ang); d = np.array([np.sin(t), -np.cos(t)]); n = np.array([d[1], -d[0]]); b = np.array([cx, cy + 14]); tip = b + d * ln
        m = poly(sz, bez(b, b + d * ln * .55 + n * wd, tip) + bez(tip, b + d * ln * .55 - n * wd, b)); g = np.clip(((x - b[0]) * d[0] + (y - b[1]) * d[1]) / ln, 0, 1)
        put(mix(np.broadcast_to(hexc(c0), rgb.shape), np.broadcast_to(hexc(c1), rgb.shape), g), m); put(hexc('#fff0c4'), line(sz, bez(b, b + d * ln * .55 + n * wd, tip) + bez(tip, b + d * ln * .55 - n * wd, b), 1.1) * .75)
    for an in (-74, 74, -50, 50, -25, 25, 0): petal(an, 38 - abs(an) * .02, 12, '#ffdf8e', '#e2543a')
    f = np.exp(-(((x - cx) / 6)**2 + ((y - cy - 4) / 11)**2)); put(hexc('#fffbe6'), np.clip(f * 1.5, 0, 1) * .95)
    for an in (-88, 88, -62, 62, -34, 34, -10, 12): petal(an, 26, 9.5, '#ffb765', '#c93326')
    # Spiegelung
    refl = np.exp(-((x - cx) / (9 + (y - cy) * .10))**2) * smooth(cy + 16, cy + 22, y) * smooth(h - 2, cy + 26, y) * (.55 + .45 * np.sin(y * 1.15)); put(hexc('#ffb860'), np.clip(refl, 0, 1) * .62 * (y > cy + 17))
    return rgb, a

def band():
    """Kopfstreifen der übrigen Bildschirme: Lack mit wenigen Goldwolken rechts, links ruhig für den Titel.
    Darunter läuft der Lack ruhig weiter, damit ein Kopfbereich im Scrollbereich nahtlos anschließt."""
    h, w = 1320, 1320; y, x = np.mgrid[0:h, 0:w].astype(np.float32); sh = (h, w); t = y / 420
    lac = fbm(420, 160, 811, 5, .5, sh); depth = np.clip(t, 0, 1) * .8 - np.clip(t - 1, 0, 2.2) * .22
    base = ramp(np.clip(depth + (lac - .5) * .35, 0, 1), [(0, '#7a1216'), (.6, '#841518'), (1, '#94201c')]) * (1 + (fbm(500, 7, 821, 3, .5, sh) - .5)[..., None] * .12)
    cl = fbm(520, 60, 1841, 5, .52, sh); side = smooth(.36, .98, x / w) * smooth(.30, .55, t) * smooth(1.02, .86, t); th = .92 - .42 * side; m = smooth(th, th + .03, cl); sp = smooth(.62, .73, fbm(7, 7, 855, 2, .5, sh)) * smooth(th - .10, th, cl)
    g = np.resize(L.GOLD[300:720], (h, w, 3)); gc = np.resize(L.GCOV[300:720], sh)
    m = np.clip(np.maximum(m, sp * .9), 0, 1) * gc * side; col = mix(base, g * .86, m * .80)
    d = nd.gaussian_filter((rng(17).random(sh) > .9995).astype(np.float32), .9) * 7; col = mix(col, np.broadcast_to(hexc('#f3d186'), col.shape), np.clip(d, 0, 1) * smooth(.2, .5, t) * smooth(2.4, .9, t) * .6)
    return mix(np.broadcast_to(hexc('#7a1216'), col.shape), col, smooth(.36, .52, t))

def glints(seed):
    """Einzelne Goldlichter auf dem Wasser; zwei Lagen blenden gegeneinander."""
    h, w = 520, 1320; sh = (h, w); y = np.mgrid[0:h, 0:w][0] / h; n = fbm(64, 2.8, seed, 3, .6, sh); m = smooth(.70, .80, n) * smooth(0, .06, y) * (1 - smooth(.45, 1, y))
    return np.broadcast_to(hexc('#ffe2a0'), (h, w, 3)), m

if __name__ == '__main__':
    # Ein Name als zweites Argument baut nur dieses Teil.
    only = sys.argv[2] if len(sys.argv) > 2 else ''
    if only == 'lack': save(band(), None, 'lack'); sys.exit()
    save(*junk('schale', 141), 'dschunke-a'); save(*junk('gold', 151), 'dschunke-b'); save(*moon(), 'mond'); save(*lantern(), 'laterne'); save(band(), None, 'lack'); save(*glints(31), 'glanz-1', 60); save(*glints(57), 'glanz-2', 60)
