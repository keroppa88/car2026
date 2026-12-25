# 赤城山の実写風で使う絵を作る: picture/akagi/ground-a.png、ground-b.png(地面・舗装・コンクリートの模様)
#   python3 tools/akagi/make_real_textures.py
import cv2, numpy as np, math
from pathlib import Path
OUT = Path(__file__).resolve().parents[2] / 'picture' / 'akagi'; OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(20261226)

# ---- 地面の模様 ---- どれも上下左右がつながる 512 × 512
N = 512; yy, xx = np.mgrid[0:N, 0:N].astype(np.float32)
def fractal(cells, fall=.55):
    out, k, tot = np.zeros((N, N), np.float32), 1., 0.
    while cells <= N // 2:
        g = rng.random((cells, cells), np.float32); g = np.pad(g, 2, mode='wrap'); s = N / cells
        m = np.float32([[1 / s, 0, 2 - .5 + .5 / s], [0, 1 / s, 2 - .5 + .5 / s]])
        out += k * cv2.warpAffine(g, m, (N, N), flags=cv2.INTER_CUBIC | cv2.WARP_INVERSE_MAP); tot += k; k *= fall; cells *= 2
    return out / tot
norm = lambda a, lo=2, hi=98: np.clip((a - np.percentile(a, lo)) / (np.percentile(a, hi) - np.percentile(a, lo)), 0, 1)
def wrapped(x, y, r): return [(x + a, y + b) for a in (-N, 0, N) for b in (-N, 0, N) if -r < x + a < N + r and -r < y + b < N + r]
# 森を上から見た絵: 丸い樹冠を高さで重ね、太陽の向き(-x, +z)から照らす。R = 明るさ, G = 木ごとの色のちがい
high = np.full((N, N), -9, np.float32); hue = np.zeros((N, N), np.float32); lumpy = fractal(48) - .5
pts = []
for _ in range(9000):
    p = rng.uniform(0, N, 2)
    if all(np.hypot(*((p - q + N / 2) % N - N / 2)) > 23 for q in pts): pts.append(p)
for x, y in pts:
    r = rng.uniform(19, 33); h0 = rng.uniform(-6, 9); t = rng.uniform()
    for X, Y in wrapped(x, y, r * 1.3):
        x0, x1, y0, y1 = [int(np.clip(v, 0, N)) for v in (X - r * 1.3, X + r * 1.3, Y - r * 1.3, Y + r * 1.3)]
        a, b = xx[y0:y1, x0:x1] - X, yy[y0:y1, x0:x1] - Y; d = np.sqrt(a * a + b * b) / r + lumpy[y0:y1, x0:x1] * .9
        h = h0 + r * .95 * np.sqrt(np.clip(1 - d * d, 0, 1)) - 60 * (d >= 1); s = high[y0:y1, x0:x1]; m = h > s
        s[m] = h[m]; hue[y0:y1, x0:x1][m] = t
high = np.maximum(high, -8); high += lumpy * 5 + (fractal(64, .4) - .5) * 5
high = cv2.GaussianBlur(np.pad(high, 16, mode='wrap'), (0, 0), 1.1)[16:-16, 16:-16]
gx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) / 2; gy = (np.roll(high, -1, 0) - np.roll(high, 1, 0)) / 2
nz = 1 / np.sqrt(1 + gx * gx + gy * gy); lit = np.clip((-gx * -.55 - gy * .50 + .68) * nz, 0, 1.2)
wide = cv2.GaussianBlur(np.pad(high, 64, mode='wrap'), (0, 0), 14)[64:-64, 64:-64]
canopy = norm(lit * np.clip(.62 + (high - wide) / 24, .10, 1.3))
# 下草(ササと落ち葉): 細い葉を散らす
def strokes(count, lo, hi, base, wid):
    a = np.full((N, N), base, np.uint8)
    for k in range(count):
        x, y = rng.uniform(0, N, 2); g, l = rng.uniform(0, math.pi), rng.uniform(lo, hi); v = int(np.clip(30 + 215 * (k / count) ** .8 * rng.uniform(.4, 1), 0, 255))
        for X, Y in wrapped(x, y, hi): cv2.ellipse(a, (int(X * 16), int(Y * 16)), (int(l * 8), int(wid * rng.uniform(6, 12))), math.degrees(g), 0, 360, v, -1, cv2.LINE_AA, 4)
    return a.astype(np.float32) / 255
under = strokes(9000, 12, 34, 34, 1.5)
cv2.imwrite(str(OUT / 'ground-a.png'), (np.dstack([under, norm(cv2.GaussianBlur(hue, (0, 0), 1.2), 0, 100), canopy]) * 255).astype(np.uint8))   # cv2 は BGR の順
# 舗装の粒: 砕石の粒が見える、荒れたアスファルト
grain = fractal(128, .8); stone = np.zeros((N, N), np.uint8)
for _ in range(9000):
    x, y = rng.uniform(0, N, 2); r = rng.uniform(1.2, 3.4); v = int(rng.uniform(60, 255))
    for X, Y in wrapped(x, y, 5): cv2.ellipse(stone, (int(X * 16), int(Y * 16)), (int(r * 16), int(r * rng.uniform(9, 15))), rng.uniform(0, 180), 0, 360, v, -1, cv2.LINE_AA, 4)
asphalt = norm(norm(grain) * .55 + stone.astype(np.float32) / 255 * .75)
# コンクリートの斜面: ザラザラの面。G = 粒と小さなへこみ, B = 大きなむら(いろいろな所で使う)
rough = norm(norm(fractal(64, .75)) * .6 + norm(cv2.GaussianBlur(np.pad(stone.astype(np.float32), 8, mode='wrap'), (0, 0), 1.6)[8:-8, 8:-8]) * .4)
cv2.imwrite(str(OUT / 'ground-b.png'), (np.dstack([norm(fractal(4, .62)), rough, asphalt]) * 255).astype(np.uint8))
for f in ('ground-a.png', 'ground-b.png'): print(f, (OUT / f).stat().st_size // 1024, 'KB')
