"""首都高速湾岸線(B): コースのデータ map/wangan-course.json を作る。阪神高速(tools/osaka/make_osaka.py)を手本にした。
道: OpenStreetMap(利用者からもらった高速道路の .osm)の ref=B の本線。西行き(旧江戸川の橋の東 → 大田市場の南)と東行き(その逆)の 2 本。3m おきの点。
    高さは OSM の layer(なし 1m・1 段 8m・2 段 14m)、東京港トンネル(tunnel)は -20m。長くならした高さ。
分岐・降り口・登り口: 本線につながる高速の道(motorway・motorway_link)。行き止まりのランプは地面まで、ほかの路線は 900m で通行止め。
    交わる所の高さ: 道どうしが上下に交わる所は 7m あける(本線は動かさず、わき道を上げる。下に通せない所は上を通す)。破綻しないことを優先(利用者の指示)
水: 海岸線(natural=coastline)で切った海と、川・運河など(natural=water)。緑地: 公園・芝生(明るい緑)と林(濃い緑)。
python3 tools/wangan/make_wangan.py
"""
import sys, json, math, glob, collections, heapq
from pathlib import Path
import numpy as np
import xml.etree.ElementTree as ET
from shapely.geometry import LineString, Polygon, Point, box
from shapely.ops import unary_union, polygonize, linemerge
import scipy.sparse as sp, scipy.sparse.linalg as spl

ROOT = Path(__file__).resolve().parents[2]; OUT = ROOT / 'map/wangan-course.json'
A = '/mnt/user-data/attachments/0561a10a-9173-57c4-885b-5a9b3770069e/'
F_ROAD, F_WATER, F_GREEN = A + '374cf79e-export.osm', A + '5175668a-export__1_.osm', A + '3ef7a978-export__2_.osm'
lat0, lon0 = 35.62, 139.81
KX = math.cos(math.radians(lat0)) * 111320.0; KZ = 110574.0
toXZ = lambda lon, lat: ((lon - lon0) * KX, -(lat - lat0) * KZ)
CLEAR = 7.0        # 上下に交わる道のすき間(路面から路面)
# 利用者が線で示した「本線の上をまたいでから合流する」わき道(この線から 15m 以内で本線と交わる所は、本線の上を通す)
OVER_LINES = [
    [(3674, -3059), (3658, -3022.25), (3632, -2994), (3597.75, -2972.25), (3534.75, -2956), (3525.75, -2955.25), (3438.5, -2950.5)],
    [(888.75, -2847), (728.25, -2828.25), (632.75, -2813.75), (572.25, -2791.5), (449, -2743.75), (387.75, -2720.25), (320.25, -2713.25), (230, -2771.75), (220.75, -2844)],
    [(215, -2696), (128.75, -2614.75), (24.5, -2561.25), (-589, -2318.25)],
]
LANE = 3.5; SHOULDER = 1.0
half = lambda ln: ln * LANE / 2 + SHOULDER

def load(f):
    N, W = {}, {}
    for e in ET.parse(f).getroot():
        if e.tag == 'node': N[e.get('id')] = (float(e.get('lon')), float(e.get('lat')))
        elif e.tag == 'way': W[e.get('id')] = ([c.get('ref') for c in e if c.tag == 'nd'], {c.get('k'): c.get('v') for c in e if c.tag == 'tag'})
    return N, W

# ---- 道の網(向きつき) ----
N, W = load(F_ROAD)
xy = lambda n: toXZ(*N[n])
fw, bw, tagOf = collections.defaultdict(list), collections.defaultdict(list), {}
for wid, (nd, t) in W.items():
    if not t.get('highway', '').startswith('motorway'): continue
    nd = [q for q in nd if q in N]
    ow = t.get('oneway', 'yes')
    seq = nd[::-1] if ow == '-1' else nd
    pairs = list(zip(seq, seq[1:])) + (list(zip(nd[1:], nd)) if ow == 'no' else [])
    for a, b in pairs:
        fw[a].append(b); bw[b].append(a); tagOf[(a, b)] = t

def dijkstra(s, e, ok):
    D, P, q = {s: 0}, {}, [(0, s)]
    while q:
        d, u = heapq.heappop(q)
        if u == e: break
        if d > D[u]: continue
        for v in fw[u]:
            if not ok(tagOf[(u, v)]): continue
            nd_ = d + math.dist(xy(u), xy(v))
            if nd_ < D.get(v, 1e18): D[v] = nd_; P[v] = u; heapq.heappush(q, (nd_, v))
    path = [e]
    while path[-1] != s: path.append(P[path[-1]])
    return path[::-1]

isB = lambda t: t.get('highway') == 'motorway' and t.get('ref') == 'B'
Bn = {a for (a, b), t in tagOf.items() if isB(t)} | {b for (a, b), t in tagOf.items() if isB(t)}
srcB = [n for n in Bn if not any(isB(tagOf[(p, n)]) for p in bw[n])]
snkB = [n for n in Bn if not any(isB(tagOf[(n, q)]) for q in fw[n])]
westPath = dijkstra(max(srcB, key=lambda n: N[n][0]), min(snkB, key=lambda n: N[n][1]), isB)   # 東の端 → 南の端
eastPath = dijkstra(min(srcB, key=lambda n: N[n][1]), max(snkB, key=lambda n: N[n][0]), isB)

def smooth(a, w):
    k = np.ones(2 * w + 1) / (2 * w + 1); return np.convolve(np.concatenate([np.full(w, a[0]), a, np.full(w, a[-1])]), k, 'valid')

def layerY(t):
    if t.get('tunnel') == 'yes': return -20.0
    l = t.get('layer')
    if l in ('1',): return 8.0
    if l in ('2', '3'): return 14.0
    return 8.0 if t.get('bridge') == 'yes' else 1.0

def resample(path):
    P = np.array([xy(n) for n in path]); E = [tagOf[(a, b)] for a, b in zip(path, path[1:])]
    seg = np.hypot(*np.diff(P, axis=0).T); s0 = np.concatenate([[0], np.cumsum(seg)]); L = s0[-1]
    M = int(round(L / 3)) + 1; ss = np.linspace(0, L, M)
    x = np.interp(ss, s0, P[:, 0]); z = np.interp(ss, s0, P[:, 1])
    idx = np.clip(np.searchsorted(s0, ss, side='right') - 1, 0, len(E) - 1)
    y = np.array([layerY(E[k]) for k in idx]); ln = np.array([float(E[k].get('lanes', 3)) for k in idx])
    tun = np.array([E[k].get('tunnel') == 'yes' for k in idx], float)
    for _ in range(3): x, z = smooth(x, 2), smooth(z, 2)
    y = smooth(smooth(y, 40), 40)
    ln = np.clip(smooth(smooth(ln, 15), 15), 2, 4)
    return x, y, z, ln

mains = [list(resample(westPath)), list(resample(eastPath))]
print('本線', [round(sum(np.hypot(np.diff(m[0]), np.diff(m[2])))) for m in mains], 'm')

# 上り線と下り線の路面が重なる所は、まん中から左右へ離す(すき間 0.6m)
for it in range(4):
    moved = 0
    for a, b in ((0, 1), (1, 0)):
        xa, ya, za, la = mains[a]; xb, yb, zb, lb = mains[b]
        dx = np.zeros(len(xa)); dz = np.zeros(len(xa))
        for i in range(len(xa)):
            d2 = (xb - xa[i]) ** 2 + (zb - za[i]) ** 2; j = int(np.argmin(d2)); d = math.sqrt(d2[j])
            need = half(la[i]) + half(lb[j]) + 0.8 + 0.6
            if d < need and abs(yb[j] - ya[i]) < 4 and d > 0.01:
                f = (need - d) / 2 + 0.05; dx[i] = (xa[i] - xb[j]) / d * f; dz[i] = (za[i] - zb[j]) / d * f; moved += 1
        dx = smooth(smooth(dx, 8), 8); dz = smooth(smooth(dz, 8), 8)
        mains[a][0] = xa + dx * 1.3; mains[a][2] = za + dz * 1.3
    print('上り・下りを離した点', moved)
    if not moved: break

# ---- 分岐・降り口・登り口 ----
mainNodes = set(westPath) | set(eastPath)
mainE = set(zip(westPath, westPath[1:])) | set(zip(eastPath, eastPath[1:]))
seen = set()
LIMIT = 900
def grow(n, adj, d0, rev):
    out = []
    for b in adj.get(n, []):
        e0 = (b, n) if rev else (n, b)
        if e0 in mainE or (n, b) in seen or (b, n) in seen: continue
        seg, tags, d, cur = [n], [], d0, n
        while True:
            seen.add((cur, b)); d += math.dist(xy(cur), xy(b)); seg.append(b); tags.append(tagOf[(b, cur) if rev else (cur, b)]); cur = b
            if b in mainNodes: end = 'ring'; kids = []; break
            nx = [c for c in adj.get(b, []) if (b, c) not in seen and (c, b) not in seen and ((c, b) if rev else (b, c)) not in mainE]
            if not nx: end = 'ground' if tags[-1].get('highway') == 'motorway_link' else 'cone'; kids = []; break
            if d > LIMIT: end = 'cone'; kids = []; break
            if len(nx) > 1: end = 'fork'; kids = grow(b, adj, d, rev); break
            b = nx[0]
        out.append({'n': seg, 't': tags, 'd0': d0, 'end': end, 'kids': kids, 'rev': rev})
    return out
roots = []
for n in list(westPath) + list(eastPath): roots += grow(n, fw, 0, False) + grow(n, bw, 0, True)
def toGround(s): s['g'] = s['end'] == 'ground' or any([toGround(k) for k in s['kids']]); return s['g']
for r in roots: toGround(r)

MX = [np.array(m[0]) for m in mains]; MZ = [np.array(m[2]) for m in mains]; MY = [np.array(m[1]) for m in mains]; ML = [np.array(m[3]) for m in mains]
def nearestMain(px, pz):
    best = None
    for k in range(2):
        d2 = (MX[k] - px) ** 2 + (MZ[k] - pz) ** 2; i = int(np.argmin(d2))
        if best is None or d2[i] < best[2] ** 2: best = (k, i, math.sqrt(d2[i]))
    return best
segs = []
def flat(s, attached):
    P = [xy(q) for q in s['n']]
    if s['rev']: pass
    lanes = [float(t.get('lanes', 1 if t['highway'] == 'motorway_link' else 2)) for t in s['t']]
    cum = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(P, P[1:])])]); Ls = cum[-1]
    if Ls < 1: return
    m = max(2, int(round(Ls / 3)) + 1); ss = np.linspace(0, Ls, m)
    xs = np.interp(ss, cum, [p[0] for p in P]); zs = np.interp(ss, cum, [p[1] for p in P])
    ki = lambda v: min(len(s['t']) - 1, int(np.searchsorted(cum, v, side='right') - 1))
    li = np.array([lanes[ki(v)] for v in ss])
    lyp = np.array([layerY(s['t'][ki(v)]) for v in ss])
    dd = s['d0'] + ss
    tail = (Ls - ss) if s['end'] == 'ring' else np.full(len(ss), 1e9)
    nx_, nz_ = xs.copy(), zs.copy()
    for k in range(len(xs)):   # 本線のすぐ横を並んで走る所は、路面が重ならないよう外へずらす(分かれ始めの 70m で少しずつ)
        if min(dd[k], tail[k]) > 300: continue
        mk, i, d = nearestMain(xs[k], zs[k]); X, Z = MX[mk], MZ[mk]
        tx, tz = X[min(len(X) - 1, i + 1)] - X[max(0, i - 1)], Z[min(len(Z) - 1, i + 1)] - Z[max(0, i - 1)]; tl = math.hypot(tx, tz) or 1
        nxv, nzv = tz / tl, -tx / tl; side = np.sign((xs[k] - X[i]) * nxv + (zs[k] - Z[i]) * nzv) or 1
        clear = half(ML[mk][i]) + min(3, li[k]) * 1.75 + 1 + 0.5
        u = min(1, min(dd[k], tail[k]) / 70); target = clear * u * u * (3 - 2 * u)
        lat = (xs[k] - X[i]) * nxv + (zs[k] - Z[i]) * nzv
        if abs(lat) < target: nx_[k] += (side * target - lat) * nxv; nz_[k] += (side * target - lat) * nzv
    for _ in range(3):
        nx_[1:-1] = (nx_[:-2] + nx_[1:-1] + nx_[2:]) / 3; nz_[1:-1] = (nz_[:-2] + nz_[1:-1] + nz_[2:]) / 3
    xs, zs = nx_, nz_
    seg = {'x': xs, 'z': zs, 'ln': np.clip(li, 1, 3), 'end': s['end'], 'pin': {}, 'lay': lyp, 'g': s['g']}
    def pinFrom(order):   # 分かれ目(合流点)から、本線と路面が重なっている間は本線と同じ高さ。本線の反対側へ回った(本線をくぐる・越える)所でやめる
        first = None
        for k in order:
            mk, i, d = nearestMain(xs[k], zs[k]); X, Z = MX[mk], MZ[mk]
            tx, tz = X[min(len(X) - 1, i + 1)] - X[max(0, i - 1)], Z[min(len(Z) - 1, i + 1)] - Z[max(0, i - 1)]
            side = 1 if (xs[k] - X[i]) * tz - (zs[k] - Z[i]) * tx >= 0 else -1
            if first is None and d > 3: first = (mk, side)   # 分かれ目のすぐそばは中心線の上なので、左右は 3m 離れてから決める
            if first is not None and (mk, side) != first and d > 3: break
            if d < half(ML[mk][i]) + seg['ln'][k] * 1.75 + 1 - 0.3: seg['pin'][k] = MY[mk][i]
            else: break
    if attached: pinFrom(range(len(xs)))
    if s['end'] == 'ring': pinFrom(range(len(xs) - 1, -1, -1))
    if s['end'] == 'ground': seg['pin'][len(xs) - 1] = 0.3
    segs.append(seg)
    still = attached and (len(xs) - 1) in seg['pin']
    for k in s['kids']: flat(k, still)
for r in roots: flat(r, True)
# 向き: rev(本線へ入ってくる道)は逆順にたどったので、走る向きにそろえる必要はない(帯は向きを使わない)。

base = 0
for g in segs: g['o'] = base; base += len(g['x'])
rows = collections.defaultdict(set); nodeOf = {}
for g in segs:
    for k in (0, len(g['x']) - 1): nodeOf.setdefault((round(g['x'][k], 1), round(g['z'][k], 1)), []).append(g['o'] + k)
    for k in range(len(g['x']) - 1): rows[g['o'] + k].add(g['o'] + k + 1); rows[g['o'] + k + 1].add(g['o'] + k)
for ids in nodeOf.values():
    for a in ids:
        for b in ids:
            if a != b: rows[a].add(b)
pins = {g['o'] + k: v for g in segs for k, v in g['pin'].items()}
segOf = np.zeros(base, dtype=int)
for gi, g in enumerate(segs): segOf[g['o']:g['o'] + len(g['x'])] = gi
def solve(pins):
    Am = sp.lil_matrix((base, base)); rhs = np.zeros(base)
    for i in range(base):
        if i in pins: Am[i, i] = 1; rhs[i] = pins[i]; continue
        nb = rows[i]; g = segs[segOf[i]]; k = i - g['o']
        for j in nb: Am[i, j] = -1
        if not g['g']: Am[i, i] = len(nb) + 0.0015; rhs[i] = 0.0015 * max(1.0, g['lay'][k])
        else: Am[i, i] = len(nb) + 1e-4; rhs[i] = 1e-4 * MY[nearestMain(g['x'][k], g['z'][k])[0]][nearestMain(g['x'][k], g['z'][k])[1]]
    return spl.spsolve(Am.tocsr(), rhs)
lines = [LineString(list(zip(g['x'], g['z']))) for g in segs]
cums = [np.concatenate([[0], np.cumsum(np.hypot(np.diff(g['x']), np.diff(g['z'])))]) for g in segs]
mainLines = [LineString(list(zip(MX[k], MZ[k]))) for k in range(2)]
mcum = [np.concatenate([[0], np.cumsum(np.hypot(np.diff(MX[k]), np.diff(MZ[k])))]) for k in range(2)]
crossK = {}   # わき道が本線と交わる(くぐる・越える)所の点
for it in range(8):
    Y = solve(pins); added = 0
    for a in range(len(segs)):
        ga = segs[a]
        others = [('m', k, mainLines[k]) for k in range(2)] + [('s', b, lines[b]) for b in range(a + 1, len(segs))]
        for kind, b, lb in others:
            x_ = lines[a].intersection(lb)
            for pt in getattr(x_, 'geoms', [x_]):
                if pt.is_empty or pt.geom_type != 'Point': continue
                sa = lines[a].project(pt); ka = int(np.clip(np.searchsorted(cums[a], sa), 0, len(ga['x']) - 1))
                ya = float(np.interp(sa, cums[a], Y[ga['o']:ga['o'] + len(ga['x'])]))
                if kind == 'm': yb = float(np.interp(lb.project(pt), mcum[b], MY[b]))
                else:
                    gb = segs[b]; sb = lb.project(pt); kb = int(np.clip(np.searchsorted(cums[b], sb), 0, len(gb['x']) - 1))
                    yb = float(np.interp(sb, cums[b], Y[gb['o']:gb['o'] + len(gb['x'])]))
                gap = abs(ya - yb)
                if gap >= CLEAR - 0.05: continue   # もう十分あいている
                # 合流・分岐の所(本線と同じ高さにそろえた所、わき道の端どうし)は交わりではない。同じ高さでも、それ以外は上下に分ける
                if kind == 'm' and (ga['o'] + ka) in pins and abs(pins[ga['o'] + ka] - yb) < 0.3 and ka not in crossK.get(a, set()): continue
                if kind == 's' and (min(sa, cums[a][-1] - sa) < 6 or min(lb.project(pt), cums[b][-1] - lb.project(pt)) < 6): continue
                if kind == 'm': crossK.setdefault(a, set()).update(range(max(0, ka - 3), ka + 4))
                if kind == 'm':   # 本線は動かさない。わき道を本線の下(地面より上に通せる時)か上へ
                    over = any(LineString(l).distance(pt) < 15 for l in OVER_LINES)
                    tgt = yb - CLEAR if (not over and ya < yb and yb - CLEAR >= 0.5) else yb + CLEAR
                    for k in range(max(0, ka - 3), min(len(ga['x']), ka + 4)): pins[ga['o'] + k] = tgt
                else:   # わき道どうし: 上の道を持ち上げる
                    up, ku, yl = (ga, ka, yb) if ya > yb else (gb, kb, ya)
                    for k in range(max(0, ku - 3), min(len(up['x']), ku + 4)): pins[up['o'] + k] = yl + CLEAR
                added += 1
    if not added: break
    print('交わりで高さを直した所', added)
Y = solve(pins)
spurs = []
for g in segs:
    yy = Y[g['o']:g['o'] + len(g['x'])]
    spurs.append({'p': [[round(a, 2), round(float(b), 2), round(c, 2)] for a, b, c in zip(g['x'], yy, g['z'])], 'ln': [round(float(v), 2) for v in g['ln']], 'end': g['end'], 'g': 1 if g['g'] else 0})
for o in spurs:   # 白線は本線から 200m 以内
    o['wl'] = [1 if min(mainLines[0].distance(Point(q[0], q[2])), mainLines[1].distance(Point(q[0], q[2]))) < 200 else 0 for q in o['p']]
print('分岐・ランプ', len(spurs), collections.Counter(o['end'] for o in spurs), round(sum(LineString([(q[0], q[2]) for q in o['p']]).length for o in spurs)), 'm')

# ---- 交わりの確認(すき間が足りない所) ----
def check():
    allL = [(f'本線{k}', LineString([(MX[k][i], MZ[k][i]) for i in range(len(MX[k]))]), np.array(MY[k]), mcum[k]) for k in range(2)]
    for si, o in enumerate(spurs):
        P = o['p']; L_ = LineString([(q[0], q[2]) for q in P]); c = np.concatenate([[0], np.cumsum(np.hypot(np.diff([q[0] for q in P]), np.diff([q[2] for q in P])))])
        allL.append((f'わき道{si}', L_, np.array([q[1] for q in P]), c))
    bad = []
    for a in range(len(allL)):
        for b in range(a + 1, len(allL)):
            na, la, ya, ca = allL[a]; nb, lb, yb, cb = allL[b]
            x_ = la.intersection(lb)
            for pt in getattr(x_, 'geoms', [x_]):
                if pt.is_empty or pt.geom_type != 'Point': continue
                s1, s2 = la.project(pt), lb.project(pt)
                y1 = float(np.interp(s1, ca, ya)); y2 = float(np.interp(s2, cb, yb)); gap = abs(y1 - y2)
                if gap >= CLEAR - 0.1: continue
                if min(s1, ca[-1] - s1) < 6 or min(s2, cb[-1] - s2) < 6: continue   # 端(合流・分岐の点)
                def dirAt(L_, s_):
                    p1, p2 = L_.interpolate(max(0, s_ - 4)), L_.interpolate(min(L_.length, s_ + 4)); return math.atan2(p2.y - p1.y, p2.x - p1.x)
                ang = abs((dirAt(la, s1) - dirAt(lb, s2) + math.pi) % (2 * math.pi) - math.pi); ang = min(ang, math.pi - ang)
                if ang < math.radians(6) and gap < 0.3: continue   # ほぼ平行で同じ高さ: 合流・分岐で並んでいる所
                bad.append((na, nb, round(pt.x), round(pt.y), round(gap, 1), round(math.degrees(ang))))
    return bad
bad = check(); print('すき間が足りない交わり', len(bad), bad[:20])

# ---- 端: スタート・暗転の所 ----
def idxNear(k, lon, lat):
    px, pz = toXZ(lon, lat); return int(np.argmin((MX[k] - px) ** 2 + (MZ[k] - pz) ** 2))
def idxLat(k, lat, south):   # 緯度 lat を越えた最初の点
    zt = toXZ(lon0, lat)[1]
    for i in range(len(MZ[k])):
        if (MZ[k][i] > zt) if south else (MZ[k][i] < zt): return i
    return len(MZ[k]) - 1
west = {'start': idxNear(0, 139.8755, 35.6400), 'fade': idxLat(0, 35.5790, True)}
eastStart = idxLat(1, 35.5780, False)
# 東行きの暗転: 旧江戸川を渡りきって 300m(浦安の側)
ec = idxNear(1, 139.8755, 35.6400)
east = {'start': eastStart, 'fade': min(len(MX[1]) - 40, ec + 100)}
print('西行き スタート', west, '東行き', east, '点数', len(MX[0]), len(MX[1]))

# ---- 水(海・川・運河) ----
allX = np.concatenate(MX); allZ = np.concatenate(MZ)
MAPBOX = box(allX.min() - 1200, allZ.min() - 1200, allX.max() + 1200, allZ.max() + 1200)
WN, WW = load(F_WATER); WR = []
for e in ET.parse(F_WATER).getroot():
    if e.tag == 'relation':
        t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
        if t.get('type') == 'multipolygon' and t.get('natural') == 'water' and t.get('water') not in ('pond', 'reservoir', 'wastewater', 'basin', 'reflecting_pool', 'bay'):
            WR.append([c.get('ref') for c in e if c.tag == 'member' and c.get('type') == 'way' and c.get('role') == 'outer'])
wxy = lambda q: toXZ(*WN[q])
polys = []
for nd, t in WW.values():
    if t.get('natural') != 'water' or t.get('water') in ('pond', 'reservoir', 'wastewater', 'basin', 'reflecting_pool', 'bay'): continue
    if len(nd) > 3 and nd[0] == nd[-1] and all(q in WN for q in nd): polys.append(Polygon([wxy(q) for q in nd]).buffer(0))
for mem in WR:
    ls = [LineString([wxy(q) for q in WW[w][0] if q in WN]) for w in mem if w in WW]
    polys += [g.buffer(0) for g in polygonize(unary_union([l for l in ls if l.length > 0]))]
# 海: 海岸線(陸が左、海が右)で地図の四角を切り、海の側の面
coast = [LineString([wxy(q) for q in nd if q in WN]) for nd, t in WW.values() if t.get('natural') == 'coastline' and len([q for q in nd if q in WN]) >= 2]
cm = linemerge(unary_union(coast))
cl = [g for g in getattr(cm, 'geoms', [cm])]
# 海: 海岸線(陸が左)と水面のふちを 4m の升目に描いて区切り、海岸線の海の側にある区切りを海にする
# (海岸線は河口や埋立地のふちで切れている所があるので、線をつながず升目で見る)
import cv2
RES = 4.0; X0, Z0, X1, Z1 = MAPBOX.buffer(100).bounds; GW_, GH_ = int((X1 - X0) / RES) + 1, int((Z1 - Z0) / RES) + 1
pix = lambda c: np.array([[(x - X0) / RES, (z - Z0) / RES] for x, z in c], np.int32)
bar = np.zeros((GH_, GW_), np.uint8)
for g in cl: cv2.polylines(bar, [pix(g.coords)], False, 1, 2)
for g in polys:
    for r in [g.exterior] if g.geom_type == 'Polygon' else [q.exterior for q in g.geoms]: cv2.polylines(bar, [pix(r.coords)], True, 1, 2)
bar = cv2.dilate(bar, np.ones((3, 3), np.uint8), iterations=5)   # 線を太く(±20m)して、線の端どうしの小さなすき間をふさぐ
nlab, lab = cv2.connectedComponents((bar == 0).astype(np.uint8), connectivity=4)
votes = np.zeros(nlab)
for g in cl:
    c = list(g.coords)
    for p_, q_ in zip(c, c[1:]):
        L_ = math.dist(p_, q_)
        if L_ < 6: continue
        mx, mz = (p_[0] + q_[0]) / 2, (p_[1] + q_[1]) / 2; nxv, nzv = -(q_[1] - p_[1]) / L_, (q_[0] - p_[0]) / L_
        for sg in (1, -1):
            px_, pz_ = int((mx + nxv * 32 * sg - X0) / RES), int((mz + nzv * 32 * sg - Z0) / RES)
            if 0 <= px_ < GW_ and 0 <= pz_ < GH_ and lab[pz_, px_] > 0: votes[lab[pz_, px_]] += sg   # (x, z) で (-dz, dx) の側が海
isSea = votes > 0; isSea[0] = False
# 太くした線の所は、いちばん近い区切りの側にする
_, near_ = cv2.distanceTransformWithLabels(bar, cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
zz, xx = np.nonzero(bar == 0); idxL = np.zeros(int(near_.max()) + 1, np.int32); idxL[near_[zz, xx]] = lab[zz, xx]
full = np.where(bar == 0, lab, idxL[near_])
seaM = isSea[full].astype(np.uint8)
cs, hier = cv2.findContours(seaM, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_SIMPLE)
sea = []
for k, c in enumerate(cs):
    if hier[0][k][3] != -1 or len(c) < 4: continue
    w2 = lambda cc: [(X0 + (q[0][0] + 0.5) * RES, Z0 + (q[0][1] + 0.5) * RES) for q in cc]
    holes_ = [w2(cs[h]) for h in range(len(cs)) if hier[0][h][3] == k and len(cs[h]) >= 4]
    sea.append(Polygon(w2(c), holes_).buffer(0))
print('海岸線の区切り', nlab, '海と決めた区切り', int((votes > 0).sum()))
print('海の面', len(sea), round(sum(f.area for f in sea)), 'm²')
water = unary_union([g for g in polys + sea if g.area > 50]).buffer(0.5).buffer(-0.5).simplify(0.6).intersection(MAPBOX.buffer(-2))
# 本線・わき道の下の水は、そのまま(高架の下の海・川)。トンネルの切り通し(下の cuts)とは重ねない
waterOut = []
for g in getattr(water, 'geoms', [water]):
    if g.area < 300: continue
    waterOut.append({'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors if Polygon(r).area > 50]})
print('水', len(waterOut), '面', round(water.area), 'm²')

# ---- トンネルの切り通し(地面に穴をあける所): 路面が地面より下で、ふたのない所 ----
cutParts = []
for k in range(2):
    X, Yv, Z, Ln = MX[k], MY[k], MZ[k], ML[k]
    i = 0
    while i < len(X):
        if -7.3 <= Yv[i] < 0.7:
            j = i
            while j + 1 < len(X) and -7.3 <= Yv[j + 1] < 0.7: j += 1
            a, b = max(0, i - 1), min(len(X) - 1, j + 1)
            if b > a: cutParts.append(LineString(list(zip(X[a:b + 1], Z[a:b + 1]))).buffer(half(Ln[i]) + 0.6, cap_style=2))
            i = j + 1
        else: i += 1
cuts = unary_union(cutParts).difference(water.buffer(1)) if cutParts else None
cutOut = [{'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]]} for g in (getattr(cuts, 'geoms', [cuts]) if cuts else []) if g.geom_type == 'Polygon' and g.area > 20]
print('切り通し', len(cutOut), round(cuts.area) if cuts else 0, 'm²')

# ---- 緑地 ----
GN, GW = load(F_GREEN); GR = []
def greenKind(t):
    if t.get('natural') in ('wood', 'scrub') or t.get('landuse') == 'forest': return 'wood'
    if t.get('leisure') in ('park', 'garden', 'pitch') or t.get('landuse') in ('grass', 'recreation_ground', 'cemetery') or t.get('natural') == 'grassland': return 'grass'
    return None
for e in ET.parse(F_GREEN).getroot():
    if e.tag == 'relation':
        t = {c.get('k'): c.get('v') for c in e if c.tag == 'tag'}
        if t.get('type') == 'multipolygon' and greenKind(t): GR.append((greenKind(t), [c.get('ref') for c in e if c.tag == 'member' and c.get('type') == 'way' and c.get('role') == 'outer']))
gxy = lambda q: toXZ(*GN[q])
gp = {'wood': [], 'grass': []}
for nd, t in GW.values():
    k = greenKind(t)
    if k and len(nd) > 3 and nd[0] == nd[-1] and all(q in GN for q in nd): gp[k].append(Polygon([gxy(q) for q in nd]).buffer(0))
for k, mem in GR:
    ls = [LineString([gxy(q) for q in GW[w][0] if q in GN]) for w in mem if w in GW]
    gp[k] += [g.buffer(0) for g in polygonize(unary_union([l for l in ls if l.length > 0]))]
near500 = unary_union([LineString(list(zip(MX[k], MZ[k]))).buffer(500) for k in range(2)])
holes = water if cuts is None else unary_union([water, cuts.buffer(0.5)])
gw = unary_union(gp['wood']).intersection(MAPBOX).intersection(near500).difference(holes)
gg = unary_union(gp['grass']).intersection(MAPBOX).intersection(near500).difference(holes).difference(gw)
greenOut = []
for kind, G in (('wood', gw), ('grass', gg)):
    G = G.buffer(0.2).buffer(-0.2).simplify(0.8)
    X0, Z0, X1, Z1 = MAPBOX.bounds
    for gx in np.arange(X0, X1, 250):
        for gz in np.arange(Z0, Z1, 250):
            piece = G.intersection(box(gx, gz, gx + 250, gz + 250))
            for g in getattr(piece, 'geoms', [piece]):
                if g.geom_type != 'Polygon' or g.area < 30: continue
                greenOut.append({'k': kind, 'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors if Polygon(r).area > 4]})
print('緑地', len(greenOut), '面', round(gw.area + gg.area), 'm²')

r3 = lambda v: round(float(v), 2)
def mainOut(k, ends):
    return {'p': [[r3(MX[k][i]), r3(MY[k][i]), r3(MZ[k][i])] for i in range(len(MX[k]))], 'ln': [r3(v) for v in ML[k]], **ends}
# 地面と水面は 300m 四方に切って渡す(大きな形のまま三角に分けると、ところどころ三角がはみ出して縞(シャギー)や穴ふさぎが出るため)
GB = box(allX.min() - 1500, allZ.min() - 1500, allX.max() + 1500, allZ.max() + 1500)
land = GB.difference(water)
if cuts is not None: land = land.difference(cuts)
def tiles(G, size=300):
    out = []; X0_, Z0_, X1_, Z1_ = GB.bounds
    for gx in np.arange(X0_, X1_, size):
        for gz in np.arange(Z0_, Z1_, size):
            piece = G.intersection(box(gx, gz, gx + size, gz + size))
            for g in getattr(piece, 'geoms', [piece]):
                if g.geom_type != 'Polygon' or g.area < 1: continue
                g = g.simplify(0.05)
                out.append({'o': [[round(a, 1), round(c, 1)] for a, c in list(g.exterior.coords)[:-1]], 'h': [[[round(a, 1), round(c, 1)] for a, c in list(r.coords)[:-1]] for r in g.interiors]})
    return out
landOut, waterTiles = tiles(land), tiles(water)
print('地面の切れ', len(landOut), '水面の切れ', len(waterTiles))
d = {'origin': [lat0, lon0], 'land': landOut, 'waterTiles': waterTiles, 'mains': [mainOut(0, west), mainOut(1, east)], 'water': waterOut, 'cuts': cutOut, 'spurs': spurs, 'green': greenOut,
     'bridges': [], 'rails': [], 'tolls': [], 'streets': [], 'buildings': [], 'landmarks': [], 'gantries': []}
OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print('書き出し', OUT, OUT.stat().st_size // 1024, 'KB')
