"""大阪: 本コース(環状線)の上り下り(利用者の線、edits.ROUTE_UPDOWN)。
線は本コースの上に引いたもので、走る向きに 水色=上り・赤=下り・白=平ら。各組で上った分だけ下り(±0)、ほかの所の高さは変えない。
坂はなめらか(端で傾きが 0)。本コースにつながるわき道は、本コースと重なる所を本コースと同じだけ動かし、
まわり(変えた所から 250m より遠い所)は動かさずに、その間をなめらかにならす(つなぎ目がずれないように)
動かし方: python3 tools/osaka/route_updown.py  (map/osaka-course.json を書きかえる。もとのデータに 1 回だけ)"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
import numpy as np, scipy.sparse as sp_, scipy.sparse.linalg as spl
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'


def main():
    d = json.loads(OUT.read_text()); R = d['route']; n = len(R); S = d['spurs']
    idx = lambda x, z: min(range(n), key=lambda i: (R[i][0] - x) ** 2 + (R[i][2] - z) ** 2)
    dy = np.zeros(n)
    fwd = lambda a, b: list(range(a, b + 1)) if b >= a else list(range(a, n)) + list(range(0, b + 1))   # 走る向きに a から b まで(輪を回る)
    for grp in edits.ROUTE_UPDOWN:
        h = grp['h']; level = 0.0
        segs = [(idx(*L[0]), idx(*L[-1]), kind) for kind, L in grp['lines']]   # 線は走る順に並べてある
        prof = {}   # 点 → 上り下りの量(組の始まりからの差)
        for si_, (a, b, kind) in enumerate(segs):
            target = level + (h if kind == 'up' else -h if kind == 'down' else 0)
            ii = fwd(a, b)
            for j, i in enumerate(ii):
                u = j / max(1, len(ii) - 1); f = u * u * (3 - 2 * u); prof[i] = level + (target - level) * f
            level = target
            if si_ + 1 < len(segs):
                gap = fwd(b, segs[si_ + 1][0])
                if len(gap) < n // 2:   # 次の線がこの線の終わりと重なって始まる時(1 点手前など)は、すき間なし
                    for i in gap[1:-1]: prof[i] = level   # 線と線のすき間はそのままの高さ
        if 'until' in grp:
            for i in fwd(segs[-1][1], idx(*grp['until']))[1:]: prof[i] = level
        for i, v in prof.items():
            dy[i] = (grp['base'] + v - R[i][1]) if 'base' in grp else v
        print(grp.get('name'), '上り下り', segs, '高さの差', h, 'm、終わりの差', round(level, 2), '点', len(prof))
    old = [q[1] for q in R]
    for i in range(n): R[i][1] = round(R[i][1] + float(dy[i]), 2)
    # わき道: 本コースと重なる所(元の高さが本コースと同じ)は同じだけ動かす。変えた所から遠い所は 0。間はならす
    changed = [i for i in range(n) if abs(dy[i]) > 1e-6]
    CL = LineString([(R[i][0], R[i][2]) for i in changed]) if len(changed) > 1 else None
    if CL is None: OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':'))); return
    nodes = [(si, k) for si, o in enumerate(S) for k in range(len(o['p']))]; id_ = {nk: m for m, nk in enumerate(nodes)}
    nb = [set() for _ in nodes]; pos = {}
    for si, o in enumerate(S):
        P = o['p']
        for k in range(len(P) - 1): nb[id_[(si, k)]].add(id_[(si, k + 1)]); nb[id_[(si, k + 1)]].add(id_[(si, k)])
        for k in (0, len(P) - 1): pos.setdefault((round(P[k][0]), round(P[k][2])), []).append(id_[(si, k)])
    for ids in pos.values():
        for a in ids:
            for b in ids:
                if a != b: nb[a].add(b)
    fixed = {}
    for m, (si, k) in enumerate(nodes):
        q = S[si]['p'][k]; p = Point(q[0], q[2])
        if CL.distance(p) > 250: fixed[m] = 0.0; continue
        i = idx(q[0], q[2])
        if math.dist((q[0], q[2]), (R[i][0], R[i][2])) < 7.5 and abs(q[1] - old[i]) < 0.6: fixed[m] = float(dy[i])
    free = [m for m in range(len(nodes)) if m not in fixed]
    if free:
        A = sp_.lil_matrix((len(nodes), len(nodes))); b = np.zeros(len(nodes))
        for m in range(len(nodes)):
            if m in fixed: A[m, m] = 1; b[m] = fixed[m]; continue
            A[m, m] = len(nb[m]) or 1
            for t in nb[m]: A[m, t] = -1
        sol = spl.spsolve(A.tocsr(), b)
    else: sol = np.array([fixed[m] for m in range(len(nodes))])
    moved = 0
    for m, (si, k) in enumerate(nodes):
        if abs(sol[m]) > 1e-4: S[si]['p'][k][1] = round(S[si]['p'][k][1] + float(sol[m]), 2); moved += 1
    print('わき道の点を動かした', moved)
    # 料金所(高さを持っている)は、乗っている道と同じだけ動かす
    for t in d.get('tolls', []):
        best = None
        for m, (si, k) in enumerate(nodes):
            q = S[si]['p'][k]; dd = math.dist((q[0], q[2]), (t['x'], t['z']))
            if dd < 20 and (best is None or dd < best[0]): best = (dd, m)
        if best and abs(sol[best[1]]) > 1e-4: t['y'] = round(t['y'] + float(sol[best[1]]), 2); print('料金所の高さ', t.get('name'), t['y'])
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
