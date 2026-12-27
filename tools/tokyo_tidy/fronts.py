"""手順5: 建物の壁ごとの向き。0 = となりの建物にくっつく(窓なし)、1 = 横・裏(窓は少し)、2 = 道に面する、3 = いちばん大きい道に面する(入口)"""
from common import *
from carriage import Rays

def build(d, C, P, B, lm):
    houses = [shape(b['p']) for b in d['buildings']] ; n0 = len(houses); houses += [shape(r) for l in lm['landmarks'] for r in l['fp'] if len(r) > 2]
    road = Rays(C.union(B).boundary); wide = STRtree([LineString(r['pts']) for r in d['roads'] if len(r['pts']) > 1]); ww = np.array([width(r) * (2 if r['oneway'] and r['lanes'] > 1 else 1) for r in d['roads'] if len(r['pts']) > 1]); kinds = np.array([r['kind'] == 'service' for r in d['roads'] if len(r['pts']) > 1])
    A, N, L, own = [], [], [], []
    for i, b in enumerate(d['buildings']):
        o = np.array(b['p'], float); q = np.roll(o, -1, 0); v = q - o; l = np.maximum(np.hypot(*v.T), 1e-6); n = np.stack([v[:, 1], -v[:, 0]], 1) / l[:, None]; a = np.sum(o[:, 0] * q[:, 1] - q[:, 0] * o[:, 1])
        if a < 0: n = -n    # 外向き
        A.append((o + q) / 2); N.append(n); L.append(l); own += [i] * len(o)
    A, N, L, own = np.concatenate(A), np.concatenate(N), np.concatenate(L), np.array(own); s = A + N * .25
    tree = STRtree(houses); ray = shapely.linestrings(np.stack([s, s + N * 26], 1)); a, b = tree.query(ray, predicate='intersects'); ok = b != own[a]; a, b = a[ok], b[ok]
    block = np.full(len(A), np.inf)
    H = np.array(houses, dtype=object); dd = shapely.distance(shapely.points(s[a]), shapely.intersection(ray[a], H[b])); np.minimum.at(block, a, dd)
    rd = road.hit(s, N, 26); flag = np.where(block < 2.2, 0, 1); street = (rd < 20) & (rd < block + .5) & (L > 1.2); flag[street] = 2
    # 面している道の広さ
    k = np.flatnonzero(street); q = shapely.points(A[k] + N[k] * (rd[k] + 2)[:, None]); ia, ib = wide.query(q, predicate='dwithin', distance=16); w = np.zeros(len(A)); np.maximum.at(w, k[ia], np.where(kinds[ib], 2, ww[ib]))
    out, i = [], 0
    for b in d['buildings']:
        m = len(b['p']); f = flag[i:i + m].copy(); sc = np.where(f == 2, w[i:i + m] + np.minimum(L[i:i + m], 30) * .12, 0)
        if sc.max() > 0:
            top = sc.max(); f[(sc > top - .8) & (L[i:i + m] > 2)] = 3
        out.append(''.join(map(str, f))); i += m
    c = np.bincount(flag, minlength=3); print('壁: くっつく %d 横・裏 %d 道 %d' % tuple(c[:3])); return out
