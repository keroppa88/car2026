# 堀・川の水面に映る、ぼんやりした岸の影と空の色を 1 枚の絵に焼き付ける → picture/tokyo/water.webp(1 升 2m)
import json, math, cv2, numpy as np
C = json.load(open('map/nihonbashi-city.json')); T = json.load(open('map/nihonbashi-tidy.json')); S = 2.
X0, Z0, X1, Z1 = C['bounds']; X0 -= 60; Z0 -= 60; X1 += 60; Z1 += 60; W, H = int((X1 - X0) / S), int((Z1 - Z0) / S); rng = np.random.default_rng(3)
px = lambda p: np.round((np.array(p, float)[:, :2] - [X0, Z0]) / S * 16).astype(np.int32)
def fill(m, p): cv2.fillPoly(m, [px(p)], 255, 8, 4)
blob = cv2.resize(rng.random((H // 9, W // 9)).astype(np.float32), (W, H), interpolation=cv2.INTER_CUBIC)   # ふちを不ぞろいに
far = lambda m: cv2.distanceTransform(255 - m, cv2.DIST_L2, 5) * S
img = np.empty((H, W, 3), np.float32); img[:] = (.30, .39, .47)
def lay(m, reach, col, strong):   # 物の岸から reach m までに映る。先へ行くほどうすい
    global img
    a = np.clip(1.15 - far(m) / (reach * (.75 + .5 * blob)), 0, 1) ** .8 * strong; img = img * (1 - a[..., None]) + np.array(col, np.float32) * a[..., None]
for lo, hi, reach, col in ((3, 15, 9, (.14, .20, .24)), (15, 40, 17, (.11, .17, .21)), (40, 90, 27, (.10, .16, .21)), (90, 999, 40, (.10, .17, .22))):
    m = np.zeros((H, W), np.uint8); [fill(m, b['p']) for b in C['buildings'] if lo <= (b.get('h') or 0) < hi and not b.get('y0')]; lay(m, reach, col, .72)
t = np.array(T['trees']).reshape(-1, 4); t = t[t[:, 2] != 8]; m = np.zeros((H, W), np.uint8)
for x, z, k, h in t: cv2.circle(m, (int((x - X0) / S), int((z - Z0) / S)), max(1, int(h * .28 / S)), 255, -1)
lay(m, 25, (.045, .095, .085), .85)
for e in C['highways']:   # 首都高速の下は暗い
    if len(e['p']) > 1:
        m = np.zeros((H, W), np.uint8); cv2.polylines(m, [px([[q[0], q[2]] for q in e['p']])], False, 255, max(1, int(e.get('w', 9) / S)), 8, 4); a = m[..., None] / 255 * .55; img = img * (1 - a) + np.array((.055, .09, .10), np.float32) * a
# 皇居の石橋(二つのアーチの明るい抜け)と伏見櫓。広場から見た向きに落とす
c, u, v = np.array([-1385., -440.3]), np.array([-.371, .929]), np.array([.929, .371])
def quad(a0, a1, b0, b1, col, s):
    global img
    m = np.zeros((H, W), np.uint8); fill(m, [c + u * a0 + v * b0, c + u * a1 + v * b0, c + u * a1 + v * b1, c + u * a0 + v * b1]); a = cv2.GaussianBlur(m, (0, 0), .9)[..., None] / 255 * s; img = img * (1 - a) + np.array(col, np.float32) * a
for e in (1, -1):
    b = lambda x: 6.4 * e + x * e; quad(-20, 20, *sorted((b(-6), b(34))), (.050, .080, .090), .95)
    for q in (-10, 10):
        quad(q - 7.5, q + 7.5, *sorted((b(0), b(12))), (.32, .39, .44), .9); quad(q - 5, q + 5, *sorted((b(12), b(21))), (.30, .37, .42), .8)
m = np.zeros((H, W), np.uint8); fill(m, [(-1500, -470), (-1484, -470), (-1484, -452), (-1500, -452)]); a = cv2.GaussianBlur(m, (0, 0), 2)[..., None] / 255 * .4; img = img * (1 - a) + np.array((.42, .43, .42), np.float32) * a   # 白い櫓
img = cv2.GaussianBlur(img, (0, 0), 1.1)
wet = np.zeros((H, W), np.uint8)
for w in C['water']: fill(wet, w['o'])
for r in C['rivers']: cv2.polylines(wet, [px(r['pts'])], False, 255, max(1, int(r['w'] / S)), 8, 4)
keep = cv2.GaussianBlur(cv2.dilate(wet, np.ones((15, 15), np.uint8)), (0, 0), 3)[..., None] / 255; img = img * keep + np.array((.30, .39, .47), np.float32) * (1 - keep)   # 水のない所は一色(軽くする)
out = (np.clip(img * 2, 0, 1) * 255).astype(np.uint8)[..., ::-1]; cv2.imwrite('picture/tokyo/water.webp', out, [cv2.IMWRITE_WEBP_QUALITY, 72]); print(W, H, [X0, Z0, W * S, H * S])
i, j = int((-1385 - X0) / S), int((-440 - Z0) / S); cv2.imwrite('/tmp/tk/water_view.png', np.hstack([cv2.resize(out[j - 90:j + 90, i - 90:i + 90], (720, 720)), cv2.resize(out, (514, 720), interpolation=cv2.INTER_AREA)]))
