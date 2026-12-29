"""道の太さが急に変わる所(段・切り欠き・出っぱり・ぎざぎざの縁石)を、ゆるいカーブにならす。普通の交差点の角はそのまま
→ map/nihonbashi-tidy.json・nihonbashi-people.json・nihonbashi-traffic.json(駐車)
順番: toroad.py・onewall.py のあと、bake.py の前。直した所はもう当たらないので、何度実行してもよい。--dry: 書き出さず、一覧だけ /tmp/even.pkl へ"""
import sys, pickle
from common import *
C, T, H, F = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'), load('nihonbashi-people.json'), load('nihonbashi-traffic.json'); drop = set(T['drop'])
poly = lambda q: shape(q['o'], q.get('h')).buffer(0); near = lambda S, L, g: unary_union([L[k] for k in S.query(g)])
road = [poly(q) for q in T['carriage']]; walk = [poly(q) for q in T['pwalk']]; RS, WS = STRtree(road), STRtree(walk)
V = unary_union(road).difference(unary_union(walk)).buffer(-.12, join_style='mitre').buffer(.12, join_style='mitre')
area = Polygon(C['area']).buffer(40); shapely.prepare(area)
deck = [LineString(r['pts']).buffer((r.get('w') or width(r)) / 2 + 5, cap_style='flat') for i, r in enumerate(C['roads']) if (r['bridge'] or 'pair' in r) and i not in drop and len(r['pts']) > 1]; DS = STRtree(deck)
house = [Polygon(b['p']).buffer(0) for b in C['buildings'] if len(b['p']) > 2 and not b.get('y0')]; HS = STRtree(house)
post = [Point(p[:2]).buffer(max(p[3:5]) / 2 + .5) for p in T['piers']] + [Point(p[:2]).buffer(max(p[3:5]) / 2 + .5) for p in T['railPiers']]; PS = STRtree(post)
way = [LineString(np.reshape(l[0], (-1, 2))) for g in F['segs'] for l in g[1] if len(l[0]) >= 4]; YS = STRtree(way)
mid = [LineString(r['pts']).buffer(max(.6, min(1.5, width(r) / 2 - 1))) for i, r in enumerate(C['roads']) if i not in drop and len(r['pts']) > 1]; MS = STRtree(mid); MB = STRtree([LineString(r['pts']).buffer(1.5) for i, r in enumerate(C['roads']) if i not in drop and len(r['pts']) > 1 and r['kind'] != 'service']);   # MB: 出っぱりを埋める所では、車寄せなどの切れはしは数えない
shapely.prepare(V)
def narrow(fi, new, p):
    """埋めたあと、道の側に 2.6m の幅が残らない所"""
    d = np.gradient(new, axis=0); n = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(np.hypot(*d.T), 1e-9)[:, None]; bad = 0; m = 0; g = fi.buffer(.05)
    for c, k in list(zip(new, n))[1:-1]:
        side = [sg for sg in (1, -1) if g.contains(Point(c + k * sg * .25))]
        if len(side) == 1: m += 1; bad += any(not V.contains(Point(c - k * side[0] * r)) for r in (1, 1.8, 2.6))
    return bad > .15 * max(m, 1)
stripe = [LineString(np.reshape(l, (-1, 2))) for _, l in T['lines']]
soft = lambda t: t * t * (3 - 2 * t); unit = lambda v: v / max(np.hypot(*v), 1e-9)

def events(q):
    """輪 q のうち、前後の線が平行のまま横へずれている所 [(始まりの道のり, 終わりの道のり, ずれ)]"""
    d = np.roll(q, -1, 0) - q; L = np.hypot(*d.T); u = d / L[:, None]; s = np.concatenate([[0], np.cumsum(L)]); n = len(q); tot = s[-1]
    at = lambda t: (lambda t, i: q[i] + u[i] * (t - s[i]))(t % tot, min(n - 1, int(np.searchsorted(s, t % tot, 'right') - 1)))
    ev = []; i = 0
    if tot < 24: return s, at, ev
    turn = lambda i: abs((math.degrees(math.atan2(*u[i % n][::-1]) - math.atan2(*u[i % n - 1][::-1])) + 180) % 360 - 180)
    while i < n:
        if turn(i) < 16: i += 1; continue
        best = None
        for ln in range(0, 14):   # この折れ目から始まり、長さ 24m・行き帰り 16m までで、もとの向きに戻る所
            j = i + ln; e = s[(j) % n] + L[j % n] + (tot if j >= n else 0); span = e - s[i]
            if span > 24 or span > tot * .4: break
            a0, a1, b0, b1 = at(s[i] - 5), at(s[i] - .02), at(e + .02), at(e + 5); x, y = a1 - a0, b1 - b0
            if np.hypot(*x) < 4.7 or np.hypot(*y) < 4.7: continue
            x, y = unit(x), unit(y)
            if x @ y < .95: continue
            m = unit(x + y); k = np.array([-m[1], m[0]]); g = b0 - a1; off, along = g @ k, g @ m
            deep = max(abs((at(s[i] + span * t) - a1) @ k) for t in np.linspace(0, 1, 9)); 
            if along < -1.5 or along > 16 or deep > 7.5: continue
            big = abs(off) if abs(off) > .5 else deep if span > along + .5 else 0
            if big < .55: continue
            slope = abs(off) / max(along, .1) if abs(off) > .5 else 9
            if slope < .42 and span < along * 1.12: continue   # もう、ゆるくすり付いている
            best = (s[i], e, off, big); break
        if best: ev.append(best); i = max(i + 1, int(np.searchsorted(s, best[1] - 1e-6)) if best[1] <= tot else n)
        else: i += 1
    return s, at, ev

def straight(at, t, m, side, most):
    """道のり t から side の向きへ、向き m のまま続く長さ(most まで)"""
    r = 0; o = at(t); k = np.array([-m[1], m[0]])
    while r < most:
        p = at(t + side * (r + 1)); w = at(t + side * (r + .01)); v = unit((p - w) * side)
        if v @ m < .9 or abs((p - o) @ k) > .9 + .06 * r: break
        r += 1
    return r

def mend(q):
    s, at, ev = events(q); tot = s[-1]; out = []
    group = []   # 近い段は、ひとつにまとめる
    for e in ev:
        if group and e[0] - group[-1][-1][1] < 4 + 2.5 * max(e[3], group[-1][-1][3]) and e[1] - group[-1][0][0] < 60: group[-1].append(e)
        else: group.append([e])
    for g in group:
        for part in ([g] if len(g) == 1 else [g] + [[e] for e in g]):
            a, b = part[0][0], part[-1][1]; x, y = unit(at(a - .02) - at(a - 5)), unit(at(b + 5) - at(b + .02))
            if x @ y < .93: continue
            m = unit(x + y); k = np.array([-m[1], m[0]]); d = at(b + .02) - at(a - .02); off = d @ k; run = d @ m
            if abs(off) > 8 or run < -1.5: continue
            out.append((a, b, x, y, m, k, off, run, at, tot)); break
    return out

def bend(e, mode):
    """段 e を、長さ need のゆるいカーブに。mode: 0 = まんなか、1 = 前の側だけ、2 = 後ろの側だけ。戻り値: (もとの線, 新しい線)"""
    a, b, x, y, m, k, off, run, at, tot = e; need = max(3, min(24, abs(off) * 5)); lack = max(0, need - run)
    h1, h2 = {0: (lack / 2, lack / 2), 1: (lack, 0), 2: (0, lack)}[mode]; f1, f2 = straight(at, a - .02, -x, -1, 24), straight(at, b + .02, y, 1, 24)
    if mode == 0: r1, r2 = min(h1, f1), min(h2, f2); h1, h2 = min(f1, h1 + h2 - r2), min(f2, h2 + h1 - r1)
    h1, h2 = min(h1, f1), min(h2, f2)
    if h1 + h2 + run < max(1.2, min(need * .45, abs(off) * 2)): return None
    A, B = a - .02 - h1, b + .02 + h2; n = max(6, int((h1 + h2 + max(run, 0)) / 1)); p0, p1 = at(a - .02), at(b + .02); full = h1 + h2 + run
    new = []
    for i in range(n + 1):
        t = i / n; w = t * full - h1   # 向き m に沿った、段の始まりからの位置
        P = at(a - .02 + w) if w < 0 else p0 + x * w; Q = at(b + .02 + (w - run)) if w > run else p1 + y * (w - run); new.append(P + (Q - P) * soft(t))
    old = [at(A + (B - A) * i / max(8, int((B - A) / .15))) for i in range(max(8, int((B - A) / .15)) + 1)]; new[0], new[-1] = old[0], old[-1]
    return np.array(old), np.array(new)

fills, cuts, log, skip, left = [], [], [], {}, []
for p in ([] if '--seam' in sys.argv else polys(V)):   # --seam: 筋と小さい穴をふさぐだけ
    if p.area < 30: continue
    for ri, r in enumerate([p.exterior, *p.interiors]):
        q = np.array(LineString(r.coords).simplify(.12).coords)[:-1]
        if len(q) < 5: continue
        for e in mend(q):
            c = Point((e[8](e[0]) + e[8](e[1])) / 2); why = None
            if not area.contains(c): continue
            if len(DS.query(c.buffer(4), predicate='intersects')): skip['橋'] = skip.get('橋', 0) + 1; continue
            for mode in (0, 1, 2):
                z = bend(e, mode)
                if z is None: why = why or '長さがない'; continue
                old, new = z; reg = flat(Polygon(np.concatenate([old, new[::-1]]))); fi = reg.intersection(p).buffer(-.02).buffer(.02); cu = reg.difference(p).buffer(-.12, join_style='mitre').buffer(.12, join_style='mitre')
                if fi.area + cu.area > 160: why = '大きすぎる'; continue
                bump = abs(e[6]) < .8
                if not cu.is_empty and cu.area < .3 * fi.area and len(HS.query(cu.buffer(.35), predicate='intersects')): cu = Polygon()   # ほとんど埋めるだけの所は、建物のきわを削らない
                if not cu.is_empty and (len(HS.query(cu.buffer(.35), predicate='intersects')) or len(PS.query(cu, predicate='intersects'))): why = '建物・柱'; continue
                if not fi.is_empty and len(YS.query(fi.buffer(.9), predicate='intersects')): why = '車の通り道'; continue
                if not fi.is_empty and (len(MB.query(fi, predicate='intersects')) or not bump and narrow(fi, new, p)): why = '道がせまくなる'; continue
                fills.append((fi, old, new)); cuts.append(cu); log.append((round(c.x, 1), round(c.y, 1), round(float(e[6]), 2), round(fi.area, 1), round(cu.area, 1), mode)); why = None; break
            if why: skip[why] = skip.get(why, 0) + 1; left.append((round(c.x, 1), round(c.y, 1), round(float(e[6]), 2), why))
# 向かい合う 2 つの埋めで道がせまくなる所は、小さい方をやめる
FT = STRtree([f[0] for f in fills]); no = set()
for i, (f, _, new) in enumerate(fills):
    if f.is_empty or i in no: continue
    for j in FT.query(f.buffer(3.4), predicate='intersects'):
        if j == i or j in no or fills[j][0].is_empty or min(np.hypot(*(a - b)) for a in (fills[j][2][0], fills[j][2][-1]) for b in (new[0], new[-1])) < 1.5: continue
        g, h = LineString(new), LineString(fills[j][2]); a, b = unit(new[-1] - new[0]), unit(fills[j][2][-1] - fills[j][2][0])
        if a @ b < 0: no.add(int(i if f.area < fills[j][0].area else j))   # 輪の向きが逆 = 道の反対側
fills, cuts, log = [[v for i, v in enumerate(L) if i not in no] for L in (fills, cuts, log)]; skip['向かい合い'] = len(no)
print('直した所', len(log), '見送り', skip); pickle.dump((fills, cuts, log, V, left), open('/tmp/even.pkl', 'wb'))
if '--dry' in sys.argv: sys.exit()

# ---- 書き込む ----
ring = lambda r: [[round(x, 2), round(z, 2)] for x, z in list(r.coords)[:-1]]; put = lambda g, m=.3: [{'o': ring(k.exterior), 'h': [ring(h) for h in k.interiors if Polygon(h).area > .05]} for k in polys(g) if k.area > m]
X = unary_union([c for c in cuts if not c.is_empty]); asWalk, asLot = [], []
for f, _, _ in fills:
    for q in polys(f):
        if q.area < .02: continue
        ks = [(walk[k].buffer(.05).intersection(q.exterior).length, int(k)) for k in WS.query(q.buffer(.1), predicate='intersects')]; best = max(ks, default=(0, -1))
        (asWalk.append((q, best[1])) if best[0] > .8 else asLot.append(q))
print('歩道にする', len(asWalk), round(sum(q.area for q, _ in asWalk)), '平方m  敷地にする', len(asLot), round(sum(q.area for q in asLot)), '平方m  車道にする', round(X.area), '平方m')
touch = {}
for q, k in asWalk: touch.setdefault(k, []).append(q)
XB = X.buffer(.01); shapely.prepare(XB); front = []; tops = []; TW = [poly(w) for w in T['walkTop']]
for k, w in enumerate(walk):   # 数と順番は変えない(leftWalk などが後ろからの数で覚えているため)。離れた切れ端は、前に足す
    if k not in touch and not XB.intersects(w): continue
    g = unary_union([w.difference(XB)] + [q.buffer(.03, join_style='mitre') for q in touch.get(k, [])]).buffer(-.01, join_style='mitre').buffer(.01, join_style='mitre'); q = put(g)
    q.sort(key=lambda v: -poly(v).area); had = bool(T['pwalk'][k]['h'])
    q = [v for v in q if not poly(v).buffer(-.22).is_empty] or q[:1]   # 細い切れはしは残さない
    if not q: q = [T['pwalk'][k]]
    for v in q:
        if v['h'] and not had:   # 新しく穴ができた歩道は、上の面を穴のない形に切り分けて持つ
            G = poly(v); c = Point(np.mean(v['h'][0], axis=0)); x0, z0, x1, z1 = G.bounds; xs = [x0 - 1] + sorted(float(np.mean([a[0] for a in h])) for h in v['h']) + [x1 + 1]
            for a, b in zip(xs, xs[1:]): tops += put(shapely.clip_by_rect(G, a, z0 - 1, b, z1 + 1), .02)
        if had and not v['h']: v['h'] = [] ; tops += []
    if had:   # 穴のある歩道: 上の面(walkTop)は別に持っている
        tops += [t for q2 in touch.get(k, []) for t in put(q2.buffer(.03, join_style='mitre'), .02)]
        for v in q:
            if not v['h']: v['_solid'] = 1
    T['pwalk'][k] = q[0]; front += q[1:]
new = []
for w, g in zip(T['walkTop'], TW): new += put(g.difference(XB), .05) if XB.intersects(g) else [w]
T['walkTop'] = new + tops; T['pwalk'] = front + T['pwalk']
for w in T['pwalk']: w.pop('_solid', None)
L = unary_union(asLot).buffer(.02) if asLot else Polygon(); out = []
for w, g in zip(T['carriage'], road): out += put(g.difference(L), .2) if L.intersects(g) else [w]
T['carriage'] = out + put(X.difference(unary_union([road[k] for k in RS.query(X)]).buffer(-.03)).buffer(.03, join_style='mitre'), .02)
for k in ('beds', 'fill'): T[k] = [v for w in T.get(k) or [] for v in (put(poly(w).difference(XB), .5) if poly(w).intersects(XB) else [w])]
# 線: 外側の白線は新しいふちに沿わせ、埋めた所の線は切る
FA = unary_union([f[0] for f in fills]); FB = FA.buffer(.1); shapely.prepare(FB); lines = T['lines']; LS = STRtree(stripe); dead = {}; add = []; moved = 0
for f, old, nw in fills:
    O = LineString(old); Z = O.buffer(1.3, cap_style='flat')
    for j in LS.query(Z, predicate='intersects'):
        if lines[j][0] == 0: continue
        g = stripe[j]; part = [q for q in getattr(g.intersection(Z), 'geoms', [g.intersection(Z)]) if q.geom_type == 'LineString']; n = sum(q.length for q in part)
        if n < .5 * LineString(nw).length: continue
        c = np.concatenate([np.array(q.coords) for q in part]); gap = float(np.median([O.distance(Point(v)) for v in c])); 
        d = np.gradient(nw, axis=0); k = np.stack([d[:, 1], -d[:, 0]], 1) / np.maximum(np.hypot(*d.T), 1e-9)[:, None]; m = len(nw) // 2; NV = V.difference(FA).union(X)
        sg = 1 if NV.contains(Point(nw[m] + k[m] * .4)) else -1; dead.setdefault(int(j), []).append(Z); add.append([lines[j][0], [round(float(v), 2) for v in (nw + k * sg * max(.25, gap)).ravel()]]); moved += 1; break
out = []; cutn = 0
for j, (t, l) in enumerate(lines):
    g = stripe[j]; kill = dead.get(j, []) + ([FB] if FB.intersects(g) else [])
    if not kill: out.append([t, l]); continue
    r = g.difference(unary_union(kill)); cutn += 1
    out += [[t, [round(v, 2) for p in q.coords for v in p]] for q in getattr(r, 'geoms', [r]) if q.geom_type == 'LineString' and q.length > (1.2 if t == 0 else 2)]
T['lines'] = out + add; print('線: 引き直し', moved, '切った', cutn)
# 立っている物: 車道になった所の街灯・木・信号は歩道の側へ寄せ、人はなくす。柵は段の所だけ外す
near = X.buffer(.45); shapely.prepare(near); stay = X.buffer(.6); roadNow = V.difference(FA).union(X); shapely.prepare(roadNow)
def shift(x, z):
    a = shapely.ops.nearest_points(stay.boundary, Point(x, z))[0]; best = (a.x, a.y)
    if not roadNow.contains(a): return best
    for r in (.8, 1.2, 1.8, 2.5, 3.5):
        for t in np.linspace(0, 2 * math.pi, 24, endpoint=False):
            q = Point(x + r * math.cos(t), z + r * math.sin(t))
            if not roadNow.contains(q) and roadNow.distance(q) > .35 and not len(HS.query(q, predicate='within')): return q.x, q.y
    return None
n = {}
for k in ('lamps', 'car', 'ped'):
    keep = []
    for q in T[k]:
        if near.contains(Point(q[:2])):
            c = shift(*q[:2]); n[k] = n.get(k, 0) + 1
            if c is None and k == 'lamps': continue
            if c: q[0], q[1] = round(float(c[0]), 2), round(float(c[1]), 2)
        keep.append(q)
    T[k] = keep
A = np.array(T['trees'], float).reshape(-1, 4); hit = np.flatnonzero(shapely.contains_xy(near, A[:, 0], A[:, 1])); tr = []; gone = set()
for i in hit:
    c = shift(*A[i][:2])
    if c is None: gone.add(int(i))
    else: T['trees'][i * 4], T['trees'][i * 4 + 1] = round(float(c[0]), 2), round(float(c[1]), 2)
T['trees'] = [v for i in range(len(A)) if i not in gone for v in T['trees'][i * 4:i * 4 + 4]]
wipe = unary_union([X.buffer(.3)] + [LineString(o).buffer(.75, cap_style='flat').difference(LineString(nw).buffer(.9)) for f, o, nw in fills if not f.is_empty]); shapely.prepare(wipe); R = []; bank = T.get('bankRails', 0); tail = 0; had = len(T['rails'])
for j, (t, l) in enumerate(T['rails']):
    g = LineString(l); P = [(t, l)] if not g.intersects(wipe) else [(t, [[round(v, 2) for v in p] for p in k.coords]) for k in getattr(g.difference(wipe), 'geoms', [g.difference(wipe)]) if k.geom_type == 'LineString' and k.length > 1.5]
    R += [list(p) for p in P]; tail += len(P) if j >= had - bank else 0
T['rails'] = R; T['bankRails'] = tail; fe = []
for l in T['fences']:
    if len(l) < 2: fe.append(l); continue
    g = LineString([p[:2] for p in l])
    fe += [l] if not g.intersects(wipe) else [[[round(v, 2) for v in p] for p in k.coords] for k in getattr(g.difference(wipe), 'geoms', [g.difference(wipe)]) if k.geom_type == 'LineString' and k.length > 1.5]
T['fences'] = fe; m = len(H); H = [h for h in H if not near.contains(Point(h[:2]))]
FP = FA.buffer(.9); shapely.prepare(FP); pk = len(F['park']); F['park'] = [q for q in F['park'] if not FP.contains(Point(q[:2]))]
print('動かした物', n, '木', len(hit), 'なくした木', len(gone), '人', m - len(H), '駐車', pk - len(F['park']), '柵', had, '→', len(R), 'fences', len(fe))
# 歩道と歩道の間に残る、幅 0.4m までの細いすき間(筋に見える)をふさぐ
W2 = [poly(w) for w in T['pwalk']]; S2 = STRtree(W2); x0, z0, x1, z1 = area.bounds; seam = []
for x in np.arange(x0, x1, 60):
    for z in np.arange(z0, z1, 60):
        cell = box(x, z, x + 60, z + 60); K2 = unary_union([W2[k] for k in S2.query(cell.buffer(2), predicate='intersects')]).intersection(cell.buffer(2))
        if K2.is_empty: continue
        gapS = K2.buffer(.2, join_style='mitre').buffer(-.2, join_style='mitre').difference(K2).intersection(cell)
        seam += [q for q in polys(gapS) if q.area > .03 and K2.buffer(.02).intersection(q.exterior).length > .6 * q.exterior.length]
seam += [p for p in polys(V) if p.area < 4 and area.contains(p.centroid) and unary_union(W2_ := [W2[k] for k in S2.query(p.buffer(.2))]).buffer(.02).intersection(p.exterior).length > .85 * p.exterior.length]   # 歩道に囲まれた、小さい舗装の残り
BD = STRtree([poly(w) for w in T['beds']]); KU = unary_union(W2).buffer(.02); seam += [h for p in polys(KU) for r in p.interiors if (h := Polygon(r)).area < 1.6 and area.contains(h.centroid) and not len(BD.query(h, predicate='intersects'))]   # 歩道の中の小さい穴
T['pwalk'] = [v for q in seam for v in put(q.buffer(.03, join_style='mitre'), .02) if not v['h']] + T['pwalk']; print('ふさいだ筋', len(seam), round(sum(q.area for q in seam), 1), '平方m')
T['even'] = T.get('even', 0) + len(log)
for name, d in (('tidy', T), ('people', H), ('traffic', F)): (ROOT / f'map/nihonbashi-{name}.json').write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
