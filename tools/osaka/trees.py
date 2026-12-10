"""大阪: 街路樹(利用者が黄緑で塗った所)。塗った所の中に、7m 以上はなして木を置く(何度作っても同じ並び)。
map/osaka-course.json の trees: [[x, z, 高さ, 葉の幅], …] に書く。木は 2D の絵(十字に組んだ 2 枚の板)で描く(js/osaka-map.js)"""
import json, random, sys
from shapely.geometry import Polygon, Point
sys.path.insert(0, 'tools/osaka')
import edits

def place(areas, gap=7.0, seed=11):
    rr = random.Random(seed); out = []
    for A in areas:
        P = Polygon(A).buffer(0)
        x0, z0, x1, z1 = P.bounds
        n = int(P.area / 2) + 50; pts = []
        for _ in range(n * 6):
            x, z = rr.uniform(x0, x1), rr.uniform(z0, z1)
            if not P.contains(Point(x, z)): continue
            if any((x - a) ** 2 + (z - b) ** 2 < gap * gap for a, b in pts): continue
            pts.append((x, z))
        for x, z in pts: out.append([round(x, 2), round(z, 2), round(rr.uniform(8.0, 11.5), 1), round(rr.uniform(6.5, 9.0), 1)])
    return out

if __name__ == '__main__':
    p = 'map/osaka-course.json'; d = json.load(open(p))
    d['trees'] = place(edits.TREE_AREAS)
    print('木', len(d['trees']))
    json.dump(d, open(p, 'w'), separators=(',', ':'), ensure_ascii=False)
