# 千代橋・新金橋・新富橋: 高速に切られて消えていた橋。道と歩道を上に通し、首都高をその下へ下げる(新場橋は shinba.py)
# 順番: shinba.py のあと、waterlook → bake の前。もう入っていれば何もしない
import json, math
from pathlib import Path
from shapely.geometry import Polygon, LineString, Point
from shapely.ops import unary_union
from shapely.prepared import prep
ROOT = Path(__file__).resolve().parents[2]; F = lambda n: ROOT / f'map/nihonbashi-{n}.json'
load = lambda n: json.loads(F(n).read_text()); save = lambda n, d: F(n).write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
DEEP, SLAB = -5.2, .6; r2 = lambda v: round(v, 2)
C, T = load('city'), load('tidy'); H = C['highways']
if C.get('bridges3') and T.get('bridges3'): raise SystemExit('もう入っています')
poly = lambda w: Polygon(w['o'], [h for h in w.get('h') or [] if len(h) > 2]).buffer(0)
key = lambda q: (round(q[0]), round(q[2]))
def end(h, a, b): return {key(h['p'][0]), key(h['p'][-1])} == {a, b}
def edges(h):   # 帯の左右のふち
    p = h['p']; L, R = [], []
    for i in range(len(p)):
        a, c = p[max(i - 1, 0)], p[min(i + 1, len(p) - 1)]; ex, ez = c[0] - a[0], c[2] - a[2]; e = math.hypot(ex, ez) or 1; nx, nz = -ez / e, ex / e
        L.append((p[i][0] - nx * h['wl'][i], p[i][2] - nz * h['wl'][i])); R.append((p[i][0] + nx * h['wr'][i], p[i][2] + nz * h['wr'][i]))
    return L, R
def run(h): s = [0]; [s.append(s[-1] + math.dist((a[0], a[2]), (b[0], b[2]))) for a, b in zip(h['p'], h['p'][1:])]; return s
ease = lambda u: (lambda v: .5 * v + .5 * v * v * (3 - 2 * v))(max(0, min(1, u)))
# ---- 橋の形 ---- (道の軸, 橋の始まり, 終わり, 始まり側の車道と歩道のふち, 終わり側)。ふちは となりの道の実際の幅
R = lambda n: [r for r in C['roads'] if r.get('name') == n]
def axis(n):
    P = [r['pts'] for r in R(n) if r['bridge'] or n in done]
    return (P[0][0], P[0][-1]) if len(P) == 1 else tuple(((P[0][i][0] + P[1][j][0]) / 2, (P[0][i][1] + P[1][j][1]) / 2) for i, j in ((0, -1), (-1, 0)))
done = set()
SPEC = {'千代橋': (-.5, 29.5, (-14.7, -10.3, 8.2, 14.1), (-14.3, -9.5, 9.0, 14.6), (7.9, 8.07)), '新金橋': (-1.5, 31.5, (-7.8, -5.1, 6.0, 9.0), (-8.0, -5.4, 5.4, 9.0), (10.8,)), '新富橋': (-2.5, 35.5, (-4.6, -2.1, 2.1, 5.6), (-5.4, -1.4, 2.8, 5.4), (4.1,))}
decks = []
for n, (s0, s1, A, B, ws) in SPEC.items():
    a, b = axis(n); L = math.dist(a, b); d = ((b[0] - a[0]) / L, (b[1] - a[1]) / L); N = (-d[1], d[0]); at = lambda s, o, a=a, d=d, N=N: (a[0] + d[0] * s + N[0] * o, a[1] + d[1] * s + N[1] * o)
    quad = lambda i, j: Polygon([at(s0, A[i]), at(s1, B[i]), at(s1, B[j]), at(s0, A[j])])
    decks.append({'n': n, 'all': quad(0, 3), 'road': quad(1, 2), 'long': [(at(s0, A[0]), at(s1, B[0])), (at(s0, A[3]), at(s1, B[3]))], 'at': at, 's': (s0, s1), 'A': A, 'B': B})
    for r, w in zip(R(n), ws): r['w'] = w; r['bridge'] = False; r.pop('pair', None)
# ---- 高速の深さ ---- 本線は橋の前後をまとめて下げ、出入り口の坂はなだらかに
near = lambda h, x, z, d: LineString([(q[0], q[2]) for q in h['p']]).distance(Point(x, z)) < d
def sink(h, w):   # w(i, s): 0〜1、1 の所は DEEP まで
    s = run(h)
    for i, q in enumerate(h['p']):
        u = w(q, s[i], s[-1])
        if q[1] > DEEP: q[1] = r2(q[1] + (DEEP - q[1]) * u)
for h in H:
    e = {key(h['p'][0]), key(h['p'][-1])}; link = h['link']
    if (251, 138) in e or (262, 143) in e or (236, 313) in e or ({(173, 488), (221, 315)} == e): sink(h, lambda q, s, L: 1)   # 宝町〜三吉橋の本線: 全部の区間を同じ深さに
    elif e == {(232, 295), (211, 380)}: ent = h   # 新金橋から入る坂
    elif e == {(211, 380), (181, 497)}: sink(h, lambda q, s, L: 1)
    elif e == {(207, 352), (226, 248)}: ext = h   # 新金橋の下をくぐって北へ登る坂
    elif e == {(-487, 1312), (-243, 1042)} or e == {(-236, 1047), (-482, 1318)}: sink(h, lambda q, s, L: ease((130 - abs(math.dist((q[0], q[2]), (-355, 1157)))) / 110))
    elif e == {(-265, 1089), (-421, 1246)}: sink(h, lambda q, s, L: ease((math.dist((q[0], q[2]), (-265, 1089))) / 80))
D = {d['n']: d for d in decks}; K = D['新金橋']['all']
# 入る坂: 橋の南のふちから始めて、下の線の深さまで
l = LineString([(q[0], q[2]) for q in ent['p']]); cutat = max(l.project(g) for g in [Point(c) for c in getattr(l.intersection(K), 'coords', [])] or [Point(l.coords[0])]); s = run(ent)
def slice_(h, s, t):
    i = max(j for j in range(len(s)) if s[j] <= t); i = min(i, len(s) - 2); u = (t - s[i]) / (s[i + 1] - s[i]); mix = lambda a, b: a + (b - a) * u
    h['p'] = [[r2(mix(x, y)) for x, y in zip(h['p'][i], h['p'][i + 1])]] + h['p'][i + 1:]
    for k in ('wl', 'wr'): h[k] = [r2(mix(h[k][i], h[k][i + 1]))] + h[k][i + 1:]
    h['wm'] = h['wm'][i:]
slice_(ent, s, cutat); s = run(ent)
for i, q in enumerate(ent['p']): q[1] = r2(-.21 + (DEEP + .21) * ease(s[i] / s[-1]))
# 出る坂: 橋の下は浅め(桁の下 3.5m)、北のふちから地面まで
l = LineString([(q[0], q[2]) for q in ext['p']]); I = l.intersection(K); t0, t1 = sorted((l.project(Point(I.coords[0])), l.project(Point(I.coords[-1])))); s = run(ext); up = t1 - 1
for i, q in enumerate(ext['p']): q[1] = r2(DEEP + (-4.35 - DEEP) * max(0, min(1, (s[i]) / t0)) if s[i] <= up else -4.35 + (4.35 - .21) * (s[i] - up) / (s[-1] - up))
print('出る坂: 橋から地面まで', r2(s[-1] - up), 'm', round((4.35 - .21) / (s[-1] - up) * 100, 1), '%  入る坂', r2(run(ent)[-1]), 'm')
# ---- 橋の下 ---- 帯の真ん中・左・右の線が橋のふちを横切る所で切り、左右べつべつに印(u: 1 左, 2 右)
for h in H:
    if 'u' in h: h['u'] = [3 if v else 0 for v in h['u']]
    for dk in decks:
        g = dk['all']; q = h['p']
        if min(a[1] for a in q) > -1 or LineString([(a[0], a[2]) for a in q]).distance(g) > 12: continue
        L, Rr = edges(h); out = {k: [] for k in ('p', 'wl', 'wr', 'wm')}; u = []; old = h.get('u') or [0] * (len(q) - 1)
        for i in range(len(q)):
            for k in out: out[k].append(h[k][i])
            if i + 1 == len(q): break
            ts = [0, 1]
            for a, b in (((q[i][0], q[i][2]), (q[i + 1][0], q[i + 1][2])), (L[i], L[i + 1]), (Rr[i], Rr[i + 1])):
                sg = LineString([a, b]); X = sg.intersection(g.exterior)
                ts += [sg.project(c) / sg.length for c in ([X] if X.geom_type == 'Point' else getattr(X, 'geoms', [])) if c.geom_type == 'Point']
            ts = sorted(ts); cuts = [ts[0]]; [cuts.append(t) for t in ts[1:] if t - cuts[-1] > .004]; cuts[-1] = 1
            for a, b in zip(cuts, cuts[1:]):
                m = (a + b) / 2; pt = lambda E: Point(E[i][0] + (E[i + 1][0] - E[i][0]) * m, E[i][1] + (E[i + 1][1] - E[i][1]) * m); u.append(old[i] | (1 if g.contains(pt(L)) else 0) | (2 if g.contains(pt(Rr)) else 0))
                if b < 1:
                    out['p'].append([round(q[i][k] + (q[i + 1][k] - q[i][k]) * b, 3) for k in range(3)]); [out[k].append(r2(h[k][i] * (1 - b) + h[k][i + 1] * b)) for k in ('wl', 'wr')]; out['wm'].append(h['wm'][i] & h['wm'][i + 1])
        if any(v != o for v, o in zip(u, old)) or len(u) != len(old): h.update(out); h['u'] = u; print(dk['n'], '下の区間', sum(1 for v in u if v), '深さ', [max((p[1] for p, v in zip(h['p'], u) if v), default=None)])
C['decks'] = C['decks'][:1] + [{'o': [[r2(v) for v in a] for a in dk['all'].exterior.coords[:-1]], 'y': -SLAB} for dk in decks]
C['pjunc'] = [o for o in C['pjunc'] if not any(d['all'].intersection(Polygon(o).buffer(0)).area > .8 * d['all'].area for d in decks)]   # 橋の全体を交差点あつかいにしていた所(車線の線が消える)
C['bridges3'] = 1; save('city', C)
# ---- 車道・歩道・手すり ----
put = lambda g, small=.4: [{'o': [[r2(v) for v in a] for a in k.simplify(.02).exterior.coords[:-1]], 'h': [[[r2(v) for v in a] for a in r.coords[:-1]] for r in k.interiors]} for k in getattr(g, 'geoms', [g]) if k.geom_type == 'Polygon' and k.area > small]
def cut(L, g):
    o = []
    for w in L: p = poly(w); o += put(p.difference(g)) if p.intersects(g) else [w]
    return o
slopes = [Polygon(a + b[::-1]).buffer(0) for a, b in (edges(ent), edges(ext))]
for dk in decks:   # 橋の上は、前からある切れはしをどけて敷き直す
    T['carriage'] = cut(T['carriage'], dk['all']); T['pwalk'] = cut(T['pwalk'], dk['all']); T['walkTop'] = cut(T['walkTop'], dk['all']); T['beds'] = cut(T['beds'], dk['all']); T['fill'] = cut(T.get('fill') or [], dk['all'])
    # 橋のすぐ先の車道の真ん中に残った、歩道の切れはし
    q, (s0, s1), (a1, a2), (b1, b2) = dk['at'], dk['s'], dk['A'][1:3], dk['B'][1:3]; tail = unary_union([Polygon([q(s1 - .2, b1 + .9), q(s1 + 7, b1 + 1.2), q(s1 + 7, b2 - 1.2), q(s1 - .2, b2 - .9)]), Polygon([q(s0 + .2, a1 + .9), q(s0 - 7, a1 + 1.2), q(s0 - 7, a2 - 1.2), q(s0 + .2, a2 - .9)])])
    for k in ('pwalk', 'walkTop', 'fill'): T[k] = cut(T[k], tail)
    T['carriage'] += put(tail.difference(unary_union([poly(w) for w in T['carriage'] if poly(w).intersects(tail)]).buffer(-.03)))
    T['carriage'] += put(dk['road'].buffer(.03)); T['pwalk'] += put(dk['all'].difference(dk['road'].buffer(.02, join_style='mitre')).buffer(-.03, join_style='mitre').buffer(.05, join_style='mitre'), 1)
    for a, b in dk['long']:
        l = LineString([a, b]).difference(unary_union(slopes[:1]).buffer(.3)) if dk['n'] == '新金橋' else LineString([a, b]); T['rails'] += [[0, [[r2(v) for v in p] for p in k.coords]] for k in getattr(l, 'geoms', [l]) if k.length > 1]
for g in slopes:
    T['carriage'] = cut(T['carriage'], g.difference(K)); T['pwalk'] = cut(T['pwalk'], g.difference(K)); T['walkTop'] = cut(T['walkTop'], g.difference(K)); T['beds'] = cut(T['beds'], g.difference(K))
# 高速の中・橋の車道の上にある木・灯・人・駐車・柵をなくす
sunk = []
for h in H:
    if min(q[1] for q in h['p']) > -.3: continue
    L, Rr = edges(h); sunk += [Polygon([L[i], L[i + 1], Rr[i + 1], Rr[i]]).buffer(0) for i in range(len(L) - 1) if min(h['p'][i][1], h['p'][i + 1][1]) < -.1]
sunk = unary_union(sunk); over = unary_union([poly(d) for d in C['decks']]); bad = prep(unary_union([sunk.difference(over).buffer(-.2)] + [d['road'] for d in decks] + slopes)); hit = lambda q: bad.contains(Point(q[:2]))
t = T['trees']; Q = [t[i:i + 4] for i in range(0, len(t), 4)]; keep = [q for q in Q if not hit(q)]; T['trees'] = [v for q in keep for v in q]; n = len(T['lamps']); T['lamps'] = [q for q in T['lamps'] if not hit(q)]
m = len(T['fences']); w = unary_union([d['road'] for d in decks] + slopes); T['fences'] = [f for f in T['fences'] if not LineString(f).intersects(w)]
p = load('people'); k = len(p); p = [q for q in p if not hit(q)]; save('people', p); tr = load('traffic'); j = len(tr['park']); tr['park'] = [q for q in tr['park'] if not hit(q)]; save('traffic', tr)
T['bridges3'] = 1; save('tidy', T); print('なくした 木', len(Q) - len(keep), '灯', n - len(T['lamps']), '柵', m - len(T['fences']), '人', k - len(p), '駐車', j - len(tr['park']))
