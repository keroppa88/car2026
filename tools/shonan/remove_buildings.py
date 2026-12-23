# 塗られた範囲(多角形)の中にある建物を shonan-city.json から外す
# 使い方: python3 remove_buildings.py polys.txt [--apply]   (1 行 1 多角形、"x,z x,z ...")
import json, sys
from matplotlib.path import Path
polys = [Path([tuple(map(float, p.split(','))) for p in l.split()]) for l in open(sys.argv[1]) if l.strip()]
fn = 'map/shonan-city.json'; d = json.load(open(fn))
keep, gone = [], []
for b in d['buildings']:
    p = b['p']; inside = sum(any(P.contains_point(q) for P in polys) for q in p)
    cx = sum(q[0] for q in p) / len(p); cz = sum(q[1] for q in p) / len(p)
    # 重心が範囲内、または頂点の半分以上が範囲内なら外す
    (gone if any(P.contains_point((cx, cz)) for P in polys) or inside * 2 >= len(p) else keep).append(b)
print('外す', len(gone), '残す', len(keep))
json.dump([b['p'] for b in gone], open('/tmp/removed_buildings.json', 'w'))
if '--apply' in sys.argv:
    d['buildings'] = keep
    json.dump(d, open(fn, 'w'), ensure_ascii=False, separators=(',', ':'))
