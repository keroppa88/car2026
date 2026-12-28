# 新場橋(道が上・首都高が下・両わきは植え込み)と、宝町の出口の坂(水色の線 → ピンクで一般道の高さ)。線でもらった形のまま
# 順番: edits.py のあと、waterlook → bake の前。何度実行しても同じ(もう入っていれば何もしない)
import json, math
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.prepared import prep
ROOT = Path(__file__).resolve().parents[2]; F = lambda n: ROOT / f'map/nihonbashi-{n}.json'
load = lambda n: json.loads(F(n).read_text()); save = lambda n, d: F(n).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
RED = [(498.5, -376), (530.25, -361), (539, -379.25), (507.5, -395.25)]
GREEN = [[(529.75, -359.25), (497, -374.75), (498.25, -377.5), (531.25, -362)], [(505.75, -394), (538.5, -377.25), (539.5, -379.25), (506.75, -395.5)]]
RAMP = [(479.25, -325.75), (440.25, -250.75), (430.75, -246), (413.75, -252)]; PINK = [(411.75, -250), (415.25, -256)]
DEEP, SLAB = -5.2, .6
C, T = load('city'), load('tidy'); H = C['highways']; r2 = lambda v: round(v, 2)
deck = unary_union([Polygon(RED)] + [Polygon(g) for g in GREEN]).buffer(.02); hull = deck.convex_hull
if not C.get('shinba'):
    # ---- 高速の深さ ----
    ux, uz = -.4386, .8987; cx, cz = 518.8, -378
    def deeper(x, z, y):
        s = (x - cx) * ux + (z - cz) * uz; side = abs((x - cx) * uz - (z - cz) * ux)
        if side > 45 or y > .02 or s < -86 or s > 110: return y
        u = (s + 86) / 72 if s < -14 else (110 - s) / 96 if s > 14 else 1; u = max(0, min(1, u)); w = .5 * u + .5 * u * u * (3 - 2 * u)
        return min(y, DEEP * w) if s < 0 else min(y, y + (DEEP - y) * w)
    for h in H:
        for q in h['p']: q[1] = r2(deeper(q[0], q[2], q[1]))
    # ---- 出口の坂 ---- 前の線 2 本を、水色の線 1 本に
    at = lambda h, e, x, z: math.hypot(h['p'][e][0] - x, h['p'][e][2] - z) < 1
    main = next(h for h in H if at(h, 0, 495.41, -356.39) and h['link']); y0 = main['p'][0][1]
    H[:] = [h for h in H if not (at(h, -1, 495.41, -356.39) and at(h, 0, 456, -276.3)) and not (at(h, 0, 405.4, -241.9) and at(h, -1, 447.6, -259.6))]
    mx, mz = (PINK[0][0] + PINK[1][0]) / 2, (PINK[0][1] + PINK[1][1]) / 2; pw = math.dist(*PINK); nx, nz = (PINK[1][1] - PINK[0][1]) / pw, -(PINK[1][0] - PINK[0][0]) / pw   # ピンクと直角の向き
    if nx < 0: nx, nz = -nx, -nz
    P = [(495.41, -356.39), *RAMP[:3], (mx + nx * 5, mz + nz * 5), (mx, mz)]
    def round_(P, R):   # 角を丸める
        o = [P[0]]
        for a, b, c in zip(P, P[1:], P[2:]):
            la, lc = math.dist(a, b), math.dist(b, c); r = min(R, la * .45, lc * .45); p = [b[i] + (a[i] - b[i]) * r / la for i in (0, 1)]; q = [b[i] + (c[i] - b[i]) * r / lc for i in (0, 1)]
            for k in range(6): t = k / 5; o.append(tuple((1 - t) ** 2 * p[i] + 2 * t * (1 - t) * b[i] + t * t * q[i] for i in (0, 1)))
        return o + [P[-1]]
    L = LineString(round_(P, 7)); n = round(L.length / 3); bl = [Polygon(b['p']).buffer(0) for b in C['buildings'] if len(b['p']) > 2]; bl = [b for b in bl if b.distance(L) < 5]
    p, wl, wr, wm = [], [], [], []
    for i in range(n + 1):
        q = L.interpolate(L.length * i / n); a, b = L.interpolate(max(0, L.length * i / n - .5)), L.interpolate(min(L.length, L.length * i / n + .5)); d = math.dist((a.x, a.y), (b.x, b.y)); N = (-(b.y - a.y) / d, (b.x - a.x) / d)
        u = i / n; e = u + .06 * math.sin(2 * math.pi * u) * -1; p.append([r2(q.x), r2(y0 + (-.21 - y0) * e), r2(q.y)])
        w = 3.1 + (pw / 2 - 3.1) * max(0, (u - .9) / .1); W = []
        for sd in (-1, 1):
            ray = LineString([(q.x, q.y), (q.x + N[0] * sd * (w + .15), q.y + N[1] * sd * (w + .15))]); hit = min([Point(q.x, q.y).distance(b.intersection(ray)) for b in bl if b.intersects(ray)] or [9]); W.append(r2(max(1.8, min(w, hit - .15))))
        wl.append(W[0]); wr.append(W[1])
        # 本線とくっついている側は壁なし
        wm.append(0)
    side = [h for h in H if at(h, 0, 473.89, -297.86)][0]; ml = LineString([(q[0], q[2]) for q in side['p']])
    for i, q in enumerate(p):
        if ml.distance(Point(q[0], q[2])) - 6.5 < 3.1 + .4 and q[2] < -322: wm[i] = 1 if (ml.interpolate(ml.project(Point(q[0], q[2]))).x - q[0]) * -(p[min(i + 1, n)][2] - p[max(i - 1, 0)][2]) + (ml.interpolate(ml.project(Point(q[0], q[2]))).y - q[2]) * (p[min(i + 1, n)][0] - p[max(i - 1, 0)][0]) < 0 else 2
    H.append({'p': p, 'wl': wl, 'wr': wr, 'wm': wm, 'ln': 1, 'link': True, 'pt': [0, 0]}); print('出口の坂', r2(L.length), 'm 高さ', p[0][1], '→', p[-1][1], '幅', min(a + b for a, b in zip(wl, wr)), '〜', max(a + b for a, b in zip(wl, wr)), '壁なし', wm)
    # ---- 橋の下 ---- 床のふちで線を切り、下の区間に印(u)
    for h in H:
        q = h['p']; l = LineString([(a[0], a[2]) for a in q])
        if not l.intersects(hull): continue
        out = {k: [] for k in ('p', 'wl', 'wr', 'wm')}; u = []
        for i in range(len(q)):
            for k in out: out[k].append(h[k][i])
            if i + 1 == len(q): break
            a, b = q[i], q[i + 1]; s = LineString([(a[0], a[2]), (b[0], b[2])]); X = s.intersection(hull.exterior); ts = sorted(s.project(g) / s.length for g in ([X] if X.geom_type == 'Point' else getattr(X, 'geoms', []))) if not X.is_empty else []
            cuts = [0] + [t for t in ts if .001 < t < .999] + [1]
            for t0, t1 in zip(cuts, cuts[1:]):
                m = (t0 + t1) / 2; u.append(1 if hull.contains(Point(a[0] + (b[0] - a[0]) * m, a[2] + (b[2] - a[2]) * m)) else 0)
                if t1 < 1: out['p'].append([round(a[k] + (b[k] - a[k]) * t1, 3) for k in range(3)]); out['wl'].append(r2(h['wl'][i] * (1 - t1) + h['wl'][i + 1] * t1)); out['wr'].append(r2(h['wr'][i] * (1 - t1) + h['wr'][i + 1] * t1)); out['wm'].append(h['wm'][i] & h['wm'][i + 1])
        h.update(out); h['u'] = u; print('下を通る線', sum(u), '区間 深さ', max(a[1] for a, k in zip(h['p'], u) if k))
    C['decks'] = [{'o': [list(map(r2, a)) for a in hull.exterior.coords[:-1]], 'y': -SLAB}]
    b = next(r for r in C['roads'] if r.get('name') == '新場橋'); b['w'] = 8.9; b['bridge'] = False; C['shinba'] = 1; save('city', C)
if not T.get('shinba'):
    b = next(r for r in C['roads'] if r.get('name') == '新場橋')['pts']; dx, dz = b[-1][0] - b[0][0], b[-1][1] - b[0][1]; l = math.hypot(dx, dz); dx /= l; dz /= l
    road = LineString([(b[0][0] - dx * 9, b[0][1] - dz * 9), (b[-1][0] + dx * 9, b[-1][1] + dz * 9)]).buffer(4.45, cap_style='flat')
    ramp = next(h for h in H if math.dist((h['p'][-1][0], h['p'][-1][2]), (413.5, -253)) < .1); q = ramp['p']; el = []; er = []
    for i in range(len(q)):
        a, c = q[max(i - 1, 0)], q[min(i + 1, len(q) - 1)]; ex, ez = c[0] - a[0], c[2] - a[2]; e = math.hypot(ex, ez); el.append((q[i][0] + ez / e * ramp['wl'][i], q[i][2] - ex / e * ramp['wl'][i])); er.append((q[i][0] - ez / e * ramp['wr'][i], q[i][2] + ex / e * ramp['wr'][i]))
    slope = Polygon(el + er[::-1]).buffer(0)
    poly = lambda w: Polygon(w['o'], [h for h in w.get('h') or [] if len(h) > 2]).buffer(0)
    def put(g, small=.4): return [{'o': [[r2(v) for v in a] for a in k.simplify(.02).exterior.coords[:-1]], 'h': [[[r2(v) for v in a] for a in r.coords[:-1]] for r in k.interiors]} for k in getattr(g, 'geoms', [g]) if k.geom_type == 'Polygon' and k.area > small]
    def cut(L, g):   # 坂の穴の所は、車道・歩道をなくす
        o = []
        for w in L: p = poly(w); o += put(p.difference(g)) if p.intersects(g) else [w]
        return o
    T['carriage'] = cut(T['carriage'], slope); T['pwalk'] = cut(T['pwalk'], slope.buffer(.1)); T['walkTop'] = cut(T['walkTop'], slope.buffer(.1))
    near = hull.buffer(30); have = unary_union([poly(w) for w in T['carriage'] if poly(w).intersects(near)]); walk = unary_union([poly(w) for w in T['pwalk'] if poly(w).intersects(near)])
    lane = road.intersection(hull.buffer(9)).difference(have.buffer(-.05)).difference(walk); lane = max(getattr(lane, 'geoms', [lane]), key=lambda g: g.area); T['carriage'] += put(lane)
    side = hull.difference(road).difference(have).difference(walk.buffer(-.01)); T['pwalk'] += put(side, 1)
    T['beds'] += [{'o': [list(a) for a in Polygon(g).buffer(-.12, join_style='mitre').exterior.coords[:-1]], 'h': []} for g in GREEN]
    # 植え込み: 低木を 2 列。外側のふちに低い柵
    n = 0
    for g in GREEN:
        a, b_, c_, d_ = g; long_ = lambda t, s: [(a[i] * (1 - t) + b_[i] * t) * (1 - s) + (d_[i] * (1 - t) + c_[i] * t) * s for i in (0, 1)]; m = int(math.dist(a, b_) / 1.15)
        for k in range(m):
            for s in (.3, .72): x, z = long_((k + .5 + (.25 if s > .5 else -.2)) / m, s); T['trees'] += [r2(x), r2(z), 8, round(1.05 + .35 * ((k * 37 + int(s * 100)) % 10) / 10, 1)]; n += 1
    T['rails'] += [[1, [list(GREEN[0][0]), list(GREEN[0][1])]], [1, [list(GREEN[1][3]), list(GREEN[1][2])]]]
    zone = prep(unary_union([slope.buffer(.4), road.intersection(hull)])); q0 = len(T['lamps']); T['lamps'] = [q for q in T['lamps'] if not zone.contains(Point(q[:2]))]; T['fences'] = [f for f in T['fences'] if not LineString(f).intersects(slope)]
    p = load('people'); m0 = len(p); p = [q for q in p if not zone.contains(Point(q[:2]))]; save('people', p); t = load('traffic'); k0 = len(t['park']); t['park'] = [q for q in t['park'] if not zone.contains(Point(q[:2]))]; save('traffic', t)
    T['shinba'] = 1; save('tidy', T); print('車道', r2(lane.area), '歩道+植え込み', r2(side.area), '低木', n, '灯', q0 - len(T['lamps']), '人', m0 - len(p), '駐車', k0 - len(t['park']))
