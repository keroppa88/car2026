# ルート66の看板に貼る、仮のしましま画像を作る → photo/66_*.png(もうある絵は上書きしない。--force で作り直す)
import sys, numpy as np, cv2
RED, WHITE, YELLOW, BLUE, BLACK, GREEN, PURPLE, ORANGE, PINK, BROWN = [(200, 40, 35), (240, 240, 235), (240, 200, 40), (40, 90, 190), (25, 25, 25), (40, 140, 70), (120, 60, 160), (235, 125, 30), (235, 130, 170), (110, 65, 35)]
LIST = [   # 名前, 幅px, 高さpx, 色2つ, 向き
    ('gas1_pole', 768, 1024, RED, WHITE, 'たて'), ('gas1_canopy', 1024, 256, RED, YELLOW, 'ななめ'), ('gas2_pole', 768, 1008, BLUE, WHITE, 'たて'), ('gas2_canopy', 1024, 256, BLUE, YELLOW, 'ななめ'),
    ('chicken_pole', 1024, 312, BLACK, WHITE, 'たて'), ('chicken_roof', 1024, 157, BLACK, YELLOW, 'ななめ'), ('billboard', 1024, 505, GREEN, WHITE, 'よこ'), ('cafe_sign', 1024, 677, PURPLE, WHITE, 'たて'),
    ('diner_roof', 1024, 512, ORANGE, WHITE, 'ななめ'), ('diner_fascia', 1024, 64, PINK, BROWN, 'たて')]
for name, w, h, a, b, way in LIST:
    import os; path = f'photo/66_{name}.png'
    if os.path.exists(path) and '--force' not in sys.argv: print('そのまま', path); continue
    x, y = np.meshgrid(np.arange(w), np.arange(h)); wide = min(w, h) / (2 if min(w, h) < 200 else 5)
    k = ({'たて': x, 'よこ': y, 'ななめ': (x + y) * .7071}[way] // wide).astype(int) % 2
    im = np.where(k[..., None] == 0, np.array(a), np.array(b)).astype(np.uint8); cv2.imwrite(path, im[..., ::-1]); print(path, w, h, way)
