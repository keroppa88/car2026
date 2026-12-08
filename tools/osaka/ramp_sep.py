"""大阪: 本線から分かれて地面へ下りる道(利用者の線、edits.RAMP_SEPARATE)。
分かれてすぐ(路面がまだ元の道と重なっている間)は、元の道と同じ高さで走り、離れてから下りはじめる。
下りる道とその先の道(chain)の高さは、重なる所(元の道の高さ)と地面の端(0m)を固定して、なめらかにならす
動かし方: python3 tools/osaka/ramp_sep.py  (map/osaka-course.json を書きかえる)"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
import numpy as np, scipy.sparse as sp_, scipy.sparse.linalg as spl
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'


def half(o, k): return o['ln'][min(k, len(o['ln']) - 1)] * 1.75 + 1


def main():
    d = json.loads(OUT.read_text()); S = d['spurs']
    for st in edits.RAMP_SEPARATE:
        src = S[st['from']]; L = LineString([(q[0], q[2]) for q in src['p']])
        nodes = [(si, k) for si in st['chain'] for k in range(len(S[si]['p']))]; idx = {nk: n for n, nk in enumerate(nodes)}
        nb = [set() for _ in nodes]; pos = {}
        for si in st['chain']:
            P = S[si]['p']
            for k in range(len(P) - 1): nb[idx[(si, k)]].add(idx[(si, k + 1)]); nb[idx[(si, k + 1)]].add(idx[(si, k)])
            for k in (0, len(P) - 1): pos.setdefault((round(P[k][0]), round(P[k][2])), []).append(idx[(si, k)])
        for ids in pos.values():
            for a in ids:
                for b in ids:
                    if a != b: nb[a].add(b)
        # 横: 分かれてから 60m で、元の道と路面が重ならない所(半分の幅どうし + 0.2m)まで外へ出す
        P = S[st['chain'][0]]['p']; o0 = S[st['chain'][0]]; acc = 0.0
        for k in range(1, len(P)):
            acc += math.hypot(P[k][0] - P[k - 1][0], P[k][2] - P[k - 1][2])
            q = P[k]; p_ = Point(q[0], q[2]); s_ = L.project(p_); c = L.interpolate(s_)
            a, b = L.interpolate(max(0, s_ - 2)), L.interpolate(min(L.length, s_ + 2)); tl = math.hypot(b.x - a.x, b.y - a.y) or 1; nx, nz = (b.y - a.y) / tl, -(b.x - a.x) / tl
            lat = (q[0] - c.x) * nx + (q[2] - c.y) * nz; need = half(o0, k) + 4.5 + 0.2
            if abs(lat) >= need or acc > 400: continue
            u = min(1.0, acc / 60); f = u * u * (3 - 2 * u); sg = 1 if lat >= 0 else -1
            tgt = lat + (sg * need - lat) * f
            if abs(tgt) > abs(lat): q[0] = round(q[0] + nx * (tgt - lat), 2); q[2] = round(q[2] + nz * (tgt - lat), 2)
        fixed = {}
        for k, q in enumerate(P):   # 分かれてすぐ、路面が元の道と重なっている間は同じ高さ
            if L.distance(Point(q[0], q[2])) >= half(S[st['chain'][0]], k) + 4.5 - 0.3: break
            j = min(range(len(src['p'])), key=lambda j: (src['p'][j][0] - q[0]) ** 2 + (src['p'][j][2] - q[2]) ** 2)
            fixed[idx[(st['chain'][0], k)]] = src['p'][j][1]
        for si in st['chain']:
            if S[si]['end'] == 'ground': fixed[idx[(si, len(S[si]['p']) - 1)]] = 0.0
        A = sp_.lil_matrix((len(nodes), len(nodes))); b = np.zeros(len(nodes))
        for n in range(len(nodes)):
            if n in fixed: A[n, n] = 1; b[n] = fixed[n]; continue
            A[n, n] = len(nb[n])
            for m in nb[n]: A[n, m] = -1
        y = spl.spsolve(A.tocsr(), b)
        for n, (si, k) in enumerate(nodes): S[si]['p'][k][1] = round(float(y[n]), 2)
        print('下りる道', st['chain'], ': 元の道', st['from'], 'と重なる', len(fixed) - sum(1 for si in st['chain'] if S[si]['end'] == 'ground'), '点を同じ高さに')
        for si in st.get('drop', []): S[si]['_drop'] = True
    d['spurs'] = [o for o in S if not o.get('_drop')]
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
