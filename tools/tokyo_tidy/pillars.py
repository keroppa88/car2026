"""手順3: 高速道路と高架鉄道の柱。車道(と横断歩道・建物・下の線路)にかからない所だけに立てる。
真下が車道の所は、両わきの歩道や中央分離帯に足を置いた門の形(はり + 2 本の柱)、片側しか置けない所は片持ち"""
from common import *

class Spot:
    """そこに柱を立ててよいか"""
    def __init__(self, d, C, B, keep, extra):
        self.C = C.union(B).buffer(.45); shapely.prepare(self.C)
        rects = []
        for (x, z, a, l, w), (k, h) in zip(d['medians'], d['medianH']):   # 一段高い中央分離帯の上は使える
            if k and w >= 2.0:
                t = np.array([math.sin(a), math.cos(a)]); n = np.array([t[1], -t[0]]); c = np.array([x, z]); rects.append(Polygon([c + t * l / 2 * i + n * w / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))]))
        self.med = unary_union(rects).buffer(.05); shapely.prepare(self.med)
        self.house = STRtree([shape(b['p']) for b in d['buildings']] + extra); self.hs = self.house.geometries
        self.cross = STRtree([q['g'].buffer(1.2) for q in keep])
        self.low = []   # 高架どうし: 下を通る帯 (形, 高さ)
    def set_decks(self, decks): self.deck = STRtree([g for g, _ in decks]); self.dy = np.array([y for _, y in decks])
    def ok(self, g, top):
        if self.C.intersects(g) and not self.med.contains(g): return False
        if len(self.cross.query(g, predicate='intersects')): return False
        if len(self.house.query(g, predicate='intersects')): return False
        k = self.deck.query(g, predicate='intersects'); return not (len(k) and (self.dy[k] < top - 2.2).any())

def leg(c, t, n, w, dp): return Polygon([c + t * dp / 2 * a + n * w / 2 * b for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))])

def decks_of(d):
    out = []
    for h in d['highways']:
        p = np.array(h['p']); n = normals(p[:, [0, 2]]); q = p[:, [0, 2]]
        for i in range(0, len(p) - 1, 2):
            j = min(i + 2, len(p) - 1)
            if max(p[i, 1], p[j, 1]) < -1: continue
            out.append((shapely.MultiPoint([q[i] - n[i] * 0 + nn(p, i) * -h['wl'][i], q[j] + nn(p, j) * -h['wl'][j], q[j] + nn(p, j) * h['wr'][j], q[i] + nn(p, i) * h['wr'][i]]).convex_hull, float(min(p[i, 1], p[j, 1]))))
    for r in d['rails']:
        p = np.array(r['pts']); hs = r['hs']
        for i in range(0, len(p) - 1, 3):
            j = min(i + 3, len(p) - 1); out.append((LineString([p[i], p[j]]).buffer(2.3, cap_style=2), float(min(hs[i], hs[j]))))
    return out
def nn(p, i):   # osm-city.js の buildHighways と同じ横向き(右が正)
    a, b = p[max(0, i - 1)], p[min(len(p) - 1, i + 1)]; dx, dz = b[0] - a[0], b[2] - a[2]; l = math.hypot(dx, dz) or 1; return np.array([-dz / l, dx / l])

def highways(d, S, step=32):
    cols, beams, used, st = [], [], [], {'一本柱': 0, '門形': 0, '片持ち': 0, 'なし': 0}; near = lambda c, y, r: any(abs(u[1] - y) < 1.6 and np.hypot(*(u[0] - c)) < r for u in used)
    for h in sorted(d['highways'], key=lambda h: -len(h['p'])):
        p = np.array(h['p']); s = cum(p[:, [0, 2]]); last = -step / 2; k = 0
        while k < len(p):
            y = p[k, 1]
            if y < 5.2 or s[k] - last < step: k += 1; continue
            N = nn(p, k); T = np.array([-N[1], N[0]]); c = p[k, [0, 2]]; wl, wr = h['wl'][k], h['wr'][k]; mid = c + N * (wr - wl) / 2; W = wl + wr; under = y - 1.8 + .15; got = None
            if near(mid, y, 9): last = s[k]; k += 1; continue      # となりの帯の門形の柱がもう受けている
            w = min(5.5, W * .5) if W > 7 else 2.6
            for off in (0, .25, -.25, .5, -.5, .8, -.8):
                q = mid + N * off * (W - 2.4) / 2
                for ww in (w, 2.4):
                    if abs(off) * (W - 2.4) / 2 + ww / 2 > W / 2 + .1 and off: continue
                    if S.ok(leg(q, T, N, ww, 1.8), y): got = ('一本柱', [(q, ww, 1.8, under - 1.3)], [(mid, W - .4, 2.2, under - 1.5, under)]); break
                if got: break
            if not got:
                L = R = None
                for o in np.arange(W / 2 - 1.2, W / 2 + 24, .6):
                    if L is None and S.ok(leg(mid - N * o, T, N, 1.8, 2.0), y): L = o
                    if R is None and S.ok(leg(mid + N * o, T, N, 1.8, 2.0), y): R = o
                tall = lambda a, b: any(S.dy[j] > under - 6 and S.dy[j] < under + .5 for j in S.deck.query(LineString([a, b]), predicate='crosses'))
                if L is not None and R is not None and L + R < 56:
                    a, b = mid - N * (L + .9), mid + N * (R + .9)
                    if not tall(mid - N * (L + .9), mid - N * (W / 2 + .5)) and not tall(mid + N * (W / 2 + .5), b) and not len(S.house.query(LineString([a, b]), predicate='intersects')): got = ('門形', [(mid - N * L, 1.8, 2.0, under - 2), (mid + N * R, 1.8, 2.0, under - 2)], [((a + b) / 2, L + R + 1.8, 2.2, under - 2.1, under)])
                if not got:
                    for o, sg in ((L, -1), (R, 1)):
                        if o is None or o > W / 2 + 4: continue
                        a, b = mid + N * sg * (o + 1), mid - N * sg * (W / 2 - .6); got = ('片持ち', [(mid + N * sg * o, 2.2, 2.4, under - 2)], [((a + b) / 2, np.hypot(*(a - b)), 2.4, under - 2.2, under)]); break
            if got:
                st[got[0]] += 1; ang = math.atan2(T[0], T[1])
                for q, ww, dp, top in got[1]: cols.append([*q, ang, ww, dp, top])
                for q, ww, dp, lo, hi in got[2]: beams.append([*q, ang, ww, dp, lo, hi])
                used.append((mid, y)); last = s[k]
            elif s[k] - last > step + 16: st['なし'] += 1; last = s[k] - step + 4   # 少し先でもう一度ためす
            k += 1
    print('高速道路の柱', st); return cols, beams

def rails(d, S, solid):
    cols, used, n = [], [], 0
    for r in d['rails']:
        if id(r) in solid: continue
        p, s = resample(np.column_stack([r['pts'], r['hs']]), 1); last = -99; nrm = normals(p)
        for k in range(len(p)):
            y = p[k, 2]
            if y < 3.4: last = s[k] - 8; continue
            N = nrm[k]; T = np.array([-N[1], N[0]]); q = p[k, :2]; g = leg(q, T, N, 1.3, 1.3)
            if s[k] - last < 5: continue
            fits = S.ok(g, y)
            if not fits: continue
            nxt = S.ok(leg(p[min(k + 2, len(p) - 1), :2], T, N, 1.3, 1.3), y)   # 次が車道なら、その手前に 1 本
            if s[k] - last < 12 and nxt: continue
            if any(abs(u[2] - y) < 1.5 and math.hypot(u[0] - q[0], u[1] - q[1]) < 2.2 for u in used[-400:]): last = s[k]; continue
            cols.append([*q, math.atan2(T[0], T[1]), 1.3, 1.3, y - 1.35]); used.append((q[0], q[1], y)); last = s[k]
    print('鉄道の柱', len(cols)); return cols
