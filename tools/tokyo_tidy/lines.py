"""車線の線をまとめて引く: つながった道を 1 本の通りにして、中央線(黄色の二重線)・車線の破線・外側線を作る → map/nihonbashi-tidy.json の lines
順番: treesize.py のあと、bake.py の前。道・歩道・横断歩道・停止線を変えたらやり直す。何度実行しても同じ
線を切るのは: 横断歩道・停止線から交差点の終わりまで、同じくらい以上の大きさの道と交わる所、となりに分離帯や歩道がある所。細い横道では切らない
lines: [種類(0 白の破線の 1 本, 1 外側線, 2 黄), [x, z, x, z, …]]"""
import sys
from collections import defaultdict
from common import *
from carriage import Rays
from scipy.spatial import cKDTree
from scipy.ndimage import median_filter, uniform_filter1d, minimum_filter1d, maximum_filter1d
C, T, S = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'), load('nihonbashi-signals.json')
drop = set(T['drop']); R = C['roads']; KIND = {'trunk': 6, 'primary': 5, 'secondary': 4, 'tertiary': 3, 'unclassified': 2, 'residential': 1}
for k, (pts, _) in T['roadPts'].items(): R[int(k)]['pts'] = pts
use = [i for i, r in enumerate(R) if i not in drop and r['kind'] in KIND and len(r['pts']) > 1 and cum(r['pts'])[-1] > .5]
ed, quiet = T['edges'], T['quiet']
# ---- 通り: 端どうしが まっすぐつながる道を 1 本に ----
at = defaultdict(list); key = lambda p: (round(p[0] * 2), round(p[1] * 2))
def head(i, e):   # 端 e(0 始め, 1 終わり)から外へ向く向き
    p = np.array(R[i]['pts'], float); p = p if e else p[::-1]; s = cum(p); q = np.array([np.interp(max(0, s[-1] - 8), s, p[:, k]) for k in (0, 1)]); v = p[-1] - q; return v / max(np.hypot(*v), 1e-9)
for i in use:
    for e in (0, 1): at[key(R[i]['pts'][-1 if e else 0])].append((i, e))
link = {}; pairs = []
for l in at.values():
    for a in range(len(l)):
        for b in range(a + 1, len(l)):
            (i, e), (j, f) = l[a], l[b]
            if i == j or R[i]['oneway'] != R[j]['oneway'] or (R[i]['oneway'] and e == f): continue
            c = -float(head(i, e) @ head(j, f)); 
            if c < .77: continue
            pairs.append((math.degrees(math.acos(min(1, c))) + 9 * abs(KIND[R[i]['kind']] - KIND[R[j]['kind']]) + 4 * abs(R[i]['lanes'] - R[j]['lanes']) + (8 if R[i].get('name') != R[j].get('name') else 0), (i, e), (j, f)))
for _, a, b in sorted(pairs):
    if a not in link and b not in link: link[a] = b; link[b] = a
seen, strokes = set(), []
for i in use:
    if i in seen: continue
    cur, chain = (i, 0), None
    guard = 0
    while cur in link and guard < 900:   # いちばん手前まで戻る
        j, f = link[cur]; cur = (j, 1 - f); guard += 1
        if j == i: break
    i0, e0 = cur; chain = []; cur = (i0, 1 - e0)
    while True:
        j, e = cur; 
        if j in seen: break
        seen.add(j); chain.append((j, e == 1))   # True: 点の順のまま
        if cur not in link: break
        k, f = link[cur]; cur = (k, 1 - f)
    strokes.append(chain)
# ---- 1m ごとの断面 ----
poly = lambda w: shape(w['o'], w.get('h')); walkP = [poly(w) for w in T['pwalk'] + (T.get('fill') or [])]; med = []
for (x, z, a, l, w), h in zip(C['medians'], C['medianH']):
    if h and h[0]: t = np.array([math.sin(a), math.cos(a)]); n = np.array([t[1], -t[0]]); c = np.array([x, z]); med.append(Polygon([c + t * l / 2 + n * w / 2, c + t * l / 2 - n * w / 2, c - t * l / 2 - n * w / 2, c - t * l / 2 + n * w / 2]))
solid = [g for g in walkP + med + [poly(b) for b in T['beds']] if not g.is_empty]; ST = STRtree(solid); wall = Rays(unary_union(solid).boundary)
road = unary_union([poly(w) for w in T['carriage']] + [LineString(R[i]['pts']).buffer(width(R[i]) / 2 + .3, cap_style='flat') for i in use if R[i]['bridge']]).buffer(2.5).buffer(-2.5); shapely.prepare(road)
cw = [Polygon([np.array([x, z]) + np.array([math.sin(a), math.cos(a)]) * u * (D / 2 + .5) + np.array([math.cos(a), -math.sin(a)]) * v * (W / 2 + .6) for u, v in ((-1, -1), (-1, 1), (1, 1), (1, -1))]) for x, z, a, W, D in T['crosswalks']]
clear = [Polygon([np.array([x, z]) + np.array([math.sin(a), math.cos(a)]) * u + np.array([math.cos(a), -math.sin(a)]) * v * h for u, v in ((-.6, -1), (-.6, 1), (l, 1), (l, -1))]) for x, z, a, h, l in S['clear']]
stopl = [Polygon([np.array([x, z]) + np.array([math.sin(a), math.cos(a)]) * u * .75 + np.array([math.cos(a), -math.sin(a)]) * v * (l / 2 + .4) for u, v in ((-1, -1), (-1, 1), (1, 1), (1, -1))]) for x, z, a, l in T['stoplines'] + S['lines']]
NO = STRtree(cw + clear + stopl); CW, CL = STRtree(cw), STRtree(clear); inside = lambda tree, p: (lambda o: (o.__setitem__(tree.query(shapely.points(p), predicate='intersects')[0], True), o)[1])(np.zeros(len(p), bool))
def smooth(v, m=15, a=9): return uniform_filter1d(median_filter(v, m, mode='nearest'), a, mode='nearest') if len(v) > 3 else v
def runs(ok): 
    e = np.flatnonzero(np.diff(np.concatenate([[0], ok.astype(int), [0]]))); return list(zip(e[::2], e[1::2]))
class St: pass
G = []
for chain in strokes:
    p, src, u = [], [], St()
    for j, fwd in chain:
        q, s = resample(R[j]['pts'], 1.0); L = s[-1]; q = q if fwd else q[::-1]; s = s if fwd else s[::-1]
        for a, b in zip(q, s):
            if p and np.hypot(*(a - p[-1])) < .3: continue
            p.append(a); src.append((j, b, fwd, L))
    if len(p) < 4: continue
    p = np.array(p); d = np.gradient(p, axis=0); d = np.stack([uniform_filter1d(d[:, k], 7, mode='nearest') for k in (0, 1)], 1); d /= np.maximum(np.hypot(*d.T), 1e-9)[:, None]; n = np.stack([d[:, 1], -d[:, 0]], 1)
    lo, hi, lanes, br = np.full(len(p), np.nan), np.full(len(p), np.nan), np.zeros(len(p)), np.zeros(len(p), bool)
    for k, (j, b, fwd, L) in enumerate(src):
        e = ed.get(str(j)); lanes[k] = R[j]['lanes']
        if e: r, l = np.interp(b, e[0], e[1]) if e[5] or L > 60 else np.nan, np.interp(b, e[0], e[2]) if e[6] or L > 60 else np.nan; lo[k], hi[k] = (r, l) if fwd else (l, r)
        br[k] = any(x <= b <= y for x, y in quiet.get(str(j)) or [])
    half = np.array([width(R[j]) / 2 for j, *_ in src]); a, b = wall.hit(p, -n, 16), wall.hit(p, n, 16)
    for v, w in ((lo, a), (hi, b)):   # 測ったふちがない道: 縁石までの距離、なければ道の幅
        m = np.isnan(v); ok = np.flatnonzero(~m)
        for x, y in runs(m):   # 前後が測れている短い区間は、前後をつなぐ
            if y - x < 70 and x and y < len(v): v[x:y] = np.interp(np.arange(x, y), ok, v[ok])
        m = np.isnan(v); near = np.abs(w - half) < 2.2; v[m & near] = w[m & near]; m = np.isnan(v); v[m] = half[m]
    for v in (lo, hi):   # 横道や車寄せの口で外へふくらんだ所(40m まで・2.4m まで)は、ならす
        o = maximum_filter1d(minimum_filter1d(v, 41, mode='nearest'), 41, mode='nearest'); v[:] = np.where(v - o < 2.4, o, v)
    u.p, u.d, u.n, u.lo, u.hi, u.br = p, d, n, smooth(lo), smooth(hi), br; u.one = R[chain[0][0]]['oneway']; u.kind = max(KIND[R[j]['kind']] for j, _ in chain)
    # 短い区間だけ車線の数が違う所は、前後にそろえる
    u.lanes = median_filter(lanes, 41, mode='nearest') if len(lanes) > 41 else np.full(len(p), np.median(lanes)); w = u.lo + u.hi; u.lanes = np.maximum(1, np.minimum(u.lanes, np.floor(w / 2.4))); u.s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(p, axis=0).T))])
    G.append(u)
near_solid = lambda q, r: (lambda o: (o.__setitem__(ST.query(shapely.points(q), predicate='dwithin', distance=r)[0], True), o)[1])(np.zeros(len(q), bool))
vote = lambda b, k=9: uniform_filter1d(b.astype(float), k, mode='nearest') > .5
for g in G: g.R, g.L = g.p - g.n * g.lo[:, None], g.p + g.n * g.hi[:, None]; g.kr, g.kl = vote(near_solid(g.R, .9)), vote(near_solid(g.L, .9)); g.w = g.lo + g.hi; g.er, g.el = [uniform_filter1d(v.astype(float), 61, mode='nearest') > .3 for v in (g.kr, g.kl)]
# ---- 対向どうし(上下線)を組にする ----
one = [k for k, g in enumerate(G) if g.one]; own = np.concatenate([np.full(len(G[k].p), k) for k in one]); idx = np.concatenate([np.arange(len(G[k].p)) for k in one]); RR = np.concatenate([G[k].R for k in one]); DD = np.concatenate([G[k].d for k in one]); tree = cKDTree(RR)
for k in one:
    g = G[k]; g.mate = np.full(len(g.p), -1); g.mi = np.full(len(g.p), -1); dist, nn = tree.query(g.R, 40, distance_upper_bound=7)
    for i in range(len(g.p)):
        for D, j in zip(dist[i], nn[i]):
            if not np.isfinite(D): break
            if own[j] != k and DD[j] @ g.d[i] < -.9: g.mate[i], g.mi[i] = own[j], idx[j]; break
for k in one:   # 相手が少しの間だけ見つからない所(60m まで)は、前後からつなぐ
    g = G[k]; g.fill = np.zeros(len(g.p), bool); m = g.mate >= 0; e = np.flatnonzero(np.diff(np.concatenate([[1], (~m).astype(int) * 0 + m.astype(int), [1]]))); 
    for a, b in zip(e[::2], e[1::2]):
        if 0 < a and b < len(m) and b - a <= 60 and g.mate[a - 1] == g.mate[b]: g.fill[a:b] = True; g.mate[a:b] = g.mate[b]; g.mi[a:b] = np.round(np.interp(np.arange(a, b), [a - 1, b], [g.mi[a - 1], g.mi[b]])).astype(int)
for g in G: g.tot = g.w.copy()
for k in one:
    g = G[k]; m = g.mate >= 0; g.tot[m] += [G[a].w[b] for a, b in zip(g.mate[m], g.mi[m])]
# ---- 線を切る所 ---- 交わる相手の道の帯(1m ごとの四角)
cells, meta = [], []
for k, g in enumerate(G):
    for i in range(0, len(g.p) - 1, 2):
        j = min(i + 2, len(g.p) - 1); cells.append(shapely.MultiPoint([g.R[i], g.R[j], g.L[j], g.L[i]]).convex_hull); meta.append((k, i))
CT = STRtree(cells); mk, mi = np.array([m[0] for m in meta]), np.array([m[1] for m in meta])
def crossing(k, q, D=1.2):   # q: 線の点(断面ごと)。[切る, 細い横道の口の中]
    g = G[k]; cut, mouth = np.zeros(len(q), bool), np.zeros(len(q), bool); a, b = CT.query(shapely.points(q), predicate='dwithin', distance=D)
    for i, c in zip(a, b):
        o = mk[c]
        if o == k: continue
        h = G[o]; j = mi[c]; dot = abs(h.d[j] @ g.d[i])
        if g.one and g.mate[i] == o: continue
        if dot < .82:
            if h.tot[j] >= g.tot[i] * .62 and not (h.kind < g.kind and h.tot[j] < g.tot[i] * .85): cut[i] = True
            elif h.kind >= 2 or h.w[j] > 5: mouth[i] = True
        elif shapely.contains_xy(cells[c], *q[i]) and (h.kind, h.tot[j], -o) > (g.kind, g.tot[i], -k): cut[i] = True   # ほぼ平行に重なる道: 大きい方の線だけ
    return cut, mouth
def stops(k, q, extra=None):   # 引ける所
    g = G[k]; cut, mouth = crossing(k, q); hard = inside(NO, q) | g.br | (extra if extra is not None else False); bad = hard | cut
    for a, b in runs(mouth):   # 横断歩道の先の交差点は、口の終わりまで切る
        if hard[a:b].any(): bad[a:b] = True
    ok = ~bad & shapely.contains_xy(road, q[:, 0], q[:, 1])
    for a, b in runs(~ok):     # 3m までの切れ目で、横断歩道や交差点でない所はつなぐ
        if a and b < len(ok) and b - a <= 4 and not bad[a:b].any(): ok[a:b] = True
    return ok
out = []; stat = defaultdict(float)
def line(kind, q):
    if len(q) < 2: return
    keep = [0]   # まっすぐな所の点を省く
    s = LineString(q).simplify(.02); out.append([kind, [round(float(v), 2) for c in s.coords for v in c]]); stat[kind] += s.length
def dashes(q):
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(q, axis=0).T))]); L = s[-1]; at_ = lambda a, b: np.array([[np.interp(t, s, q[:, k]) for k in (0, 1)] for t in [a, *s[(s > a) & (s < b)], b]])
    if L < 7: return
    if L < 10: m = min(L, 5); line(0, at_((L - m) / 2, (L + m) / 2)); return
    n = max(1, round((L - 5) / 10)); step = (L - 5) / n
    for i in range(n + 1): line(0, at_(i * step, i * step + 5))
# ---- 中央線(上下線の間) ---- 2 本の道の境の真ん中に、黄色を 2 本そろえて。先に位置を決め、車線もそれに合わせる
def straighten(off, p, n, a, b):   # 分離帯から分離帯まで: ふちの測り方のゆれで曲がっている所を、まっすぐに
    c = p[a:b] + n[a:b] * off[a:b, None]
    if len(c) < 12: return
    s = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(c, axis=0).T))]); W = 90   # 長い通りは、約 90m ごとの点をなめらかにつなぐ
    t = np.linspace(0, s[-1], max(2, round(s[-1] / W) + 1)); w = np.exp(-.5 * ((s[None] - t[:, None]) / (W / 6)) ** 2); w[0] = np.exp(-.5 * (s / 3) ** 2); w[-1] = np.exp(-.5 * ((s - s[-1]) / 3) ** 2); w /= w.sum(1)[:, None]
    base = off[a:b]; k = w @ base; new = np.interp(s, t, k); road_turn = np.abs(new - base)
    off[a:b] = np.where(road_turn < 2.2, new, base); off[a:b] = uniform_filter1d(off[a:b], 9, mode='nearest')
centers = []
for k in one:
    g = G[k]; m = np.array([a >= 0 and (k < a) for a in g.mate])
    if not m.any(): continue
    j = np.array([G[a].R[b] if a >= 0 else [np.nan] * 2 for a, b in zip(g.mate, g.mi)]); c = np.where(m[:, None], (g.R + j) / 2, g.R); off = np.einsum('ij,ij->i', c - g.p, g.n)
    for a, b in runs(g.fill & m):   # つないだ所は、前後の位置をまっすぐ結ぶ
        if a and b < len(off): q = c[a - 1] + (c[b] - c[a - 1]) * ((g.s[a:b] - g.s[a - 1]) / (g.s[b] - g.s[a - 1]))[:, None]; off[a:b] = np.einsum('ij,ij->i', q - g.p[a:b], g.n[a:b])
    for a, b in runs(m):
        off[a:b] = smooth(off[a:b], 15, 21); isl = near_solid(g.p[a:b] + g.n[a:b] * off[a:b, None], .2)
        for x, y in runs(~isl): straighten(off, g.p, g.n, a + x, a + y)
    c = g.p + g.n * off[:, None]; g.lo[m] = -off[m]; centers.append((k, m, off, c))
    for a in set(g.mate[m]):   # 相手の道の右のふちも、同じ線に
        h = G[a]; q = c[m & (g.mate == a)]; dist, nn = cKDTree(q).query(h.p, distance_upper_bound=30); gap = np.abs(np.einsum('ij,ij->i', h.p - q[nn % len(q)], h.d)); hit = np.isfinite(dist) & (gap < 3); h.lo[hit] = np.einsum('ij,ij->i', h.p[hit] - q[nn[hit]], h.n[hit])
for k in one: G[k].lo = np.maximum(1.2, smooth(G[k].lo, 9, 21))
isle = Rays(unary_union(med + [poly(b) for b in T['beds']]).boundary)
for g in G:   # 盛り上がった分離帯・植え込みがある所は、その手前まで
    for v, sg in ((g.lo, -1), (g.hi, 1)):
        h = isle.hit(g.p, g.n * sg, 18); hit = (h < v + .3) & (h > 1.6); v[hit] = np.minimum(v[hit], h[hit])
        for r in (range(1, len(v)), range(len(v) - 2, -1, -1)):   # 分離帯のはしへ向かって、ゆるやかに寄る(14m で 1m)
            for i in r: j = i - 1 if r.step > 0 else i + 1; v[i] = min(v[i], v[j] + .07 * abs(g.s[i] - g.s[j]))
        v[:] = uniform_filter1d(v, 9, mode='nearest')
for k, m, off, c in centers:
    g = G[k]; cut, mouth = crossing(k, c, 6); solid2 = near_solid(c, .45)
    A = g.br | inside(CL, c + g.n * 1.2); B = np.array([a >= 0 and bool(G[a].br[b]) for a, b in zip(g.mate, g.mi)]) | inside(CL, c - g.n * 1.2); X = inside(CW, c) | cut
    bad = A | B | X
    for a, b in runs(A | B | X):   # 両側に停止線や横断歩道がある、つながった切れ目 = 大きい交差点
        if A[a:b].any() and B[a:b].any(): X[a:b] = True
    bad = A | B | X
    for a, b in runs(bad):   # 片側だけの停止線・横断歩道(T 字路)では切らない。両側とも切れる所・道と交わる所は切る
        if a and b < len(bad) and not (X[a:b].any() or (A & B)[a:b].any()): bad[a:b] = False
    for a, b in runs(mouth):
        if (A & B | X)[a:b].any(): bad[a:b] = True
    ok = m & ~bad & ~solid2 & shapely.contains_xy(road, c[:, 0], c[:, 1])
    for a, b in runs(~ok):
        if a and b < len(ok) and b - a <= 6 and not (bad | solid2)[a:b].any(): ok[a:b] = True
    g.why = dict(m=m, A=A, B=B, X=X, cut=cut, solid=solid2, ok=ok, c=c)
    for a, b in runs(ok):
        if g.s[b - 1] - g.s[a] < 10: continue
        for sd in (-.22, .22): line(2, g.p[a:b] + g.n[a:b] * (off[a:b] + sd)[:, None])
for k, g in enumerate(G):
    paired = uniform_filter1d((g.mate >= 0).astype(float), 41, mode='nearest') > .2 if g.one else np.zeros(len(g.p), bool)
    # 外側線: 縁石のない側だけ
    for sd, kerb, e, skip in ((-1, g.kr | g.er, g.lo, paired), (1, g.kl | g.el, g.hi, None)):
        q = g.p + g.n * (sd * (e - .3))[:, None]; ok = stops(k, q) & ~kerb & (~skip if skip is not None else True)
        for a, b in runs(ok):
            if g.s[b - 1] - g.s[a] >= 12: line(1, q[a:b])
    # 車線
    lo, hi = -g.lo + np.where(g.kr, .15, .25), g.hi - np.where(g.kl, .15, .3)
    for N in sorted(set(g.lanes.astype(int))):
        for j in range(1, N):
            q = g.p + g.n * (lo + (hi - lo) * j / N)[:, None]; ok = stops(k, q) & (g.lanes.astype(int) == N); center = not g.one and N >= 4 and j == N // 2
            for a, b in runs(ok):
                if center:
                    if g.s[b - 1] - g.s[a] >= 10: [line(2, q[a:b] + g.n[a:b] * v) for v in (-.22, .22)]
                else: dashes(q[a:b])
if '--why' in sys.argv:   # 調べもの: その点の中央線が切れる理由
    q = np.array(json.loads(sys.argv[sys.argv.index('--why') + 1]))
    for k, m, off, c in centers:
        d = np.hypot(*(c - q).T); i = d.argmin()
        if d[i] < 8: w = G[k].why; print(k, 'mate', G[k].mate[i], [(int(G[k].s[t]), ''.join(n if w[n][t] else '-' for n in ('m', 'A', 'B', 'X', 'cut', 'solid', 'ok'))) for t in range(max(0, i - 30), min(len(d), i + 30), 3)])
T['lines'] = out; (ROOT / 'map/nihonbashi-tidy.json').write_text(json.dumps(T, ensure_ascii=False, separators=(',', ':')))
print('通り', len(G), '線', len(out), {('白の破線', '外側線', '黄')[k]: round(v) for k, v in stat.items()})
