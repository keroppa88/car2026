"""榛名湖を一周するコース(閉じた輪)のデータを作る。
道の線は OpenStreetMap(tools/harunako/harunako.osm: overpass で取った湖のまわり)、
起伏は国土地理院 DEM5A(tools/harunako/harunako_dem.npz、make_dem.py。5438-56・57)。
→ map/harunako-course.json(赤城山・榛名山と同じ形。js/akagi-map.js で組み立てる)

一周: 北西の交差点 → 県道33号(西の岸・南の岸)→ 東の道(榛名富士のすそ)→ 北の道 → 北西の交差点。湖を左に見て回る(反時計回り)
地面の細かさ(利用者の指示): 道から 20m までと湖側(道の内側)と榛名富士は 6m 升目のまま。道から 20〜100m は 24m、100m より先は 48m(js/akagi-map.js の lod)
地面: ground = 6m 升目(コースのまわり)、mid = 24m 升目(まわり約 3km、外輪山の稜線)、far = 80m 升目(榛名山コースの遠景を使い回す: 浅間山・赤城山など)
座標: スタートが原点。x = 東、z = 南(m)。y = 標高 - 基準
python3 tools/harunako/make_harunako.py
"""
import json, math
from pathlib import Path
import numpy as np
import cv2
from lxml import etree
from scipy import ndimage
ROOT = Path(__file__).resolve().parents[2]
HERE = ROOT / 'tools/harunako'
OSM, DEM, OUT = HERE / 'harunako.osm', HERE / 'harunako_dem.npz', ROOT / 'map/harunako-course.json'
# 塗って決めた所(tools/harunako/paint.py)
import importlib.util
_sp = importlib.util.spec_from_file_location('paint', HERE / 'paint.py'); PAINT = importlib.util.module_from_spec(_sp); _sp.loader.exec_module(PAINT)
STEP, CELL, PAD = 3.0, 6.0, 630.0   # PAD: 脇道(本線から 600m まで)の下も 6m 升目の地面
MID_CELL, MID_HALF = 24.0, 3000.0
# 一周の交差点(OSM の点): 北西(県道33号と北の道)、南東(県道33号と東の道)、北東(東の道と北の道)
NW, SE, NE = '915604003', '742653395', '915604007'
LAKE_REL = '3563406'

N, W, REL = {}, {}, {}
for _, e in etree.iterparse(str(OSM), events=('end',)):
    if e.tag == 'node': N[e.get('id')] = (float(e.get('lat')), float(e.get('lon')))
    elif e.tag == 'way':
        W[e.get('id')] = ({t.get('k'): t.get('v') for t in e.findall('tag')}, [n.get('ref') for n in e.findall('nd')])
    elif e.tag == 'relation':
        REL[e.get('id')] = [(m.get('type'), m.get('ref'), m.get('role')) for m in e.findall('member')]
    if e.tag in ('way', 'relation'): e.clear()

# ---- 一周の道: 種類ごとの道のつながりで、交差点から交差点への一番近い道 ----
def graph(cls):
    g = {}
    for tg, nd in W.values():
        if tg.get('highway') != cls: continue
        nd = [n for n in nd if n in N]
        for a, b in zip(nd, nd[1:]):
            g.setdefault(a, set()).add(b); g.setdefault(b, set()).add(a)
    return g
LAT0 = 36.477; KX0 = math.cos(math.radians(LAT0)) * 111320.0; KZ = 110574.0
def dist(a, b): return math.hypot((N[a][1] - N[b][1]) * KX0, (N[a][0] - N[b][0]) * KZ)
def shortest(g, a, b):
    import heapq
    D = {a: 0}; prev = {}; q = [(0, a)]
    while q:
        d, u = heapq.heappop(q)
        if u == b: break
        if d > D[u]: continue
        for v in g.get(u, ()):
            nd = d + dist(u, v)
            if nd < D.get(v, 1e18): D[v] = nd; prev[v] = u; heapq.heappush(q, (nd, v))
    p = [b]
    while p[-1] != a: p.append(prev[p[-1]])
    return p[::-1]
refs = shortest(graph('primary'), NW, SE) + shortest(graph('unclassified'), SE, NE)[1:] + shortest(graph('tertiary'), NE, NW)[1:-1]
ll = np.array([N[r] for r in refs])

z = np.load(DEM); H = z['h'].astype(np.float64)
la_min, lo_min, dla, dlo = float(z['lat_min']), float(z['lon_min']), float(z['dlat']), float(z['dlon'])
def dem_at(lat, lon):
    fy = np.clip((lat - la_min) / dla, 0, H.shape[0] - 1.001); fx = np.clip((lon - lo_min) / dlo, 0, H.shape[1] - 1.001)
    iy, ix = np.asarray(fy).astype(int), np.asarray(fx).astype(int); ty, tx = fy - iy, fx - ix
    return (H[iy, ix] * (1 - tx) + H[iy, ix + 1] * tx) * (1 - ty) + (H[iy + 1, ix] * (1 - tx) + H[iy + 1, ix + 1] * tx) * ty

# ---- 点を 3m おきに並べ直し、角をならす(輪なので、端もつながったまま) ----
lat0, lon0 = ll[0]
KX = math.cos(math.radians(lat0)) * 111320.0
P = np.stack([(ll[:, 1] - lon0) * KX, -(ll[:, 0] - lat0) * KZ], 1)
P = np.vstack([P, P[:1]])
seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.concatenate([[0], np.cumsum(seg)]); L = cum[-1]
n = int(round(L / STEP)); ds = np.arange(n) * (L / n)
Q = np.stack([np.interp(ds, cum, P[:, k]) for k in (0, 1)], 1)
from scipy.ndimage import gaussian_filter1d
Q = np.stack([gaussian_filter1d(Q[:, k], 2.5, mode='wrap') for k in (0, 1)], 1)   # 角をならす(輪のまま)。OSM の角が残らないように(いちばん小さい曲がりの半径 約14m、元の線から 2m 以内)
lat_of = lambda zz: lat0 - zz / KZ; lon_of = lambda xx: lon0 + xx / KX
y = dem_at(lat_of(Q[:, 1]), lon_of(Q[:, 0]))
y_raw = y
y = gaussian_filter1d(y_raw, 2.0, mode='wrap')   # 高さは軽くならすだけ(約 6m。利用者の指示 20:37)。コースのアップダウンを残す(利用者の指示)
# 地形データのくぼみ(橋・水路など)で、坂の変わり方が急な所(3m で 2.5% 超)だけ、まわりを 12m でならす(車がはねないように)
_g = np.diff(y, append=y[:1]) / STEP; _dg = np.abs(np.diff(_g, append=_g[:1]))
_w = np.clip(gaussian_filter1d((_dg > 0.025).astype(float), 4.0, mode='wrap') * 6, 0, 1)
y = y * (1 - _w) + gaussian_filter1d(y_raw, 4.0, mode='wrap') * _w
# スタート: 南の岸(県道33号)の、湖の真南あたり。そこを 0 番に回す
lake_c = np.array([(138.867 - lon0) * KX, -(36.476 - lat0) * KZ])
cand = [i for i in range(n) if Q[i, 1] > lake_c[1] + 400]
s0 = min(cand, key=lambda i: abs(Q[i, 0] - lake_c[0]))
Q = np.roll(Q, -s0, 0); y = np.roll(y, -s0)
lat0, lon0 = lat_of(Q[0, 1]), lon_of(Q[0, 0])           # 原点をスタートへ
KX = math.cos(math.radians(lat0)) * 111320.0
# 原点を移す(もとの原点から見たスタートの位置を引く)
Q = Q - Q[0]
lat_of = lambda zz: lat0 - zz / KZ; lon_of = lambda xx: lon0 + xx / KX
BASE = float(np.floor(y.min()))
route = [[round(float(q[0]), 2), round(float(y[i] - BASE), 3), round(float(q[1]), 2)] for i, q in enumerate(Q)]

# ---- 湖(OSM の湖の外側の線をつないだ輪) ----
outer = [W[r][1] for t, r, role in REL[LAKE_REL] if t == 'way' and role == 'outer' and r in W]
ring = list(outer.pop(0))
while outer:
    for i, o in enumerate(outer):
        if o[0] == ring[-1]: ring += o[1:]; outer.pop(i); break
        if o[-1] == ring[-1]: ring += o[::-1][1:]; outer.pop(i); break
    else: break
lake = np.array([[(N[r][1] - lon0) * KX, -(N[r][0] - lat0) * KZ] for r in ring if r in N])
lake_lv = float(np.median(dem_at(lat_of(lake[:, 1]), lon_of(lake[:, 0]))))
# 湖面: 湖の中の DEM の高さ(いちばん多い高さ)。水面はそれより 0.15m 上(湖岸の地面は水から出る)
_m = np.zeros(H.shape, np.uint8)
cv2.fillPoly(_m, [np.round(np.stack([(lon_of(lake[:, 0]) - lo_min) / dlo, (lat_of(lake[:, 1]) - la_min) / dla], 1)).astype(np.int32)], 1)
lake_lv = float(np.median(H[_m > 0]))

# ---- 6m の地面: 道のまわり + 榛名富士 ----
XY = lambda lat, lon: ((lon - lon0) * KX, -(lat - lat0) * KZ)
# 榛名富士: 頂上から 1km の中で、標高 1,105m より上のふくらみ(頂上とつながっている所)
fy, fx = np.meshgrid(la_min + np.arange(H.shape[0]) * dla, lo_min + np.arange(H.shape[1]) * dlo, indexing='ij')
pk = np.unravel_index(np.argmax(np.where(np.hypot((fx - 138.878) * KX, (fy - 36.477) * KZ) < 800, H, 0)), H.shape)
rr = np.hypot((fx - fx[pk]) * KX, (fy - fy[pk]) * KZ)
lab, _ = ndimage.label((H > 1105) & (rr < 1000)); fuji = ndimage.binary_fill_holes(ndimage.binary_opening(lab == lab[pk], iterations=3))
cs, _ = cv2.findContours(fuji.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
c = max(cs, key=cv2.contourArea); c = cv2.approxPolyDP(c, 2, True)[:, 0]
fuji_poly = [[round(float(XY(fy[r, q], fx[r, q])[0]), 1), round(float(XY(fy[r, q], fx[r, q])[1]), 1)] for q, r in c]
fp = np.array(fuji_poly)
x0 = min(Q[:, 0].min(), fp[:, 0].min()) - PAD; x1 = max(Q[:, 0].max(), fp[:, 0].max()) + PAD
z0 = min(Q[:, 1].min(), fp[:, 1].min()) - PAD; z1 = max(Q[:, 1].max(), fp[:, 1].max()) + PAD
nx, nz = int((x1 - x0) / CELL) + 1, int((z1 - z0) / CELL) + 1
GX, GZ = np.meshgrid(x0 + np.arange(nx) * CELL, z0 + np.arange(nz) * CELL)
gh = dem_at(lat_of(GZ), lon_of(GX)) - BASE
# 湖の中の地面は水面より 1.5m 下げる(水面と地面が近いと、遠くから見ると縞にちらつく)
from matplotlib.path import Path as MPath
LAKE_PATH = MPath(lake)
def sink(X, Z, h):
    m = LAKE_PATH.contains_points(np.c_[X.ravel(), Z.ravel()]).reshape(X.shape)
    return np.where(m, np.minimum(h, lake_lv - BASE - 1.5), h)
gh = sink(GX, GZ, gh)
# 砂地(白): 中の水面は地面にする(湖面より 0.45m 上まで上げる。水面は湖面 + 0.15m)
SAND_PATHS = [MPath(np.array(A)) for A in PAINT.SAND]
def sand_up(X, Z, h):
    m = np.zeros(X.shape, bool)
    for P in SAND_PATHS: m |= P.contains_points(np.c_[X.ravel(), Z.ravel()]).reshape(X.shape)
    return np.where(m, np.maximum(h, lake_lv - BASE + 0.45), h)
gh = sand_up(GX, GZ, gh)

# ---- 24m の中景(湖のまわり約 3km。DEM のある所だけ。北の端 36.5 度より先は遠景) ----
cx_, cz_ = XY(36.476, 138.867)
mx = np.arange(cx_ - MID_HALF, cx_ + MID_HALF + 1, MID_CELL); mz = np.arange(cz_ - MID_HALF, cz_ + MID_HALF + 1, MID_CELL)
MX, MZ = np.meshgrid(mx, mz)
mlat, mlon = lat_of(MZ), lon_of(MX)
ok = (mlat > la_min + 2 * dla) & (mlat < la_min + (H.shape[0] - 3) * dla) & (mlon > lo_min + 2 * dlo) & (mlon < lo_min + (H.shape[1] - 3) * dlo)
mh = np.where(ok, dem_at(mlat, mlon) - BASE, np.nan)
mh = sand_up(MX, MZ, sink(MX, MZ, mh))
# DEM のない所(北の端 36.5 度より先など)は切る
rows = np.where(ok.any(1))[0]; cols_ = np.where(ok.any(0))[0]   # DEM の四角の中
mh = mh[rows.min():rows.max() + 1, cols_.min():cols_.max() + 1]
mid = {'x0': round(float(mx[cols_.min()]), 1), 'z0': round(float(mz[rows.min()]), 1), 'cell': MID_CELL, 'nx': int(mh.shape[1]), 'nz': int(mh.shape[0]),
       'h': [round(float(v), 1) for v in mh.ravel()]}

# ---- 80m の遠景: 榛名山コース(map/haruna-course.json の far)を、原点と基準を移して使う ----
hd = json.loads((ROOT / 'map/haruna-course.json').read_text())
olat, olon = hd['origin']; F = hd['far']
dx = (olon - lon0) * KX; dz = (lat0 - olat) * KZ
far = {'x0': round(F['x0'] + dx, 1), 'z0': round(F['z0'] + dz, 1), 'cell': F['cell'], 'nx': F['nx'], 'nz': F['nz'],
       'h': [round(v + hd['base'] - BASE, 1) for v in F['h']],
       'water': [{'pts': [[round(float(a), 1), round(float(b), 1)] for a, b in lake[::2]], 'y': round(lake_lv - BASE + 0.15, 2), 'lift': 0}],
       'peaks': [[p[0], round(p[1] + dx), round(p[2] + dz), round(p[3] + hd['base'] - BASE)] for p in F['peaks']]}

# ---- 脇道(本線から 300m まで入れる。利用者の指示)と建物(OSM の建物の形を長方形にする) ----
from scipy.spatial import cKDTree
SIDE = 600.0   # 本線から 600m まで(利用者の指示)
loopset = set(refs)
WIDTH = {'primary': 7, 'secondary': 6.5, 'tertiary': 6, 'unclassified': 5, 'residential': 4.5, 'service': 3.5, 'track': 3, 'path': 1.5, 'footway': 1.5, 'steps': 1.5, 'pedestrian': 2.5}
KIND = lambda h: 'asphalt' if h in ('primary', 'secondary', 'tertiary', 'unclassified', 'residential', 'service') else 'dirt' if h == 'track' else 'trail'
rt = cKDTree(Q)
osm_roads = []
for wid, (tg, nd) in W.items():
    h = tg.get('highway')
    if h not in WIDTH or tg.get('area') == 'yes': continue
    nd = [r for r in nd if r in N]
    # 本線そのもの(一周の点を 2 つ続けて通る所)は除く
    keep = [not (a in loopset and b in loopset) for a, b in zip(nd, nd[1:])]
    Pw = np.array([[(N[r][1] - lon0) * KX, -(N[r][0] - lat0) * KZ] for r in nd])
    if len(Pw) < 2: continue
    dd, _ = rt.query(Pw)
    run = []
    def flush():
        if len(run) >= 2: osm_roads.append({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in run], 'w': WIDTH[h], 'kind': KIND(h), 'hw': h, 'name': tg.get('name', '')})
    for k in range(len(Pw) - 1):
        ok = keep[k] and min(dd[k], dd[k + 1]) < SIDE
        if ok:
            if not run: run = [Pw[k]]
            run.append(Pw[k + 1])
        else:
            flush(); run = []
    flush()
houses = []
for wid, (tg, nd) in W.items():
    if 'building' not in tg: continue
    Pw = np.array([[(N[r][1] - lon0) * KX, -(N[r][0] - lat0) * KZ] for r in nd if r in N], np.float32)
    if len(Pw) < 4 or rt.query(Pw.mean(0))[0] > SIDE: continue
    (cx, cz), (w_, l_), ang = cv2.minAreaRect(Pw)
    if w_ * l_ < 20: continue
    box = cv2.boxPoints(((cx, cz), (w_, l_), ang))
    houses.append({'type': 'hotel' if tg.get('building') == 'hotel' and w_ * l_ > 300 else 'house', 'r': [[round(float(x), 2), round(float(z), 2)] for x, z in box]})

# ---- 塗って決めた所(tools/harunako/paint.py): 駐車場・アスファルト・道のつなぎ(lots)と、建物を消す所 ----
nohouse = [MPath(np.array(A)) for A in PAINT.NO_HOUSES]
# 道を消す所(水色・白の砂地): 中を通る所で道を切る
noroad = [MPath(np.array(A)) for A in PAINT.NO_ROADS]
_kept = []
for R in osm_roads:
    run = []
    for a_, b_ in zip(R['pts'], R['pts'][1:]):
        mpt = ((a_[0] + b_[0]) / 2, (a_[1] + b_[1]) / 2)
        if any(P.contains_point(mpt) or P.contains_point(a_) and P.contains_point(b_) for P in noroad):
            if len(run) >= 2: _kept.append(dict(R, pts=run))
            run = []
        else:
            if not run: run = [a_]
            run.append(b_)
    if len(run) >= 2: _kept.append(dict(R, pts=run))
osm_roads = _kept
# 道をつなげる・欠けを足す(黒): 塗った形の中心線(細線化)を道にする。幅は、端の近くにある道(OSM)の幅。端は 3m 先まで伸ばして、つながる道に重ねる
from skimage.morphology import skeletonize
def centerlines(A, res=0.5):
    A = np.array(A); x0_, z0_ = A.min(0) - 2
    W_, H_ = (np.ceil((A.max(0) - A.min(0) + 4) / res)).astype(int)
    im = np.zeros((H_, W_), np.uint8)
    cv2.fillPoly(im, [np.round((A - [x0_, z0_]) / res).astype(np.int32)], 1)
    sk = skeletonize(im > 0)
    pts = set(zip(*np.nonzero(sk)))
    nb = lambda q: [(q[0] + dy, q[1] + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (dy or dx) and (q[0] + dy, q[1] + dx) in pts]
    nodes = {q for q in pts if len(nb(q)) != 2}
    seen, paths = set(), []
    for n0 in nodes:
        for q1 in nb(n0):
            if (n0, q1) in seen: continue
            path = [n0, q1]; prev, cur = n0, q1
            while cur not in nodes:
                nx_ = [q for q in nb(cur) if q != prev]
                if not nx_: break
                prev, cur = cur, nx_[0]; path.append(cur)
            seen.add((path[-1], path[-2])); seen.add((n0, q1))
            paths.append(path)
    out = []
    for path in paths:
        P = np.array([[x0_ + c * res, z0_ + r * res] for r, c in path])
        L = np.sum(np.linalg.norm(np.diff(P, axis=0), axis=1))
        ends = [len(nb(path[0])) == 1, len(nb(path[-1])) == 1]
        if L < 4: continue   # 細線化のひげ・分かれ目の小さな切れはし(つなぎは端を伸ばして埋める)
        P = cv2.approxPolyDP(P.astype(np.float32).reshape(-1, 1, 2), 0.6, False).reshape(-1, 2).astype(float)
        out.append((P, ends))
    return out
road_tree = [(np.array(R['pts']), R['w']) for R in osm_roads if R['kind'] != 'trail']
def width_near(p):
    best, w = 12.0, None
    for Pw, ww in road_tree:
        d = np.min(np.linalg.norm(Pw - p, axis=1))
        if d < best: best, w = d, ww
    return w
for A in PAINT.ROADS_ADD:
    for P, ends in centerlines(A):
        if len(P) < 2: continue
        ws = [w for w in (width_near(P[0]), width_near(P[-1])) if w]
        w = max(ws) if ws else 4.5
        P = P.copy()
        for k, (i0, i1) in enumerate(((0, 1), (-1, -2))):   # 端を伸ばす(つながる道・ほかの線に重ねる)
            d = P[i0] - P[i1]; d /= (np.linalg.norm(d) or 1); P[i0] = P[i0] + d * (w / 2 + 1.0)
        osm_roads.append({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'w': w, 'kind': 'asphalt', 'hw': 'painted', 'name': ''})
# 水色(CONNECT): 道をきれいにつなげる。塗った形の中心線を道に。二車線(6m 以上)、幅はとなりの道
# 先に、水色の中の道(OSM の道も、塗って足した道も)を切り取る
from shapely.geometry import Polygon as SPoly0, LineString as SLine0
from shapely.ops import unary_union as _uu
_CON = _uu([SPoly0(A).buffer(0) for A in PAINT.CONNECT])
_k2 = []
for R in osm_roads:
    g = SLine0(R['pts']).difference(_CON)
    for part in getattr(g, 'geoms', [g]):
        if not part.is_empty and part.length >= 1: _k2.append(dict(R, pts=[[round(float(x), 2), round(float(z), 2)] for x, z in part.coords]))
osm_roads = _k2
for A in PAINT.CONNECT:
    for P, ends in centerlines(A):
        if len(P) < 2: continue
        P = P.copy(); ws = [w for w in (width_near(P[0]), width_near(P[-1])) if w]; w = max(ws + [6.0])
        for i0, i1 in ((0, 1), (-1, -2)):
            d = P[i0] - P[i1]; d /= (np.linalg.norm(d) or 1); P[i0] = P[i0] + d * (w / 2 + 1.0)
        osm_roads.append({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'w': w, 'kind': 'asphalt', 'hw': 'painted', 'name': ''})
# 黒い線(ROAD_LINES): 線のとおりに道を足す。幅はつながる道の幅
for P in PAINT.ROAD_LINES:
    P = np.array(P, float); ws = [w for w in (width_near(P[0]), width_near(P[-1])) if w]; w = max(ws) if ws else 4.5
    for i0, i1 in ((0, 1), (-1, -2)):
        d = P[i0] - P[i1]; d /= (np.linalg.norm(d) or 1); P[i0] = P[i0] + d * (w / 2 + 1.0)
    osm_roads.append({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'w': w, 'kind': 'asphalt', 'hw': 'painted', 'name': ''})
# 赤(CLEAR): 中の道(塗って足した道も)を消す
from shapely.geometry import Polygon as SPoly, Point as SPt
from shapely.ops import unary_union
CLEAR_U = unary_union([SPoly(A).buffer(0) for A in PAINT.CLEAR])
from shapely.geometry import LineString as SLine
_kept = []
for R in osm_roads:   # 赤の形で道を切り取る(はみ出た所は残す)
    g = SLine(R['pts']).difference(CLEAR_U)
    for part in getattr(g, 'geoms', [g]):
        if part.is_empty or part.length < 1: continue
        _kept.append(dict(R, pts=[[round(float(x), 2), round(float(z), 2)] for x, z in part.coords]))
osm_roads = _kept
# 船着き場・桟橋(ピンク): 板張りの面。高さは湖面 + 0.6m。板の向き = 形のいちばん長い向きに直角(dir: 長い向きの角度)
piers = []
for A in PAINT.PIERS:
    (cx, cz), (w_, l_), ang = cv2.minAreaRect(np.array(A, np.float32))
    a = math.radians(ang) if w_ >= l_ else math.radians(ang + 90)
    piers.append({'pts': A, 'y': round(lake_lv - BASE + 0.6, 2), 'dir': round(a, 4)})
houses = [h for h in houses if not any(P.contains_point(np.mean(h['r'], 0)) or P.contains_points(np.array(h['r'])).any() for P in nohouse)]
lots = []
for A in PAINT.LOTS:
    A = np.array(A, float); P = MPath(A)
    xs = np.arange(A[:, 0].min(), A[:, 0].max() + 1, 1.0); zs = np.arange(A[:, 1].min(), A[:, 1].max() + 1, 1.0)
    S = np.array([[x, z] for x in xs for z in zs]); S = np.vstack([S[P.contains_points(S)], A])
    hy = dem_at(lat_of(S[:, 1]), lon_of(S[:, 0])) - BASE
    # 地形に合わせた傾いた平らな面 y = a x + b z + c(最小二乗)。路面は少しだけ上に
    a_, b_, c_ = np.linalg.lstsq(np.c_[S, np.ones(len(S))], hy, rcond=None)[0]
    lots.append({'pts': [[float(x), float(z)] for x, z in A], 'plane': [round(float(a_), 5), round(float(b_), 5), round(float(c_) + 0.05, 3)]})

# 舗装(PAVE: 黒い塗り・水色): 細長い所は中心線に沿った高さ(line)、短い所は傾いた平らな面(plane)
def dem_line(P):
    hy = dem_at(lat_of(P[:, 1]), lon_of(P[:, 0])) - BASE
    k = 6; hy = np.array([hy[max(0, i - k):i + k + 1].mean() for i in range(len(hy))])   # 道(2.5m おき・前後 6 点)と同じくらいのならし
    return [[round(float(x), 2), round(float(z), 2), round(float(y) + 0.05, 3)] for (x, z), y in zip(P, hy)]
for A in PAINT.PAVE:
    A = np.array(A, float); (cx, cz), (w_, l_), ang = cv2.minAreaRect(A.astype(np.float32))
    if max(w_, l_) > 25:
        cls = centerlines(A, 0.5)
        if cls:
            lines_ = []
            for P, _e in cls:   # 枝分かれも全部: 中心線を 2m おきに並べ直して、両端は少し伸ばす
                seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)]
                if cum[-1] < 2: continue
                t = np.arange(0, cum[-1] + 0.01, 2.0); P = np.c_[np.interp(t, cum, P[:, 0]), np.interp(t, cum, P[:, 1])]
                if len(P) < 2: continue
                for i0, i1 in ((0, 1), (-1, -2)):
                    d = P[i0] - P[i1]; d /= (np.linalg.norm(d) or 1); P[i0] = P[i0] + d * 4
                lines_.append(dem_line(P))
            if lines_: lots.append({'pts': [[float(x), float(z)] for x, z in A], 'lines': lines_}); continue
    S_ = np.array([[x, z] for x in np.arange(A[:, 0].min(), A[:, 0].max() + 1, 1.0) for z in np.arange(A[:, 1].min(), A[:, 1].max() + 1, 1.0)])
    S_ = np.vstack([S_[MPath(A).contains_points(S_)] if len(S_) else np.zeros((0, 2)), A])
    hy = dem_at(lat_of(S_[:, 1]), lon_of(S_[:, 0])) - BASE
    a_, b_, c_ = np.linalg.lstsq(np.c_[S_, np.ones(len(S_))], hy, rcond=None)[0]
    lots.append({'pts': [[float(x), float(z)] for x, z in A], 'plane': [round(float(a_), 5), round(float(b_), 5), round(float(c_) + 0.05, 3)]})
# 道の点を 2.5m おきにそろえる(道の高さは前後の点でならすので、点の間かくがそろっていないと、重なる道どうしで高さがずれる)
def resample(pts, step=2.5):
    P = np.array(pts, float); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)]
    if cum[-1] < 0.5: return pts
    t = np.linspace(0, cum[-1], max(2, int(np.ceil(cum[-1] / step)) + 1))
    return [[round(float(x), 2), round(float(z), 2)] for x, z in zip(np.interp(t, cum, P[:, 0]), np.interp(t, cum, P[:, 1]))]
osm_roads = [dict(R, pts=resample(R['pts'])) for R in osm_roads]
# 赤(CLEAR): 駐車場・舗装を、赤の形のところだけ切り取る。建物も消す
_lots = []
for LT in lots:
    g = SPoly(LT['pts']).buffer(0).difference(CLEAR_U)
    for part in getattr(g, 'geoms', [g]):
        if part.is_empty or part.area < 4 or part.geom_type != 'Polygon': continue
        _lots.append(dict(LT, pts=[[round(float(x), 2), round(float(z), 2)] for x, z in list(part.exterior.coords)[:-1]]))
lots = _lots
houses = [h for h in houses if not (CLEAR_U.contains(SPt(*np.mean(h['r'], 0))) or any(CLEAR_U.contains(SPt(*q)) for q in h['r']))]

# ---- 道を優先(利用者の指示: 自動車ゲームなので道が途切れないこと)。道と舗装の高さを、ひとつのならした地形から取る ----
# 地形を 2 次元でならした面(DEM をぼかす)から、どの道・舗装も同じ場所なら同じ高さになる(重なっても段がつかない)
HS = ndimage.gaussian_filter(H, 2.0)
def sm_at(x, z):
    lat, lon = lat_of(np.asarray(z)), lon_of(np.asarray(x))
    fy = np.clip((lat - la_min) / dla, 0, H.shape[0] - 1.001); fx = np.clip((lon - lo_min) / dlo, 0, H.shape[1] - 1.001)
    iy, ix = np.asarray(fy).astype(int), np.asarray(fx).astype(int); ty, tx = fy - iy, fx - ix
    return (HS[iy, ix] * (1 - tx) + HS[iy, ix + 1] * tx) * (1 - ty) + (HS[iy + 1, ix] * (1 - tx) + HS[iy + 1, ix + 1] * tx) * ty - BASE
for LT in lots:
    if 'plane' in LT:
        A = np.array(LT['pts']); S_ = np.array([[x, z] for x in np.arange(A[:, 0].min(), A[:, 0].max() + 1, 1.0) for z in np.arange(A[:, 1].min(), A[:, 1].max() + 1, 1.0)])
        S_ = np.vstack([S_[MPath(A).contains_points(S_)] if len(S_) else np.zeros((0, 2)), A])
        a_, b_, c_ = np.linalg.lstsq(np.c_[S_, np.ones(len(S_))], sm_at(S_[:, 0], S_[:, 1]), rcond=None)[0]
        LT['plane'] = [round(float(a_), 5), round(float(b_), 5), round(float(c_) + 0.05, 3)]
    for key in ('line', 'lines'):
        if key in LT:
            ls = [LT[key]] if key == 'line' else LT[key]
            ls = [[[q[0], q[1], round(float(sm_at(q[0], q[1])) + 0.05, 3)] for q in l] for l in ls]
            LT[key] = ls[0] if key == 'line' else ls
EDGE_ = 3.6 + 1.0
route_xz, route_y = Q, y - BASE
rtree2 = cKDTree(route_xz)
plane_lots = [(MPath(np.array(LT['pts'])), np.array(LT['pts']), LT['plane']) for LT in lots if 'plane' in LT]
def ss(e, a, b): t = np.clip((e - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
for R in osm_roads:
    P = np.array(R['pts']); yv = sm_at(P[:, 0], P[:, 1]) + 0.1          # 舗装(+0.05)より少し上: 重なる所では道が見える
    d, k = rtree2.query(P); yv = route_y[k] - 0.05 + (yv - (route_y[k] - 0.05)) * ss(d, EDGE_, EDGE_ + 12)   # 本線へはなめらかにつなぐ
    for Pp, A, pl in plane_lots:   # 傾いた平らな駐車場へも段なしでつなぐ
        inside = Pp.contains_points(P)
        e = np.where(inside, 0, np.min(np.linalg.norm(P[:, None, :] - A[None, :, :], axis=2), axis=1))
        ly = pl[0] * P[:, 0] + pl[1] * P[:, 1] + pl[2] - 0.05
        yv = ly + (yv - ly) * ss(e, 0, 10)
    R['ys'] = [round(float(v), 3) for v in yv]   # 道の高さ(点ごと)。js/akagi-map.js が 2m おきに並べ直すときに、いっしょに並べ直す

# ---- 2026-12-15 13:11 の指示(paint.py の GP_*) ----
def smooth_line(pts, step=2.0, sig=2.0, ext=2.0):   # 2m おきに並べ直して、ゆがみをならす(両端は少し伸ばしてつなぐ)
    P = np.array(pts, float); seg = np.linalg.norm(np.diff(P, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg)]
    t = np.arange(0, cum[-1] + 0.01, step); P = np.c_[np.interp(t, cum, P[:, 0]), np.interp(t, cum, P[:, 1])]
    if len(P) > 4: P = np.c_[gaussian_filter1d(P[:, 0], sig, mode='nearest'), gaussian_filter1d(P[:, 1], sig, mode='nearest')]
    for i0, i1 in ((0, 1), (-1, -2)):
        d = P[i0] - P[i1]; d /= (np.linalg.norm(d) or 1); P[i0] = P[i0] + d * ext
    return P
def with_ys(R):
    P = np.array(R['pts']); R['ys'] = [round(float(v) + 0.1, 3) for v in sm_at(P[:, 0], P[:, 1])]; return R
def cut_roads(geom, kinds=None):   # geom の中にある道を切り取る
    global osm_roads
    out = []
    for R in osm_roads:
        if kinds and R['kind'] not in kinds: out.append(R); continue
        g = SLine(R['pts']).difference(geom)
        if g.equals(SLine(R['pts'])): out.append(R); continue
        for part in getattr(g, 'geoms', [g]):
            if part.is_empty or part.length < 1: continue
            out.append(with_ys(dict(R, pts=[[round(float(x), 2), round(float(z), 2)] for x, z in part.coords])))
    osm_roads = out
# 水色の線: 線どおりに、幅一定のなめらかな道(幅はとなりの濃い道。元の道はこの帯の中だけ置きかえる)
for A in PAINT.GP_ROAD_LINES:
    P = smooth_line(A); LS_ = SLine(P)
    ws = [R['w'] for R in osm_roads if R['kind'] == 'asphalt' and len(R['pts']) >= 2 and SLine(R['pts']).distance(LS_) < 4]
    w = float(max(5.0, np.median(ws) if ws else 6.0))
    cut_roads(LS_.buffer(w / 2 + 1.5, cap_style=2))
    osm_roads.append(with_ys({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'w': w, 'kind': 'asphalt', 'hw': 'painted', 'name': ''}))
# 黄緑の線: 薄い道を濃い道までつなげる(近くの薄い道と同じ種類・幅)
for A in PAINT.GP_LIGHT_LINES:
    P = smooth_line(A, ext=3.0); LS_ = SLine(P)
    near = sorted((SLine(R['pts']).distance(LS_), i) for i, R in enumerate(osm_roads) if R['kind'] != 'asphalt' and len(R['pts']) >= 2)
    R0 = osm_roads[near[0][1]] if near else {'kind': 'dirt', 'w': 3}
    osm_roads.append(with_ys({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'w': R0['w'], 'kind': R0['kind'], 'hw': 'painted', 'name': ''}))
# 赤: 塗った所と線の所は、道を消して草地にする
GP_CLEAR_U = unary_union([SPoly(A).buffer(0) for A in PAINT.GP_CLEAR] + [SLine(A).buffer(4.0) for A in PAINT.GP_CLEAR_LINES])
cut_roads(GP_CLEAR_U)
# 黒: 濃い道を優先。中の薄い道(林道・山道)は消す
GP_DARK_U = unary_union([SPoly(A).buffer(0) for A in PAINT.GP_DARK])
cut_roads(GP_DARK_U, kinds=('dirt', 'trail'))
# 16:44 の指示 黒: 道を消す
GP2_ERASE_U = unary_union([SPoly(A).buffer(0) for A in PAINT.GP2_ERASE])
cut_roads(GP2_ERASE_U)
# 16:44 の指示 赤: 欠けを補修。色(種類)はいちばん近い道に合わせる
GP2_FILL_K = []
for A in PAINT.GP2_FILL:
    g = SPoly(A).buffer(0)
    near = min(((SLine(R['pts']).distance(g), R['kind']) for R in osm_roads if len(R['pts']) >= 2), default=(0, 'asphalt'))
    GP2_FILL_K.append((g, near[1]))
# 17:04 の指示 黒い線: 途切れた道路・山道を結ぶ(両端でいちばん近い道と同じ種類・幅)
for A in PAINT.GP3_LINK:
    P = smooth_line(A, ext=3.0); ends = [SPt(*A[0]), SPt(*A[-1])]
    near = min(((min(SLine(R['pts']).distance(e) for e in ends), i) for i, R in enumerate(osm_roads) if len(R['pts']) >= 2), default=None)
    R0 = osm_roads[near[1]] if near else {'kind': 'asphalt', 'w': 5}
    osm_roads.append(with_ys({'pts': [[round(float(x), 2), round(float(z), 2)] for x, z in P], 'w': R0['w'], 'kind': R0['kind'], 'hw': 'painted', 'name': ''}))

loop_poly = [[round(float(a), 1), round(float(b), 1)] for a, b in Q[::4]]
# ---- 地面に色を塗る(利用者の指示: 板をかぶせず、地面そのものに色を塗る)。脇道・駐車場・舗装・砂地 ----
# 色ごとに、塗った割合(0〜255)を 1 枚の絵(PNG の R=アスファルト G=林道 B=山道 A=砂地)に描く。ふちはなめらか(アンチエイリアス)
from shapely.geometry import LineString as _LS, Polygon as _PG
from shapely.ops import unary_union as _UU
SHOULDER_ = 0.5
# 23:08 の指示: 道の種類ごとに幅を一定に。同じ種類の道が並んで重なる所(地図データの重複)は、長い道を残して重なった部分を消す(太く見えない)
_DEDUP = {'asphalt': 2.6, 'dirt': 1.8, 'trail': 1.2}
_acc = {k: [] for k in _DEDUP}; _out = []
for R in sorted(osm_roads, key=lambda R: -SLine(R['pts']).length if len(R['pts']) >= 2 else 0):
    k = R['kind']
    if k not in _DEDUP or len(R['pts']) < 2: _out.append(R); continue
    g = SLine(R['pts'])
    if _acc[k]: g = g.difference(unary_union(_acc[k]))
    for part in getattr(g, 'geoms', [g]):
        if part.is_empty or part.length < 3 or part.geom_type != 'LineString': continue
        _out.append(with_ys(dict(R, pts=[[round(float(x), 2), round(float(z), 2)] for x, z in part.coords])))
        _acc[k].append(part.buffer(_DEDUP[k]))
print('重なり除去: 道', len(osm_roads), '→', len(_out)); osm_roads = _out
# 22:33 の指示: 濃い色の道(アスファルトの塗り)は、マップ全域で幅をほぼ一定に。車 2 台がぎりぎり通れる幅(本コースよりやや狭い 4.6m)。広場(lots など)は今のまま
ASPH_W = 4.6
asph_roads = [(R, _LS(R['pts']).buffer(ASPH_W / 2, cap_style=1, join_style=1)) for R in osm_roads if R['kind'] == 'asphalt' and len(R['pts']) >= 2]
asph = [g_ for _, g_ in asph_roads]
asph_plazas = [_PG(LT['pts']).buffer(0) for LT in lots]
asph += asph_plazas
dirt = [_LS(R['pts']).buffer(R['w'] / 2, cap_style=2, join_style=1) for R in osm_roads if R['kind'] == 'dirt' and len(R['pts']) >= 2]
trail = [_LS(R['pts']).buffer(R['w'] / 2, cap_style=1, join_style=1) for R in osm_roads if R['kind'] == 'trail' and len(R['pts']) >= 2]
sand = [_PG(A).buffer(0) for A in PAINT.SAND]
_jd = [_PG(A).buffer(0) for A in PAINT.GP_JOIN + PAINT.GP_DARK]; asph += _jd; asph_plazas += _jd   # 白: わき道を本線までつなぐ / 黒: 濃い道
GP_RES = 0.8
allu = _UU(asph + dirt + trail + sand)
bx0, bz0, bx1, bz1 = [float(v) for v in allu.bounds]
bx0 = max(bx0 - 4, float(x0)); bz0 = max(bz0 - 4, float(z0)); bx1 = min(bx1 + 4, float(x0 + (nx - 1) * CELL)); bz1 = min(bz1 + 4, float(z0 + (nz - 1) * CELL))
gw, gh_ = int(np.ceil((bx1 - bx0) / GP_RES)) + 1, int(np.ceil((bz1 - bz0) / GP_RES)) + 1
def raster(geoms):
    im = np.zeros((gh_, gw), np.uint8)
    for g in geoms:
        for part in getattr(g, 'geoms', [g]):
            if part.is_empty: continue
            ext = np.round((np.array(part.exterior.coords) - [bx0, bz0]) / GP_RES * 16).astype(np.int32)
            cv2.fillPoly(im, [ext], 255, lineType=cv2.LINE_AA, shift=4)
            for hole in part.interiors:
                cv2.fillPoly(im, [np.round((np.array(hole.coords) - [bx0, bz0]) / GP_RES * 16).astype(np.int32)], 0, lineType=cv2.LINE_AA, shift=4)
    return im
A_ = raster(asph); D_ = raster(dirt); T_ = raster(trail); S_ = raster(sand)
# 濃い道を優先: 薄い道(林道・山道)が濃い道にはみ出た所は消す(13:11 の指示)
keep_ = 1 - A_.astype(np.float32) / 255
D_ = (D_ * keep_).astype(np.uint8); T_ = (T_ * keep_).astype(np.uint8)
# 赤: 塗った所と線の所は全部消して草地
keep_ = 1 - raster([GP_CLEAR_U]).astype(np.float32) / 255
A_, D_, T_, S_ = [(c * keep_).astype(np.uint8) for c in (A_, D_, T_, S_)]
# 16:44 の指示: 黒は道を消す / 赤はとなりの道の色で補修 / 白は他の色を消して濃い道(舗装)で補修
keep_ = 1 - raster([GP2_ERASE_U]).astype(np.float32) / 255
A_, D_, T_ = [(c * keep_).astype(np.uint8) for c in (A_, D_, T_)]
# 19:26 の指示 黒: 色塗りの無効化(その範囲の塗りを全部消して草地に)
keep_ = 1 - raster([unary_union([SPoly(A).buffer(0) for A in PAINT.BLDG_DEL])]).astype(np.float32) / 255
A_, D_, T_, S_ = [(c * keep_).astype(np.uint8) for c in (A_, D_, T_, S_)]
for g, k in GP2_FILL_K:
    m_ = raster([g]); ch = {'asphalt': A_, 'dirt': D_, 'trail': T_}[k]; np.maximum(ch, m_, out=ch)
m_ = raster([SPoly(A).buffer(0) for A in PAINT.GP2_DARK]); keep_ = 1 - m_.astype(np.float32) / 255
D_, T_, S_ = [(c * keep_).astype(np.uint8) for c in (D_, T_, S_)]; np.maximum(A_, m_, out=A_)
PNG = ROOT / 'map/harunako-paint.png'
cv2.imwrite(str(PNG), np.dstack([S_, T_, D_, A_]))   # cv2 は BGRA の順 → 絵の R=アスファルト G=林道 B=山道 A=砂地
# 地図データ(OSM)の建物の敷地をピンクに塗る(17:44 の指示: あとで階数・棟を指定するための目印)。道(塗った道・本線)にかかる建物は無し。もう置いた建物とかさなるものも除く
road_any = (A_ > 127) | (D_ > 127) | (T_ > 127)
main_band = SLine([[float(a_), float(b_)] for a_, b_ in Q] + [[float(Q[0][0]), float(Q[0][1])]]).buffer(4.5)
placed = unary_union([SPoly(A).buffer(0) for A in PAINT.BLDG_1F + PAINT.BLDG_2F + PAINT.BLDG_3F + PAINT.BLDG_4F])
marks = []
for h in houses:
    g = SPoly(h['r']).buffer(0)
    if g.intersects(main_band) or g.intersects(placed) or g.intersects(unary_union([SPoly(A).buffer(0) for A in PAINT.BLDG_DEL])): continue
    if (road_any & (raster([g]) > 0)).any(): continue
    marks.append(g)
M_ = raster(marks)
# 22:26 の指示: 白い線を引いた道・広場は古いアスファルトの色(目印の絵の G)。道の両わきに白線(edgeLines)、中央線なし
# 22:26 / 22:35 の指示: 白い線を置いた所の道・広場(薄い茶色)を、古いアスファルトの色に置きかえる(目印の絵の G)。
#   白い線に沿って新しく道を作るのではなく、白い線がある道・広場そのものを置きかえる。道の両わきに白線(edgeLines)、中央線なし
W_LINES = [SLine(A) for A in PAINT.OLD_ROADS]; W_NEAR = unary_union([L_.buffer(4.0) for L_ in W_LINES])
old_roads = [g_ for R, g_ in asph_roads if (lambda L_: L_.length > 0 and L_.intersection(W_NEAR).length >= 0.4 * L_.length)(SLine(R['pts']))]
old_plazas = [g_ for g_ in asph_plazas if any(g_.intersects(L_) for L_ in W_LINES)] + [SPoly(A).buffer(0) for A in PAINT.OLD_PLAZAS]
OLD_U = unary_union(old_roads + old_plazas)
G_ = raster([OLD_U.difference(unary_union([SPoly(A).buffer(0) for A in PAINT.BLDG_DEL]))])
# 23:00 の指示: 置きかえた道は幅を一定に(ふちを広げない)。そのかわり、まわり 1.5m に残る薄い茶色のはみ出しは消す(置きかえなかった道・広場の所は残して、つながりを保つ)
_ring = raster([OLD_U.buffer(1.5).difference(OLD_U)]) > 0
_keep = raster([g_ for R, g_ in asph_roads if not g_.within(OLD_U.buffer(0.3))] + [g_ for g_ in asph_plazas if not g_.within(OLD_U.buffer(0.3))]) > 0
A_ = np.where(_ring & ~_keep, 0, A_).astype(np.uint8)
# 23:30 の指示 ----
# 赤い線: 線に沿った道の幅を直す。線の上でいちばん多い色の道を、線のまわり 7.5m だけ消して、その種類の決まった幅で引き直す
_WK = {'A': 4.6, 'D': 3.0, 'T': 1.5, 'G': 4.6}
_RW = {'asphalt': 4.6, 'dirt': 3.0, 'trail': 1.5}
def keep_side(zone):   # zone の中を消すとき、zone を横切る・つながる道(zone に沿っていない道)は残す(つながりを保つ)
    gs = []
    for R in osm_roads:
        if len(R['pts']) < 2: continue
        L_ = SLine(R['pts'])
        if L_.intersects(zone) and L_.intersection(zone).length < 0.6 * L_.length:
            gs.append(L_.difference(zone.buffer(-2.5) if zone.area > 50 else zone).buffer(_RW.get(R['kind'], 3) / 2, cap_style=1))
    return raster(gs) > 0 if gs else np.zeros_like(A_, bool)
for A in PAINT.GP5_FIXW:
    P_ = smooth_line(A, step=1.0, sig=1.0, ext=0.0); LS_ = SLine(P_)
    ms_ = raster([LS_.buffer(1.0, cap_style=2)]) > 0
    ch = {'A': A_, 'D': D_, 'T': T_, 'G': G_}; cnt = {k: int((v[ms_] > 127).sum()) for k, v in ch.items()}
    k = max(cnt, key=cnt.get)
    if cnt[k] == 0: continue
    cor = raster([LS_.buffer(7.5, cap_style=2)]) > 0
    cor = cor & ~keep_side(LS_.buffer(7.5, cap_style=2))   # 横からつながる道は残す
    for kk in (('A', 'G') if k in ('A', 'G') else (k,)): ch[kk][cor] = 0   # 薄いアスファルトの下の茶色も一緒に消す
    np.maximum(ch[k], cv2.GaussianBlur(raster([LS_.buffer(_WK[k] / 2, cap_style=1, join_style=1)]), (5, 5), 1.0), out=ch[k])   # ふちはなめらかに
    print('幅を直した道', k, cnt)
# 23:49 の指示 ピンク: この形どおりに道路の幅・駐車場の形を直す(中でいちばん多い色で形の中を塗り、まわり 5m のはみ出しを消す。横からつながる道は残す)
for A in PAINT.GP6_SHAPE:
    pg = SPoly(A).buffer(0); inside = raster([pg])
    ch = {'A': A_, 'D': D_, 'T': T_, 'G': G_}; cnt = {k: int((v[inside > 127] > 127).sum()) for k, v in ch.items()}
    k = max(cnt, key=cnt.get)
    ring = (raster([pg.buffer(5.0).difference(pg)]) > 0) & ~keep_side(pg.buffer(5.0)) & ~(inside > 0)
    for kk in (('A', 'G') if k in ('A', 'G') else (k,)): ch[kk][ring] = 0
    np.maximum(ch[k], cv2.GaussianBlur(inside, (5, 5), 1.0), out=ch[k])
    print('形を直した所', k, cnt)
# 黄緑: 草地にする(塗りを全部消す)
_gm = raster([unary_union([SPoly(A).buffer(0) for A in PAINT.GP5_GRASS])]) > 0
for c_ in (A_, D_, T_, S_, G_): c_[_gm] = 0
# 黒: 消して草地(建物・ピンクの目印は BLDG_DEL で消える)。薄いアスファルトも消す
_bm = raster([unary_union([SPoly(A).buffer(0) for A in PAINT.BLDG_DEL])]) > 0
for c_ in (A_, D_, T_, S_, G_): c_[_bm] = 0
# 白: アスファルトの道(濃いアスファルト色)。水色: 薄いアスファルト
_wm = cv2.GaussianBlur(raster([unary_union([SPoly(A).buffer(0) for A in PAINT.GP5_ASPH])]), (5, 5), 1.0)
for c_ in (A_, T_, S_, G_): c_[_wm > 127] = 0
np.maximum(D_, _wm, out=D_)
np.maximum(G_, cv2.GaussianBlur(raster([unary_union([SPoly(A).buffer(0) for A in PAINT.GP5_OLD])]), (5, 5), 1.0), out=G_)
G_ = cv2.GaussianBlur(G_, (5, 5), 1.2)   # 薄いアスファルトのふちをなめらかに(升目の段々が見えないように)
# 19:34 の指示: いちばん最後に草地にする所(薄いアスファルトなど、あとから足した塗りも消す)
_gl = cv2.GaussianBlur(raster([unary_union([SPoly(A).buffer(0) for A in PAINT.GRASS_LAST])]), (5, 5), 1.0).astype(np.float32) / 255
for c_ in (A_, D_, T_, S_, G_): c_[:] = (c_ * (1 - _gl)).astype(c_.dtype)
cv2.imwrite(str(PNG), np.dstack([S_, T_, D_, A_]))
cv2.imwrite(str(ROOT / 'map/harunako-mark.png'), np.dstack([np.zeros_like(M_), G_, M_]))   # cv2 は BGR → 絵の R = ピンクの目印、G = 古いアスファルト
# 黄緑(15:31 の指示): この中に木を植える。3.5m おきくらい。塗った道・広場・建物・湖・本コースの上は避ける
_road = (np.maximum.reduce([A_, D_, T_, S_, G_]) > 60).astype(np.uint8)
_road = cv2.dilate(_road, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(round(1.5 / GP_RES)) + 1,) * 2))
_avoid = unary_union([placed.buffer(2.0), SPoly(lake).buffer(-1.0), main_band.buffer(1.5)])
_rng = np.random.default_rng(20261216); tree_fill = []
for A in PAINT.TREE_FILL:
    pg = SPoly(A).buffer(0); x0_, z0_, x1_, z1_ = pg.bounds
    for xx in np.arange(x0_, x1_ + 0.1, 3.5):
        for zz in np.arange(z0_, z1_ + 0.1, 3.5):
            tx, tz = xx + _rng.uniform(-1.2, 1.2), zz + _rng.uniform(-1.2, 1.2); hh = 10 + _rng.uniform(0, 8)
            if not pg.contains(SPt(tx, tz)) or _avoid.contains(SPt(tx, tz)): continue
            i_, j_ = int(round((tx - bx0) / GP_RES)), int(round((tz - bz0) / GP_RES))
            if 0 <= j_ < _road.shape[0] and 0 <= i_ < _road.shape[1] and _road[j_, i_]: continue
            tree_fill.append([round(float(tx), 2), round(float(tz), 2), round(float(hh), 1)])
print('植えた木', len(tree_fill))
# 水色(15:45 の指示): 草の株を生やす。中はぎっしり(0.8m おき)、外へ 1.5m はまばらに。塗った道・湖・本コースの上には生やさない
_road2 = np.maximum.reduce([A_, D_, T_, S_, G_]) > 60
_avoid2 = unary_union([SPoly(lake).buffer(-0.5), main_band, placed.buffer(0.5)])
grass_spots = []
for A in PAINT.GRASS_TUFTS:
    pg = SPoly(A).buffer(0); x0_, z0_, x1_, z1_ = pg.buffer(1.5).bounds
    for xx in np.arange(x0_, x1_ + 0.1, 0.8):
        for zz in np.arange(z0_, z1_ + 0.1, 0.8):
            tx, tz = xx + _rng.uniform(-0.35, 0.35), zz + _rng.uniform(-0.35, 0.35); pt = SPt(tx, tz)
            if not pg.contains(pt):
                e = pg.distance(pt)
                if e >= 1.5 or _rng.uniform() > 0.15 + 0.85 * (1 - e / 1.5) * 0.5: continue
            if _avoid2.contains(pt): continue
            i_, j_ = int(round((tx - bx0) / GP_RES)), int(round((tz - bz0) / GP_RES))
            if 0 <= j_ < _road2.shape[0] and 0 <= i_ < _road2.shape[1] and _road2[j_, i_]: continue
            grass_spots += [round(float(tx), 1), round(float(tz), 1)]
print('草の株', len(grass_spots) // 2)
# 赤線(15:56 の指示): 駐車の車。線のまん中に、線の向きで(前後はばらばら)
park_exact = []
_pdel = unary_union([SPoly(A).buffer(0) for A in PAINT.PARKED_DEL])
for (ax, az), (bx, bz) in PAINT.PARKED_LINES:
    if _pdel.contains(SPt((ax + bx) / 2, (az + bz) / 2)): continue   # 赤(19:28): この中の駐車は消す
    ang = math.atan2(bx - ax, bz - az) + (math.pi if _rng.uniform() < 0.5 else 0.0)
    park_exact.append([round((ax + bx) / 2, 2), round((az + bz) / 2, 2), round(ang, 4)])
# 16:24 の指示: 木の茂る所の駐車の車は道に半分はみ出す → 近い道のふちに車のまん中を置いた位置も入れておく(木の茂る所かどうかは JS が木の数で決める)
_route_line = SLine([[p_[0], p_[2]] for p_ in route] + [[route[0][0], route[0][2]]])
_roadm = np.maximum.reduce([A_, D_, T_, G_]) > 127
def _on_road(x, z):
    i_, j_ = int(round((x - bx0) / GP_RES)), int(round((z - bz0) / GP_RES))
    if 0 <= j_ < _roadm.shape[0] and 0 <= i_ < _roadm.shape[1] and _roadm[j_, i_]: return True
    return _route_line.distance(SPt(x, z)) < 4.5
for c_ in park_exact:
    x, z, ang = c_; vx, vz = math.cos(ang), -math.sin(ang); best = None
    if not _on_road(x, z):
        for sd in (-1, 1):
            for k in range(1, 41):
                t = k * 0.2
                if _on_road(x + vx * sd * t, z + vz * sd * t):
                    if best is None or t < best[0]: best = (t, sd)
                    break
    if best: c_ += [round(x + vx * best[1] * best[0], 2), round(z + vz * best[1] * best[0], 2)]
print('駐車の車', len(park_exact), ' 道のふちへ寄せられる車', sum(len(c_) > 3 for c_ in park_exact))
main_band2 = SLine([[float(a_), float(b_)] for a_, b_ in Q] + [[float(Q[0][0]), float(Q[0][1])]]).buffer(5.2)
_others = unary_union([g_ for g_ in asph + dirt + trail if not g_.within(OLD_U.buffer(0.5))])   # つながる脇道(置きかえなかった道)の口では白線を切る
el = OLD_U.buffer(-0.4).boundary.difference(unary_union(old_plazas + asph_plazas).buffer(1.0)).difference(main_band2).difference(_others.buffer(0.6))
edge_lines = []
for g_ in getattr(el, 'geoms', [el]):
    if g_.length < 2: continue
    g_ = g_.segmentize(1.0)
    edge_lines.append([[round(float(x), 2), round(float(z), 2)] for x, z in g_.coords])
print('古いアスファルトの道', len(old_roads), '広場', len(old_plazas), '白線', len(edge_lines), round(sum(SLine(L).length for L in edge_lines)), 'm')
print('ピンクの敷地', len(marks), '/', len(houses))
ground_paint = {'src': 'map/harunako-paint.png', 'x0': round(bx0, 2), 'z0': round(bz0, 2), 'res': GP_RES, 'nx': gw, 'nz': gh_,
                'ver': '20261216-24', 'mark': {'src': 'map/harunako-mark.png', 'color': 0xf07aa8, 'old': 0x4e5053}, 'colors': {'asphalt': 0x3a3e46, 'dirt': 0x7d6c55, 'trail': 0x6e6250, 'sand': 0x5c574b}}

# ---- 建物(17:04 の指示): □ 1 つが 1 つの建物。赤 = 1 階、白 = 2 階。角を直角にそろえた四角(左右均等)にする ----
# 黄緑の線 = 棟。線が四角の端まで → 切妻、端の手前で止まる(角へ斜めの線) → 寄棟。棟のない建物は屋根のない四角い箱
BLDG_DEL_U = unary_union([SPoly(A).buffer(0) for A in PAINT.BLDG_DEL])
def make_bldgs():
    out = []
    ridges = []
    for A in PAINT.BLDG_RIDGE:
        for a_, b_ in zip(A[:-1], A[1:]): ridges.append((np.array(a_, float), np.array(b_, float)))
    for fl, polys in ((1, PAINT.BLDG_1F), (2, PAINT.BLDG_2F), (3, PAINT.BLDG_3F), (4, PAINT.BLDG_4F)):
        for bi, A in enumerate(polys):
            A = np.array(A, float)
            if np.linalg.norm(A[0] - A[-1]) < 2.5 and len(A) > 4: A = A[:-1]
            if SPoly(A).buffer(0).area < 4: continue
            if SPoly(A).buffer(0).intersection(BLDG_DEL_U).area > 0.3 * SPoly(A).buffer(0).area: continue   # 黒(19:26): 建物削除(ふちが少しふれただけの建物は残す)   # 形にならない線(面積がほぼ 0)は建物にしない
            E = np.roll(A, -1, 0) - A; ln = np.linalg.norm(E, axis=1); an = np.arctan2(E[:, 1], E[:, 0])
            th = math.atan2((ln * np.sin(4 * an)).sum(), (ln * np.cos(4 * an)).sum()) / 4   # 辺の向きの平均(90° ごと)
            u = np.array([math.cos(th), math.sin(th)]); v = np.array([-u[1], u[0]]); c0 = A.mean(0)
            UV = np.c_[(A - c0) @ u, (A - c0) @ v]
            def snap(vals):   # 近い値(1.5m 以内)はひとつにまとめる
                o = np.sort(vals); groups = [[o[0]]]
                for t in o[1:]:
                    (groups[-1].append(t) if t - groups[-1][-1] < 1.5 else groups.append([t]))
                cen = [float(np.mean(g)) for g in groups]
                return cen, lambda t: min(cen, key=lambda c: abs(c - t))
            us, su = snap(UV[:, 0]); vs, sv = snap(UV[:, 1])
            poly = MPath(np.array([[su(a_), sv(b_)] for a_, b_ in UV]))
            cell = np.array([[poly.contains_point(((us[i] + us[i + 1]) / 2, (vs[j] + vs[j + 1]) / 2)) for j in range(len(vs) - 1)] for i in range(len(us) - 1)])
            rects = []
            while cell.any():   # いちばん大きな四角から順に取る
                best = None
                for i0 in range(cell.shape[0]):
                    for i1 in range(i0, cell.shape[0]):
                        for j0 in range(cell.shape[1]):
                            for j1 in range(j0, cell.shape[1]):
                                if cell[i0:i1 + 1, j0:j1 + 1].all():
                                    ar = (us[i1 + 1] - us[i0]) * (vs[j1 + 1] - vs[j0])
                                    if not best or ar > best[0]: best = (ar, i0, i1, j0, j1)
                _, i0, i1, j0, j1 = best; cell[i0:i1 + 1, j0:j1 + 1] = False
                rects.append([us[i0], us[i1 + 1], vs[j0], vs[j1 + 1]])
            # 直角の形に直すと、塗った形から大きくはずれる(丸い・曲がった建物) → 塗った形のまま立てる(屋根のない箱)
            sg = SPoly(A).buffer(0)
            rg_ = unary_union([SPoly([c0 + u * a_ + v * b_ for a_, b_ in ((u0, v0), (u1, v0), (u1, v1), (u0, v1))]) for u0, u1, v0, v1 in rects])
            if len(A) > 4 and sg.symmetric_difference(rg_).area > 0.12 * sg.area:
                out.append({'fl': fl, 'roofC': 0, 'parts': [{'poly': [[round(float(x), 2), round(float(z), 2)] for x, z in A]}]}); continue
            parts = []
            for u0, u1, v0, v1 in rects:
                segs = []
                for a_, b_ in ridges:
                    pa, pb = np.array([(a_ - c0) @ u, (a_ - c0) @ v]), np.array([(b_ - c0) @ u, (b_ - c0) @ v]); m_ = (pa + pb) / 2
                    if not (u0 - 0.5 < m_[0] < u1 + 0.5 and v0 - 0.5 < m_[1] < v1 + 0.5): continue
                    d = pb - pa; ang = abs(math.atan2(d[1], d[0])) % math.pi
                    if min(ang, math.pi - ang) < math.radians(20): segs.append((0, pa, pb))
                    elif abs(ang - math.pi / 2) < math.radians(20): segs.append((1, pa, pb))
                    else: segs.append((2, pa, pb))   # 斜めの線(隅棟・谷)
                if not segs:
                    parts.append({'r': [u0, u1, v0, v1], 'ridge': None}); continue
                diag = [s_ for s_ in segs if s_[0] == 2]; segs = [s_ for s_ in segs if s_[0] != 2]
                if not segs:   # 斜めの線(隅棟)だけ → 方形(ピラミッド形)の屋根。線がなければ屋根のない箱
                    if diag:
                        ax = 0 if (u1 - u0) >= (v1 - v0) else 1; lo, hi = (u0, u1) if ax == 0 else (v0, v1); hl_ = (hi - lo) / 2; hw_ = ((v1 - v0) if ax == 0 else (u1 - u0)) / 2
                        cm = (lo + hi) / 2; parts.append({'r': [u0, u1, v0, v1], 'ridge': [ax, cm - (hl_ - hw_), cm + (hl_ - hw_)]})
                    else: parts.append({'r': [u0, u1, v0, v1], 'ridge': None})
                    continue
                ax = max(set(s_[0] for s_ in segs), key=lambda k: sum(np.linalg.norm(s_[2] - s_[1]) for s_ in segs if s_[0] == k))
                ts = [t for s_ in segs if s_[0] == ax for t in (s_[1][ax], s_[2][ax])]
                lo, hi = (u0, u1) if ax == 0 else (v0, v1)
                t0, t1 = min(ts), max(ts)
                ext0, ext1 = min(lo, t0), max(hi, t1)   # 棟が四角の外(となりの棟の下)まで続く → 壁もそこまでのばす(T 字の家)
                # 棟の端に斜めの線(隅棟)がつながっていれば寄棟の端、なければ切妻(四角の端まで)
                def hip_at(t):
                    q = np.array([t, 0.0]) if ax == 0 else np.array([0.0, t]); q[1 - ax] = np.mean([s_[1][1 - ax] for s_ in segs if s_[0] == ax] + [s_[2][1 - ax] for s_ in segs if s_[0] == ax])
                    return any(min(np.linalg.norm(s_[1] - q), np.linalg.norm(s_[2] - q)) < 1.5 for s_ in diag + [s_ for s_ in segs if s_[0] != ax])   # 棟と向きのちがう線(隅棟)も
                g0 = t0 < lo + 1.5 or not hip_at(t0); g1 = t1 > hi - 1.5 or not hip_at(t1)
                if ax == 0: u0, u1 = ext0, ext1
                else: v0, v1 = ext0, ext1
                parts.append({'r': [u0, u1, v0, v1], 'ridge': [ax, None if g0 else t0, None if g1 else t1]})
            # 屋根の高さ: 勾配 0.4(高さは 4.5m まで)。T 字などの翼は、主屋の高さを超えない
            for P_ in parts:
                if P_['ridge']:
                    u0, u1, v0, v1 = P_['r']; hw = ((v1 - v0) if P_['ridge'][0] == 0 else (u1 - u0)) / 2; P_['rise'] = round(min(4.5, 0.4 * hw), 2)
            if len(parts) > 1:
                mx = max((P_ for P_ in parts if P_['ridge']), key=lambda P_: (P_['r'][1] - P_['r'][0]) * (P_['r'][3] - P_['r'][2]), default=None)
                for P_ in parts:
                    if P_['ridge'] and mx: P_['rise'] = min(P_['rise'], mx['rise'])
            ox = []
            for P_ in parts:   # 世界の座標へ: 中心、向き(棟の向き = 長さ L の向き)、長さ、幅
                u0, u1, v0, v1 = P_['r']; cu, cv = (u0 + u1) / 2, (v0 + v1) / 2; cc = c0 + u * cu + v * cv
                rg = P_['ridge']
                if rg and rg[0] == 1:   # 棟が v の向き: 軸を入れかえる
                    ang_, L_, W_ = th + math.pi / 2, v1 - v0, u1 - u0; t0 = None if rg[1] is None else rg[1] - cv; t1 = None if rg[2] is None else rg[2] - cv
                else:
                    ang_, L_, W_ = th, u1 - u0, v1 - v0
                    t0 = None if not rg or rg[1] is None else rg[1] - cu; t1 = None if not rg or rg[2] is None else rg[2] - cu
                ox.append({'c': [round(float(cc[0]), 2), round(float(cc[1]), 2)], 'a': round(float(ang_), 4), 'L': round(float(L_), 2), 'W': round(float(W_), 2),
                           'roof': None if not rg else {'t0': None if t0 is None else round(float(t0), 2), 't1': None if t1 is None else round(float(t1), 2), 'rise': P_['rise']}})
            h_ = int(abs(c0[0] * 7 + c0[1] * 13)) % 2
            out.append({'fl': fl, 'roofC': [0xc08a74, 0xdcaeaa][h_], 'parts': ox})
    return out
bldgs = make_bldgs()
# 04:43 の指示: 湖(桟橋もふくむ)には車が入れない。岸に沿って見えない壁(本コースの上は切る)
_lk = SPoly(lake).buffer(0)
_lw = _lk.exterior.difference(main_band) if hasattr(_lk, 'exterior') else unary_union([g_.exterior for g_ in _lk.geoms]).difference(main_band)
lake_wall = [[[round(float(x), 2), round(float(z), 2)] for x, z in g_.segmentize(3.0).coords] for g_ in getattr(_lw, 'geoms', [_lw]) if g_.length > 2]
print('湖の壁', len(lake_wall), '本', round(sum(SLine(L).length for L in lake_wall)), 'm')
print('建物', len(bldgs), '部分', sum(len(b_['parts']) for b_ in bldgs), '屋根あり', sum(1 for b_ in bldgs if any(p_.get('roof') for p_ in b_['parts'])))
# 高さの表を小さく: 10cm 単位の整数にして、行ごとに「となりとの差」で書く(JS の akagi-map.js で元に戻す)。ダウンロードを小さく
# 本コースから見えない所(山の裏側)は高さを捨てて容量を減らす(21:00 の指示)。tools/harunako/viewshed.py が作った印を使う。
# 捨てた所は 300m 下に沈める(山の向こう側へ落ちる崖になり、コースからは見えない)。元の高さは heights_raw.npz に残す(viewshed.py が使う)
_VS = ROOT / 'tools/harunako/viewshed.npz'
_vs = dict(np.load(_VS)) if _VS.exists() else {}
_raw = {}
def pack_h(G_, key=None):
    h_ = np.round(np.array(G_['h'], float).reshape(G_['nz'], G_['nx']) * 10).astype(np.int64)
    if key:
        _raw[key] = h_.copy()
        m_ = _vs.get(key)
        if m_ is not None and m_.shape == h_.shape: h_[~m_] = -3000; print('見えない所を捨てた', key, round(float((~m_).mean()) * 100, 1), '%')
    d_ = np.diff(h_, axis=1, prepend=0)
    G2 = {k: v for k, v in G_.items() if k != 'h'}; G2['hd'] = d_.ravel().tolist(); return G2
data = {'origin': [float(lat0), float(lon0)], 'base': BASE, 'closed': True, 'start': 0, 'goal': n - 1, 'route': route,
        'ground': pack_h({'x0': round(float(x0), 2), 'z0': round(float(z0), 2), 'cell': CELL, 'nx': nx, 'nz': nz, 'h': [round(float(v), 1) for v in gh.ravel()]}, 'ground'),
        # 地面の細かさ: 道から near m までは 6m、mid m までは 24m、その先は 48m。fine の中(湖側・榛名富士)は 6m のまま
        'lod': {'near': 30, 'mid': 100, 'fine': [loop_poly, fuji_poly]},
        'mid': pack_h(mid, 'mid'), 'far': dict(pack_h(far, 'far'), **({'water': far['water']} if 'water' in far else {})),
        'noTreeAreas': [[[round(float(a), 1), round(float(b), 1)] for a, b in lake]] + [[[round(float(x), 2), round(float(z), 2)] for x, z in A] for A in PAINT.NO_TREES],   # 湖の中に木を立てない
        # 脇道は地面に塗るだけ(板の道は作らない。地面の高さも変えない)。osmRoads は木を避ける・地図などに使う
        'osmRoads': osm_roads, 'osmPaintOnly': True, 'shallowDrop': True, 'roadBlend': 12, 'noCenterLine': True, 'noCanopy': True, 'treeMaxRoad': 20, 'pierBlock': True, 'sparkleWater': True, 'sun': [-0.526, 0.682, 0.508], 'lakeWall': lake_wall, 'edgeLines': [],   # 23:00 の指示: 置きかえた道の両わきの白線はなし
        'groundPaint': ground_paint,
        'houses': [],   # 建物はすべて置かない(利用者の指示 2026-12-14 23:22)
        'piers': piers, 'bldgs': bldgs, 'treeFill': tree_fill, 'moon': {'az': 121, 'el': 22, 'size': 7.2, 'chase': {'el': 20, 'size': 5.76}}, 'nightFar': [0.022, 0.027, 0.036], 'swanBoats': True, 'swanNightHide': PAINT.SWAN_NIGHT_HIDE, 'lakeLegs': [[-376, -859.25, -375.5, -853.75]], 'swanExact': [[round((P[0][0] + P[1][0]) / 2, 2), round((P[0][1] + P[1][1]) / 2, 2), round(math.atan2(P[1][0] - P[0][0], P[1][1] - P[0][1]), 4), k] for k, P in PAINT.SWAN_LINES], 'grassSpots': grass_spots, 'parkCarsExact': park_exact, 'parkedMax': 200,
        'canopyLines': [[[round(float(x), 2), round(float(z), 2)] for x, z in L] for L in PAINT.CANOPY_LINES]}
if OUT.exists():   # あとで塗って決めた物は残す
    old = json.loads(OUT.read_text())
    for key in ('meadows', 'bushes', 'railL', 'railR', 'aprons', 'woods', 'signs', 'trees', 'ridgeKeep', 'ridgeKeepFar', 'hideGround'):
        if key in old: data[key] = old[key]
# ガードレール: ない所の方が多いので、はじめは全部なし(必要な所はあとで指定する。利用者の指示)。railL / railR: 1 = ある、0 = なし
data.setdefault('railL', [0] * n); data.setdefault('railR', [0] * n)
# 赤線(16:18 の指示): 本コースのわきにガードレール。線の点に近い道の点の間を、線のある側だけ 1 にする。水色: 木の柵(fenceL / fenceR)
def side_marks(lines):
    RR = np.array([[p[0], p[2]] for p in route]); TT = np.roll(RR, -1, 0) - np.roll(RR, 1, 0); TT /= np.linalg.norm(TT, axis=1)[:, None]
    L_, R_ = [0] * n, [0] * n
    for line in lines:
        hits = []
        for q in line:
            d = np.hypot(*(RR - np.array(q)).T); i = int(np.argmin(d)); sd = float((np.array(q) - RR[i]) @ np.array([-TT[i][1], TT[i][0]]))
            hits.append((i, sd))
        for (i0, s0), (i1, s1) in zip(hits, hits[1:]):
            if abs(s0) > 10 or abs(s1) > 10: continue   # 道から離れた所(線の端の折り返し)は数えない
            arr = R_ if s0 + s1 > 0 else L_   # 左の法線の側(>0) = JS の side -1 = railR
            fwd = (i1 - i0) % n
            a0, cnt = (i0, fwd) if fwd <= n // 2 else (i1, (i0 - i1) % n)
            for k in range(cnt + 1): arr[(a0 + k) % n] = 1
    return L_, R_
data['railL'], data['railR'] = side_marks(PAINT.RAIL_LINES)
data['fenceL'], data['fenceR'] = side_marks(PAINT.FENCE_LINES)
print('ガードレール', sum(data['railL']), sum(data['railR']), ' 木の柵', sum(data['fenceL']), sum(data['fenceR']))
OUT.write_text(json.dumps(data, ensure_ascii=False, separators=(',', ':')))
np.savez_compressed(ROOT / 'tools/harunako/heights_raw.npz', **_raw)   # 捨てる前の高さ(viewshed.py が見え方を調べるのに使う)
from collections import Counter
print('脇道', len(osm_roads), Counter(r['kind'] for r in osm_roads), ' 建物', len(houses), Counter(h['type'] for h in houses))
print('地面の色の絵', gw, 'x', gh_, PNG.stat().st_size // 1024, 'KB')
print('長さ', round(L), 'm  点', n, ' 高さ', round(y.min()), '〜', round(y.max()), ' 基準', BASE, ' 湖面', round(lake_lv, 1),
      ' 地面', nx, 'x', nz, ' 中景', mid['nx'], 'x', mid['nz'], ' 榛名富士の点', len(fuji_poly), ' ', OUT.stat().st_size // 1024, 'KB')
