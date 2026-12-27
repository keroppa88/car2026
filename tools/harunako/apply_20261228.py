"""2026-12-28 の指示(榛名湖): 東の岸の護岸と桟橋、斜面に沿って傾いた道 2 本の横を水平に、駐車場の斜面側を草地に。
map/harunako-course.json と塗り絵(paint / mark)を直接なおす。何度動かしても同じ結果になる。
動かし方: python3 tools/harunako/apply_20261228.py   (リポジトリの一番上で)"""
import json, cv2, numpy as np
F = 'map/harunako-course.json'; d = json.load(open(F)); gp = d['groundPaint']

# ---- 東の岸: まっすぐな護岸。角はすべて直角 ----
WALL = [[525, -324], [525, -318], [534, -318], [534, -246], [551, -246], [551, -184], [584.5, -184], [584.5, -172]]   # 陸は東(x の大きい側)と北
QUAY = .45
# 桟橋: 護岸に直角な長方形だけで組む。根元は護岸の上に少しのせる
rect = lambda x0, z0, x1, z1: [[x0, z0], [x1, z0], [x1, z1], [x0, z1]]
P = [p for p in d['piers'] if max(q[0] for q in p['pts']) < 300]
P += [{'pts': rect(463.75, -284, 534.5, -277.5), 'y': .47, 'dir': 0},
      {'pts': [[551.5, -232.5], [456, -232.5], [456, -241.5], [448, -241.5], [448, -220.5], [456, -220.5], [456, -228.5], [551.5, -228.5]], 'y': .47, 'dir': 0},
      {'pts': rect(543, -228.5, 551.5, -208.5), 'y': .47, 'dir': 1.5708}]
d['piers'] = P
# 水面のふち(護岸の 40cm 内側まで)と、車が湖に落ちない見えない壁(護岸の 40cm 手前)
IN = [[525.4, -324], [525.4, -318.4], [534.4, -318.4], [534.4, -246.4], [551.4, -246.4], [551.4, -184.4], [584.9, -184.4], [584.9, -172]]
W = d['far']['water'][0]['pts']; a = min(range(len(W)), key=lambda i: abs(W[i][0] - 523.4) + abs(W[i][1] + 324.3)); b = min(range(len(W)), key=lambda i: abs(W[i][0] - 585.1) + abs(W[i][1] + 172.7))
if [534.4, -318.4] not in W: d['far']['water'][0]['pts'] = W[:a + 1] + IN + W[b:]
L = d['lakeWall'][0]
if [534.4, -318.4] not in L:
    near = lambda x, z: min(range(len(L)), key=lambda i: np.hypot(L[i][0] - x, L[i][1] - z))
    i0, i1 = near(585, -172), near(524.5, -323.5); assert i0 < i1; d['lakeWall'][0] = L[:i0 + 1] + IN[::-1] + L[i1:]

# ---- 高さを作りなおす所(js/harunako.js の regrade) ----
lot = [[-613, -692], [-602.5, -692], [-602.5, -716], [-592.5, -716], [-590.5, -722], [-588.5, -731], [-587, -748], [-613, -748]]
R19 = d['osmRoads'][19]['pts']; R84 = d['osmRoads'][84]['pts'][::-1]
KEY = [[-631, 6.6], [-640, 7.4], [-651, 9.2], [-665, 11.2], [-681, 13.7], [-700, 16.8], [-713, 18.9], [-717, 19.15]]
def yat(z):
    for (z0, y0), (z1, y1) in zip(KEY, KEY[1:]):
        if z >= z1: return y0 + (y1 - y0) * min(1, max(0, (z0 - z) / (z0 - z1)))
    return KEY[-1][1]
ramp = [[p[0] - .5, p[1]] for p in R84 if p[1] > -680] + [[-598.5, -684], [-598.7, -692], [-598.8, -700], [-598.7, -708], [-598.6, -717]]
d['regrade'] = {
    'quay': {'wall': WALL, 'y': QUAY, 'east': 600},
    'lot': {'pts': lot, 'y': 19.15, 'box': [-622, -754, -572, -682]},
    'roads': [{'line': [[x, z, round(yat(z), 2)] for x, z in ramp], 'half': 3.6, 'blend': [5, 0]},
              {'line': [[round(x, 2), round(z, 2)] for x, z in R19], 'half': 4, 'blend': [8, 3]}],   # 高さなし = 今の道のまん中の高さをならして使う
}
# ---- 駐車の車: 坂になる所の 3 台は平らな所へ ----
move = {(-609.0, -688.75): (-609.5, -696.5), (-609.12, -695.38): (-609.5, -701.5), (-608.12, -700.88): (-609.5, -706.5)}
for c in d['parkCarsExact']:
    k = (c[0], c[1])
    if k in move: c[0], c[1] = move[k]

# ---- 塗り絵 ---- paint: B = 砂地、A = 敷地の下地 / mark: G = 古いアスファルト
im = cv2.imread('map/harunako-paint.png', -1); mk = cv2.imread('map/harunako-mark.png', -1)
H, Wd = im.shape[:2]; X = gp['x0'] + np.arange(Wd) * gp['res']; Z = gp['z0'] + np.arange(H) * gp['res']
px = lambda P_: np.round((np.array(P_, float) - [gp['x0'], gp['z0']]) / gp['res'] * 16).astype(np.int32)
def mask(pts):
    m = np.zeros((H, Wd), np.uint8); cv2.fillPoly(m, [px(pts)], 255, cv2.LINE_AA, 4); return m
# 岸: 護岸から、もとの砂地までを全部砂地に(間に草地を残さない)
land = mask([[534, -318], [553, -318], [558, -275], [590, -226], [585.5, -222], [584.5, -184], [551, -184], [551, -246], [534, -246]])
for k in range(4): im[:, :, k] = np.where(land > 0, np.maximum(im[:, :, k], land) if k == 0 else (im[:, :, k].astype(int) * (255 - land.astype(int)) // 255).astype(np.uint8), im[:, :, k])
# 駐車場: 斜面の側(黄緑)を草地に。平らな広場と坂道だけ舗装
box = mask([[-625, -681.5], [-570, -681.5], [-570, -751], [-588, -751], [-588, -748.5], [-613, -748.5], [-613, -751], [-625, -751]]) > 0
pave = np.maximum(mask([[-612.5, -692.5], [-603, -692.5], [-603, -716], [-594.3, -717.5], [-592.4, -723], [-590.4, -731], [-588.9, -749], [-612.5, -749]]), mask([[-602, -680], [-596.2, -680], [-596.2, -717], [-602.2, -717]]))
im[box] = 0; mk[box] = 0
im[:, :, 3] = np.where(box, cv2.erode(pave, np.ones((3, 3), np.uint8)), im[:, :, 3])   # 下地(茶色)は舗装より一回り小さく
mk[:, :, 1] = np.where(box, pave, mk[:, :, 1])
cv2.imwrite('map/harunako-paint.png', im); cv2.imwrite('map/harunako-mark.png', mk)
gp['ver'] = '20261228-1'
json.dump(d, open(F, 'w'), ensure_ascii=False, separators=(',', ':'))
