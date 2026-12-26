# 座標で塗ってもらった形の中だけに、目隠しの木を植える → map/akagi-course.json の screenTrees [x, z, 高さ, 葉の幅の上限]
# 使い方: python3 tools/akagi/plant_poly.py 高さの表.json   (表: [[z ごとの行]] x=-1620.. z=1750.. 2m 刻み。ゲームの groundHeightAt)
import json, random, sys, re
P = [[-1517.5,1815],[-1537.75,1827],[-1542.25,1821.75],[-1553.25,1797.25],[-1560.5,1782.25],[-1547.75,1771.75],[-1522.25,1766.25],[-1556.5,1781.5],[-1539,1819.25],[-1521.25,1814]]
LOT, SPACE = 4.1, 2.7   # 駐車場の高さ、木の間
H = json.load(open(sys.argv[1]))['h']; random.seed(1226)
def ground(x, z):
    a, b = (x + 1620) / 2, (z - 1750) / 2; i, j = int(a), int(b); a -= i; b -= j
    return (H[j][i]*(1-a) + H[j][i+1]*a)*(1-b) + (H[j+1][i]*(1-a) + H[j+1][i+1]*a)*b
def inside(x, z):
    c = False
    for (x1, z1), (x2, z2) in zip(P, P[1:] + P[:1]):
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c
T, paved = [], 0
for _ in range(60000):
    x, z = random.uniform(-1561, -1517), random.uniform(1766, 1828)
    if not inside(x, z) or any((x-a)**2 + (z-b)**2 < SPACE**2 for a, b, *_ in T): continue
    g = ground(x, z)
    if all(abs(ground(x+a, z+b) - LOT) < .03 for a, b in ((0,0),(1,0),(-1,0),(0,1),(0,-1))): paved += 1; continue   # 舗装の上
    T.append([round(x, 2), round(z, 2), round(max(8, min(22, LOT + random.uniform(6, 9) - g)), 1), 11])
p = 'map/akagi-course.json'; s = open(p).read(); s = re.sub(r',"screenTrees":\[\[.*?\]\]', '', s)
s = s.replace(',"loopTopAt"', ',"screenTrees":' + json.dumps(T, separators=(',', ':')) + ',"loopTopAt"', 1); json.loads(s); open(p, 'w').write(s)
print(len(T), '本', '舗装の上でやめた点', paved, '高さ', min(t[2] for t in T), max(t[2] for t in T))
