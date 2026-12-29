"""歩道橋・首都高・高架に刺さっている木: 幹が橋の真下にある木、枝が橋に当たる木をなくす(少し小さくすれば当たらない木は、小さくして残す) → map/nihonbashi-tidy.json の trees
順番: treesize.py と leftover.py のあと、bake.py の前。何度実行しても同じ"""
import sys
from collections import Counter
from common import *
from scipy.ndimage import distance_transform_edt
import cv2
C, T, BR = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'), load('nihonbashi-bridges.json')['bridges']
# 絵の中の木の幅(treesize.py と同じ)
A = cv2.resize(cv2.imread(str(ROOT / 'picture/tokyo/trees.webp'), -1), (512, 512), interpolation=cv2.INTER_AREA)[..., 3]; half, tall = [], []
for k in range(16):
    c = A[(k >> 2) * 128:((k >> 2) + 1) * 128, (k % 4) * 128:(k % 4 + 1) * 128] > 40; y, x = np.where(c); half.append(max(.5 - x.min() / 128, (x.max() + 1) / 128 - .5)); tall.append(min(1, 1 - (y.min() - 1) / 128))
CELLS = [[0, 1, 2], [3, 4], [5, 6], [7, 5], [8, 9, 10], [11], [12, 3], [15, 7], [13, 13, 14]]
def h_(x, z, k): s = math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - math.floor(s)
def reach(x, z, k): c = CELLS[k]; j = c[int(h_(x, z, 1) * len(c))]; return half[j] / tall[j] * (.95 if k == 4 else 1) * (.9 + h_(x, z, 5) * .2)
# 橋の面を 0.5m の升に: いちばん低い高さ(地面から 1m より上の物だけ。それより低い面は、はしの階段の足元)
x0, z0, x1, z1 = np.array(C['area']).min(0).tolist() + np.array(C['area']).max(0).tolist(); x0 -= 60; z0 -= 60; S = 2; W, H = int((x1 - x0 + 60) * S), int((z1 - z0 + 60) * S)
low = np.full((H, W), 99., np.float32)
def put(xz, y):   # 三角形・四角形を 1 枚
    p = (np.asarray(xz) - [x0, z0]) * S; a, b = np.floor(p.min(0)).astype(int) - 1, np.ceil(p.max(0)).astype(int) + 2; a = np.maximum(a, 0); b = np.minimum(b, [W, H])
    if (b <= a).any(): return
    m = np.zeros((b[1] - a[1], b[0] - a[0]), np.uint8); q = np.int32((p - a) * 16); cv2.fillPoly(m, [q], 1, 8, 4); cv2.polylines(m, [q], True, 1, 1, 8, 4); v = low[a[1]:b[1], a[0]:b[0]]; v[(m > 0) & (v > y)] = y
for b in BR:
    if b['kind'] == 'pier': continue
    for key in ('top', 'side'):
        t = np.array(b[key]).reshape(-1, 3, 3)
        for q in t:
            if q[:, 1].max() > 1.2: put(q[:, [0, 2]], max(0., float(q[:, 1].min())))
for h in C['highways']:
    p = np.array(h['p'], float); d = np.gradient(p[:, [0, 2]], axis=0); d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]; n = np.stack([-d[:, 1], d[:, 0]], 1); l, r = p[:, [0, 2]] - n * np.array(h['wl'])[:, None], p[:, [0, 2]] + n * np.array(h['wr'])[:, None]
    for i in range(len(p) - 1):
        y = min(p[i, 1], p[i + 1, 1]) - 1.8
        if y > 1: put([l[i], l[i + 1], r[i + 1], r[i]], y)
Q = np.array(T['trees'], float).reshape(-1, 4); out = []; n = Counter(); where = []
for x, z, k, h in Q:
    i, j = int((x - x0) * S), int((z - z0) * S); k = int(k); R = h * reach(x, z, k); m = int(R * S) + 2; ok = True
    if 0 <= i - m and i + m < W and 0 <= j - m and j + m < H:
        v = low[j - m:j + m + 1, i - m:i + m + 1]
        if v.min() < h + .3:
            yy, xx = np.mgrid[-m:m + 1, -m:m + 1] / S; D = np.hypot(xx, yy); hit = v < h + .3
            if k == 8: ok = v[m, m] > h + .1; n['低木'] += not ok
            else:   # 高さ H の木の枝は、横 H*r まで・高さ 0.3H から上にある
                r = R / h; best = 0
                for f in (1, .9, .8, .7, .6, .5):
                    a = h * f
                    if not ((v < a + .3) & (D < a * r * .92 + .3)).any(): best = f; break
                if best < 1:
                    if best and h * best >= 3.5: n['小さく'] += 1; h = round(h * best, 2)
                    else: n['なくす'] += 1; ok = False
                    where.append((round(x), round(z)))
    if ok: out += [x if x % 1 else int(x), z if z % 1 else int(z), k, h]
print(len(Q), '→', len(out) // 4, dict(n), where[::max(1, len(where) // 25)])
if '--dry' not in sys.argv: T['trees'] = out; (ROOT / 'map/nihonbashi-tidy.json').write_text(json.dumps(T, ensure_ascii=False, separators=(',', ':')))
else: json.dump(where, open('/tmp/tk/where.json', 'w'))
