# 斜めからの絵の視点を選ぶ: 見たい所のまわりを 30° ずつ回り、目がビルの中になく、見たい所までの線がビルにかかりにくい向きを選ぶ
# 使い方: python3 -I pick_views.py <targets.json> <出力 views.json>
#   targets.json: [{"name": .., "at": [x, y, z], "dist": 90, "height": 55}](dist・height は省いてよい)
# ビルの高さは分からないことが多いので、線の高さが 45m より低い所でビルの足元にかかったら「さえぎられる」とする
import json, math, os, sys
import numpy as np
from shapely.geometry import Point, Polygon
from shapely.strtree import STRtree
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..')
D = json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-city.json')))
polys = []
for b in D['buildings']:
    try:
        p = Polygon(b['p']).buffer(0)
        if p.area > 4: polys.append(p)
    except Exception: pass
for L in json.load(open(os.path.join(ROOT, 'map', 'nihonbashi-landmarks.json')))['landmarks']:
    for r in L.get('fp', []):
        try: polys.append(Polygon(r).buffer(0))
        except Exception: pass
tree = STRtree(polys)
def inside(x, z):
    pt = Point(x, z)
    return any(polys[i].contains(pt) for i in tree.query(pt))
T = json.load(open(sys.argv[1])); out = []
for t in T:
    ax, ay, az = t['at']; dist, hgt = t.get('dist', 90), t.get('height', 55)
    best = None
    for k in range(12):
        a = math.radians(k * 30 + t.get('rot', 0)); ex, ez, ey = ax + math.cos(a) * dist, az + math.sin(a) * dist, ay + hgt
        if inside(ex, ez): continue
        blocked = 0
        for s in np.linspace(0.05, 0.95, 40):
            x, z, y = ex + (ax - ex) * s, ez + (az - ez) * s, ey + (ay - ey) * s
            if y < 45 and inside(x, z): blocked += 1
        if best is None or blocked < best[0]: best = (blocked, [round(ex, 1), round(ey, 1), round(ez, 1)])
    if best is None: print('視点なし', t['name']); continue
    out.append({'name': t['name'], 'eye': best[1], 'at': t['at'], 'fov': t.get('fov', 55)})
    print(t['name'], 'さえぎり', best[0], '/40')
json.dump(out, open(sys.argv[2], 'w'), ensure_ascii=False)
