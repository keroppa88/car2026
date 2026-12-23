# 塗られた範囲(多角形)の中の建物・道路を shonan-city.json から外す
# 使い方: python3 tools/shonan/remove_area.py polys.txt [--roads] [--apply]   (1 行 1 多角形、"x,z x,z ...")
# 建物: 重心が範囲内、または頂点の半分以上が範囲内なら外す
# 道路: 範囲内の点と、範囲を通る区間を外し、外に残る部分を別の道路として残す(交差点の番号も付け直す)
import json, sys
from matplotlib.path import Path
polys = [Path([tuple(map(float, p.split(','))) for p in l.split()]) for l in open(sys.argv[1]) if l.strip()]
ins = lambda q: any(P.contains_point(q) for P in polys)
fn = 'map/shonan-city.json'; d = json.load(open(fn))
keep = []
for b in d['buildings']:
    p = b['p']; cx = sum(q[0] for q in p) / len(p); cz = sum(q[1] for q in p) / len(p)
    if not (ins((cx, cz)) or sum(map(ins, p)) * 2 >= len(p)): keep.append(b)
print('建物 外す', len(d['buildings']) - len(keep)); d['buildings'] = keep
if '--roads' in sys.argv:
    out, cut = [], 0
    for r in d['roads']:
        p = r['pts']; inside = [ins(q) for q in p]
        def seg_in(i):   # 区間 i→i+1 が範囲を通るか(4 分割して調べる)
            (x0, z0), (x1, z1) = p[i], p[i + 1]
            return any(ins((x0 + (x1 - x0) * t, z0 + (z1 - z0) * t)) for t in (.25, .5, .75))
        if not any(inside) and not any(seg_in(i) for i in range(len(p) - 1)): out.append(r); continue
        cut += 1
        runs, cur = [], []
        for i in range(len(p)):
            if inside[i]:
                if len(cur) > 1: runs.append(cur)
                cur = []; continue
            if cur and seg_in(i - 1):
                if len(cur) > 1: runs.append(cur)
                cur = []
            cur.append(i)
        if len(cur) > 1: runs.append(cur)
        for run in runs:
            m = {k: j for j, k in enumerate(run)}
            nr = dict(r); nr['pts'] = [p[k] for k in run]
            nr['junctions'] = [m[k] for k in r['junctions'] if k in m]
            out.append(nr)
    print('道路 切った', cut, '本 →', len(d['roads']), '→', len(out)); d['roads'] = out
if '--apply' in sys.argv:
    json.dump(d, open(fn, 'w'), ensure_ascii=False, separators=(',', ':'))
