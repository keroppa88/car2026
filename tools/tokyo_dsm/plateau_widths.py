# TOKYO(nihonbashi): 道路の幅と位置を、東京都の 3D 都市モデル(2025年版)の道路の面に合わせる
# 使い方: python3 -I plateau_widths.py roads_game.json   (roads_game.json は plateau_roads.py の出力)
#  - 道ごとに 5m おきに横断の線を引き、車道部・交差部の面にかかる長さから、左右の幅を測る(交差点のまわりは測らない)
#    上下線が分かれた道は、となりの道の線までの半分で切る。首都高(高架)の面は除く(まわりの歩道より 3m 以上高い面)
#  - roads[].w = 車道の幅(左右の中央値の和)。道の線は車道のまん中へ寄せる(交差点・端の点は動かさず、10m かけて寄せる)。元の線は pts0 に残す
#  - roads[].sw = [左, 右] の歩道の幅: 車道のふちから続く歩道部の面の長さ(osm-city.js の offset の + 側 = 左)。1m 未満は歩道なし
# 出典: 国土交通省 PLATEAU / 東京都(CC BY 4.0)
import json, math, os, sys
import numpy as np
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.strtree import STRtree
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json')
D = json.load(open(CITY)); R = json.load(open(sys.argv[1]))
LANE = 3.25
rw0 = lambda r: 4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE
zs = np.array([np.mean([q[1] for q in o['p']]) for o in R])
poly = [Polygon([(q[0], q[2]) for q in o['p']]).buffer(0) for o in R]
walk = [i for i, o in enumerate(R) if o['k'] == 'T2000']; wt = STRtree([poly[i] for i in walk])
def ground_ok(i):
    near = [walk[j] for j in wt.query(poly[i].buffer(15))]
    return not near or zs[i] - np.median(zs[near]) <= 3
C = unary_union([poly[i] for i, o in enumerate(R) if o['k'] in ('T1000', 'T1020') and ground_ok(i)]).buffer(0.05).buffer(-0.05)
Wk = unary_union([poly[i] for i in walk if ground_ok(i)]).buffer(0.05).buffer(-0.05)
print('面をまとめた')
roads = D['roads']
for r in roads:
    if 'pts0' in r: r['pts'] = r['pts0']   # 何度走らせても同じになるように、元の線から
lines = [LineString(r['pts']) if len(r['pts']) > 1 else None for r in roads]
jt = STRtree([Point(r['pts'][j]) for r in roads for j in r['junctions']])
lidx = [i for i, l in enumerate(lines) if l is not None]; lt = STRtree([lines[i] for i in lidx])
def seglen_from(g, p, nx, nz, t0, sgn):
    # 横断の線と面の交わりのうち、t0(車道のふち)から 1m 以内に始まり外へ続く部分の長さ
    best = 0.0
    for q in getattr(g, 'geoms', [g]):
        if q.is_empty or q.geom_type != 'LineString': continue
        ts = sorted(((c[0] - p.x) * nx + (c[1] - p.y) * nz) * sgn for c in q.coords)
        if abs(ts[0] - t0 * sgn) < 1.0 and ts[-1] > t0 * sgn: best = max(best, ts[-1] - t0 * sgn)
    return best
n_w = n_s = 0
for i, r in enumerate(roads):
    r.pop('w', None)
    L = lines[i]
    if L is None or r.get('bridge') or L.length < 12: continue
    wl, wr, sl, sr = [], [], [], []
    for s in np.arange(3, L.length - 3, 5):
        p = L.interpolate(s); a = L.interpolate(max(0, s - 1)); b = L.interpolate(min(L.length, s + 1))
        dx, dz = b.x - a.x, b.y - a.y; l = math.hypot(dx, dz) or 1
        nx, nz = dz / l, -dx / l                       # osm-city.js の offset の + 側(左)
        if len(jt.query(p.buffer(rw0(r) / 2 + 8))): continue
        seg = LineString([(p.x - nx * 30, p.y - nz * 30), (p.x + nx * 30, p.y + nz * 30)])
        best = None
        for q in getattr(seg.intersection(C), 'geoms', [seg.intersection(C)]):
            if not q.is_empty and q.length >= 1 and q.distance(p) < 1.5: best = q; break
        if best is None: continue
        ts = [((c[0] - p.x) * nx + (c[1] - p.y) * nz) for c in best.coords]; lo, hi = min(ts), max(ts)
        for k in lt.query(best.buffer(0.5)):
            j = lidx[k]
            if j == i: continue
            x = lines[j].intersection(seg)
            if x.is_empty or x.geom_type != 'Point': continue
            t = (x.x - p.x) * nx + (x.y - p.y) * nz
            if t > 0.5: hi = min(hi, t / 2)
            elif t < -0.5: lo = max(lo, t / 2)
        if hi - lo < 2: continue
        wl.append(hi); wr.append(-lo)
        gw = seg.intersection(Wk)
        sl.append(seglen_from(gw, p, nx, nz, hi, 1)); sr.append(seglen_from(gw, p, nx, nz, lo, -1))
    if len(wl) < 2: continue
    hl, hr = float(np.median(wl)), float(np.median(wr)); w = min(30.0, hl + hr)
    r['w'] = round(w, 2); n_w += 1
    oc = max(-3.0, min(3.0, (hl - hr) / 2))   # 車道のまん中は線から + 側へ oc
    swl, swr = float(np.median(sl)), float(np.median(sr))
    r['sw'] = [round(swl, 1) if swl >= 1 else 0, round(swr, 1) if swr >= 1 else 0]; n_s += 1
    if abs(oc) > 0.3:
        p0 = np.array(r['pts'], float); r['pts0'] = r['pts']
        fixed = set(r['junctions']) | {0, len(p0) - 1}
        # 動かさない点のまわりに 10m の寄せ区間の点を足してから、点ごとに寄せる
        P = []
        for k in range(len(p0)):
            P.append((p0[k], k in fixed))
            if k + 1 < len(p0):
                d = np.linalg.norm(p0[k + 1] - p0[k])
                for t in ([10 / d] if k in fixed and d > 20 else []) + ([1 - 10 / d] if (k + 1) in fixed and d > 20 else []):
                    P.append((p0[k] + (p0[k + 1] - p0[k]) * t, None))
        pts = np.array([q for q, _ in P]); cum = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
        fx = [cum[k] for k, (_, f) in enumerate(P) if f]
        out, newj = [], []
        jset = set(r['junctions']); oldk = -1
        for k, (q, f) in enumerate(P):
            if f is not None: oldk += 1
            a = pts[max(0, k - 1)]; b = pts[min(len(pts) - 1, k + 1)]; l = np.linalg.norm(b - a) or 1
            n = np.array([(b[1] - a[1]) / l, -(b[0] - a[0]) / l])
            dmin = min(abs(cum[k] - c) for c in fx) if fx else 99
            sh = 0 if f else oc * min(1, dmin / 10)
            out.append([round(float(q[0] + n[0] * sh), 2), round(float(q[1] + n[1] * sh), 2)])
            if f is not None and oldk in jset: newj.append(len(out) - 1)
        r['pts'] = out; r['junctions'] = newj
print('幅を合わせた道', n_w, '/', len(roads), ' 歩道を測った道', n_s)
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
