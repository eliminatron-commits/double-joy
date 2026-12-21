"""Lackbild (sơn mài) in Ebenen: Himmel mit Blattgold, drei Felsreihen, Wasser. Rein rechnerisch, fester Zufall."""
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as nd

W, H = 1320, 1740
HOR = 1130            # Wasserlinie
OUT = sys.argv[1] if len(sys.argv) > 1 else '.'
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)

def rng(seed): return np.random.default_rng(seed)
def noise(sx, sy, seed, shape=(H, W)):
    """Weiches Rauschen mit Korrelationslänge sx, sy in Pixeln, 0…1."""
    h, w = shape; gy, gx = int(h / sy) + 4, int(w / sx) + 4
    g = rng(seed).random((gy, gx)).astype(np.float32)
    oy, ox = rng(seed + 1).random(2)
    c = np.array([np.broadcast_to(((np.arange(h) / sy) + 1 + oy)[:, None], (h, w)), np.broadcast_to((np.arange(w) / sx) + 1 + ox, (h, w))])
    return np.clip(nd.map_coordinates(g, c, order=3, mode='wrap'), 0, 1)
def fbm(sx, sy, seed, o=5, gain=.5, shape=(H, W)):
    a, s, t = 1.0, 0, 0
    for i in range(o):
        s = s + a * noise(max(sx / 2**i, 1.2), max(sy / 2**i, 1.2), seed + i * 17, shape); t += a; a *= gain
    return s / t
def warp(img, dx, dy): return nd.map_coordinates(img, [np.clip(yy + dy, 0, H - 1), np.clip(xx + dx, 0, W - 1)], order=1)
def smooth(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def hexc(s): return np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)], np.float32) / 255
def ramp(t, stops):
    xs = [s[0] for s in stops]; cs = np.array([hexc(s[1]) for s in stops])
    return np.stack([np.interp(t, xs, cs[:, i]) for i in range(3)], -1).astype(np.float32)
def mix(a, b, m): return a + (b - a) * m[..., None]
def save(rgb, name, alpha=None, q=82):
    a = np.clip(rgb, 0, 1)
    if alpha is not None: a = np.concatenate([a, np.clip(alpha, 0, 1)[..., None]], -1)
    im = Image.fromarray((a * 255 + .5).astype(np.uint8)); im.save(f'{OUT}/{name}.webp', quality=q, method=6, alpha_quality=80); im.save(f'{OUT}/{name}.png')
    import os; print(name, im.size, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KiB')

BAND = '#7a1216'
grain = fbm(3, 3, 5, 2)
lacq = fbm(420, 160, 11, 5)          # Wolkigkeit der Lackschichten
brush = fbm(500, 7, 21, 3)           # Schleifspuren, waagerecht

# ---------- Blattgold ----------
def goldleaf(seed, scale=1.0):
    """Farbe und Deckung von Blattgold: quadratische Blätter mit leicht versetzten Tönen, Risse, Abrieb."""
    n = 118 * scale
    jx = xx + 14 * (fbm(90, 90, seed, 3) - .5) * 2; jy = yy + 14 * (fbm(90, 90, seed + 3, 3) - .5) * 2
    cx, cy = np.floor(jx / n + .37 * np.floor(jy / n)).astype(int), np.floor(jy / n).astype(int)
    tone = rng(seed).random((64, 64)).astype(np.float32)[cy % 64, cx % 64]
    fx, fy = (jx / n + .37 * np.floor(jy / n)) % 1, (jy / n) % 1
    seam = np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy)) * n
    crumple = fbm(26, 26, seed + 9, 4); fine = fbm(5, 5, seed + 12, 2)
    gx, gy = np.gradient(nd.gaussian_filter(crumple, 1.4)); rel = np.clip(.5 + (gx * .8 - gy) * 16, 0, 1)
    t = np.clip(.10 + .34 * rel + .22 * tone + .26 * crumple + .14 * fine, 0, 1)
    col = ramp(t, [(0, '#7a3f16'), (.3, '#b67a2c'), (.52, '#d9a549'), (.74, '#f0cd7c'), (1, '#fff0c2')])
    ridged = 1 - np.abs(2 * warp(fbm(150, 105, seed + 31, 3, .4), 22 * (fine - .5), 22 * (crumple - .5)) - 1)
    crack = smooth(.984, .996, ridged) * smooth(.42, .55, fbm(80, 80, seed + 33, 2))
    wear = smooth(.66, .78, fbm(16, 12, seed + 35, 4)) * .8
    cover = 1 - np.maximum(np.maximum(crack * .6, wear), smooth(1.8, .3, seam) * .30)
    return col, cover
GOLD, GCOV = goldleaf(101)

# ---------- Himmel ----------
def sky():
    t = yy / HOR
    base = ramp(np.clip(t + (lacq - .5) * .16, 0, 1), [(0, BAND), (.22, '#7a1216'), (.45, '#8d1a1a'), (.68, '#a62b1c'), (.86, '#bd4a21'), (1, '#c9652b')])
    base = base * (1 + (brush - .5)[..., None] * .10 * smooth(.1, .5, t)[..., None])
    # Wolkenbänder aus Blattgold: lange, geschwungene Zungen, nach unten dichter
    cl = fbm(560, 74, 41, 5, .52); cl = warp(cl, 60 * (fbm(300, 200, 47, 3) - .5), 40 * (fbm(260, 160, 49, 3) - .5))
    dens = smooth(.24, 1.02, t)
    th = .80 - .42 * dens
    m = smooth(th, th + .035, cl)
    speck = smooth(.60, .72, fbm(7, 7, 55, 2)) * smooth(th - .10, th + .02, cl)
    m = np.clip(np.maximum(m, speck * .9), 0, 1) * GCOV
    glow = np.exp(-((t - 1.0) / .20) ** 2)
    col = mix(base, GOLD * (.72 + .42 * smooth(.3, 1, t))[..., None], m * (.42 + .56 * smooth(.35, .9, t)))
    col = col + glow[..., None] * hexc('#ffb657') * .20
    # Goldstaub im oberen Lack
    d = rng(7).random((H, W)); dust = nd.gaussian_filter((d > .99955).astype(np.float32), .9) * 7
    col = mix(col, np.broadcast_to(hexc('#f3d186'), col.shape), np.clip(dust, 0, 1) * smooth(.05, .3, t) * .75)
    # Oben exakt die Bandfarbe, damit der Kopf nahtlos übergeht
    col = mix(np.broadcast_to(hexc(BAND), col.shape), col, smooth(.0, .17, t))
    return col

# ---------- Karstfelsen ----------
def ridge(towers, seed, rough):
    """Oberkante als Hüllkurve steiler, oben runder Türme."""
    x = np.arange(W, dtype=np.float32); top = np.full(W, HOR + 60, np.float32)
    n1 = fbm(46, 4, seed, 4, .55, (4, W))[0] - .5; n2 = fbm(9, 4, seed + 5, 2, .5, (4, W))[0] - .5
    for cx, w, h, p, lean in towers:
        u = (x - cx) / w; u = u + lean * (1 - np.clip(np.abs(u), 0, 1)) * .25
        prof = np.clip(1 - np.abs(u) ** p, 0, None) ** (1 / 2.1)
        prof = prof * (1 + .07 * np.sin(u * 5.1 + cx) * (1 - np.abs(np.clip(u, -1, 1))))
        t = HOR + 24 - h * prof; t = np.where(np.abs(u) < 1, t, HOR + 60); top = np.minimum(top, t)
    hgt = np.clip((HOR - top) / 300, 0, 1)
    return top + (n1 * 46 + n2 * 13) * rough * (.35 + hgt)

def rocks(towers, seed, near, name, q=80):
    top = ridge(towers, seed, 1)
    d = yy - top[None, :]                                   # Tiefe unter der Kante
    slope = nd.gaussian_filter1d(np.gradient(nd.gaussian_filter1d(top, 9)), 7)[None, :]
    # Senkrechte Klüfte
    st = warp(fbm(20 + 10 * near, 190, seed + 20, 5, .6), 26 * (fbm(120, 170, seed + 25, 3) - .5), 0)
    fine = warp(fbm(6, 58, seed + 40, 3, .55), 16 * (fbm(60, 90, seed + 45, 2) - .5), 0)
    ledge = 1 - np.abs(2 * fbm(130, 30, seed + 50, 4) - 1)
    lit = np.clip(.5 - slope * .30, 0, 1)                   # Licht von links oben
    v = .40 * st + .22 * fine + .22 * lit + .16 * ledge
    v = (v - v.mean()) / v.std()
    depth = np.clip(d / 460, 0, 1)
    body = ramp(np.clip(.5 + v * .24 - depth * .10, 0, 1), {
        0: [(0, '#6d2218'), (.5, '#8c3420'), (1, '#b45a2c')],
        1: [(0, '#3a100e'), (.45, '#5a1a15'), (.8, '#84301d'), (1, '#a8552a')],
        2: [(0, '#140706'), (.45, '#2a0e0c'), (.78, '#4c1712'), (1, '#7a2f1c')]}[near])
    # Blattgold auf den Lichtkanten, Eierschale auf den hellsten
    hl = smooth(1.05 - .15 * near, 1.75 - .15 * near, v + .25 * (fbm(60, 60, seed + 60, 3) - .5) * 4) * smooth(2, 26, d) * (1 - smooth(260, 520, d))
    body = mix(body, GOLD * [.80, .92, 1.0][near], np.clip(hl * GCOV * [.55, .8, .95][near], 0, 1))
    if near:
        shell = smooth(2.0, 2.35, v + .5 * lit) * smooth(4, 24, d) * (1 - smooth(160, 340, d))
        c = 1 - smooth(.93, .985, 1 - np.abs(2 * fbm(13, 13, seed + 70, 2) - 1))
        body = mix(body, np.broadcast_to(hexc('#f3e9d6'), body.shape), shell * c * .9)
    # Goldene Randlinie wie eine Lackzeichnung
    rim = np.exp(-((d - 2.6) / (1.5 + .5 * near)) ** 2) * smooth(.30, .62, fbm(90, 40, seed + 80, 3))
    body = mix(body, np.broadcast_to(hexc('#f2cf83'), body.shape), rim * [.55, .75, .9][near])
    # Bewuchs auf Kuppen und Absätzen
    if near:
        tuft = smooth(.40, .52, fbm(15, 11, seed + 90, 3)) * np.exp(-np.clip(d - 10, 0, None) / (20 + 12 * near)) * smooth(-6, 4, d) * (1 - smooth(1.1, 2.6, np.abs(slope))) + smooth(.60, .68, fbm(34, 15, seed + 92, 3)) * smooth(1.2, .2, np.abs(st - .5) * 4) * (1 - smooth(120, 380, d)) * .8
        green = ramp(fbm(6, 6, seed + 95, 2), [(0, '#10201a'), (.55, '#24463a'), (.8, '#5f7a45'), (1, '#c9a94f')])
        body = mix(body, green, np.clip(tuft, 0, 1) * .95)
        top_n = (fbm(9, 9, seed + 99, 2) - .38) * 30 * (1 - smooth(.7, 1.8, np.abs(slope)))
        alpha = smooth(-1.2, 1.2, d + np.clip(top_n, 0, None))
    else: alpha = smooth(-1.2, 1.2, d)
    # Dunst am Fuß: Goldstaub löst den Fels auf
    fog = smooth(HOR - [250, 190, 95][near], HOR + 6, yy) * (.62 + .55 * (fbm(420, 40, seed + 110, 4) - .3))
    fogc = ramp(fbm(300, 40, seed + 115, 4), [(0, '#b4461f'), (.55, '#d58237'), (1, '#f0bf6c')])
    body = mix(body, fogc, np.clip(fog, 0, 1) * [.92, .74, .5][near])
    alpha = alpha * (yy < HOR + 3)
    return body * (1 + (grain - .5)[..., None] * .06), alpha

FAR = [(60, 58, 330, 3.2, .3), (150, 66, 215, 2.6, -.2), (262, 40, 120, 2.2, .3), (415, 52, 235, 3.0, -.3), (492, 60, 330, 3.4, .25), (575, 44, 185, 2.6, .2), (668, 36, 96, 2.2, 0),
       (805, 46, 160, 2.6, -.2), (882, 58, 285, 3.2, .3), (955, 48, 205, 2.7, -.3), (1080, 66, 360, 3.3, -.2), (1165, 54, 250, 2.8, .2), (1260, 70, 400, 3.2, .1)]
MID = [(-20, 120, 560, 3.6, .35), (92, 62, 395, 3.2, -.3), (172, 58, 245, 2.7, .25), (246, 44, 128, 2.3, .1), (330, 26, 52, 2.0, 0), (1010, 34, 92, 2.2, -.2), (1082, 58, 262, 2.8, -.3), (1158, 66, 455, 3.4, .3), (1240, 74, 610, 3.6, -.25), (1335, 90, 500, 3.2, .2)]
NEAR = [(-30, 96, 330, 3.2, .4), (72, 46, 150, 2.6, .25), (140, 30, 58, 2.1, .1), (1196, 36, 78, 2.2, -.3), (1262, 52, 212, 2.8, -.25), (1345, 78, 350, 3.2, .2)]

# ---------- Wasser ----------
def water(scene):
    wy = np.clip(yy - HOR, 0, None); depth = wy / (H - HOR)
    rip = fbm(210, 6, 301, 4, .55); rip2 = fbm(70, 3.2, 311, 3, .6)
    amp = 3 + 30 * depth
    src_y = np.clip(HOR - wy * 1.18 - 4 + (rip - .5) * amp * 2.2, 0, HOR - 1); src_x = np.clip(xx + (rip2 - .5) * amp * 1.6, 0, W - 1)
    ref = np.stack([nd.map_coordinates(nd.gaussian_filter(scene[..., i], (3, 1)), [src_y, src_x], order=1) for i in range(3)], -1)
    deep = ramp(np.clip(depth + (lacq - .5) * .2, 0, 1), [(0, '#a63a1e'), (.25, '#7a1f19'), (.6, '#4c1012'), (1, '#2b0a0c')])
    col = mix(ref * .92, deep, .30 + .62 * smooth(.05, .8, depth))
    ln = smooth(.70, .80, rip2 * .62 + rip * .38 + .04) * (1 - smooth(.35, .95, depth)) + smooth(.735, .80, rip2 * .5 + rip * .5) * .6 * (1 - depth)
    col = mix(col, GOLD * 1.02, np.clip(ln, 0, 1) * .78 * GCOV)
    col = mix(col, np.broadcast_to(hexc('#ffd58a'), col.shape), np.exp(-(wy / 7) ** 2) * .5)
    return col * (1 + (brush - .5)[..., None] * .08)

if __name__ == '__main__':
    from concurrent.futures import ProcessPoolExecutor as P
    with P(4) as px:
        j = [px.submit(sky), px.submit(rocks, FAR, 500, 0, 'far'), px.submit(rocks, MID, 600, 1, 'mid'), px.submit(rocks, NEAR, 700, 2, 'near')]
        s = j[0].result(); (f, fa), (m, ma), (n, na) = [x.result() for x in j[1:]]
    comp = mix(mix(mix(s, f, fa), m, ma), n, na); w = water(comp)
    full = np.where((yy < HOR)[..., None], comp, w)
    Image.fromarray((np.clip(full, 0, 1) * 255).astype(np.uint8)).save(f'{OUT}/full.png')
    if '--layers' in sys.argv:
        save(s[:HOR + 8], 'sky'); top = HOR - 420
        save(f[top:HOR + 4], 'far', fa[top:HOR + 4]); t2 = HOR - 640; save(m[t2:HOR + 4], 'mid', ma[t2:HOR + 4]); t3 = HOR - 440; save(n[t3:HOR + 4], 'near', na[t3:HOR + 4]); save(w[HOR:], 'water')
