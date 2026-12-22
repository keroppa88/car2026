"""湘南: 道路のカクカクした曲がりをなめらかにする(2026-12-23 の指示)。道幅は一定のまま、中心線の折れ目を円弧にする。
・交差点でつながる道は、動いた中心線の上へ端をつなぎ直す。交差点での大きな曲がり角(35度以上)と橋・踏切の所は動かさない
・中央分離帯・街路樹・帯・街灯・電柱・自動運転のルートは、道路が動いた分だけ一緒に動かす
・建物に車道や歩道が近づく所は円弧を小さくする
python3 tools/shonan/smooth_roads.py [--dry] → build_surfaces.py(edit_batch14.py の注意: ab39b2d 時点の osm-city.js で)
"""
import json, math, sys
from collections import defaultdict
from pathlib import Path
from shapely.geometry import LineString, Point, Polygon
from shapely.ops import substring
from shapely import STRtree, prepare
ROOT = Path(__file__).resolve().parents[2]
FILE, LAMPS, ROUTES = (ROOT / 'map' / f'shonan-{n}.json' for n in ('city', 'lamps', 'routes'))
DRY = '--dry' in sys.argv
d = json.loads(FILE.read_text()); R = d['roads']
if d.get('smoothRoads'): raise SystemExit('もう済んでいる')
W = lambda r: 4.5 if r.get('lanes') == 1 and not r.get('oneway') else r.get('lanes', 2) * 3.25
dist = math.dist
def turn(a, b, c):
    ux, uz, vx, vz = b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]
    return math.degrees(math.atan2(ux * vz - uz * vx, ux * vx + uz * vz))
def inner(P, end): return P[1] if end == 0 else P[-2]

# 数 cm ずれてつながっていない端どうしを、同じ点にする
E_ = [(r, k) for r in R for k in (0, len(r['pts']) - 1)]
for a_, (r, k) in enumerate(E_):
    for o, m in E_[a_ + 1:]:
        if o is not r and 0 < dist(r['pts'][k], o['pts'][m]) < 0.3:
            print('端をそろえた', o['pts'][m], '→', r['pts'][k]); old_ = list(o['pts'][m])
            for r2, k2 in E_:
                if r2['pts'][k2] == old_: r2['pts'][k2] = list(r['pts'][k])
# ---- 道路の端と端をつないで、続いている 1 本の線(チェーン)にする ----
isbr = lambda r: bool(r.get('bridge') or r.get('longBridge'))
at = defaultdict(list)     # 点 → [(道路, 番号)]
for i, r in enumerate(R):
    for k, q in enumerate(r['pts']): at[tuple(q)].append((i, k))
link = {}
for q, l in at.items():
    ends = [(i, 0 if k == 0 else 1) for i, k in l if k in (0, len(R[i]['pts']) - 1)]
    if len(ends) < 2 or len(l) > len(ends): continue
    best = None
    for a in range(len(ends)):
        for b in range(a + 1, len(ends)):
            (i, e), (j, f) = ends[a], ends[b]
            if i == j: continue
            t = abs(turn(inner(R[i]['pts'], e), q, inner(R[j]['pts'], f)))
            if R[i].get('name') and R[i].get('name') == R[j].get('name') and len(ends) > 2: t -= 40     # 同じ名前の道どうしを優先
            if (len(ends) == 2 or t < 35) and (best is None or t < best[0]): best = (t, ends[a], ends[b])
    if best: link[best[1]], link[best[2]] = best[2], best[1]
chains, used = [], set()
def walk(i, e):            # 端 e から入って、反対の端へ進む
    out = []
    while i not in used:
        used.add(i); out.append((i, e == 1)); nx = link.get((i, 1 - e))   # (道路, 逆向きか)
        if not nx: break
        i, e = nx
    return out
for i in range(len(R)):
    for e in (0, 1):
        if i not in used and (i, e) not in link: chains.append(walk(i, e))
for i in range(len(R)):
    if i not in used: chains.append(walk(i, 0))
def chain_pts(c):
    P, own = [], []
    for i, rev in c:
        q = [tuple(p) for p in (R[i]['pts'][::-1] if rev else R[i]['pts'])]
        P += q if not P else q[1:]
    return P

rail_x = [tuple(c['c']) for c in d['railCrossings']] + [Polygon(p).centroid.coords[0] for p in d['railPads']]
builds = [Polygon(b['p']).buffer(0) for b in d['buildings']]; tb = STRtree(builds)
deg = {q: len(l) for q, l in at.items()}
bridge_nodes = {tuple(q) for r in R if isbr(r) for q in r['pts']}

# ---- 1 本ずつ円弧にする ----
def simplify(P, keep, tol):        # keep の点は残す
    out, a = [P[0]], 0
    for b in range(1, len(P)):
        if b == len(P) - 1 or P[b] in keep:
            seg = P[a:b + 1]
            if len(seg) > 2: seg = list(LineString(seg).simplify(tol).coords)
            out += [tuple(q) for q in seg[1:]]; a = b
    return out
def fillet(P, pinned, half, cap):
    """折れ目ごとに、前後の線に接する円弧に置きかえる。円弧の半径は、角からのずれが上限をこえない範囲で大きくとる"""
    n = len(P); th = [0] * n
    for k in range(1, n - 1): th[k] = turn(P[k - 1], P[k], P[k + 1])
    live = [0 < k < n - 1 and P[k] not in pinned and 0.4 < abs(th[k]) < 130 for k in range(n)]
    want = [0.0] * n
    for k in range(n):
        if not live[k]: continue
        a = math.radians(abs(th[k])) / 2; dmax = cap(P[k], abs(th[k]))
        rad = min(500, dmax / (1 / math.cos(a) - 1)); want[k] = rad * math.tan(a)
        # 建物: 内側へ寄る分で、車道 + 1.2m に新しく建物が入らないようにする
        while want[k] > 0.6:
            rad = want[k] / math.tan(a); dv = rad * (1 / math.cos(a) - 1)
            mg = 0.3 if dv < 0.25 else 1.2      # わずかな丸めでは、車道に建物が入らないことだけ見る
            new = arc(P[k - 1], P[k], P[k + 1], th[k], want[k]); c = LineString(new).buffer(half + mg, cap_style=2); o = LineString(P[k - 1:k + 2]).buffer(half + mg, cap_style=2, join_style=2)
            if any(builds[j].intersection(c).difference(o).area > 0.02 for j in tb.query(c)): want[k] *= 0.8
            else: break
    t = want[:]
    for _ in range(4):             # 線分の長さを、両端の円弧で分け合う
        for k in range(n - 1):
            L = dist(P[k], P[k + 1]) * 0.999
            if t[k] + t[k + 1] > L:
                a, b = t[k], t[k + 1]; h = L / 2
                if a > h and b > h: t[k] = t[k + 1] = h
                elif a > h: t[k] = L - b
                else: t[k + 1] = L - a
    out = [P[0]]
    for k in range(1, n - 1):
        out += arc(P[k - 1], P[k], P[k + 1], th[k], t[k]) if live[k] and t[k] > 0.3 else [P[k]]
    return out + [P[-1]]
def arc(a, b, c, th, t):
    la, lc = dist(a, b), dist(b, c)
    ux, uz, vx, vz = (b[0] - a[0]) / la, (b[1] - a[1]) / la, (c[0] - b[0]) / lc, (c[1] - b[1]) / lc
    ang = math.radians(th); rad = t / math.tan(abs(ang) / 2); s = 1 if ang > 0 else -1
    p0 = (b[0] - ux * t, b[1] - uz * t); cx, cz = p0[0] - uz * s * rad, p0[1] + ux * s * rad
    m = max(1, math.ceil(abs(ang) / (2 * math.acos(1 - 0.045 / (rad + 8)))))      # 歩道の外の縁でも円弧とのずれ 5cm 以内になる分割
    a0 = math.atan2(p0[1] - cz, p0[0] - cx)
    return [(cx + rad * math.cos(a0 + ang * j / m), cz + rad * math.sin(a0 + ang * j / m)) for j in range(m + 1)]

ENO = lambda q: 5850 < q[0] < 6900 and q[1] > 700      # 江の島の坂(地形に合わせてある)は小さく
def smooth_chain(P, half, oneway):
    nodes = {q for q in P if deg.get(q, 0) > 1}
    pin = {q for q in P if q in bridge_nodes or any(dist(q, x) < 13 for x in rail_x)}
    for k in range(1, len(P) - 1):    # 交差点の中の大きな曲がりはそのまま(ほかの道がつながる所)
        if deg.get(P[k], 0) > 2 or (deg.get(P[k], 0) == 2 and len(at[P[k]]) == 2 and not all(kk in (0, len(R[i]['pts']) - 1) for i, kk in at[P[k]])):
            if abs(turn(P[k - 1], P[k], P[k + 1])) > 35: pin.add(P[k])
    P = simplify(P, pin, 0.25 if oneway else 0.45)
    cap = lambda q, th: 0.5 if oneway else 0.8 if ENO(q) else 0.7 if th < 12 else 1.5 if th < 40 else 3.0
    return fillet(P, pin, half, cap), pin
curves = []
for c in chains:
    P = chain_pts(c); half = max(W(R[i]) for i, _ in c) / 2
    s, pin = smooth_chain(P, half, any(R[i].get('oneway') for i, _ in c)) if len(P) > 2 else (P, set())
    curves.append({'c': c, 'old': P, 'new': s, 'pin': pin, 'half': half})

# ---- 交差点の点を、通り抜ける道の新しい線の上へ移す ----
through = defaultdict(list)
for ci, c in enumerate(curves):
    for q in c['old'][1:-1]:
        if deg[q] > 1 and ci not in through[q]: through[q].append(ci)
moved = {}
def ease(P, e, to):                # 線の端 e(0=始め, 1=終わり)を to へ。端から 18m(短い道は全長)で少しずつ寄せる
    Q = P if e == 0 else P[::-1]; dx, dz = to[0] - Q[0][0], to[1] - Q[0][1]
    if math.hypot(dx, dz) < 0.005: return P
    L = LineString(Q); reach = min(18, L.length); dense = [L.interpolate(k).coords[0] for k in range(1, int(reach))] if len(Q) < 4 else []
    if dense: Q = [Q[0]] + sorted(set(Q[1:-1]) | set(dense), key=lambda q: L.project(Point(q))) + [Q[-1]]
    out, c = [], 0.0
    for k, q in enumerate(Q):
        if k: c += dist(Q[k - 1], q)
        w = 1 - min(1, c / reach); w = w * w * (3 - 2 * w); out.append((q[0] + dx * w, q[1] + dz * w))
    return out if e == 0 else out[::-1]
for _ in range(4):
    moved = {}
    for q, cs in through.items():
        L = [LineString(curves[i]['new']) for i in cs]; p = L[0].interpolate(L[0].project(Point(q)))
        if len(L) > 1:
            x = L[0].intersection(L[1]); g = [y for y in getattr(x, 'geoms', [x]) if y.geom_type == 'Point' and y.distance(Point(q)) < 6]
            if g: p = min(g, key=lambda y: y.distance(Point(q)))
        moved[q] = (round(p.x, 2), round(p.y, 2))
    for c in curves:
        for e, q in ((0, c['old'][0]), (1, c['old'][-1])):
            if q in moved: c['new'] = ease(c['new'], e, moved[q])
NODES = set(moved.values()) | {c['new'][e] for c in curves for e in (0, -1)}
def insert(P, q):                  # 線 P の途中に点 q を通す(両端は別の点なので触らない)
    k = min(range(1, len(P) - 1), key=lambda i: dist(P[i], q), default=0)
    if k and dist(P[k], q) < 0.6 and P[k] not in NODES: return P[:k] + [q] + P[k + 1:]
    if k and P[k] == q: return P
    best = None
    for k in range(1, len(P)):
        g = LineString([P[k - 1], P[k]]); v = g.distance(Point(q)) + (3 if (k == 1 and P[0] == q) or (k == len(P) - 1 and P[-1] == q) else 0)
        if best is None or v < best[0]: best = (v, k)
    return P[:best[1]] + [q] + P[best[1]:]
for c in curves:
    for q in c['old'][1:-1]:
        if q in moved: c['new'] = insert(c['new'], moved[q])
# ---- 道路に戻す ----
def thin(P, must):                 # 0.45m より近い点をまとめる(丸めの誤差で向きが暴れるため)
    out = [P[0]]
    for q in P[1:]:
        if q == out[-1]: continue
        if dist(q, out[-1]) < 0.45:
            if q in must and out[-1] not in must: out[-1] = q; continue
            if q not in must: continue
        out.append(q)
    return out
worst = []
for c in curves:
    P = [(round(x, 2), round(z, 2)) for x, z in c['new']]
    must = {(round(moved.get(q, q)[0], 2), round(moved.get(q, q)[1], 2)) for q in c['old'] if deg[q] > 1 or q in c['pin']} | {P[0], P[-1]}
    P = thin(P, must)
    out, a0 = [P[0]], 0                 # 線からのずれが 1.8cm 以内の点は省く(つなぎ目は残す)
    for b0 in range(1, len(P)):
        if P[b0] in must or b0 == len(P) - 1: out += list(LineString(P[a0:b0 + 1]).simplify(0.018).coords)[1:]; a0 = b0
    P = out
    k = 0
    for n, (i, rev) in enumerate(c['c']):
        o = R[i]['pts'][::-1] if rev else R[i]['pts']; end = tuple(o[-1]); e = moved.get(end, end)
        j = len(P) - 1 if n == len(c['c']) - 1 else next(m for m in range(k + 1, len(P)) if P[m] == (round(e[0], 2), round(e[1], 2)))
        q = [list(v) for v in P[k:j + 1]]; k = j
        js = {tuple(R[i]['pts'][m]) for m in R[i]['junctions']}; q = q[::-1] if rev else q
        tgt = {tuple(round(v, 2) for v in moved.get(m, m)) for m in js}
        R[i]['pts'] = q; R[i]['junctions'] = [m for m, v in enumerate(q) if tuple(v) in tgt]
    O, N = LineString(c['old']), LineString(P); c['o'], c['n'] = O, N
    c['d'] = max(O.interpolate(s).distance(N) for s in [x * 0.5 for x in range(int(O.length * 2) + 1)])
    for k in range(1, len(P) - 1):
        t = abs(turn(P[k - 1], P[k], P[k + 1])); worst.append((round(t, 1), P[k], 'pin' if any(dist(P[k], x) < 1 for x in c['pin']) else ('node' if any(P[k] == v for v in moved.values()) else ''), R[c['c'][0][0]].get('name') or R[c['c'][0][0]]['kind']))
# 検査: 元でつながっていた道は、すべて同じ点でつながっているか
have = [{tuple(p) for p in r['pts']} for r in R]
bad = [(q, i) for q, l in at.items() if len(l) > 1 for i, _ in l if tuple(round(v, 2) for v in moved.get(q, q)) not in have[i]]
print('つながりの切れ', len(bad), [(q, moved.get(q), i, [min(have[i], key=lambda p: dist(p, moved.get(q, q)))], [k for k in at[q]]) for q, i in bad][:8])
def bend(c):                       # 4m 進むあいだに向きが何度変わるか(実際の角の急さ)
    L = c['n']; out = []
    for k in range(4, int(L.length) - 8):
        a, b, e, f = (L.interpolate(k + v) for v in (-0.6 if k else 0, 0.6, 3.4, 4.6)); t = abs(turn(a.coords[0], b.coords[0], (b.x + f.x - e.x, b.y + f.y - e.y))); out.append((round(t), [round(b.x), round(b.y)]))
    return out
worst.sort(reverse=True, key=lambda w: w[0])
from collections import Counter
print('折れの残り', {f'>{a}': Counter(w[2] or 'free' for w in worst if w[0] > a) for a in (5, 8, 12, 20, 35)})
print([w for w in worst if not w[2] and w[0] > 7][:40]); print('node', [w for w in worst if w[2] == 'node' and w[0] > 7][:40])
main = [c for c in curves if R[c['c'][0][0]].get('name') == '国道134号']
bs = sorted((b for c in main for b in bend(c) if b[0] > 12), key=lambda b: -b[0]); seen = []
for b in bs:
    if all(dist(b[1], v[1]) > 15 for v in seen): seen.append(b)
print('134号 4mで12度より急', len(seen), seen[:40])
print('ずれの大きい所', sorted(((round(c['d'], 2), [round(v) for v in c['old'][0]], len(c['old'])) for c in curves), reverse=True)[:12], '点', sum(len(r['pts']) for r in R))

# ---- 道路に付いているものを一緒に動かす ----
tree = STRtree([c['o'] for c in curves])
def shift(x, z, reach):            # その場所での道路の動き(近い道ほど強く) と向きの変化
    p = Point(x, z); sx = sz = sw = sa = 0
    for j in tree.query(p.buffer(reach)):
        c = curves[j]; g = c['o'].distance(p)
        if g > reach or c['d'] < 0.02: 
            if g <= reach: w = 1 / (g + 0.5); sw += w
            continue
        s = c['o'].project(p); a = c['o'].interpolate(s); t = c['n'].project(a); b = c['n'].interpolate(t); w = 1 / (g + 0.5)
        u, v = c['o'].interpolate(max(0, s - .7)), c['o'].interpolate(s + .7); e, f = c['n'].interpolate(max(0, t - .7)), c['n'].interpolate(t + .7)
        da = math.atan2(f.y - e.y, f.x - e.x) - math.atan2(v.y - u.y, v.x - u.x); da = (da + math.pi) % (2 * math.pi) - math.pi
        sx += (b.x - a.x) * w; sz += (b.y - a.y) * w; sa += da * w; sw += w
    return (sx / sw, sz / sw, sa / sw) if sw else (0, 0, 0)
stat = {}
def mv(name, p, reach=12, ang=None):
    a, b, t = shift(p[0], p[1], reach); m = math.hypot(a, b)
    if m > 0.02:
        p[0], p[1] = round(p[0] + a, 2), round(p[1] + b, 2); s = stat.setdefault(name, [0, 0]); s[0] += 1; s[1] = max(s[1], round(m, 2))
        if ang is not None and abs(t) < 0.35: p[ang] = round(p[ang] + SGN * t, 4)
SGN = 1
m0 = d['medians'][0]
# 角度の向き: 長方形の向き ang が近くの道の向きとどう対応するか
def rot(p):
    j = min(tree.query(Point(p[0], p[1]).buffer(12)), key=lambda j: curves[j]['o'].distance(Point(p[0], p[1])), default=None)
    if j is None: return None
    L = curves[j]['o']; s = L.project(Point(p[0], p[1])); a, b = L.interpolate(max(0, s - 1)), L.interpolate(s + 1); return math.atan2(b.y - a.y, b.x - a.x)
v = [(p[2], rot(p)) for p in d['medians'][::200] if rot(p) is not None]
diff = lambda s, off: sum(abs(math.sin(a - (s * t + off))) for a, t in v) / len(v)
SGN = min((1, -1), key=lambda s: min(diff(s, 0), diff(s, math.pi / 2))); print('分離帯の角度', SGN, {(s, o): round(diff(s, o), 3) for s in (1, -1) for o in (0, math.pi / 2)})
for k in ('medians', 'strips'): [mv(k, p, ang=2) for p in d[k]]
for p in d['trees']: mv('trees', p)
# 前の指示で消した線: 5・10・38 は中央の破線の角の切れ端で、カーブがなめらかになって無くなった。3 は縁石に沿った範囲で消す。4 はそのまま
d['lineFix'] = {'del': [l for l in d['lineFix']['del'] if 8990 < l[0][0] < 8991 and l[0][1] > 678], 'delArea': [[[8984.95, 676.6], [8984.95, 667], [8994.75, 667], [8994.75, 672.6], [8990, 674], [8987.5, 676.6]]]}
for b in d['barriers'] + d['bushes']: [mv('barriers/bushes', p, 8) for p in b['pts']]
for m in d['medianPolys']: [mv('medianPolys', p) for p in m['o']]
lamps = json.loads(LAMPS.read_text()); routes = json.loads(ROUTES.read_text())
def lamp(o):
    if isinstance(o, list) and len(o) >= 2 and all(isinstance(v, (int, float)) for v in o): mv('lamps', o)
    elif isinstance(o, (list, dict)): [lamp(v) for v in (o.values() if isinstance(o, dict) else o)]
lamp(lamps)
def route(P):                      # 車線の線: 元の道路からの横の距離を保ったまま、新しい中心線の上へ(2m ごと)
    L = LineString([p[:2] for p in P]); out = []
    for k in range(int(L.length / 2) + 1):
        q = L.interpolate(k * 2); p = [q.x, q.y]; mv('routes', p, 9); out.append((p[0], p[1]))
    out.append(tuple(P[-1][:2])); s = LineString(out)
    for _ in range(3): out = [out[0]] + [((a[0] + 2 * b[0] + c[0]) / 4, (a[1] + 2 * b[1] + c[1]) / 4) for a, b, c in zip(out, out[1:], out[2:])] + [out[-1]]
    return [[round(x, 2), round(z, 2)] for x, z in LineString(out).simplify(0.02).coords]
for k in ('west', 'east'):
    a = [tuple(p[:2]) for p in routes[k]]; routes[k] = route(routes[k]); b = routes[k]
    mt = lambda P: sorted((round(abs(turn(*t)), 1) for t in zip(P, P[1:], P[2:])), reverse=True)[:6]
    print('ルート', k, len(a), '→', len(b), '急な折れ', mt(a), '→', mt(b))
print('一緒に動かした物 [数, 最大m]', stat)
if not DRY:
    d['smoothRoads'] = 1
    FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':'))); LAMPS.write_text(json.dumps(lamps, separators=(',', ':'))); ROUTES.write_text(json.dumps(routes, separators=(',', ':')))
