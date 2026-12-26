# 赤城山の木の絵(樹種ごと)を作る → picture/akagi/trees.webp(4 × 4 ます。1 ます 512)
# 枝は「光のある所へ伸びる」計算(space colonization)で育て、枝先に葉を 1 枚ずつ付ける。だから枝葉のすき間に空が透ける。
# 使い方: gcc -O3 -march=native -ffast-math -shared -fPIC draw.c -o /tmp/draw.so -lm; python3 make_trees.py
import ctypes, numpy as np, colorsys, sys, os
from scipy.spatial import cKDTree
from scipy import ndimage
from PIL import Image
lib = ctypes.CDLL('/tmp/draw.so'); FP = ctypes.POINTER(ctypes.c_float); lib.draw.argtypes = [FP, ctypes.c_int, FP, ctypes.c_int, ctypes.c_float, ctypes.c_float, ctypes.c_int, ctypes.c_float, FP]
CELL, SS = 512, 3

def cluster(rng, lobes, points, shell):
    A = []; vol = np.array([l[3]*l[4]*l[5] for l in lobes]) ** .75; vol /= vol.sum()
    for l, k in zip(lobes, rng.multinomial(points, vol)):
        d = rng.normal(size=(k, 3)); d /= np.linalg.norm(d, axis=1)[:, None]; r = rng.random(k) ** (1/3); r = shell * (1 - (1 - r) * .55) + (1 - shell) * r; A.append(np.array(l[:3]) + d * r[:, None] * np.array(l[3:]))
    return np.vstack(A)

def crown(lo, hi, wide, peak=.45, full=.55, gap=.25, size=2.4, flat=1., cx=0., pads=30, lift=0.):
    """樹冠の輪郭 + むら。lo..hi: 高さ、wide: いちばん広い所の半径、peak: それが下から何割か、gap: 葉のない所の割合、size: むらの大きさ m、flat: 小さいほど横に層になる"""
    def f(rng, points):
        n = points * 12; t = rng.random(n); y = lo + (hi - lo) * t; a = rng.uniform(0, 6.283, n)
        w = np.where(t < peak, (t / peak), (1 - t) / (1 - peak)); w = wide * np.sqrt(np.clip(1 - (1 - w) ** 2, 0, 1)) ** full
        r = w * 1.25 * np.sqrt(rng.random(n)); x, z = np.cos(a) * r, np.sin(a) * r * .55   # 奥行きは薄く(すき間から向こうが見える)
        # 枝ごとの葉のまとまり: 高さは均等に、向きは左右へ順ぐりに。外側ほど小さい。まとまりの外は葉がない(枝と空が見える)
        U = np.linspace(0, 1, 80); prof = wide * np.sqrt(np.clip(1 - (1 - np.where(U < peak, U / peak, (1 - U) / (1 - peak))) ** 2, 0, 1)) ** full
        best = np.full(n, 9.); turn = rng.uniform(0, 6.283)
        for i in range(pads):
            q = .03 + .95 * (i + rng.uniform(.1, .9)) / pads; ww = np.interp(q, U, prof); b = turn + i * 2.399 + rng.uniform(-.35, .35); k = [.93, .60, .88, .32, .97][i % 5] * rng.uniform(.88, 1.08); rr = size * [.42, .60, .46, .66, .34][i % 5] * rng.uniform(.82, 1.2) * (.75 + .35 * ww / wide)
            c = (np.cos(b) * ww * k, lo + (hi - lo) * q + lift * (np.abs(np.cos(b)) * k - .5), np.sin(b) * ww * k * .55); tilt = -.22 * np.sign(c[0]) * k * (1 if lift >= 0 else -1)
            dx, dy, dz = x - c[0], y - c[1], z - c[2]; dy = dy + dx * tilt; ry = rr * flat * rng.uniform(.8, 1.15); d = np.sqrt((dx / rr) ** 2 + np.where(dy > 0, dy / ry, dy / (ry * .62)) ** 2 + (dz / rr) ** 2); best = np.minimum(best, d)
        v = np.zeros(n)
        for i in range(8): k = rng.normal(size=3); k /= np.linalg.norm(k); k *= 6.283 / (size * rng.uniform(.35, .8)); k[2] *= .4; k[1] /= max(flat, .5); v += np.sin(np.column_stack([x, y, z]) @ k + rng.uniform(0, 6.283))
        ok = (best + v * .055 < 1.02) & (v > np.quantile(v, gap)); A = np.column_stack([cx + x, y, z])[ok]; return A[:points]
    return f

def grow(rng, H, stems, lobes, points, step=.24, reach=3.2, kill=.42, up=.12, shell=.55):
    """stems: [(根元 x, z, 上の x, z, 高さ, 太さの元)]。lobes: 葉のかたまり [(x, y, z, rx, ry, rz)]。返す: 節の位置, 親"""
    if callable(lobes): A = lobes(rng, points)
    else: A = cluster(rng, lobes, points, shell)
    pos, par = [], []
    for (x0, z0, x1, z1, top, wob) in stems:
        n = int(top / step); last = -1; ph = rng.random(4) * 6.28
        for i in range(n + 1):
            t = i / n; q = [x0 + (x1 - x0) * t ** 1.2 + wob * np.sin(t * 5 + ph[0]) * t * .5 + wob * .4 * np.sin(t * 13 + ph[1]) * t, t * top, z0 + (z1 - z0) * t ** 1.2 + wob * np.sin(t * 6 + ph[2]) * t * .5]
            pos.append(q); par.append(last); last = len(pos) - 1
    pos = [np.array(p) for p in pos]
    for it in range(220):
        tree = cKDTree(np.array(pos)); d, i = tree.query(A, distance_upper_bound=reach if it else 99); ok = np.isfinite(d)
        if not ok.any(): break
        P = np.array(pos); new = {}
        v = (A[ok] - P[i[ok]]); v /= np.linalg.norm(v, axis=1)[:, None] + 1e-9
        S = np.zeros_like(P); np.add.at(S, i[ok], v); idx = np.unique(i[ok]); g = S[idx]; g /= np.linalg.norm(g, axis=1)[:, None] + 1e-9
        g += np.array([0, up, 0]) + rng.normal(size=g.shape) * .16; g /= np.linalg.norm(g, axis=1)[:, None]
        q = P[idx] + g * step; near, _ = tree.query(q); keep = near > step * .5
        if not keep.any(): break
        for a, b in zip(idx[keep], q[keep]): pos.append(b); par.append(int(a))
        d, _ = cKDTree(np.array(pos)).query(A); A = A[d > kill]
        if len(A) < 4: break
    return np.array(pos), np.array(par)

def radii(par, tip, power=2.05):
    r = np.zeros(len(par))
    for i in range(len(par) - 1, -1, -1):
        r[i] = max(r[i], tip ** power)
        if par[i] >= 0: r[par[i]] += r[i]
    return r ** (1 / power)

def hsv(h, s, v): return colorsys.hsv_to_rgb(h, s, v)

def render(rng, H, W, pos, par, bark, leaf, trunk=1., tip=.0085, thick=1.):
    H, W = H * 1.07, W * 1.07   # まわりに少し余白(ゲームの側で 1.07 倍して、高さは変えない)
    r = radii(par, tip); raw = r / tip; r *= trunk * leaf.get('girth', .20) / r[0]; r = np.maximum(r, .0125 * H / 14)   # 葉のない小枝も消えない太さ
    base = pos[:, 1] < .5; r[base] *= 1 + (.5 - pos[base, 1]) * .5   # 根張り
    kids = np.bincount(par[par >= 0], minlength=len(par)); i = np.where(par >= 0)[0]
    caps = np.column_stack([pos[par[i]], np.minimum(r[par[i]], r[i] * 1.35 + .004), pos[i], r[i], np.full(len(i), bark)]).astype(np.float32)
    thin = np.where((raw < leaf['on']) & (pos[:, 1] > leaf.get('low', .12) * H))[0]; k = leaf['count']; N = len(thin) * k
    at = np.repeat(pos[thin], k, 0) + rng.normal(size=(N, 3)) * np.array([1, leaf.get('flat', .7), 1]) * leaf['spread']; at[:, 1] -= leaf.get('droop', 0) * rng.random(N)
    size = leaf['size'] * rng.uniform(.7, 1.3, N); tone = np.repeat(rng.normal(size=len(thin)), k) * .5 + rng.normal(size=N) * .5   # 枝先ごとに色がそろう
    h, s, v = leaf['hsv']; rgb = np.array([hsv(h + leaf.get('dh', .018) * t, min(1, max(0, s + .08 + .05 * q)), v * .92 * (1 + .13 * t)) for t, q in zip(tone, rng.normal(size=N))])
    ang = rng.uniform(0, 6.283, N) if not leaf.get('hang') else rng.normal(-1.57, .7, N)
    if leaf.get('star'):   # 枝先から放射状に開く
        ang = np.repeat(rng.uniform(0, 6.283, len(thin)), k) + np.tile(np.arange(k) * 6.283 / k, len(thin)) + rng.normal(size=N) * .25; at[:, 0] += np.cos(ang) * size * .5; at[:, 1] += np.sin(ang) * size * .42 - size * .10
    # 枝ごとに葉の付き方を変える: よく茂る枝・まばらな枝・葉のない枯れ枝。内側(幹の近く)は葉が少なく、枝が見える(利用者の指示)
    limb = np.arange(len(par)); big = leaf.get('limb', 4.2)
    for i in range(len(par)):
        if par[i] >= 0 and raw[par[i]] < big: limb[i] = limb[par[i]]
    lush = rng.choice(leaf.get('lush', [0, .14, .38, .72, 1.]), p=[.15, .15, .22, .26, .22], size=len(par))[limb]; far = np.hypot(pos[:, 0] - np.average(pos[:, 0]), (pos[:, 1] - H * .60) * 1.1) / (H * .36)
    lush = np.clip(lush * np.clip(.35 + .75 * far, .3, 1.), leaf.get('least', 0), 1) * rng.choice([.25, .8, 1.], p=[.22, .33, .45], size=len(par))
    keep = rng.random(N) < np.repeat(lush[thin], k); stray = rng.random(N) < .03; at[stray] += rng.normal(size=(int(stray.sum()), 3)) * leaf['spread'] * 1.2; keep |= stray & (rng.random(N) < .5)
    L = np.column_stack([at, size, size * leaf['wide'], ang, rng.uniform(0, 1.57, N), rgb, np.full(N, leaf.get('kind', 0))]).astype(np.float32)[keep]
    L = L[(np.abs(L[:, 0]) < W/2 - .05) & (L[:, 1] < H * .996) & (L[:, 1] > .02)]
    R = CELL * SS; out = np.zeros((R, R, 4), np.float32); lib.draw(np.ascontiguousarray(caps).ctypes.data_as(FP), len(caps), np.ascontiguousarray(L).ctypes.data_as(FP), len(L), W, H, R, thick, out.ctypes.data_as(FP))
    a = out.reshape(CELL, SS, CELL, SS, 4).mean((1, 3)); al = a[..., 3:]; c = a[..., :3] / np.maximum(al, 1e-4)
    print('  節', len(pos), '葉', len(L), 'うまり', round(float((al > .5).mean()), 2), flush=True)
    return np.dstack([c, al])

def lobes_round(rng, cx, cy, rx, ry, n, size, flat=.75, bottom=-1.):
    """丸くそろわない樹冠: 大きさの違う葉のかたまりを、外側に散らして置く"""
    o = []
    for i in range(n * 30):
        a, e = rng.uniform(0, 6.283), rng.uniform(bottom, 1); q = np.sqrt(max(0, 1 - e * e)); k = rng.uniform(.52, .92)
        c = np.array([cx + np.cos(a) * q * rx * k, cy + e * ry * k, np.sin(a) * q * rx * k]); s = size * rng.uniform(.62, 1.25)
        if all(np.linalg.norm((c - p[:3]) * [1, 1.25, .8]) > (s + p[3]) * .72 for p in o): o.append((*c, s, s * flat * rng.uniform(.75, 1.15), s))
        if len(o) >= n: break
    return o

# 葉の色は「光の量」(画面の値の約 2 乗)で書く
H = W = 14.
def mizunara(seed):   # ミズナラ: 太い幹が低い所で分かれ、太い枝が斜めに張る。広い樹冠、葉のまとまりの間に枝と空
    r = np.random.default_rng(seed); bend = (-.5, .15, .95)[seed % 3]; f = crown(3.3, 13.2, (6.1, 5.7, 5.8)[seed % 3], .46, .60, .16, 2.9, .74, bend * .6, 30, .5)
    p, q = grow(r, H, [(0, 0, bend, 0, 4.4, .26)], f, 5200, up=.05, kill=.38)
    return render(r, H, W, p, q, 1, dict(on=2.3, count=10, spread=.25, size=.25, wide=.52, hsv=(.258, .76, .20), girth=.40, flat=.75), thick=1.1)
def buna(seed):       # ブナ: まっすぐな灰白色の幹、扇のように上へ開く枝、水平の葉の層
    r = np.random.default_rng(seed); two = seed == 13; f = crown(3.5, 13.4, (5.7, 5.4, 5.8)[seed % 3], .34, .72, .16, 2.9, .40, 0, 32, -.5)
    S = [(-.12, 0, -.9, .2, 7.4, .08), (.14, .1, .95, -.2, 7.0, .08)] if two else [(0, 0, r.uniform(-.25, .25), 0, 7.4, .07)]
    p, q = grow(r, H, S, f, 5200, up=.26, kill=.38)
    return render(r, H, W, p, q, 2, dict(on=2.3, count=10, spread=.25, size=.21, wide=.58, hsv=(.240, .74, .25), girth=.25 if two else .33, flat=.45), thick=1.0)
def shirakaba(seed, stems):   # シラカンバ: 細く白い幹の株立ち。葉は小さく、枝先が垂れる
    r = np.random.default_rng(seed); S, F = [], []
    for i in range(stems):
        x = 0 if stems == 1 else (-.55, .60, .05)[i]; lean = r.uniform(-.35, .35) if stems == 1 else (-1.35, 1.45, .2)[i]; top = (13.4, 11.4, 12.7)[i]; S.append((x, (i - 1) * .3 if stems > 1 else 0, x + lean, 0, top * .95, .08)); F.append(crown(top * .30, top, 3.0 if stems == 1 else 2.35, .36, .75, .20, 1.9, .95, x + lean * .6, 20 if stems == 1 else 13, -.7))
    p, q = grow(r, H, S, lambda rng, n: np.vstack([g(rng, n // stems) for g in F]), 3400, up=.16, reach=2.8, kill=.34)
    return render(r, H, W, p, q, 3, dict(on=2.3, count=11, spread=.17, size=.155, wide=.60, hsv=(.222, .72, .32), girth=.155 if stems == 1 else .125, flat=1.2, droop=1.05, hang=1), thick=.75)
def dakekanba(seed):  # ダケカンバ: 曲がりくねった赤みのある幹。葉は小さなまとまりで、まばら
    r = np.random.default_rng(seed); f = crown(3.6, 13.4, 5.7, .55, .62, .22, 1.95, .75, .2, 30, .4)
    p, q = grow(r, H, [(-.12, 0, -1.8, .3, 6.4, .55), (.12, .1, 1.7, -.3, 7.0, .60)], f, 3600, up=.08, kill=.40)
    return render(r, H, W, p, q, 4, dict(on=2.3, count=9, spread=.22, size=.18, wide=.64, hsv=(.236, .72, .26), girth=.23, flat=.8), thick=.85)
def kaede(seed):      # カエデ: 根元近くで分かれ、横に広がる明るい葉の段
    r = np.random.default_rng(seed); f = crown(3.0, 13.0, 6.2, .36, .66, .18, 2.7, .34, 0, 30, -.3)
    p, q = grow(r, H, [(0, 0, -.9, 0, 4.4, .16), (.12, 0, 1.1, .3, 5.2, .16)], f, 5000, up=.10, kill=.38)
    return render(r, H, W, p, q, 5, dict(on=2.3, count=9, spread=.22, size=.21, wide=.42, hsv=(.226, .80, .30), girth=.20, flat=.42, dh=.022, star=1), thick=.95)
def konara(seed):     # コナラ: たまご形
    r = np.random.default_rng(seed); f = crown(3.0, 13.4, 4.7, .40, .78, .18, 2.3, .80, 0, 30, .2)
    p, q = grow(r, H, [(0, 0, .45, 0, 7.6, .20)], f, 4600, up=.18, kill=.38)
    return render(r, H, W, p, q, 1, dict(on=2.3, count=10, spread=.25, size=.21, wide=.50, hsv=(.234, .74, .215), girth=.25, flat=.85), thick=1.0)
def kuri(seed):       # クリ: 下が広い三角の形。長い葉が枝先から星のように開く
    r = np.random.default_rng(seed); f = crown(2.8, 13.2, 5.9, .26, .95, .18, 2.2, .72, 0, 32, -.2)
    p, q = grow(r, H, [(0, 0, -.35, 0, 7.4, .14)], f, 4200, up=.14, kill=.42)
    return render(r, H, W, p, q, 1, dict(on=2.0, count=8, spread=.13, size=.46, wide=.25, hsv=(.236, .78, .24), girth=.28, flat=.8, star=1), thick=.95)
def ryobu(seed):   # リョウブ: 株立ちの低木
    r = np.random.default_rng(seed); H, W = 2.6, 3.6; S = [(x * .22, r.uniform(-.2, .2), x * .75 + r.uniform(-.1, .1), r.uniform(-.4, .4), r.uniform(1.2, 1.9), .08) for x in (-1.6, -.8, 0, .7, 1.5)]
    L = crown(.12, 2.35, 1.42, .42, .55, .14, .95, .8, 0, 26, .1)
    p, q = grow(r, H, S, L, 2200, step=.075, reach=1.1, kill=.13, up=.12, shell=.2)
    return render(r, H, W, p, q, 5, dict(on=2.3, count=6, spread=.085, least=.35, limb=2.6, size=.13, wide=.42, hsv=(.240, .76, .24), girth=.028, star=1, low=.05), tip=.004, thick=1.)
def tsutsuji(seed):   # ツツジ類: 細かい枝が横に広がる
    r = np.random.default_rng(seed); H, W = 1.9, 3.2; S = [(x * .18, r.uniform(-.1, .1), x * .7, r.uniform(-.3, .3), r.uniform(.7, 1.15), .10) for x in (-1.5, -.7, .1, .8, 1.5)]
    L = crown(.08, 1.65, 1.30, .38, .5, .14, .80, .6, 0, 28, .05)
    p, q = grow(r, H, S, L, 2400, step=.06, reach=.9, kill=.10, up=.04, shell=.2)
    return render(r, H, W, p, q, 5, dict(on=2.3, count=6, spread=.065, least=.35, limb=2.6, size=.062, wide=.50, hsv=(.262, .72, .175), girth=.022, low=.04), tip=.003, thick=1.)
def sasa(seed, tall):   # ササ: 立った稈の先に、手のひらのように開く細長い葉。背丈はふぞろいで、両はしは低くまばら
    r = np.random.default_rng(seed); H, W = tall, tall * 2.2; caps, lf = [], []; ph = r.random(4) * 6.28
    for _ in range(330):
        x = r.uniform(-.48, .48) * W; e = 1 - abs(2 * x / W) ** 2.2; top = (.52 + .16 * np.sin(x * 5 / tall + ph[0]) + .12 * np.sin(x * 11 / tall + ph[1])) * (.35 + .65 * e)
        if r.random() > .35 + .65 * e: continue
        z = r.uniform(-.4, .4); h = H * max(.14, top * r.uniform(.65, 1.15)); x1 = x + r.normal() * .10; caps.append([x, 0, z, .0045, x1, h, z, .0025, 5])
        for y in np.linspace(h * .45, h, 2):
            f = y / h; c = np.array([x + (x1 - x) * f, y, z]); turn = r.normal() * .35
            for a in np.linspace(-1.1, 1.1, r.integers(3, 6)) + turn:
                l = r.uniform(.12, .21); d = 1.57 + a * 1.2; t = r.normal() * .5; g = r.uniform(.8, 1.15); col = np.array(hsv(.245 + .018 * t, .78, .16 * g)); lf.append([c[0] + np.cos(d) * l * .5, c[1] + np.sin(d) * l * .36 - abs(a) * .03, z + r.normal() * .06, l, l * .20, np.arctan2(np.sin(d) * .7 - abs(a) * .28, np.cos(d)), r.uniform(.5, 1.57), *col, 1])
    caps, L = np.array(caps, np.float32), np.array(lf, np.float32); R = CELL * SS; out = np.zeros((R, R, 4), np.float32); L = L[(np.abs(L[:, 0]) < W/2 - .1) & (L[:, 1] < H - .02)]
    caps = np.ascontiguousarray(caps); L = np.ascontiguousarray(L); lib.draw(caps.ctypes.data_as(FP), len(caps), L.ctypes.data_as(FP), len(L), W, H, R, 1.0, out.ctypes.data_as(FP))
    a = out.reshape(CELL, SS, CELL, SS, 4).mean((1, 3)); al = a[..., 3:]; print('  葉', len(L), 'うまり', round(float((al > .5).mean()), 2), flush=True); return np.dstack([a[..., :3] / np.maximum(al, 1e-4), al])

CELLS = [('ミズナラ1', lambda: mizunara(1)), ('ミズナラ2', lambda: mizunara(2)), ('ミズナラ3', lambda: mizunara(3)), ('ブナ1', lambda: buna(11)), ('ブナ2', lambda: buna(12)), ('ブナ3', lambda: buna(13)), ('シラカンバ1', lambda: shirakaba(21, 1)), ('シラカンバ2', lambda: shirakaba(22, 3)),
  ('ダケカンバ', lambda: dakekanba(31)), ('カエデ', lambda: kaede(41)), ('コナラ', lambda: konara(51)), ('クリ', lambda: kuri(61)), ('リョウブ', lambda: ryobu(71)), ('ツツジ', lambda: tsutsuji(81)), ('ササ1', lambda: sasa(91, 1.1)), ('ササ2', lambda: sasa(92, 1.5))]
def finish(c):   # 光の量 → sRGB。葉のない所の色も近くの葉の色で埋める(遠くで黒いふちが出ない)
    al = c[..., 3]; i = ndimage.distance_transform_edt(al < .5, return_distances=False, return_indices=True); rgb = c[..., :3][i[0], i[1]] if (al < .5).any() else c[..., :3]
    rgb = np.clip(rgb, 0, 1); s = np.where(rgb < .0031308, rgb * 12.92, 1.055 * rgb ** (1/2.4) - .055); al = al.copy(); al[:3] = 0; al[:, :3] = 0; al[:, -3:] = 0
    return (np.dstack([s, al]) * 255 + .5).astype(np.uint8)
if __name__ == '__main__':
    A = np.zeros((CELL * 4, CELL * 4, 4), np.uint8)
    for k, (name, f) in enumerate(CELLS): print(k, name, flush=True); A[k // 4 * CELL:(k // 4 + 1) * CELL, k % 4 * CELL:(k % 4 + 1) * CELL] = finish(f())
    np.save('/tmp/trees.npy', A); out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../picture/akagi/trees.webp'); Image.fromarray(A).save(out, quality=86, alpha_quality=95, exact=True, method=6); print(os.path.getsize(out))
    bg = np.zeros(A.shape[:2] + (3,), np.float32) + [159, 192, 224]; a = A[..., 3:] / 255.; Image.fromarray((A[..., :3] * a + bg * (1 - a)).astype(np.uint8)).save('/tmp/trees.jpg', quality=90)
