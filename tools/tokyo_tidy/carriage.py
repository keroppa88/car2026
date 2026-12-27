"""手順1: 車道の形。道ごとの帯を合わせ、交差点の形を足し、欠け・すき間・急な幅の変わり目をならす"""
from collections import defaultdict
from common import *

def clean_roads(d):
    """行き止まりの短い路地(建物の出入り口の切れはし)を外す。壁ぎわの「欠け」や「こぶ」に見えるもの"""
    use = defaultdict(int)
    for r in d['roads']:
        for p in r['pts']: use[tuple(p)] += 1
    drop = set()
    # 築地本願寺の前庭: 石畳にする(js/tokyo-honganji.js)ので、中の車路は道として描かない
    court = lambda x, z: 24 < (x - 210) * -.685246 + (z - 1062) * -.728312 < 94 and -48 < (x - 210) * .728312 + (z - 1062) * -.685246 < 46
    for i, r in enumerate(d['roads']):
        if width(r) < 7 and not r['bridge'] and np.mean([court(*p) for p in resample(r['pts'], 2)[0]]) > .3: drop.add(i)
    for _ in range(3):
        for i, r in enumerate(d['roads']):
            if i in drop or r['kind'] != 'service' or r['bridge']: continue
            L = cum(r['pts'])[-1]; e = [use[tuple(r['pts'][k])] for k in (0, -1)]
            if (min(e) <= 1 and L < 45) or (max(e) <= 1): 
                drop.add(i)
                for p in r['pts']: use[tuple(p)] -= 1
    return drop

def tapers(roads, drop):
    """道の途中で幅が変わる継ぎ目: 前後でなめらかに変える。道ごとに [(道のり, 半幅)] """
    at = defaultdict(list)
    for i, r in enumerate(roads):
        if i in drop: continue
        for e in (0, -1): at[tuple(r['pts'][e])].append((i, e))
        for p in r['pts'][1:-1]: at[tuple(p)].append((i, None))
    out = {}
    for i, r in enumerate(roads):
        if i in drop: continue
        h = width(r) / 2; S = cum(r['pts'])[-1]; prof = [(0, h), (S, h)]
        for e in (0, -1):
            q = r['pts'][e]; a = np.array(r['pts'][1 if e == 0 else -2], float) - q; a /= max(np.hypot(*a), 1e-9); best = None
            for j, f in at[tuple(q)]:
                if j == i or f is None: continue
                s = roads[j]; b = np.array(s['pts'][1 if f == 0 else -2], float) - q; b /= max(np.hypot(*b), 1e-9); c = float(a @ b)
                if c < -.8 and (best is None or c < best[0]) and s['oneway'] == r['oneway']: best = (c, width(s) / 2)
            if best and abs(best[1] - h) > .15:
                m = (h + best[1]) / 2; t = min(S / 2, max(8, abs(best[1] - h) * 8))
                prof += [(0, m), (t, h)] if e == 0 else [(S, m), (S - t, h)]
                prof = [v for v in prof if v != ((0, h) if e == 0 else (S, h))]
        out[i] = sorted(prof)
    return out

def build(d):
    roads = d['roads']; drop = clean_roads(d); prof = tapers(roads, drop); parts, bridge = [], []
    deg = defaultdict(int)
    for i, r in enumerate(roads):
        if i not in drop:
            for q in r['pts']: deg[tuple(q)] += 1
    for i, r in enumerate(roads):
        if i in drop: continue
        p, t = resample(r['pts'], 6); 
        if len(p) < 2: continue
        h = np.interp(t, *zip(*prof[i])); q = strip(p, -h, h) + [Point(p[k, :2]).buffer(h[k], 12) for k in range(1, len(p) - 1) if not (deg[tuple(r['pts'][0])] < 2 and t[k] - t[0] < h[k]) and not (deg[tuple(r['pts'][-1])] < 2 and t[-1] - t[k] < h[k])]
        ends = [Point(p[k, :2]).buffer(h[k], 12) for k in (0, -1) if deg[tuple(r['pts'][k])] > 1]   # 行き止まり・地図の端は、丸くせずまっすぐ切る
        (bridge if r['bridge'] else parts).append(unary_union(q + (ends if True else [])))
    A = unary_union(parts); B = unary_union(bridge)
    juncs = [shape(o) for o in d['pjunc'] if len(o) > 2]; J = unary_union([q for q in juncs if q.area > 4 and q.intersection(A).area > .35 * q.area])
    house = unary_union([shape(b['p'], b.get('holes')) for b in d['buildings']])
    P = unary_union([shape(w['o'], w['h']) for w in d['pwalk']])
    return {'A': A, 'B': B, 'J': J, 'house': house, 'P': P, 'drop': drop, 'prof': prof}

def surface(d, g):
    """車道 C と歩道 P。すき間を埋め、とげ・切れはしを取る。橋 B はそのまま"""
    A, P0 = g['A'], g['P']; near = P0.buffer(3)
    J = unary_union([q for q in polys(g['J']) if q.intersection(near).area > .1 * q.area])   # 歩道のない細い路地どうしの角は、道の帯だけ(こぶになるため)
    P = flat(P0.buffer(-.35).buffer(.35, join_style=2, mitre_limit=2).intersection(P0)); P = unary_union([p for p in polys(P) if p.area > 14])
    C = flat(A.union(J).difference(P)); U = C.union(P)
    C = C.union(flat(U.buffer(2.6, join_style=2, mitre_limit=2).buffer(-2.6, join_style=2, mitre_limit=2).difference(U)))
    C = C.buffer(1.6).buffer(-1.6).difference(P); C = flat(C.buffer(-1.25).buffer(1.25)); C = C.buffer(.9).buffer(-.9).difference(P)
    return tidy(C, P), P

def tidy(C, P):
    C = unary_union([p for p in polys(flat(C)) if p.area > 60]).simplify(.06)
    return flat(unary_union([Polygon(p.exterior, [r for r in p.interiors if Polygon(r).area > 6]) for p in polys(C)]).difference(P))

class Rays:
    """線の集まりへの距離を、まとめて測る"""
    def __init__(self, g):
        self.seg = []
        for l in getattr(g, 'geoms', [g]):
            c = np.asarray(l.coords); self.seg += [LineString(c[i:i + 25]) for i in range(0, len(c) - 1, 24)]
        self.seg = np.array(self.seg, dtype=object); self.tree = STRtree(self.seg)
    def hit(self, p, n, R):
        out = np.full(len(p), np.inf); ray = shapely.linestrings(np.stack([p, p + n * R], 1)); a, b = self.tree.query(ray, predicate='intersects')
        if len(a): np.minimum.at(out, a, shapely.distance(shapely.points(p[a]), shapely.intersection(ray[a], self.seg[b])))
        return out

def ends_free(v, k):   # 区間のはしからの近さ 0〜1
    i = np.arange(len(v)); return np.clip(np.minimum(i, len(v) - 1 - i) / k, 0, 1)

def smooth_curbs(d, C, P, B, drop):
    """歩道のふち: 道にそって測り、へこみ・出っぱり・急な幅の変わり目をなだらかにする"""
    rays = Rays(P.boundary); all_ = C.union(B); rc = Rays(all_.boundary); grow, cut, n_fix = [], [], 0
    for i, r in enumerate(d['roads']):
        if i in drop or r['bridge'] or r['kind'] == 'service': continue
        p, s = resample(r['pts'], 1)
        if s[-1] < 30: continue
        n = normals(p)
        for sg in (-1, 1):
            v = rays.hit(p, n * sg, 24); w = rc.hit(p, n * sg, 24); v[(v > 23) | (np.abs(v - w) > .3)] = np.nan
            if np.isfinite(v).sum() < 25: continue
            m = np.array([np.nanmedian(v[max(0, k - 30):k + 31]) if np.isfinite(v[max(0, k - 30):k + 31]).sum() > 12 else np.nan for k in range(len(v))])
            ok = np.isfinite(v) & np.isfinite(m) & (np.abs(v - m) < 3.6); k = 0
            while k < len(v):
                if not ok[k]: k += 1; continue
                e = k
                while e < len(v) and ok[e]: e += 1
                if e - k >= 26:
                    a, b = k + 5, e - 5; t = np.convolve(np.pad(m[a:b], 10, mode='edge'), np.ones(21) / 21, 'valid'); u = v[a:b]; f = ends_free(u, 8); t = u + (t - u) * f
                    if np.nanmax(np.abs(t - u)) > .22:
                        n_fix += 1; q, nn = p[a:b], n[a:b] * sg
                        for lo, hi, box_ in ((u - .05, t, cut), (t, u + .05, grow)):
                            z = hi - lo > .06
                            for j in range(len(q) - 1):
                                if z[j] or z[j + 1]:
                                    h = shapely.MultiPoint([q[j] + nn[j] * lo[j], q[j + 1] + nn[j + 1] * lo[j + 1], q[j + 1] + nn[j + 1] * max(hi[j + 1], lo[j + 1]), q[j] + nn[j] * max(hi[j], lo[j])]).convex_hull
                                    if h.geom_type == 'Polygon': box_.append(h)
                k = e
    grow, cut = unary_union(grow), unary_union(cut)
    P2 = flat(P.union(grow).difference(cut.difference(grow))); P2 = flat(P2.buffer(.06, join_style=2).buffer(-.06, join_style=2)).simplify(.05); P2 = flat(P2.buffer(-.3).buffer(.3, join_style=2, mitre_limit=2).intersection(P2)); P2 = unary_union([q for q in polys(P2) if q.area > 14])
    C2 = C.union(cut).union(P.difference(P2)).difference(P2); C2 = C2.buffer(.5).buffer(-.5); C2 = flat(C2.buffer(-1).buffer(1)).difference(P2)
    print('ふちをならした所', n_fix, '歩道を足す %.0f㎡ 削る %.0f㎡' % (grow.area, cut.area)); return tidy(C2, P2), P2

def finish(C, P):
    """仕上げ: 幅 1.5m に足りない車道の切れはしは歩道に、歩道の細い切れはしは車道に"""
    keep = C.buffer(-.75, join_style=2).buffer(.78, join_style=2, mitre_limit=2).intersection(C); bit = C.difference(keep)
    side = unary_union([q for q in polys(bit) if q.area > .02 and q.buffer(.1).intersection(P).area > .02 * q.area])
    P2 = flat(P.union(side.buffer(.03))).buffer(.05, join_style=2).buffer(-.05, join_style=2)
    thin = flat(P2.difference(P2.buffer(-.35, join_style=2).buffer(.38, join_style=2, mitre_limit=2))); P2 = unary_union([q for q in polys(flat(P2.difference(thin))) if q.area > 14])
    C2 = flat(keep.union(thin).union(P.difference(P2)).buffer(.05, join_style=2).buffer(-.05, join_style=2)).difference(P2)
    return tidy(C2, P2), flat(P2)

def isles(d, C, P, marks):
    """車道に囲まれた、建物も歩道もない島(中央分離帯・導流島)は、縁石のある島にする。切れ込みは埋める"""
    house = STRtree([shape(b['p']) for b in d['buildings']]); wet = unary_union([shape(w['o'], w.get('h')) for w in d['water']]).buffer(2); shapely.prepare(wet); out = []
    for p in polys(C):
        for r in p.interiors:
            q = Polygon(r); 
            if not 5 < q.area < 9000 or q.buffer(-14).area > 1 or len(house.query(q, predicate='intersects')) or wet.intersects(q): continue
            q = q.buffer(3.2, join_style=2, mitre_limit=2).buffer(-3.2, join_style=2, mitre_limit=2); q = q.buffer(-.55).buffer(.55)
            out += [v for v in polys(q) if v.area > 4]
    # 段のある中央分離帯(細かい箱の並び)を 1 本につなぐ。横断歩道の所は開ける
    def rect(x, z, a, l, w):
        t = np.array([math.sin(a), math.cos(a)]); n = np.array([t[1], -t[0]]); c = np.array([x, z]); return Polygon([c + t * l / 2 * i + n * w / 2 * j for i, j in ((1, 1), (1, -1), (-1, -1), (-1, 1))])
    M = [rect(x, z, a, l + 1.2, min(w, 6)) for (x, z, a, l, w), h in zip(d['medians'], d['medianH']) if h[0]]
    gate = unary_union([rect(q[0], q[1], q[2], q[4] + 3.4, q[3] + 4) for q in marks]); M = unary_union(M); M = M.buffer(1.4, join_style=2, mitre_limit=2).buffer(-1.4, join_style=2, mitre_limit=2)
    core = unary_union([Point(r['pts'][i]).buffer(5) for r in d['roads'] if r['kind'] != 'service' for i in r['junctions'][:0]]) if 0 else Polygon()
    M = flat(M.intersection(C.buffer(-.1)).difference(gate)); M = flat(M.buffer(-.34, join_style=2).buffer(.34)); M = [q for q in polys(M.simplify(.05)) if q.area > 5]
    out += M; print('中央分離帯', len(M))
    I = unary_union(out); P2 = flat(P.union(I)).buffer(.05, join_style=2).buffer(-.05, join_style=2); print('島', len(out), '%.0f㎡' % I.area); return tidy(C.difference(I), P2), flat(P2), [v for v in out if v.area > 6]

def smooth_roads(d):
    """中心線の細かい折れ(ジグザグ)をなだらかにする。交差点の点と両はしは動かさない。動かすのは 1.6m まで"""
    out = {}
    for i, r in enumerate(d['roads']):
        if r['bridge'] or len(r['pts']) < 3: continue
        P = np.array(r['pts'], float); fix = sorted({0, len(P) - 1, *r['junctions']}); new, junc, moved = [], [], 0
        for a, b in zip(fix, fix[1:]):
            q = P[a:b + 1]
            if len(q) > 2:
                t, s = resample(q, 3); keep = np.ones(len(t), bool); u = np.linspace(0, s[-1], max(3, int(s[-1] / 3) + 1)); t = np.stack([np.interp(u, cum(q), q[:, k]) for k in (0, 1)], 1); o = t.copy(); w = min(7, (len(t) - 1) // 2)
                for _ in range(3):
                    pad = np.concatenate([2 * t[0] - t[1:w + 1][::-1], t, 2 * t[-1] - t[-w - 1:-1][::-1]]); g = np.exp(-np.linspace(-2, 2, 2 * w + 1) ** 2 / 2); g /= g.sum(); t = np.stack([np.convolve(pad[:, k], g, 'valid') for k in (0, 1)], 1)
                v = t - o; l = np.hypot(*v.T); t = o + v * np.minimum(1, 1.6 / np.maximum(l, 1e-9))[:, None]; t[0], t[-1] = o[0], o[-1]; moved = max(moved, float(np.minimum(l, 1.6).max()))
                q = np.array(LineString(t).simplify(.04).coords)
            if a in r['junctions']: junc.append(len(new))
            new += [list(v) for v in q[:-1]]
        if fix[-1] in r['junctions']: junc.append(len(new))
        new.append(list(P[-1]))
        if moved < .12: continue
        r['pts'] = [[round(x, 2), round(z, 2)] for x, z in new]
        for k, f in zip(junc, [f for f in fix if f in r['junctions']]): r['pts'][k] = [float(v) for v in P[f]]
        r['pts'][0], r['pts'][-1] = [float(v) for v in P[0]], [float(v) for v in P[-1]]; r['junctions'] = junc; out[i] = [r['pts'], junc]
    print('中心線をならした道', len(out)); return out
