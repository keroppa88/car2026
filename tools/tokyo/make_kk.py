# 東京マップ: 東京高速道路(KK線)は廃止されたので全部消す(PLATEAU の KK線の形を外す。作り直した高架も出さない)
# 以下の作り直しの処理は KK_BUILD = True の時だけ
KK_BUILD = False
# (旧) 東京高速道路(KK線)を作り直す(見た目だけ)
#   OSM には KK線の線がない(2025年に廃止)ので、PLATEAU の KK線の形(足元の多角形)から中心線を出す
#   - 下は商店のビル(路面の下から地面までの壁)、上は首都高と同じつくりの路面(上下 2車線ずつ、真ん中に線)
#   - 高さは PLATEAU の上面の高さ
# make_highways.py の後に走らせる
import json, math
import numpy as np
from pathlib import Path
from scipy.spatial import Voronoi
from shapely.geometry import Polygon, Point, LineString
from shapely.ops import unary_union
import networkx as nx
ROOT = Path(__file__).resolve().parents[2]
D = json.load(open(ROOT / 'map/tokyo-city.json'))
B = json.load(open(ROOT / 'map/tokyo-bridges.json'))
fpoly = lambda b: Polygon(b['fp'][0] if not isinstance(b['fp'][0][0][0], list) else b['fp'][0][0])
KK = [b for b in B['bridges'] if b['kind'] == 'other' and fpoly(b).area > 5000]
assert len(KK) == 2, len(KK)
U = unary_union([fpoly(b).buffer(0.5) for b in KK]).buffer(-0.5)
assert U.geom_type == 'Polygon'
# 上面の三角形(高さを取る)
tris = []
for b in KK:
    t = b['top']
    for k in range(0, len(t), 9): tris.append(((t[k], t[k + 2]), (t[k + 3], t[k + 5]), (t[k + 6], t[k + 8]), max(t[k + 1], t[k + 4], t[k + 7])))
def top_at(x, z, r=6):
    ys = [y for a, b_, c, y in tris if min(a[0], b_[0], c[0]) - r < x < max(a[0], b_[0], c[0]) + r and min(a[1], b_[1], c[1]) - r < z < max(a[1], b_[1], c[1]) + r]
    return max(ys) if ys else None
# 中心線: 境目を細かく区切った点のボロノイ図のうち、多角形の中で境目から遠い辺 → いちばん長い道
ring = U.exterior; pts = [ring.interpolate(d).coords[0] for d in np.arange(0, ring.length, 1.0)]
V = Voronoi(np.array(pts)); G = nx.Graph(); inner = U.buffer(-4)
for a, b in V.ridge_vertices:
    if a < 0 or b < 0: continue
    pa, pb = V.vertices[a], V.vertices[b]
    if inner.contains(Point(pa)) and inner.contains(Point(pb)): G.add_edge(a, b, w=float(np.hypot(*(pa - pb))))
comp = max(nx.connected_components(G), key=len); G = G.subgraph(comp)
u = max(nx.single_source_dijkstra_path_length(G, next(iter(comp)), weight='w').items(), key=lambda x: x[1])[0]
d, path = nx.single_source_dijkstra(G, u, weight='w'); v = max(d, key=d.get)
line = LineString([V.vertices[i] for i in path[v]]).simplify(1.0)
# 4m おきの点。高さ = 上面(なめらかに)
L = line.length; S = np.arange(0, L + 0.01, 4.0)
P = [line.interpolate(s).coords[0] for s in S]
H = np.array([top_at(x, z) or 0 for x, z in P], float)
for _ in range(30): H[1:-1] = (H[:-2] + H[1:-1] * 2 + H[2:]) / 4
W = [2 * U.exterior.distance(Point(p)) for p in P]
W = np.clip(np.array(W), 16, 26)
for _ in range(20): W[1:-1] = (W[:-2] + W[1:-1] * 2 + W[2:]) / 4   # 幅もなめらかに(壁の段差を作らない)
W = list(W)
print('KK線 中心線', round(L), 'm  高さ', round(H.min(), 1), '〜', round(H.max(), 1), ' 幅(中央値)', round(float(np.median(W)), 1))
D['highways'] = [h for h in D['highways'] if not h.get('kk')] + ([] if not KK_BUILD else [{'p': [[round(x, 2), round(float(y), 2), round(z, 2)] for (x, z), y in zip(P, H)], 'ws': [round(min(w, 26), 1) for w in W], 'ln': 4, 'link': False, 'kk': True}])
# 下の商店のビルは buildHighways で(路面の下から地面までの壁)
B['bridges'] = [b for b in B['bridges'] if b not in KK]   # PLATEAU の KK線(箱の形)は外す
json.dump(D, open(ROOT / 'map/tokyo-city.json', 'w'), ensure_ascii=False, separators=(',', ':'))
json.dump(B, open(ROOT / 'map/tokyo-bridges.json', 'w'), ensure_ascii=False, separators=(',', ':'))
