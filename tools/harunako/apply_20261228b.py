"""2026-12-28 の指示(榛名湖・駐車場): 赤線の平らな所へ駐車場を広げ、水色(坂のわきの高い所)は草地に、坂道のわきはコンクリートの壁をやめて土の斜面に。
apply_20261228.py のあとに動かす。何度動かしても同じ結果になる。
動かし方: python3 tools/harunako/apply_20261228b.py   (リポジトリの一番上で)"""
import json, cv2, numpy as np
F = 'map/harunako-course.json'; d = json.load(open(F)); gp = d['groundPaint']
RED = [[-588.75, -746.25], [-584.75, -784.5], [-611, -788], [-610, -720], [-602, -717], [-594, -716.25], [-592.25, -717.75]]   # 利用者の赤線のまま

# ---- 高さ: 広場は赤線の南半分だけ水平に(北はもともと平ら)。坂道は土の斜面 ----
d['regrade']['lot']['pts'] = [[-610.4, -748], [-610, -720], [-602, -717], [-594, -716.25], [-592.25, -717.75], [-588.75, -746.25], [-588.6, -748]]
ramp = d['regrade']['roads'][0]; ramp['soil'] = True
if ramp['line'][-1][1] < -716: ramp['line'][-1] = [-598.6, -715.5, 19.15]   # 坂は広場のふちで終わる(広場の角を削らない)

# ---- 駐車の車: 草地になった所の 4 台を、駐車場の西の列へ ----
move = {(-609.5, -696.5): (-606.8, -729.5), (-609.5, -701.5): (-606.9, -734.5), (-609.5, -706.5): (-606.7, -744.75), (-608.12, -720.25): (-606.8, -724.25)}
for c in d['parkCarsExact']:
    if (c[0], c[1]) in move: c[0], c[1] = move[c[0], c[1]]

# ---- 駐車場の中の草の株はなくす ----
def inside(x, z):
    c = False
    for (a, b), (u, v) in zip(RED, RED[-1:] + RED[:-1]):
        if (b > z) != (v > z) and x < (u - a) * (z - b) / (v - b) + a: c = not c
    return c
g = d['grassSpots']; d['grassSpots'] = [v for i in range(0, len(g), 2) if not inside(g[i], g[i + 1]) for v in g[i:i + 2]]

# 坂道の土の斜面: 上のふちとすそに、まばらに草の株(作りもの感を消す)
rnd = np.random.default_rng(7)
for (x, z, y), (x2, z2, y2) in zip(ramp['line'][6:-2], ramp['line'][7:-1]):
    for s in (-1, 1):
        n = 1 if z2 - z > -4 else 6
        for t in rnd.random(n):
            o = rnd.choice([3.5, 4.1, 5.2, 6.4, 7.2]) + rnd.random() * .7
            d['grassSpots'] += [round(x + (x2 - x) * t + s * o, 2), round(z + (z2 - z) * t, 2)]

# ---- 塗り絵 ---- mark: G = 古いアスファルト、paint: A = その下地
im = cv2.imread('map/harunako-paint.png', -1); mk = cv2.imread('map/harunako-mark.png', -1); H, W = im.shape[:2]
def mask(pts):   # 絵の 1 点は、画面では 0.4m(半点)だけ x・z の大きい方に出るので、その分を引いて線のとおりに合わせる
    m = np.zeros((H, W), np.uint8); cv2.fillPoly(m, [np.round((np.array(pts, float) - [gp['x0'] + .4, gp['z0'] + .4]) / gp['res'] * 16).astype(np.int32)], 255, cv2.LINE_AA, 4); return m
# 坂道の舗装は、水平にした路面の幅(まん中から 2.8m。両わきは草の路肩)だけ。わきの土の斜面へはみ出さない
line = [p for p in ramp['line'] if p[1] < -640]
edge = lambda s: [[x + s * 2.8, z] for x, z, *_ in line]
strip = mask(edge(-1) + [[-601.4, -718], [-595.8, -718]] + edge(1)[::-1])
top = line[0][1]; strip = np.maximum(strip, mask([[line[0][0] - 2.8, top], [line[0][0] + 2.8, top], [line[0][0] + 2.9, top + 2.5], [line[0][0] - 2.7, top + 2.5]]))   # もとの道の絵へ重ねてつなぐ
box = mask([[-625, top], [-590, top], [-590, -681.5], [-570, -681.5], [-570, -785], [-625, -785]]) > 0
pave = np.maximum(mask(RED), strip)
im[box] = 0; mk[box] = 0
im[:, :, 3] = np.maximum(im[:, :, 3], cv2.erode(pave, np.ones((3, 3), np.uint8))); mk[:, :, 1] = np.maximum(mk[:, :, 1], pave)
cv2.imwrite('map/harunako-paint.png', im); cv2.imwrite('map/harunako-mark.png', mk)
gp['ver'] = '20261228-2'
json.dump(d, open(F, 'w'), ensure_ascii=False, separators=(',', ':'))
