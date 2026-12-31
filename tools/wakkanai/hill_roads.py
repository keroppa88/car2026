"""稚内: 丘を下る新しい道 2 本(利用者の赤い線、2027-01-01)。map/wakkanai-hillroads.json を書く。何度実行しても同じ結果
 line   : もらった線の角を丸めた中心線(両はしは今ある道の端につなぐ)
 grid   : 16m 升目の標高の手直し(切り土・盛り土) [升の番号, 高さ m]
 cells  : 道が通る升の三角形 [升の番号, [x, z, 高さ, ...](升の中の座標)]。道はばの内側は横に水平、外は土手"""
import json, gzip, math
import numpy as np
from scipy.optimize import linprog
from shapely.geometry import Polygon, LineString, Point, box, MultiPolygon
from shapely.ops import unary_union
RAW = json.loads(gzip.open('map/wakkanai-land.bin').read()); NX = 1201
P = lambda s: [tuple(map(float, p.split(','))) for p in s.split()]
A = P('-6083,-2107.25 -6111.75,-2071.25 -6190,-2026.75 -6301,-1989.75 -6387.25,-1973.75 -6482.75,-1953.5 -6592.25,-1886.5 -6621.25,-1897.5 -6654,-1891.75 -6735.75,-1873.5 -6801,-1821.25 -6825.5,-1779.5 -6918.25,-1655.5 -6947.5,-1613.5 -6968.75,-1577.75 -6996.5,-1543.25 -7031.5,-1455.5 -7053.75,-1422 -7080.75,-1406 -7100,-1393 -7101.25,-1425 -7120.75,-1420.25 -7132.5,-1422.5 -7143,-1427.5 -7148.75,-1437 -7153.5,-1456.75 -7154.5,-1476.75 -7155.25,-1498.5 -7156,-1532.25 -7158.5,-1564.75')
B = P('-7029,-876.5 -7039.5,-867 -7048,-843.5 -7057,-813.5 -7062,-776.75 -7065.5,-744 -7064,-712.25 -7066,-673 -7070,-633 -7075,-615 -7091.25,-586.25 -7107.5,-565.5 -7118.5,-545.75 -7132.75,-529 -7146.5,-521.5 -7159.5,-525.25 -7171.5,-538.75 -7177.5,-569.25 -7190,-607.25 -7217,-648 -7236.25,-664.25 -7260.5,-672.75 -7290,-683.5')
ROADS = [('A', [(-6081.1, -2118.1)] + A + [(-7163.4, -1588.8)], .22), ('B', [(-7019.7, -880.8)] + B + [(-7354.1, -687.3)], .33)]
HALF, K, STEP = 3.1, .75, 2.5   # 水平にする幅の半分(車道 2m + 路肩), 土手の傾き, 点の間
h = np.array(RAW, float) / 10
def H(x, z, g=None):
    g = h if g is None else g; u = x / 16 + 600; v = z / 16 + 400; i = math.floor(u); j = math.floor(v); a = u - i; b = v - j; k = i + j * NX
    return g[k + 1202] + (a - 1) * (g[k + 1202] - g[k + 1201]) + (b - 1) * (g[k + 1202] - g[k + 1]) if a + b > 1 else g[k] + a * (g[k + 1] - g[k]) + b * (g[k + 1201] - g[k])
def rounded(L):
    out = [L[0]]
    for i in range(1, len(L) - 1):
        p, q, r = map(np.array, L[i - 1:i + 2]); u = q - p; v = r - q; a = np.linalg.norm(u); b = np.linalg.norm(v); u = u / a; v = v / b
        t = math.acos(max(-1, min(1, float(u @ v))))
        if t < .02: out.append(tuple(q)); continue
        D = min(a * .48, b * .48, 30 if t < .9 else 14, 4 / max(1e-3, (1 / math.cos(t / 2) - 1)) * math.tan(t / 2) if t < .9 else 99); R = D / math.tan(t / 2); s = math.copysign(1, u[0] * v[1] - u[1] * v[0]); c = q - u * D + s * R * np.array([-u[1], u[0]]); w = q - u * D - c; n = max(2, math.ceil(R * t / 3))
        for k in range(n + 1): f = s * t * k / n; out.append((c[0] + w[0] * math.cos(f) - w[1] * math.sin(f), c[1] + w[0] * math.sin(f) + w[1] * math.cos(f)))
    return out + [L[-1]]
def resample(L, step):
    s = np.r_[0, np.cumsum([math.dist(a, b) for a, b in zip(L, L[1:])])]; n = round(s[-1] / step); t = np.linspace(0, s[-1], n + 1); return np.c_[np.interp(t, s, [p[0] for p in L]), np.interp(t, s, [p[1] for p in L])], s[-1] / n
def profile(y, d, G, top):   # 傾き G 以下・なめらかで、元の地面からの差がいちばん小さい高さ(1次計画)。top: 盛り土の上限
    n = len(y); I = np.eye(n); D1 = np.diff(I, axis=0) / d; D2 = np.diff(I, 2, axis=0) / d ** 2; Z = lambda m: np.zeros((m, n)); curv = .012
    Aub = np.block([[I, -I], [-I, -I], [D1, Z(n - 1)], [-D1, Z(n - 1)], [D2, Z(n - 2)], [-D2, Z(n - 2)]]); b = np.r_[y, -y, G, G, np.full(2 * (n - 2), curv)]
    Aeq = np.zeros((2, 2 * n)); Aeq[0, 0] = Aeq[1, n - 1] = 1; r = linprog(np.r_[np.zeros(n), np.ones(n)], Aub, b, Aeq, [y[0], y[-1]], bounds=[(None, float(t)) for t in top] + [(0, None)] * n); assert r.success, r.message; return r.x[:n]
if __name__ == '__main__':
    import triangle
    WB = {b[0]: b for b in json.loads(gzip.open('map/wakkanai-water.bin').read())['banks']}; cx = lambda k: ((k % NX - 600) * 16, (k // NX - 400) * 16)
    river = unary_union([Polygon([(cx(k)[0] + b[1][t * 3] / 100, cx(k)[1] + b[1][t * 3 + 1] / 100) for t in b[2][f:f + 3]]).buffer(.01) for k, b in WB.items() if -7230 < cx(k)[0] < -6900 and -660 < cx(k)[1] < -440 and len(b) > 2 and b[2] for f in range(0, len(b[2]), 3) if all(b[1][t * 3 + 2] is not None for t in b[2][f:f + 3])] or [Point(0, 0)])
    keep = {k + e for k in WB for e in (0, 1, NX, NX + 1)}   # 川岸の升の角は動かさない
    out = {'roads': [], 'grid': [], 'cells': []}; g = h.copy(); T = []
    for name, L, G in ROADS:
        c, d = resample(rounded(L), STEP); y0 = np.array([H(*p) for p in c]); n = len(c)
        rd = np.array([river.distance(Point(p)) for p in c]); top = np.where(rd < 34, y0 + 3, y0 + 40); top[0] = top[-1] = 1e4
        tn = np.gradient(c, axis=0); an = np.unwrap(np.arctan2(tn[:, 1], tn[:, 0])); bend = np.abs(np.gradient(an)) / d; bend = np.array([bend[max(0, i - 3):i + 5].max() for i in range(n - 1)]); y = profile(y0, d, np.where(bend > 1 / 12, .13, np.where(bend > 1 / 24, G * .8, G)), top)   # きつい曲がりでは坂をゆるく
        e = y - y0; print(name, 'm', round(d * (n - 1)), '最大の切り', round(e.min(), 1), '盛り', round(e.max(), 1), '川まで', round(rd.min(), 1), '傾き', round(abs(np.diff(y) / d).max(), 3))
        t = np.gradient(c, axis=0); t /= np.linalg.norm(t, axis=1)[:, None]; N = np.c_[-t[:, 1], t[:, 0]]
        last = n - 1 if name == 'A' else n - 4; T.append((c, y, N, d, last)); out['roads'].append([40, 0, ''] + [round(float(v) * 10, 1) for p in c for v in p])
    allc = np.vstack([q[0][:q[4] + 1] for q in T]); ally = np.concatenate([q[1][:q[4] + 1] for q in T]); edits = set()
    for k in range(len(g)):   # 切り土・盛り土: 道の高さから、土手の傾きの中に収める
        x, z = cx(k)
        if not (-7400 < x < -6020 and -2220 < z < -440): continue
        dd = np.hypot(allc[:, 0] - x, allc[:, 1] - z)
        if dd.min() > 90: continue
        r = np.maximum(0, dd - 7) * (K if river.distance(Point(x, z)) < 45 else .5); hi = (ally + r).min(); lo = (ally - r).max(); v = (hi + lo) / 2 if lo > hi else min(hi, max(lo, h[k]))
        if k in keep and dd.min() > 9: continue
        if dd.min() < 9: v = float(ally[int(dd.argmin())])   # 道のすぐわきの角は路面と同じ高さ
        if abs(v - h[k]) > .02: g[k] = round(v, 2); edits.add(k)
    for _ in range(6):   # 土手と元の斜面のつなぎ目を丸める(道のすぐわきと川岸はそのまま)
        ring = {k + e for k in edits for e in (0, 1, -1, NX, -NX)}; new = {}
        for k in ring:
            x, z = cx(k)
            if k in keep or np.hypot(allc[:, 0] - x, allc[:, 1] - z).min() < 11: continue
            new[k] = .5 * g[k] + .125 * (g[k - 1] + g[k + 1] + g[k - NX] + g[k + NX])
        for k, v in new.items(): g[k] = v
        if _ < 3: edits |= set(new)
    segs = []; edge = lambda q, i, s: (*(q[0][i] + q[2][i] * s), )
    for q in T:
        c, y, N, d, last = q; pts = []
        for i in range(last + 1):
            f = min(1, i * d / 16, (last - i) * d / 16); f = f * f * (3 - 2 * f); w = HALF; pts.append([(*edge(q, i, s * w), H(*edge(q, i, s * w), g) * (1 - f) + y[i] * f) for s in (-1, 1)])
        for i in range(last + 1):
            segs.append((pts[i][0], pts[i][1], 1))
            if i < last: segs += [(pts[i][0], pts[i + 1][0], 1), (pts[i][1], pts[i + 1][1], 1), (pts[i][0], pts[i + 1][1], 1)]
    corr = unary_union([Polygon([edge(q, i, -HALF), edge(q, i, HALF), edge(q, i + 1, HALF), edge(q, i + 1, -HALF)]).buffer(1e-6) for q in T for i in range(q[4])]); by = {}
    for a, b, _ in segs:
        for i in range(math.floor(min(a[0], b[0]) / 16), math.floor(max(a[0], b[0]) / 16) + 1):
            for j in range(math.floor(min(a[1], b[1]) / 16), math.floor(max(a[1], b[1]) / 16) + 1): by.setdefault((i, j), []).append((a, b))
    def clip(a, b, x, z):
        t0, t1 = 0, 1
        for p, q in ((-(b[0] - a[0]), a[0] - x), (b[0] - a[0], x + 16 - a[0]), (-(b[1] - a[1]), a[1] - z), (b[1] - a[1], z + 16 - a[1])):
            if abs(p) < 1e-12:
                if q < 0: return None
            elif p < 0: t0 = max(t0, q / p)
            else: t1 = min(t1, q / p)
        if t1 - t0 < 1e-6: return None
        return [tuple(a[k] + (b[k] - a[k]) * t for k in range(3)) for t in (t0, t1)]
    for (i, j), S in sorted(by.items()):
        x, z = i * 16, j * 16; k = i + 600 + (j + 400) * NX; V = []; E = set()
        def add(px, pz, y):
            px = min(16, max(0, px)); pz = min(16, max(0, pz))
            if px < .02: px = 0
            if px > 15.98: px = 16
            if pz < .02: pz = 0
            if pz > 15.98: pz = 16
            for m, v in enumerate(V):
                if abs(v[0] - px) < .02 and abs(v[1] - pz) < .02: return m
            V.append((round(px, 3), round(pz, 3), round(float(y), 3))); return len(V) - 1
        cl = [q for q in (clip(a, b, x, z) for a, b in S) if q]
        if not cl: continue
        inside = [corr.contains(Point(x + u, z + v)) for u, v in ((0, 0), (16, 0), (0, 16), (16, 16))]
        def seg(m, n):
            if m != n: E.add((min(m, n), max(m, n)))
        for a, b in cl: seg(add(a[0] - x, a[1] - z, a[2]), add(b[0] - x, b[1] - z, b[2]))
        inside_y = lambda px, pz: None
        for (u, v, kk), ins in zip(((0, 0, k), (16, 0, k + 1), (0, 16, k + NX), (16, 16, k + NX + 1)), inside):
            m = add(u, v, g[kk])
            if ins:   # 道の中の角: 路面の高さにする
                for q in T:
                    dd = np.hypot(q[0][:, 0] - x - u, q[0][:, 1] - z - v); s = int(dd.argmin())
                    if dd[s] < 9: g[kk] = q[1][s]
                V[m] = (*V[m][:2], None)
        if k in WB and len(WB[k]) > 2:   # 川岸の升: もとの岸の形を、道の外だけ残す
            B = WB[k]; ids = []
            for t in range(0, len(B[1]), 3):
                px, pz, yy = B[1][t] / 100, B[1][t + 1] / 100, B[1][t + 2]; ids.append(None if corr.distance(Point(x + px, z + pz)) < .4 else add(px, pz, H(min(x + px, x + 15.999), min(z + pz, z + 15.999), g) if yy is None else yy / 100))
            for f in range(0, len(B[2]), 3):
                for a, b in ((0, 1), (1, 2), (2, 0)):
                    a, b = ids[B[2][f + a]], ids[B[2][f + b]]
                    if a is not None and b is not None and not corr.intersects(LineString([(x + V[a][0], z + V[a][1]), (x + V[b][0], z + V[b][1])])): seg(a, b)
        side = lambda f: sorted([m for m, v in enumerate(V) if f(v)], key=lambda m: (V[m][0], V[m][1]))
        for f in (lambda v: v[0] == 0, lambda v: v[0] == 16, lambda v: v[1] == 0, lambda v: v[1] == 16):
            q = side(f); [seg(a, b) for a, b in zip(q, q[1:])]
        R = triangle.triangulate({'vertices': [v[:2] for v in V], 'segments': sorted(E)}, 'p'); VV = [tuple(v) for v in R['vertices']]; HH = [V[m][2] if m < len(V) else None for m in range(len(VV))]
        for m, v in enumerate(HH):   # 線どうしが交わって増えた点・道の中の角: 道の面から高さを出す
            if v is None:
                best = None; P0 = np.array([VV[m][0] + x, VV[m][1] + z])
                for q in T:
                    for s in range(q[4]):
                        if np.hypot(*(q[0][s] - P0)) < 12:
                            tr = q[0][s + 1] - q[0][s]; f = float((P0 - q[0][s]) @ tr / (tr @ tr)); dist = np.hypot(*(q[0][s] + tr * min(1, max(0, f)) - P0))
                            if best is None or dist < best[0]: best = (dist, q[1][s] + (q[1][s + 1] - q[1][s]) * min(1, max(0, f)))
                HH[m] = best[1]
        tri = []
        for a, b, cc in R['triangles']:
            pa, pb, pc = VV[a], VV[b], VV[cc]; ar = (pb[0] - pa[0]) * (pc[1] - pa[1]) - (pb[1] - pa[1]) * (pc[0] - pa[0])
            if abs(ar) < 1e-4: continue
            o = (a, cc, b) if ar > 0 else (a, b, cc); tri.append([round(float(w), 2) for m in o for w in (*VV[m], HH[m])])
        out['cells'].append([k, tri])
    out['grid'] = [round(float(v), 2) if n % 2 else v for n, v in enumerate(v for k in sorted(edits | {k for k in range(len(g)) if g[k] != h[k]}) for v in (k, g[k]))]
    json.dump(out, open('map/wakkanai-hillroads.json', 'w'), separators=(',', ':'), ensure_ascii=False)
    print('升', len(out['cells']), '三角', sum(len(c[1]) for c in out['cells']), '標高の手直し', len(out['grid']) // 2)
