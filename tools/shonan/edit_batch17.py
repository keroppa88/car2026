#!/usr/bin/env python3
"""2026-12-24: -1808,-856 上下線の間に置かれていた横断歩道・停止線・信号をなくす(塗りの形を noZebras に足す)"""
import json
from pathlib import Path
FILE = Path('map/shonan-city.json'); d = json.loads(FILE.read_text())
P = [[-1803.5,-853.75],[-1807.5,-861.5],[-1812,-859],[-1812.25,-854.5],[-1812.5,-852.75],[-1811.25,-851],[-1806,-851.5],[-1803.25,-853.25]]
if P not in d['noZebras']: d['noZebras'].append(P)
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
