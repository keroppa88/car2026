"""大阪 阪神高速1号環状線: コースのデータ map/osaka-course.json を作る。
道: OpenStreetMap(利用者からもらった map*.osm 7 枚)の ref=1 の道をたどり、時計回りの 1 周(約 10.3km)を作る。3m おきの点。
    高さは OSM の layer(2→12m、3→15m、4→19m)を長くならした高架の高さ。車線数(lanes)も点ごとに。
分岐・降り口・登り口: OpenStreetMap の環状線につながる高速の道。降り口・登り口は地面まで、ほかの路線への分岐は 200m で通行止め。
地面の道: PLATEAU 道路(tran)の道の形。
川: OpenStreetMap の水面(natural=water の輪と、multipolygon の外周)をまとめた形。地面より 3m 下に描く(js/osaka-map.js)。
建物: PLATEAU 大阪市 2025 の建物(bldg、3 次メッシュ 18 枚)から、高架より高い建物(16m 以上)と、コースから 150m 以内の低い建物(3m 以上)の足もとの形と高さ。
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

# ---- 分岐・降り口・登り口 ----
# 環状線の点から出る/入る高速の道(motorway・motorway_link)をたどる。
# 地面の道(高速でない道)に着く道 = 降り口・登り口: 地面(高さ 0)まで全部作る。
# それ以外(ほかの路線への分岐): 環状線から 200m で終わり(赤い三角コーンで通行止め、js/osaka-map.js)。
def make_spurs(path, rx, ry, rz, rln):
    from shapely.geometry import LineString as LS, Point
    import scipy.sparse as sp, scipy.sparse.linalg as spl
    AW = {}
    for f in osm:
        root = ET.parse(f).getroot(); b = root.find('bounds')
        if b is None or not (34.6 < float(b.get('minlat')) < 34.75 and 135.45 < float(b.get('minlon')) < 135.55): continue
        for e in root:
            if e.tag == 'way':
                t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
                if 'highway' in t: AW[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], t)
    ground = collections.Counter(n for nd, t in AW.values() if not t['highway'].startswith('motorway') for n in nd)
    ring = set(path); ringE = set(zip(path, path[1:] + path[:1]))
    fw, bw = collections.defaultdict(list), collections.defaultdict(list)
    for k, (nd, t) in AW.items():
        if not t['highway'].startswith('motorway'): continue
        for a, b in zip(nd, nd[1:]):
            if (a, b) in ringE or a not in N or b not in N: continue
            fw[a].append((b, t)); bw[b].append((a, t))
    seen = set()
    def grow(n, adj, d0):   # n から先の道を枝分かれごとの区間に分ける
        out = []
        for b, t in adj.get(n, []):
            if (n, b) in seen or (b, n) in seen: continue
            seg, tags, d, cur = [n], [], d0, n
            while True:
                seen.add((cur, b)); d += math.dist(xy(cur), xy(b)); seg.append(b); tags.append(t); cur = b
                if b in ring: end = 'ring'; kids = []; break
                if t['highway'] == 'motorway_link' and ground[b]: end = 'ground'; kids = []; break
                nx = [(c, tt) for c, tt in adj.get(b, []) if (b, c) not in seen and (c, b) not in seen]
                if not nx or d > 1200: end = 'cone'; kids = []; break
                if len(nx) > 1: end = 'fork'; kids = grow(b, adj, d); break
                b, t = nx[0]
            out.append({'n': seg, 't': tags, 'd0': d0, 'end': end, 'kids': kids})
        return out
    roots = []
    for n in path: roots += grow(n, fw, 0) + grow(n, bw, 0)
    def toGround(s): s['g'] = s['end'] == 'ground' or any([toGround(k) for k in s['kids']]); return s['g']
    for r in roots: toGround(r)
    loop = LS([(a, c) for a, c in zip(rx, rz)] + [(rx[0], rz[0])])
    loopHalf = lambda i: rln[i] * 3.5 / 2 + 1
    def nearestLoop(px, pz):
        i = int(np.argmin((rx - px) ** 2 + (rz - pz) ** 2)); return i, math.hypot(rx[i] - px, rz[i] - pz)
    segs = []
    def flat(s, attached):
        P = [xy(q) for q in s['n']]
        lanes = [float(t.get('lanes', 1 if t['highway'] == 'motorway_link' else 2)) for t in s['t']]
        # 3m おきに取り直す
        cum = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(P, P[1:])])]); Ls = cum[-1]
        if Ls < 1: return
        m = max(2, int(round(Ls / 3)) + 1); ss = np.linspace(0, Ls, m)
        xs = np.interp(ss, cum, [p[0] for p in P]); zs = np.interp(ss, cum, [p[1] for p in P])
        li = np.array([lanes[min(len(lanes) - 1, int(np.searchsorted(cum, v, side='right') - 1))] for v in ss])
        dd = s['d0'] + ss
        # 環状線のすぐ横を並んで走る所は、路面が重ならないよう外へずらす(分かれ始めの 70m で少しずつ離れる)
        tail = (Ls - ss) if s['end'] == 'ring' else np.full(len(ss), 1e9)
        nx_, nz_ = xs.copy(), zs.copy()
        for k in range(len(xs)):
            i, d = nearestLoop(xs[k], zs[k])
            tx, tz = rx[(i + 1) % len(rx)] - rx[i - 1], rz[(i + 1) % len(rz)] - rz[i - 1]; tl = math.hypot(tx, tz) or 1
            nxv, nzv = tz / tl, -tx / tl; side = np.sign((xs[k] - rx[i]) * nxv + (zs[k] - rz[i]) * nzv) or 1
            clear = loopHalf(i) + min(3, li[k]) * 1.75 + 1 + 0.5
            u = min(1, min(dd[k], tail[k]) / 70); target = clear * u * u * (3 - 2 * u)
            lat = (xs[k] - rx[i]) * nxv + (zs[k] - rz[i]) * nzv
            if abs(lat) < target: nx_[k] += (side * target - lat) * nxv; nz_[k] += (side * target - lat) * nzv
        for _ in range(3):
            nx_[1:-1] = (nx_[:-2] + nx_[1:-1] + nx_[2:]) / 3; nz_[1:-1] = (nz_[:-2] + nz_[1:-1] + nz_[2:]) / 3
        xs, zs = nx_, nz_
        if not s['g']:   # 分岐: 環状線から 200m まで
            keep = dd <= 200
            if keep.sum() < 2: return
            xs, zs, li, dd = xs[keep], zs[keep], li[keep], dd[keep]
            end = 'cone' if s['d0'] + Ls > 200 or s['end'] == 'cone' else s['end']
        else: end = s['end']
        seg = {'x': xs, 'z': zs, 'ln': np.clip(li, 1, 3), 'end': end, 'pin': {}, 'id': len(segs)}
        # 環状線と重なっている所は環状線と同じ高さ(初めから続けて重なっている間、と、終わりが環状線に着く所)
        def pinFrom(order):
            for k in order:
                i, d = nearestLoop(xs[k], zs[k])
                if d < loopHalf(i) + seg['ln'][k] * 1.75 + 1 - 0.3: seg['pin'][k] = ry[i]   # 路面が重なっている間
                else: break
        if attached: pinFrom(range(len(xs)))
        if s['end'] == 'ring': pinFrom(range(len(xs) - 1, -1, -1))
        if s['end'] == 'ground': seg['pin'][len(xs) - 1] = 0.0
        segs.append(seg); s['seg'] = seg
        stillAttached = attached and (len(xs) - 1) in seg['pin']
        for k in s['kids']: flat(k, stillAttached)
    for r in roots: flat(r, True)
    # 高さ: 決まった点(環状線と重なる所・地面に着く所)の間を、なめらかにつなぐ(区間どうしは端の点でつながる)
    idx = {}; base = 0
    for g in segs: g['o'] = base; base += len(g['x'])
    nodeOf = {}
    for g in segs:
        for k in (0, len(g['x']) - 1):
            key = (round(g['x'][k], 1), round(g['z'][k], 1)); nodeOf.setdefault(key, []).append(g['o'] + k)
    rows = collections.defaultdict(set)
    for g in segs:
        for k in range(len(g['x']) - 1): rows[g['o'] + k].add(g['o'] + k + 1); rows[g['o'] + k + 1].add(g['o'] + k)
    for ids in nodeOf.values():
        for a in ids:
            for b in ids:
                if a != b: rows[a].add(b)
    pins = {g['o'] + k: v for g in segs for k, v in g['pin'].items()}
    # どこにも決まった点がない区間(地面にも環状線にも着かない)は、近い環状線の高さ
    A = sp.lil_matrix((base, base)); rhs = np.zeros(base)
    for i in range(base):
        if i in pins: A[i, i] = 1; rhs[i] = pins[i]
        else:
            nb = rows[i]; A[i, i] = len(nb) + 1e-4
            for j in nb: A[i, j] = -1
            g = next(g for g in segs if g['o'] <= i < g['o'] + len(g['x']))
            rhs[i] = 1e-4 * ry[nearestLoop(g['x'][i - g['o']], g['z'][i - g['o']])[0]]
    Y = spl.spsolve(A.tocsr(), rhs)
    out = []
    for g in segs:
        yy = Y[g['o']:g['o'] + len(g['x'])]
        out.append({'p': [[round(a, 2), round(b, 2), round(c, 2)] for a, b, c in zip(g['x'], yy, g['z'])],
                    'ln': [round(float(v), 2) for v in g['ln']], 'end': g['end']})
    print('分岐・ランプ', len(out), '区間', collections.Counter(o['end'] for o in out), round(sum(math.dist(o['p'][i][::2], o['p'][i + 1][::2]) for o in out for i in range(len(o['p']) - 1))), 'm')
    return out

spurs = make_spurs(path, x, y, z, ln)

# ---- 川(水面) ----
from shapely.geometry import Polygon, LineString, MultiLineString, box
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

# ---- 地面の道(PLATEAU 道路 tran の道の形。高さ 0) ----
def biggest(files):   # 同じ名前のファイルが何度か届いているときは、いちばん大きい(途中で切れていない)物
    best = {}
    for f in files:
        k = re.search(r'(\d{8})_(bldg|tran)', Path(f).name).group(0)   # 区画の番号(「_1」つきの同じ物は 1 つにする)
        if k not in best or Path(f).stat().st_size > Path(best[k]).stat().st_size: best[k] = f
    return sorted(best.values())
tran = biggest(f for d in DIRS for f in glob.glob(d + '/*_tran_6697_op.gml') if re.search(r'(5135|5235)\d{4}_tran', f))
SP = []
for f in tran:
    t = open(f, encoding='utf-8').read()
    if not t.rstrip().endswith('</core:CityModel>'): print('途中で切れている(読めた所まで使う)', Path(f).name)
    for m in re.finditer(r'<gml:exterior>.*?<gml:posList>([^<]*)</gml:posList>', t, re.S):
        v = list(map(float, m.group(1).split()))
        pts = [toXZ(v[i + 1], v[i]) for i in range(0, len(v), 3)]
        if len(pts) >= 4:
            g = Polygon(pts).buffer(0)
            if g.area > 1: SP.append(g)
streets = unary_union(SP).buffer(0.3).buffer(-0.3).simplify(0.5) if SP else None
streetOut = []
for g in getattr(streets, 'geoms', [streets]) if streets else []:
    if g.area < 20 or not g.intersects(box(min(x) - 1500, min(z) - 1500, max(x) + 1500, max(z) + 1500)): continue
    g = g.intersection(box(min(x) - 1500, min(z) - 1500, max(x) + 1500, max(z) + 1500))
    if g.geom_type != 'Polygon': continue
    streetOut.append({'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors if Polygon(r).area > 4]})
print('地面の道', len(tran), 'ファイル', len(streetOut), '面', round(streets.area) if streets else 0, 'm²')

# ---- 建物 ----
# 名のある高層ビル(tools/osaka/tall_buildings.txt: 名前・高さ・座標の表)は、詳しい形(LOD2: 壁・屋根の面)で描く
dms = lambda a, b, c: float(a) + float(b) / 60 + float(c or 0) / 3600
TALL = []
for m in re.finditer(r'\n(\S+)\t(.*?)\t[^\t]*\t([\d.]+)m.*?北緯(\d+)度(\d+)分([\d.]+)秒 東経(\d+)度(\d+)分([\d.]+)秒', (ROOT / 'tools/osaka/tall_buildings.txt').read_text(encoding='utf-8')):
    tx, tz = toXZ(dms(*m.group(7, 8, 9)), dms(*m.group(4, 5, 6)))
    TALL.append({'name': m.group(2), 'H': float(m.group(3)), 'x': tx, 'z': tz, 'best': None})
def lod2(t):   # 壁(w)と屋根など(r)の面。[[x, y, z], …] の多角形
    w, r = [], []
    for m in re.finditer(r'<bldg:(WallSurface|RoofSurface|OuterCeilingSurface|BuildingInstallation)\b.*?</bldg:\1>', t, re.S):
        for q in re.finditer(r'<gml:exterior>.*?<gml:posList>([^<]*)', m.group(0), re.S):
            v = list(map(float, q.group(1).split())); pts = []
            for i in range(0, len(v) - 3, 3):
                a, c = toXZ(v[i + 1], v[i]); pts.append([round(a, 2), round(v[i + 2], 2), round(c, 2)])
            if len(pts) >= 3: (w if m.group(1) == 'WallSurface' else r).append(pts)
    return w, r
gml = biggest(f for d in DIRS for f in glob.glob(d + '/*_bldg_6697_op.gml') if re.search(r'(5135|5235)\d{4}_bldg', f))
from shapely.geometry import Point
from shapely.prepared import prep
NEAR = prep(unary_union([LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(150)] + [LineString([(a, c) for a, _, c in o['p']]).buffer(150) for o in spurs]))
B, CAND = [], []
for f in gml:
    s = open(f, encoding='utf-8').read()
    for b in re.finditer(r'<bldg:Building gml:id.*?</bldg:Building>', s, re.S):
        t = b.group(0); h = re.search(r'<bldg:measuredHeight uom="m">([\d.]+)', t)
        if not h or float(h.group(1)) < 3: continue
        if float(h.group(1)) < 16:   # 高架より低い建物は、コース(環状線・分岐・ランプ)から 150m 以内だけ
            q0 = re.search(r'<gml:posList>([\d.]+) ([\d.]+)', t)
            if not q0 or not NEAR.contains(Point(*toXZ(float(q0.group(2)), float(q0.group(1))))): continue
        fp = re.search(r'<bldg:lod0FootPrint>.*?<gml:posList>([^<]*)', t, re.S) or re.search(r'<bldg:lod1Solid>.*?<gml:posList>([^<]*)', t, re.S)
        if not fp: continue
        v = list(map(float, fp.group(1).split())); pts = [toXZ(v[i + 1], v[i]) for i in range(0, len(v), 3)][:-1]
        gz = re.search(r'<bldg:lod1Solid>.*?<gml:posList>([^<]*)', t, re.S)
        g0 = min(float(q) for q in gz.group(1).split()[2::3]) if gz else 0.0
        if len(pts) < 3: continue
        hh = float(h.group(1)); cx, cz = sum(p[0] for p in pts) / len(pts), sum(p[1] for p in pts) / len(pts)
        B.append({'p': [[round(a, 1), round(c, 1)] for a, c in pts], 'h': round(hh, 1), 'g': round(g0, 1)})
        if hh > 100:   # 表のビルの候補(座標から 90m 以内、高さの差が 1 割以内)。詳しい形(lod2)がない物も、取り合いを決めるために入れる
            for ti, T in enumerate(TALL):
                dist = math.hypot(cx - T['x'], cz - T['z'])
                if dist < 90 and abs(hh - T['H']) < max(8, T['H'] * 0.1):
                    CAND.append((dist + abs(hh - T['H']) * 3, ti, len(B) - 1, t if 'lod2' in t else None))
    print(Path(f).name, len(B))
# 高架にかかる建物は除く(道の中心から 12m 以内に足もとがある物)
line = unary_union([LineString([(a, c) for a, _, c in route] + [(route[0][0], route[0][2])]).buffer(12)] + [LineString([(a, c) for a, _, c in o['p']]).buffer(9) for o in spurs])
LM, used, done = [], set(), set()
for sc, ti, bi, t in sorted(CAND, key=lambda c: c[0]):   # 近くて高さの合う組から順に、1 対 1 で決める
    if ti in done or bi in used: continue
    done.add(ti); used.add(bi)
    w, r = lod2(t) if t else ([], [])
    if w: LM.append({'name': TALL[ti]['name'], 'w': w, 'r': r}); print('詳しい形', TALL[ti]['name'], len(w) + len(r), '面')
    else: used.discard(bi); print('詳しい形のデータなし(箱のまま)', TALL[ti]['name'])
print('詳しい形にしたビル', len(LM), '/ 表', len(TALL))
B = [b for k, b in enumerate(B) if k not in used and Polygon(b['p']).is_valid and not Polygon(b['p']).intersects(line) and not Polygon(b['p']).intersects(water)]
d = {'origin': [lat0, lon0], 'route': route, 'lanes': [round(float(v), 2) for v in ln], 'start': 0, 'water': waterOut, 'spurs': spurs, 'streets': streetOut, 'buildings': B, 'landmarks': LM}
OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print('道', len(route), '点  建物', len(B), '棟  ', OUT.stat().st_size // 1024, 'KB')
