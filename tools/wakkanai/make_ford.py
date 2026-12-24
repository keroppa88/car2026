#!/usr/bin/env python3
"""稚内: 車で走れる浅瀬の地図(map/wakkanai-ford.bin)を作る。
- 幅が約 16 m までの川・小川: 全部浅瀬
- 大沼・メグマ沼・大沼の近くの池: 岸から 10 m まで浅瀬(岸ほど浅い)
8 m ごとの 1 バイト。255 = 岸・小川、0 = 深い。42 以上(湖なら岸から約 10 m)を走れる所とする。
"""
import gzip, json, numpy as np, cv2
from pathlib import Path
R, X0, Z0 = 2, -9600, -6400; W, H = 19200 // R, 12800 // R
w = json.load(gzip.open('map/wakkanai-water.bin')); m = np.zeros((H, W), np.uint8)
for x, z, xy, idx, lv in w['tiles']:
    q = ((np.array(xy, float).reshape(-1, 2) / 100 + [x - X0, z - Z0]) / R * 16).round().astype(np.int32)
    for a in np.array(idx).reshape(-1, 3): cv2.fillConvexPoly(m, q[a].reshape(-1, 1, 2), 1, 8, 4)
k = lambda r: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(r / R) + 1,) * 2)
core = cv2.morphologyEx(m, cv2.MORPH_OPEN, k(8)); cn, cl, cs, _ = cv2.connectedComponentsWithStats(core)
core = np.isin(cl, [i for i in range(1, cn) if cs[i, 4] * R * R > 1200]).astype(np.uint8)      # 小川の合流点の小さなふくらみは、小川のうち
wide = cv2.dilate(core, k(3)) & m      # 半径 8 m の円が入る所 = 広い水面(縁を少し広げて、縁の切れ端を残さない)
n, lab, st, _ = cv2.connectedComponentsWithStats((m & (1 - wide)).astype(np.uint8), connectivity=8)
narrow = np.isin(lab, [i for i in range(1, n) if st[i, 4] * R * R > 60]).astype(np.uint8)
F = (cv2.dilate(narrow, k(8)) & (1 - wide)).astype(np.float32) * 255
LAKES = [(1000, 1040, 3860, 3740), (6530, -500, 7160, 270), (1850, 380, 2110, 540), (4420, 3050, 4590, 3250)]   # 大沼、メグマ沼、近くの池 2 つ
for x0, z0, x1, z1 in LAKES:
    s = np.s_[(z0 - Z0) // R:(z1 - Z0) // R, (x0 - X0) // R:(x1 - X0) // R]
    d = cv2.distanceTransform(m, cv2.DIST_L2, 5)[s] * R
    F[s] = np.maximum(F[s], np.clip(1 - d / 12, 0, 1) * 255)
out = cv2.resize(F, (W // 4, H // 4), interpolation=cv2.INTER_AREA).round().astype(np.uint8)
near = cv2.resize(cv2.dilate(m, k(16)), (W // 4, H // 4), interpolation=cv2.INTER_NEAREST); out[near == 0] = 0      # 水から離れた所は使わない
Path('map/wakkanai-ford.bin').write_bytes(gzip.compress(out.tobytes(), 9, mtime=0))
print(out.shape, len(Path('map/wakkanai-ford.bin').read_bytes()), '走れる水面 m2', int((cv2.resize(out, (W, H), interpolation=cv2.INTER_LINEAR)[m > 0] >= 42).sum() * R * R))
if __import__('sys').argv[1:]:   # 確かめ用の絵
    v = cv2.resize(out, (W, H), interpolation=cv2.INTER_LINEAR); im = np.full((H, W, 3), 255, np.uint8); im[m > 0] = (200, 120, 40); im[(m > 0) & (v >= 42)] = (0, 0, 255); cv2.imwrite(__import__('sys').argv[1], im)
