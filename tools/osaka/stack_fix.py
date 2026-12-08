"""大阪: 2 本の道が上下に重なって走る所の高さを直す(利用者が線で示した所、edits.STACKS)。
- 赤の道(top)はいつもいちばん上。そのまま動かさない
- 水色の道(under)は赤の下を通る: 赤と路面が重なる所は、赤より 7m 以上低くする(高架の桁の下に車が通れる高さ)
- 水色の道が赤へ合流する所(merge): 水色の道を、合流点(白い線)で終わらせ、最後の 75m で赤の道の中心へ寄せて同じ高さにする。その先(赤と重なっていた所)は消す
- 消す道(drop): 赤の道とほとんど重なって高さもそろわない、同じ所を走る道
高さは、決めた所(合流点・地面に下りる端・動かさない所)を固定して、まわりをなめらかにならす
動かし方: python3 tools/osaka/stack_fix.py  (map/osaka-course.json を書きかえる)"""
import json, math
from pathlib import Path
from shapely.geometry import LineString, Point
import edits

OUT = Path(__file__).resolve().parents[2] / 'map/osaka-course.json'
GAP = 7.0


def half(o, k): return o['ln'][min(k, len(o['ln']) - 1)] * 1.75 + 1


def near_idx(P, x, z): return min(range(len(P)), key=lambda j: (P[j][0] - x) ** 2 + (P[j][2] - z) ** 2)


def main():
    d = json.loads(OUT.read_text()); S = d['spurs']
    for st in edits.STACKS:
        top = [S[i] for i in st['top']]
        # 1) 合流: 水色の道を合流点で切り、最後を赤へ寄せる
        mo, mt = S[st['merge']['spur']], S[st['merge']['into']]
        mx, mz = st['merge']['at']
        k_end = near_idx(mo['p'], mx, mz); mo['p'] = mo['p'][:k_end + 1]; mo['ln'] = mo['ln'][:k_end + 1]
        if 'wl' in mo: mo['wl'] = mo['wl'][:k_end + 1]
        acc = 0.0; blend = []
        for k in range(k_end, -1, -1):
            if k < k_end: acc += math.hypot(mo['p'][k + 1][0] - mo['p'][k][0], mo['p'][k + 1][2] - mo['p'][k][2])
            if acc > 75: break
            blend.append((k, acc))
        for k, a in blend:
            u = 1 - a / 75; f = u * u * (3 - 2 * u); q = mo['p'][k]; j = near_idx(mt['p'], q[0], q[2]); t = mt['p'][j]
            q[0] = round(q[0] + (t[0] - q[0]) * f, 2); q[2] = round(q[2] + (t[2] - q[2]) * f, 2)
        mo['end'] = 'merge'
        # 2) 高さ: 水色の道どうしを 1 つの網にして、赤の下は赤 -7m 以下、固定する所を決めてならす
        nodes = []   # (spur, k)
        for si in st['under']:
            for k in range(len(S[si]['p'])): nodes.append((si, k))
        idx = {nk: n for n, nk in enumerate(nodes)}
        pos = {}
        for si, k in nodes: pos.setdefault((round(S[si]['p'][k][0], 0), round(S[si]['p'][k][2], 0)), []).append(idx[(si, k)])
        nb = [set() for _ in nodes]
        for si in st['under']:
            for k in range(len(S[si]['p']) - 1): nb[idx[(si, k)]].add(idx[(si, k + 1)]); nb[idx[(si, k + 1)]].add(idx[(si, k)])
        for ids in pos.values():
            for a in ids:
                for b in ids:
                    if a != b: nb[a].add(b)
        y = [S[si]['p'][k][1] for si, k in nodes]
        cap = [math.inf] * len(nodes); pin = {}
        tl = [LineString([(q[0], q[2]) for q in o['p']]) for o in top]
        for n, (si, k) in enumerate(nodes):
            q = S[si]['p'][k]
            for o, L in zip(top, tl):
                if L.distance(Point(q[0], q[2])) < half(S[si], k) + 4.5 - 0.3:   # 路面が重なる所(赤は 2 車線。横に並んでふれるだけの所は除く)
                    j = near_idx(o['p'], q[0], q[2]); cap[n] = min(cap[n], o['p'][j][1] - GAP)
        for si, k0, k1 in st['keep']:   # 動かさない所
            for k in range(k0, (len(S[si]['p']) if k1 is None else k1)): pin[idx[(si, k)]] = y[idx[(si, k)]]
        for si in st['under']:
            if S[si]['end'] == 'ground': pin[idx[(si, len(S[si]['p']) - 1)]] = y[idx[(si, len(S[si]['p']) - 1)]]
        last = idx[(st['merge']['spur'], len(mo['p']) - 1)]; q = mo['p'][-1]; pin[last] = mt['p'][near_idx(mt['p'], q[0], q[2])][1]
        for n in range(len(nodes)):   # 合流の 75m は赤と同じ高さ(重なっても段にならないように)
            si, k = nodes[n]
            if si == st['merge']['spur'] and any(k == kk for kk, _ in blend): pin[n] = mt['p'][near_idx(mt['p'], S[si]['p'][k][0], S[si]['p'][k][2])][1]; cap[n] = math.inf
        y = [min(v, c) for v, c in zip(y, cap)]
        for n, v in pin.items(): y[n] = v
        # なめらかにする: 固定した所の間をつなぐ(連立方程式)。赤の下で高すぎる点は赤 -7m に固定して、解き直す
        import numpy as np, scipy.sparse as sp_, scipy.sparse.linalg as spl
        fixed = dict(pin)
        for _ in range(50):
            A = sp_.lil_matrix((len(nodes), len(nodes))); b = np.zeros(len(nodes))
            for n in range(len(nodes)):
                if n in fixed: A[n, n] = 1; b[n] = fixed[n]; continue
                A[n, n] = len(nb[n])
                for m in nb[n]: A[n, m] = -1
            y = list(spl.spsolve(A.tocsr(), b))
            over = [n for n in range(len(nodes)) if n not in fixed and y[n] > cap[n] + 1e-6]
            if not over: break
            for n in over: fixed[n] = cap[n]
        for n, (si, k) in enumerate(nodes): S[si]['p'][k][1] = round(y[n], 2)
        for si in st.get('drop', []): S[si]['_drop'] = True
        print('重なりを直した: 下の道', st['under'], '上の道', st['top'], '合流', st['merge']['spur'], '→', st['merge']['into'], '消した道', st.get('drop', []))
    d['spurs'] = [o for o in S if not o.get('_drop')]
    OUT.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))


if __name__ == '__main__':
    main()
