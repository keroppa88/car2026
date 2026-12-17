# 東京マップ: 線路の高架を OpenStreetMap(tools/tokyo/tokyo.osm)から作り直す(見た目だけ)
#   - 線路(rail / light_rail)の線と高さ: 段(layer)と高架の印(bridge / viaduct / embankment)から。つながりを網にしてなめらかに解く
#     段 1 = 8.6m(ホームの高さ)。段 2 以上で下に低い段の線路がある所は 1 段ごとに +6.5m(神田の重なった高架など)
#   - 高架のつくり: embankment(れんがの高架) と viaduct / bridge(コンクリートの高架) を区別して出す
#   - 古い高架(れんがの塊)は外す。当たり判定用に、れんがの高架の足元の形(道路の所は通れる)を railBlocks に入れる
# make_tokyo.py の後に走らせる。地図データ © OpenStreetMap contributors (ODbL)
import json, math
import numpy as np
import xml.etree.ElementTree as ET
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.prepared import prep
from shapely.strtree import STRtree
ROOT = Path(__file__).resolve().parents[2]
area = json.load(open(ROOT / 'tools/tokyo-center-area.json'))['lonlat']
lat0 = (min(p[1] for p in area) + max(p[1] for p in area)) / 2; lon0 = (min(p[0] for p in area) + max(p[0] for p in area)) / 2
KX, KZ = math.cos(math.radians(lat0)) * 111320.0, 110574.0
D = json.load(open(ROOT / 'map/tokyo-city.json'))
AREA = Polygon(D['area']); KEEP = prep(AREA.buffer(5))
R = ET.parse(ROOT / 'tools/tokyo/tokyo.osm').getroot()
NODE = {n.get('id'): ((float(n.get('lon')) - lon0) * KX, -(float(n.get('lat')) - lat0) * KZ) for n in R.iter('node')}
def layer(t):
    try: return int(t.get('layer', '0'))
    except ValueError: return 0
RW = []
for w in R.iter('way'):
    t = {x.get('k'): x.get('v') for x in w.iter('tag')}
    if t.get('railway') not in ('rail', 'light_rail', 'narrow_gauge'): continue
    if t.get('tunnel') or layer(t) < 0: continue
    refs = [nd.get('ref') for nd in w.iter('nd') if nd.get('ref') in NODE]
    if len(refs) < 2 or not any(KEEP.contains(Point(*NODE[r])) for r in refs): continue
    kind = 'brick' if t.get('embankment') == 'yes' else ('conc' if t.get('bridge') in ('yes', 'viaduct') else 'ground')
    if kind == 'ground' and layer(t) >= 1: kind = 'conc'
    RW.append({'refs': refs, 'layer': layer(t), 'kind': kind, 'name': t.get('name', '')})
print('線路', len(RW), {k: sum(1 for r in RW if r['kind'] == k) for k in ('brick', 'conc', 'ground')})
# 段 2 以上: 下に低い段の線路があるか(交わる・重なる)
lines = [LineString([NODE[r] for r in m['refs']]) for m in RW]; tree = STRtree(lines)
for i, m in enumerate(RW):
    m['dl'] = 0
    if m['layer'] < 2: continue
    for j in tree.query(lines[i].buffer(3)):
        if RW[j]['layer'] < m['layer'] and lines[j].distance(lines[i]) < 3: m['dl'] = max(m['dl'], m['layer'] - max(1, RW[j]['layer']))
# 4m おきの点の網
pid, P, adj = {}, [], []
def node(key, xy):
    if key not in pid: pid[key] = len(P); P.append(xy); adj.append([])
    return pid[key]
for k, m in enumerate(RW):
    seq = []
    for a, b in zip(m['refs'], m['refs'][1:]):
        (x0, z0), (x1, z1) = NODE[a], NODE[b]; L = math.hypot(x1 - x0, z1 - z0); n = max(1, math.ceil(L / 4))
        if not seq: seq.append(node(a, (x0, z0)))
        for s in range(1, n): seq.append(node((a, b, s, k), (x0 + (x1 - x0) * s / n, z0 + (z1 - z0) * s / n)))
        seq.append(node(b, (x1, z1)))
    m['seq'] = seq
    for u, v in zip(seq, seq[1:]): adj[u].append(v); adj[v].append(u)
N = len(P); P = np.array(P)
fixed = np.full(N, np.nan); target = np.full(N, np.nan)
for m in RW:
    if m['kind'] == 'ground':
        for u in m['seq']: fixed[u] = 0.0
for m in RW:
    if m['kind'] != 'ground':
        y = 8.6 + 6.5 * m['dl']
        for u in m['seq']: target[u] = y if np.isnan(target[u]) else max(target[u], y)
h = np.where(np.isnan(fixed), np.nan_to_num(target, nan=8.6), fixed); free = np.isnan(fixed)
A = 0.05   # 高さの目標へ強めに寄せる(ホームの高さを保つ)
nb = [np.array(a) for a in adj]; deg = np.array([max(1, len(a)) for a in nb]); w = np.where(np.isnan(target), 0, A); tg = np.nan_to_num(target)
for it in range(3000):
    s = np.array([h[a].sum() if len(a) else h[i] for i, a in enumerate(nb)])
    h = np.where(free, (w * tg + s) / (w + deg), h)
print('高さ', round(h.min(), 1), '〜', round(h.max(), 1))
rails = []
for m in RW:
    run = []
    for u in m['seq'] + [None]:
        if u is not None and KEEP.contains(Point(*P[u])): run.append(u); continue
        if len(run) >= 2: rails.append({'pts': [[round(P[q][0], 2), round(P[q][1], 2)] for q in run], 'h': 8.6, 'hs': [round(float(h[q]), 2) for q in run], 'kind': m['kind']})
        run = []
D['rails'] = rails
D['viaducts'] = []   # 古い高架(れんがの塊・天井)は外す
# 並んだ線路のすき間(駅の中など 12m より狭い所)を板で埋める。高さは近い線路の点から。高さのちがう線路の間は埋めない
from shapely import constrained_delaunay_triangles
from scipy.spatial import cKDTree
el = [r for r in rails if min(r['hs']) > 3]
U = unary_union([LineString(r['pts']).buffer(2.3, cap_style=2) for r in el])
gap = U.buffer(6, join_style=2).buffer(-6, join_style=2).difference(U).buffer(0.3, join_style=2).intersection(U.buffer(6, join_style=2))
RP = np.array([p for r in el for p in r['pts']]); RH = np.array([y for r in el for y in r['hs']]); KD = cKDTree(RP)
fill = []
for g in getattr(gap, 'geoms', [gap]):
    if g.area < 4: continue
    g = g.simplify(0.3)
    for t in getattr(constrained_delaunay_triangles(g), 'geoms', []):
        c = list(t.exterior.coords)[:3]
        _, ix = KD.query(c); ys = RH[ix]
        if ys.max() - ys.min() > 1.5: continue
        fill.append([v for (x, z), y in zip(c, ys) for v in (round(x, 2), round(float(y), 2), round(z, 2))])
D['railFill'] = fill
print('すき間の板', len(fill), '三角形')
# 当たり判定: れんがの高架の足元(道路の所は通れる = 'w' と同じ扱い)
brick = unary_union([LineString(r['pts']).buffer(2.6, cap_style=2) for r in rails if r['kind'] == 'brick' and max(r['hs']) > 3]).buffer(1.5).buffer(-1.5)
geoms = getattr(brick, 'geoms', [brick])
D['railBlocks'] = [{'o': [[round(x, 1), round(z, 1)] for x, z in list(g.exterior.coords)[:-1]], 'h': [[[round(x, 1), round(z, 1)] for x, z in list(i.coords)[:-1]] for i in g.interiors]} for g in geoms if g.area > 20]
json.dump(D, open(ROOT / 'map/tokyo-city.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('線路の線', len(rails), ' れんがの高架の足元', len(D['railBlocks']))
