"""手順4: 道ごとの左右のふち(車線を引く幅)。横の道の口では、前後のふちをまっすぐつなぐ"""
from common import *
from carriage import Rays

def fill(v):
    ok = np.isfinite(v); i = np.arange(len(v)); return np.interp(i, i[ok], v[ok]) if ok.any() else v
def med(v, k): 
    q = np.pad(v, k, mode='edge'); return np.median(np.lib.stride_tricks.sliding_window_view(q, 2 * k + 1), axis=1)
def avg(v, k): return np.convolve(np.pad(v, k, mode='edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')

def build(d, C, P, B, drop):
    edge, walk, out = Rays(C.union(B).boundary), Rays(P.boundary), {}
    for i, r in enumerate(d['roads']):
        if i in drop or r['bridge'] or r['kind'] == 'service': continue
        p, s = resample(r['pts'], 1.5)
        if len(p) < 4: continue
        n, h = normals(p), width(r) / 2; row = []
        for sg in (-1, 1):   # 右(−)、左(+)
            v = edge.hit(p, n * sg, h + 6); w = walk.hit(p, n * sg, h + 6); far = 2.6 if r['oneway'] and sg < 0 else 4.2
            v[(v > h + far) | (v < h * .45)] = np.nan; has = np.isfinite(v).mean() > .3
            v = fill(v) if has else np.full(len(p), h); v = avg(med(v, min(12, len(v) // 2)), min(6, len(v) // 3)); kerb = np.isfinite(w) & (np.abs(w - v) < 1.2)
            row.append((v, float(kerb.mean()), has))
        keep = np.unique(np.concatenate([np.arange(0, len(p), 4), [len(p) - 1]]))
        out[i] = [[round(float(s[k]), 1) for k in keep], [round(float(row[0][0][k]), 2) for k in keep], [round(float(row[1][0][k]), 2) for k in keep], int(row[0][1] > .35), int(row[1][1] > .35), int(row[0][2]), int(row[1][2])]
    return out
