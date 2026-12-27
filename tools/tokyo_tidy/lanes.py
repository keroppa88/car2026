"""手順4: 道ごとの左右のふち(車線を引く幅)。横の道の口では、前後のふちをまっすぐつなぐ"""
from common import *
from carriage import Rays

def fill(v):
    ok = np.isfinite(v); i = np.arange(len(v)); return np.interp(i, i[ok], v[ok]) if ok.any() else v
def med(v, k): 
    q = np.pad(v, k, mode='edge'); return np.median(np.lib.stride_tricks.sliding_window_view(q, 2 * k + 1), axis=1)
kerb_in = lambda w, h: float((np.isfinite(w) & (np.abs(w - h) < 1.5)).mean())
def avg(v, k): return np.convolve(np.pad(v, k, mode='edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')

def build(d, C, P, B, drop):
    edge, walk, out = Rays(C.union(B).boundary), Rays(P.boundary), {}
    # 対向の一方通行(上下線が分かれて並ぶ道): 間に縁石がなければ、境の線を 2 本の真ん中(幅の割合)にそろえる
    seg, sd, sw = [], [], []
    for j, r in enumerate(d['roads']):
        if j in drop or not r['oneway'] or r['kind'] == 'service' or r['kind'].endswith('_link'): continue
        for a, b in zip(r['pts'], r['pts'][1:]):
            l = math.dist(a, b)
            if l > .3: seg.append(LineString([a, b])); sd.append(((b[0] - a[0]) / l, (b[1] - a[1]) / l)); sw.append(width(r) / 2)
    tree, sd, sw, seg = STRtree(seg), np.array(sd), np.array(sw), np.array(seg, dtype=object)
    def facing(p, n, h):   # 右どなりの対向車線までの距離と半幅
        t = np.stack([-n[:, 1], n[:, 0]], 1); ray = shapely.linestrings(np.stack([p, p - n * (h + 24)], 1)); a, b = tree.query(ray, predicate='intersects'); ok = np.sum(t[a] * sd[b], 1) < -.93; a, b = a[ok], b[ok]
        q = shapely.distance(shapely.points(p[a]), shapely.intersection(ray[a], seg[b])); D, H = np.full(len(p), np.nan), np.full(len(p), np.nan)
        for i, dist, k in zip(a, q, b):
            if dist > .5 and not D[i] <= dist: D[i], H[i] = dist, sw[k]
        return D, H
    for i, r in enumerate(d['roads']):
        if i in drop or r['bridge'] or r['kind'] == 'service': continue
        p, s = resample(r['pts'], 1.5)
        if len(p) < 4: continue
        n, h = normals(p), width(r) / 2; row = []
        for sg in (-1, 1):   # 右(−)、左(+)
            v = edge.hit(p, n * sg, h + 6); w = walk.hit(p, n * sg, h + 6); far = 2.6 if r['oneway'] and sg < 0 else 4.2
            v[(v > h + far) | (v < h * .45)] = np.nan; has = np.isfinite(v).mean() > .3
            if sg < 0 and r['oneway'] and np.isfinite(w).mean() < .5 + .5 * (kerb_in(w, h) < .35):
                D, H2 = facing(p, n, h); near = np.isfinite(D) & (np.abs(D - h - H2) < 3.4) & ~(edge.hit(p, -n, 40) < D)
                if near.mean() > .4: v = np.where(near, D * h / (h + H2), np.nan); has = True
            v = fill(v) if has else np.full(len(p), h); v = avg(med(v, min(12, len(v) // 2)), min(6, len(v) // 3)); kerb = np.isfinite(w) & (np.abs(w - v) < 1.2)
            row.append((v, float(kerb.mean()), has))
        keep = np.unique(np.concatenate([np.arange(0, len(p), 4), [len(p) - 1]]))
        out[i] = [[round(float(s[k]), 1) for k in keep], [round(float(row[0][0][k]), 2) for k in keep], [round(float(row[1][0][k]), 2) for k in keep], int(row[0][1] > .35), int(row[1][1] > .35), int(row[0][2]), int(row[1][2])]
    return out
