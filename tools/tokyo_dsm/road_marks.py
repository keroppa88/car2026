# TOKYO(nihonbashi): 路面の白い印(横断歩道・停止線・車線・矢印・文字など)を、東京都の点群の「反射の強さ」からそのまま絵にする
#  int_raster.py の格子(ゲームの座標、0.5m)で:
#   ゲームの車道(roads の線 + 車道の幅)の中だけ見る(歩道・建物の敷地は外す。ふちは 0.3m 内側)
#   まわり(2m マスに縮めて 10m 四方)の車道の平均の 1.45 倍より明るいマスを「白い印」とする(明るい舗装の道でも、その道の明るさが基準)
#   3 マス未満の小さな点は外す
#  0.25m に引きのばして(なめらかにしてからしきい値)、512m 四方ずつの白黒の絵(PNG)にする。印のない絵は作らない
#  出力: map/nihonbashi-marks/m_<列>_<行>.png と map/nihonbashi-city.json の roadMarks = {x0, z0, size, px, tiles: [[列, 行], ...]}
# 使い方: python3 -I road_marks.py <int_raster.py の出力>
# 東京都 区部点群データ(CC BY 4.0)
import json, os, sys, glob
import numpy as np, cv2
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from dsm_sample import ROOT
CITY = os.path.join(ROOT, 'map', 'nihonbashi-city.json'); OUT = os.path.join(ROOT, 'map', 'nihonbashi-marks')
D = json.load(open(CITY)); R = np.load(sys.argv[1]); A = R['inten']; x0, z0, c = float(R['x0']), float(R['z0']), float(R['cell'])
H, W = A.shape; LANE = 3.25
road = np.zeros((H, W), np.uint8)
for r in D['roads']:
    if len(r['pts']) < 2: continue
    w = (4.5 if r['lanes'] == 1 and not r['oneway'] else r['lanes'] * LANE) - 0.6   # ふちから 0.3m 内側
    P = np.round((np.array(r['pts']) - [x0, z0]) / c * 4).astype(np.int32)   # 1/4 マスの細かさ(shift=2)
    cv2.polylines(road, [P], False, 1, thickness=max(1, int(round(w / c))), lineType=cv2.LINE_8, shift=2)
marks = np.zeros((H, W), np.uint8); T_, O_ = 2000, 40
for r0 in range(0, H, T_):
    for c0 in range(0, W, T_):
        ra, rb, ca, cb = max(0, r0 - O_), min(H, r0 + T_ + O_), max(0, c0 - O_), min(W, c0 + T_ + O_)
        a = A[ra:rb, ca:cb].astype(np.float32); rd = road[ra:rb, ca:cb]; ok = (a > 0) & (rd > 0)
        hh, ww = a.shape; h4, w4 = hh // 4, ww // 4
        s4 = cv2.resize((a * ok)[:h4 * 4, :w4 * 4], (w4, h4), interpolation=cv2.INTER_AREA)
        k4 = cv2.resize(ok[:h4 * 4, :w4 * 4].astype(np.float32), (w4, h4), interpolation=cv2.INTER_AREA)
        s4 = cv2.blur(s4, (5, 5)); k4 = cv2.blur(k4, (5, 5))
        bg = cv2.resize(np.where(k4 > 0.02, s4 / np.maximum(k4, 1e-3), 0).astype(np.float32), (ww, hh), interpolation=cv2.INTER_LINEAR)
        m = (ok & (bg > 0) & (a > 1.45 * bg)).astype(np.uint8)
        ia, ja = r0 - ra, c0 - ca; ib, jb = ia + min(T_, H - r0), ja + min(T_, W - c0)
        marks[r0:r0 + (ib - ia), c0:c0 + (jb - ja)] = m[ia:ib, ja:jb]
n, lab, st, _ = cv2.connectedComponentsWithStats(marks, 8)
small = st[:, cv2.CC_STAT_AREA] < 3; small[0] = False; marks[small[lab]] = 0
print(f'白い印のマス {marks.sum()}(車道のマスの {marks.sum() / max(1, road.sum()) * 100:.1f}%)')
for f in glob.glob(os.path.join(OUT, 'm_*.png')): os.remove(f)
TILE, UP = 512.0, 2   # 512m 四方、0.25m(2 倍)
tc = int(TILE / c); tiles = []
for ty in range(0, H, tc):
    for tx in range(0, W, tc):
        sub = marks[ty:ty + tc, tx:tx + tc]
        if sub.sum() < 20: continue
        full = np.zeros((tc, tc), np.float32); full[:sub.shape[0], :sub.shape[1]] = sub
        big = cv2.resize(cv2.GaussianBlur(full, (3, 3), 0.6), (tc * UP, tc * UP), interpolation=cv2.INTER_LINEAR)
        img = (big > 0.35).astype(np.uint8) * 255
        cv2.imwrite(os.path.join(OUT, f'm_{tx // tc}_{ty // tc}.png'), img, [cv2.IMWRITE_PNG_COMPRESSION, 9])
        tiles.append([tx // tc, ty // tc])
D['roadMarks'] = {'x0': x0, 'z0': z0, 'size': TILE, 'px': tc * UP, 'tiles': tiles}
D.pop('crosswalks', None)   # 横断歩道も印の絵に入る
json.dump(D, open(CITY, 'w'), ensure_ascii=False, separators=(',', ':'))
sz = sum(os.path.getsize(os.path.join(OUT, f'm_{a}_{b}.png')) for a, b in tiles)
print(f'絵 {len(tiles)} 枚、合わせて {sz / 1e6:.1f}MB')
