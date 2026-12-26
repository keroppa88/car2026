# 座標で塗ってもらった形の中だけに、林として木を植える → map/akagi-course.json の groveTrees [x, z, 高さ]
# 形を足す時は AREAS に足して実行する。高い木と低い木をまぜて、向こうがすけて見えないようにする
import json, random, re
AREAS = [   # 利用者の座標のまま
    [[-201.75,272],[-192,268.25],[-141.75,264.5],[-127.75,250.75],[-111.75,249],[-80.5,210.75],[-73,201.5],[-65.75,144.75],[-58.25,122.5],[-44.75,119.75],[-49.75,160.75],[-53.75,197.75],[-93.25,258.75],[-112.75,264.75],[-136.5,277.75],[-158.75,276],[-223.75,297.5],[-226.5,278.75],[-221,272.25]],   # 新坂平の草地の奥のふち
]
def inside(P, x, z):
    c = False
    for (x1, z1), (x2, z2) in zip(P, P[1:] + P[:1]):
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1: c = not c
    return c
p = 'map/akagi-course.json'; s = open(p).read(); T = []
for k, P in enumerate(AREAS):
    random.seed(1227 + k); X = [q[0] for q in P]; Z = [q[1] for q in P]; n = len(T)
    for low, apart in ((False, 4.8), (True, 3.1)):   # 高い木を先に、そのすき間に低い木
        for _ in range(40000):
            x, z = random.uniform(min(X), max(X)), random.uniform(min(Z), max(Z))
            if not inside(P, x, z) or any((x - a) ** 2 + (z - b) ** 2 < apart ** 2 for a, b, _h in T): continue
            T.append([round(x, 2), round(z, 2), round(random.uniform(6, 9.5) if low else random.uniform(11, 17), 1)])
    print('場所', k + 1, len(T) - n, '本')
s = re.sub(r',"groveTrees":\[\[.*?\]\]', '', s); s = s.replace(',"loopTopAt"', ',"groveTrees":' + json.dumps(T, separators=(',', ':')) + ',"loopTopAt"', 1); json.loads(s); open(p, 'w').write(s)
