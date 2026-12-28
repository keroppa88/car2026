# 街路樹を 0.8 倍に。それでも建物に枝が当たる木は、当たらない大きさまで小さくする(公園の木は、当たる物だけ小さく)
# 順番: bridges.py のあと、waterlook → bake の前。1 回だけ
import json, math, cv2, numpy as np
from pathlib import Path
from shapely.geometry import Polygon, Point, box
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree
ROOT = Path(__file__).resolve().parents[2]; F = lambda n: ROOT / f'map/nihonbashi-{n}.json'
C, T = json.loads(F('city').read_text()), json.loads(F('tidy').read_text())
if T.get('small'): raise SystemExit('もう小さくしてあります')
# 絵の中の木の幅(js/tree-art.js の loadArt と同じ)
A = cv2.resize(cv2.imread(str(ROOT / 'picture/tokyo/trees.webp'), -1), (512, 512), interpolation=cv2.INTER_AREA)[..., 3]; half, tall = [], []
for k in range(16):
    c = A[(k >> 2) * 128:((k >> 2) + 1) * 128, (k % 4) * 128:(k % 4 + 1) * 128] > 40; y, x = np.where(c); half.append(max(.5 - x.min() / 128, (x.max() + 1) / 128 - .5)); tall.append(min(1, 1 - (y.min() - 1) / 128))
CELLS = [[0, 1, 2], [3, 4], [5, 6], [7, 5], [8, 9, 10], [11], [12, 3], [15, 7], [13, 13, 14]]
def h_(x, z, k): s = math.sin(x * 12.9898 + z * 78.233 + k * 37.719) * 43758.5453; return s - math.floor(s)
def reach(x, z, k): c = CELLS[k]; j = c[int(h_(x, z, 1) * len(c))]; return half[j] / tall[j] * (.95 if k == 4 else 1) * (.9 + h_(x, z, 5) * .2)   # 高さ 1m あたりの枝の広がり(半径)
green = [Polygon(w['o'], [h for h in (w.get('h') or []) if len(h) > 2]).buffer(0) for k in ('woods', 'parks') for w in C[k] if len(w['o']) > 2] + [Polygon(q['o']).buffer(0) for q in C['paintPolys'] if q['k'] == 'grass'] + [box(-1760, -780, -1330, -250), box(-1720, -1700, -950, -780)]
park = prep(unary_union(green).buffer(.5)); B = [Polygon(b['p']).buffer(0) for b in C['buildings'] if len(b['p']) > 2 and (b.get('y0') or 0) < 8]; S = STRtree(B)
t = T['trees']; out = []; n = dict(街路樹=0, 当たって小さく=0, 公園で小さく=0, なくした=0); hs = []; before = 0
for i in range(0, len(t), 4):
    x, z, k, h = t[i:i + 4]
    if k == 8: out += [x, z, k, h]; continue
    street = not park.contains(Point(x, z)); r = reach(x, z, k); p = Point(x, z); j = S.query(p.buffer(12)); d = min((B[q].distance(p) for q in j), default=99); before += h * r > d
    H = h * .8 if street else h; fit = (d - .8) / r; n['街路樹'] += street
    if H > fit:
        if fit < 2.6: n['なくした'] += 1; continue   # 壁に付きすぎ
        n['当たって小さく' if street else '公園で小さく'] += 1; H = fit; hs.append(H)
    out += [x, z, k, round(H, 2)]
T['trees'] = out; T['small'] = 1; print('前に当たっていた木', before, n, '小さくした木の高さ 中央', round(float(np.median(hs)), 1), '最小', round(min(hs), 1)); F('tidy').write_text(json.dumps(T, ensure_ascii=False, separators=(',', ':')))
