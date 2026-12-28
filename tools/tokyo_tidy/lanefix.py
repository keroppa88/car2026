"""道のデータの直し: 幅にくらべて車線が少なすぎる通りの車線を足す・上下線が同じ向きになっている通り(清洲橋通り)の片方を逆向きに
順番: treesize.py のあと、traffic.py → edits.py → lines.py の前。もう直してあれば何もしない"""
from common import *
C, T = load('nihonbashi-city.json'), load('nihonbashi-tidy.json'); R = C['roads']; drop = set(T['drop'])
if C.get('lanefix'): raise SystemExit('もう直してあります')
pts = lambda i: T['roadPts'].get(str(i), [R[i]['pts']])[0]
# ---- 向き ---- 右どなりに相手がいる方が正しい(左側通行)。左どなりに相手がいる方を逆にする
K = [i for i, r in enumerate(R) if i not in drop and r.get('name') == '清洲橋通り' and r['oneway'] and len(pts(i)) > 1]; seg = [(i, np.array(a, float), np.array(b, float)) for i in K for a, b in zip(pts(i), pts(i)[1:]) if math.dist(a, b) > .5]; bad = []
for i in K:
    v = [0, 0]
    for _, a, b in (s for s in seg if s[0] == i):
        m, u = (a + b) / 2, (b - a) / math.dist(a, b); left = np.array([u[1], -u[0]])
        for j, c, d in seg:
            if j == i: continue
            w = (d - c) / math.dist(c, d); q = c + w * np.clip((m - c) @ w, 0, math.dist(c, d)); e = q - m; D = np.hypot(*e)
            if D < 22 and w @ u > .9 and abs(e @ u) < 2: v[int(e @ left > 0)] += math.dist(a, b)
    if v[1] > v[0] and v[1] > 3: bad.append(i)
L0 = {i: float(cum(pts(i))[-1]) for i in bad}
for i in bad:
    r = R[i]; r['pts'] = r['pts'][::-1]; r['junctions'] = sorted(len(r['pts']) - 1 - k for k in r['junctions'])
    if r.get('sw'): r['sw'] = r['sw'][::-1]
    if r.get('pts0'): r['pts0'] = r['pts0'][::-1]
    v = T['roadPts'].get(str(i))
    if v: v[1] = sorted(len(v[0]) - 1 - k for k in v[1]); v[0] = v[0][::-1]
    e = T['edges'].get(str(i))
    if e: T['edges'][str(i)] = [[round(L0[i] - s, 1) for s in e[0]][::-1], e[2][::-1], e[1][::-1], e[4], e[3], e[6], e[5]]
    q = T['quiet'].get(str(i))
    if q: T['quiet'][str(i)] = sorted([round(L0[i] - b, 2), round(L0[i] - a, 2)] for a, b in q)
# その道の停止線は、横断歩道の反対側へ
moved = 0
for s in T['stoplines']:
    for i in bad:
        l = LineString(pts(i)); p = Point(s[0], s[1])
        if l.distance(p) > 3: continue
        u = l.project(p); a, b = l.interpolate(max(0, u - 1)), l.interpolate(min(l.length, u + 1)); new = math.atan2(b.x - a.x, b.y - a.y)
        if math.cos(new - s[2]) > -.8: continue
        cw = min((c for c in T['crosswalks'] if math.hypot(c[0] - s[0], c[1] - s[1]) < 14 and abs(math.cos(c[2] - s[2])) > .8), key=lambda c: abs((c[0] - s[0]) * math.sin(s[2]) + (c[1] - s[1]) * math.cos(s[2])), default=None)
        if cw: d = (cw[0] - s[0]) * math.sin(s[2]) + (cw[1] - s[1]) * math.cos(s[2]); s[0] = round(s[0] + 2 * d * math.sin(s[2]), 2); s[1] = round(s[1] + 2 * d * math.cos(s[2]), 2)
        s[2] = round(math.atan2(math.sin(s[2] + math.pi), math.cos(s[2] + math.pi)), 4); moved += 1; break
# ---- 分離帯 ---- 道の幅(ふち)が、盛り上がった分離帯・植え込みの中まで入っている所は、その手前まで
from carriage import Rays
med = []
for (x, z, a, l, w), h in zip(C['medians'], C['medianH']):
    if h and h[0]: t = np.array([math.sin(a), math.cos(a)]); m = np.array([t[1], -t[0]]); c = np.array([x, z]); med.append(Polygon([c + t * l / 2 + m * w / 2, c + t * l / 2 - m * w / 2, c - t * l / 2 - m * w / 2, c - t * l / 2 + m * w / 2]))
rays = Rays(unary_union(med + [shape(b['o'], b.get('h')) for b in T['beds']]).boundary); fixed = 0
for i, e in T['edges'].items():
    q, s = np.array(pts(int(i)), float), cum(pts(int(i))); at = np.clip(np.array(e[0]), 0, s[-1]); p = np.stack([np.interp(at, s, q[:, k]) for k in (0, 1)], 1); m = normals(p) if len(p) > 1 else None
    if m is None: continue
    for col, sg in ((1, -1), (2, 1)):
        v = np.array(e[col]); w = rays.hit(p, m * sg, 18); hit = (w < v) & (w > 1.6)
        if hit.any(): v[hit] = w[hit]; e[col] = [round(float(x), 2) for x in v]; fixed += 1
print('分離帯の手前までにした ふち', fixed)
# ---- 車線の数 ----
n = km = 0
for i, r in enumerate(R):
    if i in drop or r['kind'] not in ('trunk', 'primary', 'secondary', 'tertiary'): continue
    e = T['edges'].get(str(i)); w = float(np.median(np.add(e[1], e[2]))) if e else width(r)
    if w / r['lanes'] <= 4.9: continue
    want = max(r['lanes'], round((w - .5) / 3.5)); want = want if r['oneway'] or want < 4 else want // 2 * 2
    if not r['oneway'] and want == 3: want = 2
    if want > r['lanes']: r.setdefault('w', width(r)); r['lanes'] = int(want); n += 1; km += float(cum(pts(i))[-1]) / 1000
C['lanefix'] = 1
for f, v in (('city', C), ('tidy', T)): (ROOT / f'map/nihonbashi-{f}.json').write_text(json.dumps(v, ensure_ascii=False, separators=(',', ':')))
print('逆向きに直した道', len(bad), round(sum(L0.values())), 'm 停止線', moved, '車線を足した道', n, round(km, 1), 'km')
