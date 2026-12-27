"""手順2: 横断歩道と停止線。点群で見つけた位置をもとに、ならした車道のふちからふちまで・道に直角に置き直し、停止線はその手前の進む側だけに引く"""
from collections import defaultdict
from common import *
from carriage import Rays

class Axes:
    """道の中心線のつながり。ある点から道なりに、いちばん近い交差点までの距離を調べる"""
    def __init__(self, d, drop):
        self.r = d['roads']; self.use = [i for i in range(len(self.r)) if i not in drop]; self.node = defaultdict(list); self.cum = {}
        for i in self.use:
            p = self.r[i]['pts']; self.cum[i] = cum(p)
            for k, q in enumerate(p): self.node[tuple(q)].append((i, k))
        self.deg = {}
        for q, v in self.node.items(): self.deg[q] = sum((k > 0) + (k < len(self.r[i]['pts']) - 1) for i, k in v if self.r[i]['kind'] != 'service')
        seg, self.of = [], []
        for i in self.use:
            if self.r[i]['kind'] == 'service': continue
            p = self.r[i]['pts']
            for k in range(len(p) - 1): seg.append(LineString([p[k], p[k + 1]])); self.of.append((i, k))
        self.tree = STRtree(seg); self.seg = seg
    def ahead(self, i, s, dir_, lim=60, seen=()):
        """道 i の道のり s から dir_ の向きに、交差点(3 本以上が集まる点)までの距離"""
        c = self.cum[i]; p = self.r[i]['pts']; ks = [k for k in range(len(p)) if (c[k] - s) * dir_ > .01]; ks.sort(key=lambda k: (c[k] - s) * dir_)
        for k in ks:
            g = (c[k] - s) * dir_
            if g > lim: return None
            if self.deg.get(tuple(p[k]), 0) >= 3: return g
        end = len(p) - 1 if dir_ > 0 else 0; g = abs(c[end] - s)
        for j, k in self.node[tuple(p[end])]:
            if j == i or j in seen or self.r[j]['kind'] == 'service': continue
            t = self.ahead(j, self.cum[j][k], 1 if k == 0 else -1, lim - g, (*seen, i))
            return None if t is None else g + t
        return None

def frame(ang): t = np.array([math.sin(ang), math.cos(ang)]); return t, np.array([t[1], -t[0]])
def rectangle(c, t, n, W, D): return Polygon([c + t * D / 2 * a + n * W / 2 * b for a, b in ((1, 1), (1, -1), (-1, -1), (-1, 1))])

def build(d, marks, C, P, B, drop):
    ax = Axes(d, drop); walk = Rays(P.boundary); edge = Rays(C.union(B).boundary); shapely.prepare(C); shapely.prepare(P); road = C.union(B); shapely.prepare(road); out = []; why = defaultdict(int)
    for x, z, ang, W, D, *_ in marks:
        c = np.array([x, z], float); t, n = frame(ang)
        # 横切る道: 真ん中に近い中心線の向きへ合わせる(12 度より大きくずれている時はもとの向き)
        near = [(ax.seg[k].distance(Point(c)), k) for k in ax.tree.query(Point(c).buffer(W / 2 + 3))]
        cand = []
        for dist, k in near:
            a = np.array(ax.seg[k].coords); u = a[1] - a[0]; l = np.hypot(*u)
            if l < .3: continue
            u /= l; cs = float(u @ t)
            if abs(cs) > .9: cand.append((dist, k, u * np.sign(cs), l))
        if not cand: why['道がない'] += 1; continue
        cand.sort(key=lambda q: q[0]); w = sum(q[2] * min(q[3], 10) / (1 + q[0]) for q in cand[:4]); w /= np.hypot(*w)
        if w @ t > .955: t = w; n = np.array([t[1], -t[0]])
        best = None; D = 4.0 if W > 9 else 3.0
        for push in (0, 1, -1, 2, -2, 3, -3, 4.5, -4.5, 6, -6):
            q = c + t * push
            if not road.contains(Point(q)):
                q = next((q + n * o for o in (1, -1, 2, -2, 3, -3) if road.contains(Point(q + n * o))), None)
                if q is None: continue
            o = np.array([-.5, -.25, 0, .25, .5]) * (D + .6); pts = q + t * o[:, None]; e = []
            for s in (-1, 1):
                h = edge.hit(pts, np.repeat((n * s)[None], 5, 0), 50); g = walk.hit(pts, np.repeat((n * s)[None], 5, 0), 50); e.append((np.median(h), h.max() - h.min(), np.median(g) - np.median(h)))
            wide = e[0][0] + e[1][0]
            if not np.isfinite(wide) or wide < 2.6 or wide > 48: continue
            bad = e[0][1] + e[1][1] + (2 if e[0][2] > .5 else 0) + (2 if e[1][2] > .5 else 0) + abs(push) * .25 + max(0, abs(wide - W) - 4) * .3
            if best is None or bad < best[0] - .2: best = (bad, q + n * (e[1][0] - e[0][0]) / 2, wide, e)
        if best is None: why['幅が合わない'] += 1; continue
        if best[0] > 7: why['角にかかる'] += 1; continue
        out.append({'c': best[1], 't': t, 'n': n, 'W': best[2], 'D': D, 'bad': best[0]})
    # 重なり: 形のよい方を残す
    out.sort(key=lambda q: (q['bad'], -q['W'])); keep = []; tree = []
    for q in out:
        g = rectangle(q['c'], q['t'], q['n'], q['W'] - .6, q['D'] + 1.2)
        if any(np.hypot(*(q['c'] - k['c'])) < (q['W'] + k['W']) / 2 + 5 and g.intersects(k['g']) for k in keep): why['重なり'] += 1; continue
        q['g'] = g; keep.append(q)
    # 停止線
    stops, quiet = [], defaultdict(list)
    for q in keep:
        cross = LineString([q['c'] - q['n'] * q['W'] / 2, q['c'] + q['n'] * q['W'] / 2]); hits = []
        for k in ax.tree.query(cross, predicate='intersects'):
            i, j = ax.of[k]; a = np.array(ax.seg[k].coords); u = a[1] - a[0]; l = np.hypot(*u); u = u / max(l, 1e-9)
            if abs(u @ q['t']) < .8: continue
            pt = ax.seg[k].intersection(cross)
            if pt.geom_type != 'Point': continue
            hits.append((i, ax.cum[i][j] + np.hypot(pt.x - a[0][0], pt.y - a[0][1]), u, np.array([pt.x, pt.y])))
        seen = set(); q['roads'] = len(hits)
        for i, s, u, pt in hits:
            if i in seen: continue
            seen.add(i); r = d['roads'][i]; h = width(r) / 2; f, b = ax.ahead(i, s, 1), ax.ahead(i, s, -1); f, b = 1e9 if f is None else f, 1e9 if b is None else b
            for dr in ((1,) if r['oneway'] else (1, -1)):
                near_, far_ = (f, b) if dr > 0 else (b, f)
                if min(f, b) < 45 and near_ > far_: continue      # 交差点から出ていく側には引かない
                v = u * dr; left = np.array([v[1], -v[0]]); p = pt - v * (q['D'] / 2 + 2.2) / max(.8, abs(v @ q['t']))
                if not road.contains(Point(p)): continue
                e = edge.hit(p[None], left[None], h + 4)[0]; hi = e - .25 if e < h + 3 else h - .3
                if r['oneway']:
                    e = edge.hit(p[None], -left[None], h + 4)[0]; lo = -(e - .25) if e < h + 3 else -(h - .3)
                    o = [np.dot(k[3] - pt, left) for k in hits if k[0] != i and d['roads'][k[0]]['oneway']]   # となりの車線のかたまりへはみ出さない
                    for g_ in o:
                        if 0 < -g_ < h * 2 + 6: lo = max(lo, g_ / 2)
                        if 0 < g_ < h * 2 + 6: hi = min(hi, g_ / 2)
                else: lo = .12 if h > 2.6 else -(h - .3)
                if hi - lo < 1.6: continue
                stops.append((p + left * (lo + hi) / 2, math.atan2(v[0], v[1]), hi - lo, i))
            # 交差点の中(横断歩道の先)には車線の線を引かない
            if min(f, b) < 45:
                quiet[i].append((s - q['D'] / 2 - .4, s + f) if f <= b else (s - b, s + q['D'] / 2 + .4))
            else: quiet[i].append((s - q['D'] / 2 - .4, s + q['D'] / 2 + .4))
    print('横断歩道', len(marks), '→', len(keep), dict(why), '停止線', len(stops)); return keep, stops, quiet
