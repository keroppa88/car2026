"""首都高の掘割: 並んだ 2 本の帯がそれぞれ壁を持って二重になっている所を、ふちを 1 本の線にそろえて壁 1 枚にする → map/nihonbashi-city.json の highways
壁は低い方の帯が持つ。もう一方は wm に 4(左)・8(右)が付き、白線だけ描く(js/osm-city.js の buildHighways)
ふちの位置: LINES で指示された線 > 出入り口(link)のふち > 2 本の真ん中。順番: bridges.py のあと、bake.py の前。何度実行しても同じ"""
from common import *
C = load('nihonbashi-city.json'); H = C['highways']; LINES = [LineString([[480, -320.5], [455, -272]])]
JOIN, FAR, OVER = 3.2, 5.0, 3.4   # すき間がここまでならそろえる・ここから先はそのまま・重なりはここまで
G = []
for h in H:
    p = np.array(h['p'], float); q = p[:, [0, 2]]; d = np.empty_like(q); d[1:-1] = q[2:] - q[:-2]; d[0] = q[1] - q[0]; d[-1] = q[-1] - q[-2]; d /= np.hypot(*d.T)[:, None]; G.append((q, p[:, 1], d, np.stack([-d[:, 1], d[:, 0]], 1)))
S = STRtree([LineString(g[0]) for g in G]); key = {-1: ('wl', 1, 4), 1: ('wr', 2, 8)}; new, flag, stat = [], [], 0; near = {}
for i, (q, y, d, n) in enumerate(G):
    for k in range(len(q)):
        for sd in (-1, 1):
            name, op, sh = key[sd]
            if H[i]['wm'][k] & (op | sh): continue
            h1 = H[i][name][k]; ray = LineString([q[k] + n[k] * sd * .3, q[k] + n[k] * sd * 22]); best = None
            for j in S.query(ray, predicate='intersects'):
                if j == i: continue
                Q, Y, D, N = G[j]; x = LineString(Q).intersection(ray); x = min(getattr(x, 'geoms', [x]), key=lambda v: v.distance(Point(q[k]))); c = np.array(x.coords[0]); dist = np.hypot(*(c - q[k])); m = int(np.hypot(*(Q - c).T).argmin())
                if abs(D[m] @ d[k]) < .93: continue
                s2 = 1 if N[m] @ (n[k] * sd) < 0 else -1; nm, op2, sh2 = key[s2]; s = cum(Q); u = s[m] + (c - Q[m]) @ D[m]; h2 = float(np.interp(u, s, H[j][nm])); gap = dist - h1 - h2; yy = float(np.interp(u, s, Y))
                if min(y[k], yy) > -.3 or max(y[k], yy) > .7 or not -OVER < gap < FAR or H[j]['wm'][m] & (op2 | sh2): continue
                if best is None or gap < best[0]: best = (gap, j, m, yy, dist, h2)
            if best is None: continue
            gap, j, m, yy, dist, h2 = best; t = 1 if gap <= JOIN else (FAR - gap) / (FAR - JOIN)
            a, b = H[i].get('link', False), H[j].get('link', False); part = .5 if a == b else 0 if a else 1; w = h1 + gap * part * t
            for l in LINES:
                x = l.intersection(ray)
                if not x.is_empty and abs(x.distance(Point(q[k])) - h1) < 4: w = x.distance(Point(q[k]))
            new.append((i, name, k, w)); stat += 1
            if t == 1: near.setdefault((i, j), []).append((k, sh, y[k] - yy))
for i, name, k, w in new: H[i][name][k] = round(w, 2)
for (i, j), l in near.items():   # 低い方が壁を持つ。高さがほぼ同じ所は、組ごとにどちらか一方に決めて、途中で入れ替わらないようにする
    m = np.mean([v[2] for v in l] + [-v[2] for v in near.get((j, i), [])])
    for k, sh, dy in l:
        if dy > 1 or dy > -1 and (m > 0 or m == 0 and i > j): flag.append((i, k, sh))
for i, k, sh in flag: H[i]['wm'][k] |= sh
# 1 点だけ付いたり抜けたりした所をならす
for h in H:
    for sh, op in ((4, 1), (8, 2)):
        v = [bool(m & sh) for m in h['wm']]
        for k in range(1, len(v) - 1):
            if v[k - 1] and v[k + 1] and not v[k] and not h['wm'][k] & op: h['wm'][k] |= sh
# 分かれ目に残る短い壁(3 点まで。前後が、開いた所と そろえた所)はなくす
done = {(i, k, key[sd][1]) for i, name, k, _ in new for sd in (-1, 1) if key[sd][0] == name}; stub = 0
for i, h in enumerate(H):
    for op, sh in ((1, 4), (2, 8)):
        n_ = len(h['wm']); alone = [not h['wm'][k] & (op | sh) and (i, k, op) not in done for k in range(n_)]; k = 0
        while k < n_:
            if not alone[k]: k += 1; continue
            e = k
            while e < n_ and alone[e]: e += 1
            if e - k <= 3 and k and e < n_ and ((h['wm'][k - 1] & op and (i, e, op) in done) or (h['wm'][e] & op and (i, k - 1, op) in done)):
                for t in range(k, e): h['wm'][t] |= op; stub += 1
            k = e
print('出っぱり', stub)
print('そろえた点', stat, '壁をなくした点', len(flag), sorted({i for i, *_ in new}))
# ---- 掘割の所は、地下に敷いた水面の板(js/osm-city.js の water-under、深さ 5m)を切り抜く: それより深い道が水に沈んで見えないように ---- 本物の川・濠・海の所は残す
dig = []
for h in H:
    p = np.array(h['p'], float); q = p[:, [0, 2]]; d = np.empty_like(q); d[1:-1] = q[2:] - q[:-2]; d[0] = q[1] - q[0]; d[-1] = q[-1] - q[-2]; d /= np.hypot(*d.T)[:, None]; n = np.stack([-d[:, 1], d[:, 0]], 1); l, r = q - n * np.array(h['wl'])[:, None], q + n * np.array(h['wr'])[:, None]
    dig += [shapely.MultiPoint([l[k], l[k + 1], r[k + 1], r[k]]).convex_hull for k in range(len(q) - 1) if min(p[k, 1], p[k + 1, 1]) < -3]
# 道のはしに作るトンネルの口(12m)が、別の帯の掘割の中に出てしまう所: 口を作らない(pt = -1)
DS = STRtree(dig); shut = []
for h in H:
    p = np.array(h['p'], float)[:, [0, 2]]; y = [h['p'][0][1], h['p'][-1][1]]; h['pt'] = [0 if v == -1 else v for v in (h.get('pt') or [0, 0])]
    for e, a, b in ((0, p[0], p[1]), (1, p[-1], p[-2])):
        u = (a - b) / max(np.hypot(*(a - b)), 1e-6)
        if y[e] < -1 and all(len(DS.query(Point(a + u * f), predicate='within')) for f in (2, 5, 8)): h['pt'][e] = -1; shut.append(tuple(np.round(a).astype(int).tolist()))
print('口を作らない所', len(shut), shut)
wet = unary_union([shape(w['o'], w.get('h')) for w in C['water']] + [LineString(r['pts']).buffer(r['w'] / 2) for r in C['rivers']])
x0, z0, x1, z1 = C['bounds']; dry = unary_union(dig).buffer(15).difference(wet.buffer(6)).intersection(box(x0 - 280, z0 - 280, x1 + 280, z1 + 280)).buffer(-1).buffer(1).simplify(.4)
ring = lambda r: [[round(x, 1), round(z, 1)] for x, z in list(r.coords)[:-1]]; C['dry'] = [{'o': ring(g.exterior), 'h': [ring(v) for v in g.interiors if Polygon(v).area > 20]} for g in polys(dry) if g.area > 30]
print('水面を切り抜く所', len(C['dry']), round(sum(shape(g['o'], g['h']).area for g in C['dry'])), '平方m', '水とぶつかる掘割', round(unary_union(dig).intersection(wet).area))
(ROOT / 'map/nihonbashi-city.json').write_text(json.dumps(C, ensure_ascii=False, separators=(',', ':')))
