"""TOKYO: 走る車の車線と、駐車の車の位置を作る → map/nihonbashi-traffic.json
build.py(nihonbashi-tidy.json)のあとに動かす。車線は、画面に引いてある白線(js/tokyo-markings.js)と同じ割り方。左側通行。"""
import json, random, collections
from common import *

MAIN = {'trunk': 13.5, 'primary': 13.5, 'secondary': 12.5, 'tertiary': 10.5, 'unclassified': 8.5}   # 走る道と、流れる速さ(m/s)
rnd = random.Random(20261228)
d, t = load('nihonbashi-city.json'), load('nihonbashi-tidy.json')
drop = set(t['drop'])
for i, v in t['roadPts'].items(): d['roads'][int(i)]['pts'] = v[0]
C = unary_union([shape(w['o'], w['h']) for w in t['carriage']]); shapely.prepare(C)
span = unary_union([q for i, r in enumerate(d['roads']) if i not in drop and r['bridge'] for p in [resample(r['pts'], 3)[0]] if len(p) > 1 for q in strip(p, np.full(len(p), -width(r) / 2), np.full(len(p), width(r) / 2))])   # 橋(車道の面とは別に描いている)
inner = C.union(span).buffer(.05).buffer(-.8); shapely.prepare(inner)

def kindof(r): return r['kind'].replace('_link', '')
def runs(r):   # 走る車の道かどうか
    k = kindof(r)
    if k not in MAIN: return False
    w = width(r); return w >= (3 if r['oneway'] else 5.6) and not (k == 'unclassified' and w < 6.5)

deg = collections.Counter(tuple(q) for i, r in enumerate(d['roads']) if i not in drop for q in {tuple(p) for p in r['pts']})

FULL = C.union(span).buffer(.05).buffer(-.05); shapely.prepare(FULL)
_e = shapely.segmentize(FULL.boundary, 40); EDGE = STRtree([LineString(np.array(l.coords)[k:k + 2]) for l in getattr(_e, 'geoms', [_e]) for k in range(len(l.coords) - 1)])
def room_at(q):   # 車道のふちまでの距離(外なら負)
    p = shapely.points(q); ix, dd = EDGE.query_nearest(p, return_distance=True, all_matches=False); return dd * np.where(shapely.contains(FULL, p), 1, -1)

def edges_at(i, r, s):   # 道のり s での右・左のふち
    e = t['edges'].get(str(i)) if isinstance(t['edges'], dict) else t['edges'][i]
    h = width(r) / 2
    if not e: return np.full(len(s), h - .3), np.full(len(s), h - .3)
    return np.interp(s, e[0], e[1]) - .3, np.interp(s, e[0], e[2]) - .3

lanes, segs = [], []   # lanes: 点の列, 速さ, 組, 左から何番目
for i, r in enumerate(d['roads']):
    if i in drop or not runs(r): continue
    P = [tuple(p) for p in r['pts']]; cum = np.concatenate([[0], np.cumsum([math.dist(a, b) for a, b in zip(P, P[1:])])])
    cut = [0] + [k for k in range(1, len(P) - 1) if deg[P[k]] > 1] + [len(P) - 1]
    for a, b in zip(cut, cut[1:]):
        L = cum[b] - cum[a]
        if L < .5: continue
        n = max(2, int(L / 3) + 1); s = np.linspace(cum[a], cum[b], n)
        p = np.stack([np.interp(s, cum, [q[0] for q in P]), np.interp(s, cum, [q[1] for q in P])], 1); nn = normals(p)
        # 左(+)の向きを確かめる: 進む向き (dx,dz) の左は (dz,-dx)
        T = np.gradient(p, axis=0); left = np.stack([T[:, 1], -T[:, 0]], 1); left /= np.linalg.norm(left, axis=1)[:, None] + 1e-9
        R, Lf = edges_at(i, r, s); W = R + Lf; w = float(np.median(W))
        N = max(1, min(int(r['lanes']), int(w / 2.35)))
        def lane(u, back):
            q = p + left * u[:, None]; g = room_at(q); low = (g < 1.25) & (g > -1.5)   # 縁石に近すぎる所は、広い方へ少し寄せる
            if low.any():
                mv = np.zeros(len(q)); best = g.copy()
                for o in (.3, -.3, .6, -.6, .9, -.9, 1.2, -1.2):
                    h = room_at(q + left * o); better = low & (best < 1.25) & (h > best + .1); mv[better] = o; best[better] = h[better]
                mv = np.convolve(np.pad(mv, 2, mode='edge'), np.ones(5) / 5, 'valid'); q = q + left * mv[:, None]
            return q[::-1] if back else q
        for back in ([False] if r['oneway'] else [False, True]):
            if r['oneway']: us = [(-R + W * (j + .5) / N) for j in range(N)][::-1]   # 左から
            else:
                M = max(2, N); half = M // 2
                us = [(-R + W * (j + .5) / M) for j in range(half, M)][::-1] if not back else [(-R + W * (j + .5) / M) for j in range(half)]
            segs.append(dict(a=P[a] if not back else P[b], b=P[b] if not back else P[a], v=MAIN[kindof(r)], road=i, lanes=[lane(u, back) for u in us], len=L))

# つながり: 行き止まりに入らないよう、ぐるぐる回れる一番大きなまとまりだけ使う
out_at = collections.defaultdict(list)
for k, g in enumerate(segs): out_at[g['a']].append(k)
def head(q, end): v = q[-1] - q[max(0, len(q) - 3)] if end else q[min(2, len(q) - 1)] - q[0]; return math.atan2(v[0], v[1])
def turn(g, h):
    a = head(h['lanes'][0], 0) - head(g['lanes'][0], 1); return (a + math.pi) % (2 * math.pi) - math.pi   # +: 左へ
nxt = []
for g in segs: nxt.append([k for k in out_at[g['b']] if abs(turn(g, segs[k])) < math.radians(112) and not (segs[k]['road'] == g['road'] and segs[k]['b'] == g['a'])])
import networkx as nx
G = nx.DiGraph(); G.add_nodes_from(range(len(segs))); G.add_edges_from((a, b) for a, v in enumerate(nxt) for b in v)
bad = {k for k, g in enumerate(segs) if np.mean(shapely.contains_xy(inner, np.concatenate(g['lanes']))) < .8}   # 車道からはみ出す所(高架など)
G.remove_nodes_from(bad); keep = sorted(k for c in nx.strongly_connected_components(G) if len(c) >= 50 for k in c); idx = {k: j for j, k in enumerate(keep)}
print('区間', len(segs), '車道外', len(bad), '使う', len(keep), '延長km', round(sum(segs[k]['len'] for k in keep) / 1000, 1))

# 停止線と信号: 車線が停止線を横切る所。信号は、その先で自分の方を向いている一番近い物
# もとの停止線が横断歩道に触れていたら手前へずらし、ほかの停止線に重なっていたらやめる
def _bar(x, z, a, w, d): return LineString([(x - math.cos(a) * w / 2, z + math.sin(a) * w / 2), (x + math.cos(a) * w / 2, z - math.sin(a) * w / 2)]).buffer(d / 2, cap_style='flat')
_C = [_bar(*q) for q in t['crosswalks']]; _CT = STRtree(_C); _ok, _S = [], []; _n = 0
for x, z, a, w in t['stoplines']:
    for back in range(0, 9):
        q = [round(x - math.sin(a) * back * .5, 2), round(z - math.cos(a) * back * .5, 2), a, w]
        if not len(_CT.query(_bar(*q, .7), predicate='intersects')): break
    if any(math.hypot(q[0] - o[0], q[1] - o[1]) < 14 and _bar(*q, .7).intersects(b) for o, b in zip(_ok, _S)): _n += 1; continue
    _n += back > 0; _ok.append(q); _S.append(_bar(*q, .7))
if _n: t['stoplines'] = _ok; json.dump(t, open('map/nihonbashi-tidy.json', 'w'), ensure_ascii=False, separators=(',', ':'))
print('もとの停止線を直した', _n)
SL = [LineString([(x - math.cos(a) * w / 2, z + math.sin(a) * w / 2), (x + math.cos(a) * w / 2, z - math.sin(a) * w / 2)]) for x, z, a, w in t['stoplines']]
tree = STRtree(SL); sig = np.array([q[:4] for q in t['car']])
# 信号は、大通り(幹線・主要道・準主要道)が通る交差点だけ。ほかの信号は立てない
_at = collections.defaultdict(set)
for _i, _r in enumerate(d['roads']):
    if _i not in drop:
        for _q in _r['pts']: _at[tuple(_q)].add(_i)
_K = [(q, any(d['roads'][i]['kind'].replace('_link', '') in ('trunk', 'primary', 'secondary') for i in I)) for q, I in _at.items() if len(I) > 1]; _KT = STRtree([Point(q) for q, _ in _K])
def main_road(x, z):
    n = sorted((Point(_K[j][0]).distance(Point(x, z)), _K[j][1]) for j in _KT.query(Point(x, z).buffer(32), predicate='intersects')); return bool(n) and any(b for D, b in n if D < n[0][0] + 9)
off = {'car': [j for j, q in enumerate(t['car']) if not main_road(q[0], q[1])], 'ped': [j for j, q in enumerate(t['ped']) if not main_road(q[0], q[1])]}
print('立てない信号 車', len(off['car']), '/', len(t['car']), '歩行者', len(off['ped']), '/', len(t['ped'])); sig[off['car'], :2] = 1e7
held = 0; blind = 0
def stops(q):
    global held, blind
    l = LineString(q); o = []
    for k in tree.query(l, predicate='intersects'):
        X = l.intersection(SL[k])
        if X.is_empty: continue
        X = X.centroid; s = l.project(X); a, b = l.interpolate(max(0, s - 1)), l.interpolate(min(l.length, s + 1)); hx, hz = b.x - a.x, b.y - a.y; m = math.hypot(hx, hz) or 1; hx, hz = hx / m, hz / m
        f = (sig[:, 0] - X.x) * hx + (sig[:, 1] - X.y) * hz; e = np.abs((sig[:, 0] - X.x) * hz - (sig[:, 1] - X.y) * hx); face = np.abs(np.sin(sig[:, 2]) * hx + np.cos(sig[:, 2]) * hz)
        same = np.sin(sig[:, 2]) * hx + np.cos(sig[:, 2]) * hz
        ok = (f > -4) & (f < 65) & (e < 22) & (same > .8)
        if not ok.any(): blind += 1; continue
        j = np.where(ok)[0][np.argmin((f + e)[ok])]; o.append([round(max(0, s - .6), 1), int(j)]); held += 1
    return sorted(o)

# 直進・左折・右折: 停止線の先、45m くらいまでに出られる道を調べ、車線ごとの役割を決める(1 左折 2 直進 4 右折 の足し算)
BIG = {'trunk', 'primary', 'secondary', 'tertiary'}
wrap = lambda a: (a + math.pi) % (2 * math.pi) - math.pi
def exits(k, rest):   # rest: 停止線から区間の終わりまで
    h0 = head(segs[k]['lanes'][0], 1); best = {}
    def go(j, path, dist):
        for n in nxt[j]:
            if n not in idx or n in path: continue
            g = segs[n]; q = g['lanes'][0]; m = q[min(len(q) - 1, 4)] - q[0]; a = wrap(math.atan2(m[0], m[1]) - h0); D = dist + g['len']; P2 = path + [n]
            if abs(a) > 2.3: continue
            if abs(a) > .75:
                if g['len'] >= 13:
                    w = 1 if a > 0 else 4
                    if w not in best or dist < best[w][0]: best[w] = (dist, P2)
                elif D < 60: go(n, P2, D)
            else:
                if D > 45 or g['len'] > 34:
                    if 2 not in best or abs(a) < best[2][2]: best[2] = (dist, P2, abs(a))
                if D < 58 and g['len'] <= 34: go(n, P2, D)
    go(k, [], rest); return {w: v[1] for w, v in best.items()}
def roles(n, ways):   # 左の車線から順に
    A = sum(ways); L, S, Rt = 1 & A, 2 & A, 4 & A
    if n == 1: return [A]
    if not S: return [(L or Rt) if i < n / 2 else (Rt or L) for i in range(n)]
    if n == 2: return [L | S, S | Rt]
    return [L | S] + [S] * (n - 2) + ([Rt] if Rt else [S])   # 3 車線以上: 一番右は右折専用
out = []; arrow = set(); paint = []; kinds = collections.Counter()
XW = STRtree([Point(q[0], q[1]).buffer(q[3] / 2 + 1.5) for q in t['crosswalks']])
into = collections.defaultdict(list)
for k in keep:
    for j in nxt[k]:
        if j in idx: into[j].append(k)
held = blind = 0; raw = {}
for k in keep: raw[k] = [stops(q) for q in segs[k]['lanes']]
# 信号があるのに停止線のない所: 信号の手前(横断歩道があればその手前)に停止線を足す
_L, _o = [], []
for k in keep:
    for i, q in enumerate(segs[k]['lanes']): _L.append(LineString(q)); _o.append((k, i))
_T = STRtree(_L); XP = [Point(q[0], q[1]) for q in t['crosswalks']]; XL = [LineString([(x - math.cos(a) * w / 2, z + math.sin(a) * w / 2), (x + math.cos(a) * w / 2, z - math.sin(a) * w / 2)]) for x, z, a, w, D in t['crosswalks']]; XT = STRtree(XL)
taken = {e[1] for v in raw.values() for st in v for e in st}; extra = []; odd = collections.Counter()
for j, (x, z, a, ph) in enumerate(sig):
    if j in taken or x > 1e6: continue
    best = None
    for m in _T.query(Point(x, z).buffer(9), predicate='intersects'):
        l = _L[m]; u = l.project(Point(x, z)); A, B = l.interpolate(max(0, u - 1)), l.interpolate(min(l.length, u + 1)); h = math.atan2(B.x - A.x, B.y - A.y); D = l.distance(Point(x, z))
        if math.cos(h - a) > .85 and l.length - u < 45 and (best is None or D < best[0]): best = (D, m, u)
    if best is None: odd['車線なし'] += 1; continue
    k, _ = _o[best[1]]; g = segs[k]; at = []
    for q in g['lanes']:
        l = LineString(q); u = l.project(Point(x, z)) - .4
        for c in XT.query(l, predicate='intersects'):
            X = l.intersection(XL[c]).centroid
            if X.is_empty: continue
            v = l.project(X) - t['crosswalks'][c][4] / 2 - 2
            if u - 17 < v < u: u = v
        at.append(u)
    u = min(at)
    if any(abs(e[0] - u) < 32 for st in raw[k] for e in st): odd['もうある'] += 1; continue
    up = [p for p in into[k] if any(e for e in raw[p]) and segs[p]['len'] - max([e[-1][0] for e in raw[p] if e]) + u < 34]
    if u < 12 or up: odd['交差点の中'] += 1; continue
    c = [LineString(q).interpolate(v) for q, v in zip(g['lanes'], at)]
    for st, v in zip(raw[k], at): st.append([round(max(0, v - .6), 1), j]); st.sort()
    p, q = c[0], c[-1]; h = math.atan2(*(np.array(LineString(g['lanes'][0]).interpolate(at[0] + 1).coords[0]) - np.array(LineString(g['lanes'][0]).interpolate(max(0, at[0] - 1)).coords[0]))); w = p.distance(q) + 2.7
    extra.append([round((p.x + q.x) / 2, 2), round((p.y + q.y) / 2, 2), round(h, 3), round(w, 2)]); odd['足した'] += 1
print('停止線の追加', dict(odd))
for k in keep:
    g = segs[k]; n = len(g['lanes']); st = raw[k]; way = exits(k, g['len'] - max(e[-1][0] for e in st if e)) if any(st) else {}; role = roles(n, way) if way else [0] * n; L = []
    big = d['roads'][g['road']]['kind'].replace('_link', '') in BIG
    for i, q in enumerate(g['lanes']):
        if st[i] and 4 in way and big: arrow.update(e[1] for e in st[i][-1:])
        L.append([q, st[i], role[i]])
        if way and st[i] and big and n >= 2 and (role[i] != 2 or 4 in way):   # 路面の矢印: 停止線の 5m 手前と、長い道なら 38m 手前
            full, S0 = q, st[i][-1][0]
            for _ in range(2):   # 区間が短い時は、手前の区間までさかのぼる
                if S0 > 50: break
                j = segs.index(g) if len(full) == len(q) else pj
                pre = [p for p in into[j] if len(segs[p]['lanes']) == n and abs(turn(segs[p], segs[j])) < .2]
                if len(pre) != 1: break
                pj = pre[0]; u = segs[pj]['lanes'][i]; full = np.concatenate([u, full]); S0 += LineString(u).length + math.dist(u[-1], q[0]) * (len(full) == len(u) + len(q))
            l = LineString(full)
            for back in (10.2, 43):
                at = S0 - back
                if at < 1: continue
                A, B = l.interpolate(at), l.interpolate(at + 5); a = math.atan2(B.x - A.x, B.y - A.y); m = LineString([A, B]).buffer(1)
                if A.distance(B) < 4.8 or len(XW.query(m, predicate='intersects')) or not FULL.contains(m): continue
                paint.append([round(A.x, 2), round(A.y, 2), round(a, 3), role[i]]); kinds[role[i]] += 1
    out.append([k, L, way])
code = lambda j: int(sig[j, 3]) + (2 if j in arrow else 0)   # 信号の番号: 1 の位 = 組、+2 = 右折矢印つき
out = [[segs[k]['v'], [[[round(v, 2) for c in LineString(q).simplify(.08).coords for v in c], [v for e in st for v in (e[0], code(e[1]))], r] for q, st, r in L],
        [[idx[j], round(turn(segs[k], segs[j]), 2)] for j in nxt[k] if j in idx], [[w, [idx[j] for j in p]] for w, p in way.items()]] for k, L, way in out]
print('停止線', held, '信号なし', blind, '右折矢印の信号', len(arrow), '/', len(sig), '路面の矢印', len(paint), dict(kinds))
# 停止線どうし・停止線と矢印が重なる物は描かない
def bar(q, e=.25): x, z, a, w = q[:4]; return LineString([(x - math.cos(a) * w / 2, z + math.sin(a) * w / 2), (x + math.cos(a) * w / 2, z - math.sin(a) * w / 2)]).buffer(e, cap_style='flat')
_b = [bar(q, .3) for q in t['stoplines']]; lines = []
for q in extra:
    if not any(bar(q, .3).intersects(o) for o in _b): lines.append(q); _b.append(bar(q, .3))
_B = STRtree(_b); n0 = len(paint); paint = [q for q in paint if not len(_B.query(LineString([(q[0], q[1]), (q[0] + math.sin(q[2]) * 5, q[1] + math.cos(q[2]) * 5)]).buffer(1.3), predicate='intersects'))]
print('重なりをよけて減らした 停止線', len(extra) - len(lines), '矢印', n0 - len(paint)); extra = lines
# 停止線の先(交差点まで)は、車線の線を引かない: [x, z, 向き, 横の半分, 長さ]
clear = []; near_line = []
for x, z, a, w in t['stoplines'] + extra:
    E, c = 12., None; P0 = Point(x, z)
    for m in _T.query(P0.buffer(w / 2 + 1), predicate='intersects'):
        l = _L[m]; u = l.project(P0); A, B = l.interpolate(max(0, u - 1)), l.interpolate(min(l.length, u + 1))
        if math.cos(math.atan2(B.x - A.x, B.y - A.y) - a) > .9: E = max(E, min(46., l.length - u + 1.5))
    clear.append([round(x, 2), round(z, 2), round(a, 3), round(w / 2 + .7, 2), round(E, 1)])
# しまの導流帯が、停止線の先・横断歩道へ入る分を切る: 最初の点 → 切った形(なくす時は 0)
from shapely.geometry import Polygon as _P
_stop = [(x, z, a, w, E, _bar(x, z, a, w, 1.2)) for (x, z, a, w), (_, _, _, _, E) in zip([q[:4] for q in t['stoplines'] + extra], clear)]; _ST = STRtree([q[5] for q in _stop]); _XT = STRtree(XF := [_bar(q[0], q[1], q[2], q[3] + 1, q[4] + 1.6) for q in t['crosswalks']]); zones = {}
for q in json.load(open('map/nihonbashi-city.json'))['zebras']:
    p0 = p = _P(q['o']).buffer(0)
    for i in _XT.query(p0, predicate='intersects'): p = p.difference(XF[i])
    for i in _ST.query(p0, predicate='intersects'):
        x, z, a, w, E, b = _stop[i]; m = min(E, 14) / 2 - .5; p = p.difference(_bar(x + math.sin(a) * m, z + math.cos(a) * m, a, w + 14, m * 2 + 1.4))   # 段にならないよう、はばいっぱいに切る
    if p.area > p0.area - .05: continue
    p = max(getattr(p, 'geoms', [p]), key=lambda g: g.area).simplify(.05) if not p.is_empty else p; zones[','.join(str(v) for v in q['o'][0])] = [[round(v, 2) for v in c] for c in p.exterior.coords[:-1]] if p.area > 6 else 0
print('導流帯を切った', len(zones), 'なくした', sum(v == 0 for v in zones.values()))
json.dump({'off': off, 'zones': zones, 'clear': clear, 'arrow': sorted(arrow), 'paint': paint, 'lines': extra}, open('map/nihonbashi-signals.json', 'w'), separators=(',', ':'))

# ---- 駐車の車 ----
used = {segs[k]['road'] for k in keep}; CAR = (1.95, 4.75); near = []
def rect(x, z, a, w=CAR[0], l=CAR[1]):
    f = np.array([math.sin(a), math.cos(a)]); n = np.array([f[1], -f[0]]); c = np.array([x, z]); return Polygon([c + f * l / 2 * i + n * w / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
solid = [shape(b['p']) for b in d['buildings']]
solid += [Point(q[0], q[1]).buffer(.35) for q in t['lamps']] + [Point(t['trees'][k], t['trees'][k + 1]).buffer(.5) for k in range(0, len(t['trees']), 4)]
solid += [Point(q[0], q[1]).buffer(max(q[3], q[4]) / 2) for q in t['piers'] + t['railPiers']]
solid += [rect(q[0], q[1], q[2], q[4], q[3]) for q in t.get('fences', []) if len(q) > 4] if 0 else []
solid = STRtree(solid); cross = STRtree([Point(q[0], q[1]).buffer(q[3] / 2 + 3) for q in t['crosswalks']] + [Point(q[0], q[1]).buffer(4) for q in t['stoplines']])
knots = STRtree([Point(q) for q, c in deg.items() if c > 1]); start = Point(398.4, -685.4)
lot = []
for p in d['parking']:
    g = shape(p['o'], p.get('h') or []).buffer(-.35)
    g = max(polys(g), key=lambda v: v.area, default=None)
    if g is None or g.area < 25: continue
    q = np.array(g.minimum_rotated_rectangle.exterior.coords)[:4]; e = q[1] - q[0], q[2] - q[1]; u, v = (e if np.linalg.norm(e[0]) > np.linalg.norm(e[1]) else e[::-1]); o = q.mean(0); lu, lv = np.linalg.norm(u), np.linalg.norm(v); u, v = u / lu, v / lv
    if lv >= 5.2:   # 長い辺に沿って直角に。奥行きがあれば、通路 6m をはさんで向かい合わせに並べる
        row, y = [], -lv / 2 + 2.6; row.append((y, 1)); y += 5.2 + 6
        while y + 2.6 <= lv / 2 + .2:
            row.append((y, -1)); y += 5.2
            if y + 2.6 <= lv / 2 + .2: row.append((y, 1)); y += 5.2 + 6
        spots = [(o + u * x + v * y, math.atan2(*(v * s))) for y, s in row for x in np.arange(-lu / 2 + 1.4, lu / 2 - 1.2, 2.6)]
    else: spots = [(o + u * x, math.atan2(*u)) for x in np.arange(-lu / 2 + 2.6, lu / 2 - 2.4, 5.6)]
    n = 0
    for c, a in spots:
        b = rect(*c, a)
        if rnd.random() < .72 or n >= 5 or not g.buffer(.3).contains(b) or len(solid.query(b.buffer(.15), predicate='intersects')) or b.distance(start) < 25: continue
        if rnd.random() < .25: a += math.pi
        lot.append((c[0] + rnd.uniform(-.08, .08), c[1] + rnd.uniform(-.08, .08), a + rnd.uniform(-.02, .02))); n += 1
side = []
for i, r in enumerate(d['roads']):   # 裏通りの左はし(走る車が通らない道だけ)
    if i in drop or i in used or r['bridge'] or r['kind'] not in ('residential', 'unclassified', 'tertiary', 'service'): continue
    w = width(r)
    if w < (4.9 if r['oneway'] else 6): continue
    p, s = resample(r['pts'], 1.5)
    if s[-1] < 26: continue
    R, Lf = edges_at(i, r, s); T = np.gradient(p, axis=0); T /= np.linalg.norm(T, axis=1)[:, None] + 1e-9; left = np.stack([T[:, 1], -T[:, 0]], 1); at = rnd.uniform(9, 700)
    while at < s[-1] - 9:
        k = int(np.searchsorted(s, at)); sg = 1 if r['oneway'] or rnd.random() < .5 else -1; e = (Lf if sg > 0 else R)[k] + .3
        c = p[k] + left[k] * sg * (e - 1.25); a = math.atan2(*(T[k] * sg)); b = rect(*c, a)
        if C.contains(b) and R[k] + Lf[k] + .6 > 4.9 and not len(solid.query(b.buffer(.2), predicate='intersects')) and not len(cross.query(b, predicate='intersects')) and not len(knots.query(Point(c).buffer(9), predicate='intersects')) and b.distance(start) > 25: side.append((c[0], c[1], a)); at += rnd.uniform(260, 800)
        else: at += 5
park, seen = [], []
for q in lot + side:
    b = rect(*q)
    if any(abs(q[0] - o[0]) < 6 and abs(q[1] - o[1]) < 6 and b.intersects(o[2]) for o in seen): continue
    seen.append((q[0], q[1], b)); park.append([round(q[0], 2), round(q[1], 2), round(q[2], 3)])
print('駐車: 駐車場', len(lot), '道ばた', len(side), '合計', len(park))
json.dump({'segs': out, 'park': park}, open('map/nihonbashi-traffic.json', 'w'), separators=(',', ':'))
import os; print('書き出し', round(os.path.getsize('map/nihonbashi-traffic.json') / 1e6, 2), 'MB')
