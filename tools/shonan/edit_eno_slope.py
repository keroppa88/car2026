"""湘南: 座標の指示(2026-12-22 20:34)。江の島。
赤   = 島の北のふもと。高さが途中の線で 0 に切れて崖の壁になっていたのを、なだらかな斜面に。緑は斜面の色として塗る(woods / parks)。
水色 = 橋から続く道路を延長(線2)。南の端の輪(線2と線3)は駐車場の通路の中心線。
python3 tools/shonan/edit_eno_slope.py → build_surfaces.py(edit_batch14.py の注意のとおり)
"""
import sys, json, math
from pathlib import Path
import numpy as np
import shapely as sg
from scipy.sparse import lil_matrix
from scipy.sparse.linalg import spsolve
sys.path.insert(0, str(Path(__file__).parent))
from edit_batch2 import Map, FILE, shape
from shapely.geometry import Polygon, LineString, Point, box
from shapely.ops import unary_union

RED = Polygon([(5950,1053.25),(5939.5,1003.5),(5906,964.5),(5866.25,944.25),(5811,956.75),(5793.25,967.25),(5773,1000.75),(5713,1001.5),(5695,1023.75),(5694.75,1033.25),(5901,1062)])
ROAD = [(5957.75,828.25),(5940,886.25),(5946.25,907.75),(5971.5,944.25),(6018,999.5),(6047.25,1061.75),(6065.5,1130.5),(6057,1160.25),(6051,1186.5)]
TER = FILE.parent / 'shonan-terrain.json'
d = json.loads(FILE.read_text()); M = Map(d)
T = json.loads(TER.read_text()); W, H, C, X0, Z0 = (T[k] for k in ('w', 'h', 'c', 'x0', 'z0'))
D = np.array(T['d'], float).reshape(H, W) / 10
XX, ZZ = np.meshgrid(X0 + C * np.arange(W), Z0 + C * np.arange(H))
mask = lambda g: sg.contains_xy(g, XX, ZZ)
near = box(5600, 780, 6200, 1450)
pick = lambda k: unary_union([shape(q) for q in d[k] if shape(q).intersects(near)])
houses = unary_union([Polygon(b['p']).buffer(0) for b in d['buildings'] if Polygon(b['p']).intersects(near)])

# ---- 赤: 高さをなめらかにつなぐ(曲がりが最も小さい面)。まわりの高さ・建物の足元は動かさない ----
CUT = 1034.0   # これより北は 0 に切られていた
toe = Polygon([(5945,1034),(6004,1034),(5996,1022),(5966,1008),(5939,1003)])   # 赤のすぐ東に続く同じ段差(5m 以下)のすそ
free = mask(RED) | (mask(toe) & (ZZ < CUT))
free &= ~mask(unary_union([pick('beaches'), pick('water')]).buffer(2))   # 赤の中の岸壁の切れ端(灰色の細い帯)は斜面にする
free &= ~(mask(houses.buffer(2)) & (ZZ >= CUT))
ids = -np.ones((H, W), int); ids[free] = np.arange(free.sum()); n = int(free.sum())
rows = sorted({(j + a, i + b) for j, i in zip(*np.nonzero(free)) for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))})
A = lil_matrix((len(rows), n)); rhs = np.zeros(len(rows))
for k, (j, i) in enumerate(rows):
    for a, b, w in ((0, 0, -4), (1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1)):
        if ids[j + a, i + b] >= 0: A[k, ids[j + a, i + b]] += w
        else: rhs[k] -= w * D[j + a, i + b]
A = A.tocsr(); new = D.copy(); new[free] = np.maximum(0, spsolve((A.T @ A).tocsc(), A.T @ rhs))
def steep(h):
    m = mask(RED.buffer(4)); s = np.maximum(np.abs(np.diff(h, axis=0))[:, :-1], np.abs(np.diff(h, axis=1))[:-1])[m[:-1, :-1]]
    return round(float(s.max()), 1), round(float(np.percentile(s, 95)), 2)
print('赤: 2m ごとの高さの差 最大・95%', steep(D), '→', steep(new), ' 最高', round(float(new[free].max()), 1), 'm')
D = new

# 斜面の緑: 高さ 1m から芝、5m から林。境目は等高線をならした形
def above(level):
    c = [box(x - C/2, z - C/2, x + C/2, z + C/2) for x, z in zip(XX[free & (D > level)], ZZ[free & (D > level)])]
    return unary_union(c).buffer(5).buffer(-8).buffer(3).simplify(0.6).intersection(RED)
M.cut(RED.intersection(above(0.5).union(box(5700, 1006, 6000, 1100))), ('piers',))
keep = unary_union([pick('lots'), pick('beaches'), pick('piers'), pick('water')])
grass, forest = above(1.0).difference(keep), above(5.0).difference(keep)
old = pick('woods').intersection(RED)
M.cut(RED, ('woods', 'parks'))
south = old.intersection(box(5600, CUT, 6200, 1100))       # もとの林のうち、島の本体側はそのまま林
forest = forest.union(south).buffer(0.5).buffer(-0.5).intersection(RED).difference(keep)
from edit_batch2 import encode
d['woods'] += encode(forest); d['parks'] += encode(grass.difference(forest))
print('林', round(forest.area), 'm² 芝', round(grass.difference(forest).area), 'm²')

# ---- 水色: 道路の延長 ----
road = next(r for r in d['roads'] if r.get('name') == '湘南港臨港道路' and math.dist(r['pts'][-1], (5959.84, 822.26)) < 1)
U, V = np.array([-0.3586, 0.9335]), np.array([-0.9335, -0.3586])   # 駐車場の長い向き / 西向き
O = np.array([6051.0, 1186.5])
at = lambda u, v: [round(float(q), 2) for q in O + U * u + V * v]
ctrl = [tuple(road['pts'][-2]), tuple(road['pts'][-1])] + ROAD[1:-1] + [tuple(at(0, 0)), tuple(at(3, 0)), tuple(at(12, 0))]
fine = []
for a, b, c_, e in zip(ctrl[:-3], ctrl[1:-2], ctrl[2:-1], ctrl[3:]):   # 点を通るなめらかな線
    a, b, c_, e = map(np.array, (a, b, c_, e)); t0 = 0; t1 = math.sqrt(math.dist(a, b)); t2 = t1 + math.sqrt(math.dist(b, c_)); t3 = t2 + math.sqrt(math.dist(c_, e))
    for t in np.linspace(t1, t2, 12, endpoint=False):
        A1 = (t1-t)/(t1-t0)*a + (t-t0)/(t1-t0)*b; A2 = (t2-t)/(t2-t1)*b + (t-t1)/(t2-t1)*c_; A3 = (t3-t)/(t3-t2)*c_ + (t-t2)/(t3-t2)*e
        B1 = (t2-t)/(t2-t0)*A1 + (t-t0)/(t2-t0)*A2; B2 = (t3-t)/(t3-t1)*A2 + (t-t1)/(t3-t1)*A3
        fine.append(tuple((t2-t)/(t2-t1)*B1 + (t-t1)/(t2-t1)*B2))
line = LineString(fine + [tuple(at(3, 0))])
k = max(2, round(line.length / 7))
road['pts'] += [[round(c, 2) for c in line.interpolate(line.length * i / k).coords[0]] for i in range(1, k + 1)]
print('道路', round(line.length), 'm 指示の線とのずれ 最大', round(max(LineString(ROAD).distance(Point(p)) for p in line.coords), 1), 'm')

# ---- 駐車場: 通路 6.5m、マス 2.5 x 5m。東と西の通路の中心が水色の線 ----
lot = Polygon([at(3, -8.25), at(174, -8.25), at(174, 41), at(144, 41), at(140, 44.75), at(3, 44.75)])
d['parking'].append({'o': [list(p) for p in list(lot.exterior.coords)[:-1]]})
ANG = math.atan2(V[0], V[1]); stalls = 0; d['parkLines'] = []
for v0, u0, u1 in ((-8.25, 14, 171.5), (3.25, 14, 164), (10, 14, 164), (21.5, 14, 164), (28.25, 14, 164), (39.75, 14, 136.5)):
    m = int((u1 - u0) / 2.5); stalls += m
    for i in range(m + 1):
        x, z = at(u0 + 2.5 * i, v0 + 2.5); d['parkLines'].append([x, z, round(ANG, 4), 5, 0.14])
for v0 in (8.25, 26.5): d['lawns'].append({'o': [at(13.9, v0), at(164.1, v0), at(164.1, v0 + 1.75), at(13.9, v0 + 1.75)]})
half = road['lanes'] * 3.25 / 2
d['aprons'] = [{'o': [at(1, -half), at(3, -half), at(3, -10), at(14, -10), at(14, 10), at(3, 10), at(3, half), at(1, half)]}]   # 道の終わりの歩道・縁石を開ける
print('駐車場', round(lot.area), 'm²', stalls, '台')

# 道と駐車場は平らに。にかかる木・建物はどける
way = LineString(road['pts'][-k - 1:]).buffer(road['lanes'] * 3.25 / 2 + 4.6, cap_style=2)
flat = unary_union([way, lot.buffer(1)])
dist = np.full((H, W), 99.0); m = mask(flat.buffer(7)); dist[m] = sg.distance(flat, sg.points(XX[m], ZZ[m]))
t = np.clip(dist / 6, 0, 1); level = np.where(D > 0, 0.1, 0.0)
D = np.where(m, level + (D - level) * t * t * (3 - 2 * t), D)
hit = lambda p: Polygon(p).buffer(0).intersects(flat)
print('どけた建物', sum(hit(b['p']) for b in d['buildings']), ' 水にかかる道', round(flat.intersection(pick('water')).area, 1), 'm²')
d['buildings'] = [{**b, 'n': b.get('n', i)} for i, b in enumerate(d['buildings']) if not hit(b['p'])]
d['trees'] = [q for q in d['trees'] if not flat.contains(Point(q[0], q[1]))]
M.cut(flat, ('woods',)); M.cut_water(unary_union([way.buffer(3).intersection(box(6000, 1100, 6080, 1190)), box(5992, 1164, 6050, 1200)]))   # 道のわきの小さな水たまりは地面に
for q in d['woods']:   # 島の林: 床は斜面の色として塗る(宙に浮く大きな三角形を張らない)
    if shape(q).intersects(box(X0, Z0, X0 + C * W, Z0 + C * H)): q['t'] = 1
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
T['d'] = [int(round(v * 10)) for v in D.flatten()]
TER.write_text(json.dumps(T, separators=(',', ':')))
