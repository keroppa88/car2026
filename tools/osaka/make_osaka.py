"""大阪 阪神高速1号環状線: コースのデータ map/osaka-course.json を作る。
道: OpenStreetMap(利用者からもらった map*.osm 7 枚)の ref=1 の道をたどり、時計回りの 1 周(約 10.3km)を作る。3m おきの点。
    高さは OSM の layer(2→12m、3→15m、4→19m)を長くならした高架の高さ。車線数(lanes)も点ごとに。
川: OpenStreetMap の水面(natural=water の輪と、multipolygon の外周)をまとめた形。地面より 3m 下に描く(js/osaka-map.js)。
建物: PLATEAU 大阪市 2025 の建物(bldg、3 次メッシュ 12 枚)から、高架より高い建物(16m 以上)の足もとの形と高さ。
python3 tools/osaka/make_osaka.py <osm と gml のあるフォルダ…>
"""
import sys, json, math, re, glob, collections, heapq
from pathlib import Path
import numpy as np
import xml.etree.ElementTree as ET
ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'map/osaka-course.json'
DIRS = sys.argv[1:] or ['/mnt/user-data/attachments/0561a10a-9173-57c4-885b-5a9b3770069e', '/mnt/user-data/uploads']
lat0, lon0 = 34.6745, 135.5045   # 環状線のまん中あたり
KX = math.cos(math.radians(lat0)) * 111320.0; KZ = 110574.0
toXZ = lambda lon, lat: ((lon - lon0) * KX, -(lat - lat0) * KZ)

# ---- 道 ----
osm = [f for d in DIRS for f in glob.glob(d + '/*.osm')]
N, W = {}, {}
for f in osm:
    root = ET.parse(f).getroot()
    b = root.find('bounds')
    if b is None or not (34.6 < float(b.get('minlat')) < 34.75 and 135.45 < float(b.get('minlon')) < 135.55): continue   # 大阪のファイルだけ
    for e in root:
        if e.tag == 'node': N[e.get('id')] = (float(e.get('lon')), float(e.get('lat')))
        elif e.tag == 'way':
            t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
            if t.get('ref') == '1' and t.get('highway', '').startswith('motorway'): W[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], t)
xy = lambda n: toXZ(*N[n])
G = collections.defaultdict(list); wayOf = {}
for k, (nd, t) in W.items():
    for a, b in zip(nd, nd[1:]):
        if a in N and b in N: G[a].append(b); wayOf[(a, b)] = k
s = max((n for n in G if 135.50 < N[n][0] < 135.505), key=lambda n: N[n][1])   # 北の辺のまん中
dist, prev, pq = {}, {}, []
for b in G[s]: dist[b] = math.dist(xy(s), xy(b)); prev[b] = s; heapq.heappush(pq, (dist[b], b))
while pq:   # s へ戻るいちばん短い道 = 環状線の 1 周
    dd, u = heapq.heappop(pq)
    if u == s: break
    if dd > dist.get(u, 1e18): continue
    for v in G[u]:
        nd_ = dd + math.dist(xy(u), xy(v))
        if nd_ < dist.get(v, 1e18): dist[v] = nd_; prev[v] = u; heapq.heappush(pq, (nd_, v))
path = [s]; u = prev[s]
while u != s: path.append(u); u = prev[u]
path.reverse()
P = np.array([xy(n) for n in path]); E = [W[wayOf[(path[i], path[(i + 1) % len(path)])]][1] for i in range(len(path))]
lay = np.array([float(t.get('layer', 2)) for t in E]); lanes = np.array([float(t.get('lanes', 2)) for t in E])
seg = np.hypot(*(np.roll(P, -1, 0) - P).T); s0 = np.concatenate([[0], np.cumsum(seg)]); L = s0[-1]
print('1 周', round(L), 'm', len(path), '点')
# 3m おきに取り直す(閉じた輪)
M = int(round(L / 3)); ss = np.arange(M) * L / M
Pc = np.vstack([P, P[:1]])
x = np.interp(ss, s0, Pc[:, 0]); z = np.interp(ss, s0, Pc[:, 1])
idx = np.searchsorted(s0, ss, side='right') - 1
ly = lay[idx]; ln = lanes[idx]
def ring_smooth(a, w):
    k = np.ones(2 * w + 1) / (2 * w + 1); return np.convolve(np.concatenate([a[-w:], a, a[:w]]), k, 'valid')
for _ in range(3): x, z = ring_smooth(x, 2), ring_smooth(z, 2)   # 折れ線の角をならす
y = ring_smooth(ring_smooth(np.interp(ly, [2, 3, 4], [12, 15, 19]), 40), 40)   # 高さは ±120m でならす(ゆるい上り下り)
ln = np.clip(ring_smooth(ring_smooth(ln, 15), 15), 2, 4)   # 合流・分岐の太い所も最大 4 車線ぶん
route = [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in zip(x, y, z)]

# ---- 川(水面) ----
from shapely.geometry import Polygon, LineString, MultiLineString
from shapely.ops import unary_union, polygonize
WN, WW, WR = {}, {}, []
for f in osm:
    root = ET.parse(f).getroot(); b = root.find('bounds')
    if b is None or not (34.6 < float(b.get('minlat')) < 34.75 and 135.45 < float(b.get('minlon')) < 135.55): continue
    for e in root:
        if e.tag == 'node': WN[e.get('id')] = toXZ(float(e.get('lon')), float(e.get('lat')))
        elif e.tag == 'way': WW[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], {c.get('k'): c.get('v') for c in e if c.tag == 'tag'})
        elif e.tag == 'relation':
            t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
            if t.get('type') == 'multipolygon' and (t.get('natural') == 'water' or t.get('water') or t.get('waterway') == 'riverbank'):
                WR.append([c.get('ref') for c in e if c.tag == 'member' and c.get('type') == 'way' and c.get('role') == 'outer'])
polys = []
for nd, t in WW.values():
    if not (t.get('natural') == 'water' or t.get('water') or t.get('waterway') == 'riverbank') or t.get('water') in ('pond', 'reservoir', 'lock'): continue
    if len(nd) > 3 and nd[0] == nd[-1] and all(q in WN for q in nd): polys.append(Polygon([WN[q] for q in nd]).buffer(0))
for mem in WR:
    lines = [LineString([WN[q] for q in WW[w][0] if q in WN]) for w in mem if w in WW]
    polys += [g.buffer(0) for g in polygonize(unary_union([l for l in lines if l.length > 0]))]
water = unary_union([g for g in polys if g.area > 50]).buffer(0.5).buffer(-0.5).simplify(0.4)
waterOut = []
for g in getattr(water, 'geoms', [water]):
    if g.area < 200: continue
    waterOut.append({'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors]})
print('川', len(waterOut), '面', round(water.area), 'm²')

# ---- 建物 ----
gml = sorted({Path(f).name.split('-')[-1]: f for d in DIRS for f in glob.glob(d + '/*5235*_bldg_6697_op.gml')}.values())
B = []
for f in gml:
    s = open(f, encoding='utf-8').read()
    for b in re.finditer(r'<bldg:Building gml:id.*?</bldg:Building>', s, re.S):
        t = b.group(0); h = re.search(r'<bldg:measuredHeight uom="m">([\d.]+)', t)
        if not h or float(h.group(1)) < 16: continue
        fp = re.search(r'<bldg:lod0FootPrint>.*?<gml:posList>([^<]*)', t, re.S) or re.search(r'<bldg:lod1Solid>.*?<gml:posList>([^<]*)', t, re.S)
        if not fp: continue
        v = list(map(float, fp.group(1).split())); pts = [toXZ(v[i + 1], v[i]) for i in range(0, len(v), 3)][:-1]
        gz = re.search(r'<bldg:lod1Solid>.*?<gml:posList>([^<]*)', t, re.S)
        g0 = min(float(q) for q in gz.group(1).split()[2::3]) if gz else 0.0
        if len(pts) < 3: continue
        B.append({'p': [[round(a, 1), round(c, 1)] for a, c in pts], 'h': round(float(h.group(1)), 1), 'g': round(g0, 1)})
    print(Path(f).name, len(B))
# 高架にかかる建物は除く(道の中心から 12m 以内に足もとがある物)
line = LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(12)
B = [b for b in B if Polygon(b['p']).is_valid and not Polygon(b['p']).intersects(line) and not Polygon(b['p']).intersects(water)]
d = {'origin': [lat0, lon0], 'route': route, 'lanes': [round(float(v), 2) for v in ln], 'start': 0, 'water': waterOut, 'buildings': B}
OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print('道', len(route), '点  建物', len(B), '棟  ', OUT.stat().st_size // 1024, 'KB')
