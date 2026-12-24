#!/usr/bin/env python3
"""2026-12-24: 5455,-388 と 4196,-798 も、上下線の間の横断歩道・停止線・信号をなくす(横断歩道の形を noZebras に足す)"""
import json, math
from pathlib import Path
FILE = Path('map/shonan-city.json'); d = json.loads(FILE.read_text())
for (ax, az), (bx, bz) in (((5452.82,-383.38),(5458.43,-392.75)), ((4194.02,-793.1),(4197.6,-802.85))):   # 上下線それぞれの交差点
    l = math.hypot(bx-ax, bz-az); tx, tz = (bx-ax)/l, (bz-az)/l; cx, cz = (ax+bx)/2, (az+bz)/2
    P = [[round(cx+tx*a+tz*b, 2), round(cz+tz*a-tx*b, 2)] for a, b in ((-2,-3),(2,-3),(2,3),(-2,3))]
    if P not in d['noZebras']: d['noZebras'].append(P)
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
print(d['noZebras'][-2:])
