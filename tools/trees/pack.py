# 木の絵(1 枚ずつの png)を、4 × 4 ます(1 ます 512)の 1 枚にまとめる。
# 使い方: python3 pack.py 元の絵のフォルダ   (anchors.json: 幹の根元の位置)。赤城山のダケカンバは tools/akagi/trees/make_trees.py の絵(/tmp/trees.npy)
# まわりの光のにじみを取り、ふちの色を内側の葉の色で埋め、幹の根元を ますの下・まん中に合わせる。
import json, sys, os, numpy as np
from PIL import Image
from scipy import ndimage
SRC = sys.argv[1]; HERE = os.path.dirname(os.path.abspath(__file__)); CELL = 512; at = {s['file']: (s['x'], s['y']) for s in json.load(open(os.path.join(SRC, 'anchors.json')))['sprites']}
def own_art(name):   # 利用者の絵から切り抜いたナナカマド(nanakamado.py)
    I = np.asarray(Image.open(os.path.join(HERE, 'nanakamado', name + '.png')).convert('RGBA')).astype(np.float32) / 255; al = I[..., 3]; foot = np.where(al[-12:].max(0) > .5)[0]
    return I[..., :3], al, int(round(foot.mean())), al.shape[0] - 1
def clean(name):
    if name.startswith('nanakamado'): return own_art(name)
    f = f'roadside_{name}.png'; I = np.asarray(Image.open(os.path.join(SRC, f)).convert('RGBA')).astype(np.float32) / 255; rgb, a = I[..., :3], I[..., 3]
    x, y = at[f]; hi, lo = rgb.max(2), rgb.min(2); pale = (lo > .50) & ((hi - lo) < .24 * hi)   # 葉のすき間に残った白っぽい背景も抜く
    pale |= (lo > .42) & ((hi - lo) < .30 * hi) & ndimage.binary_dilation(pale & (lo > .66), iterations=3)
    if 'shirakamba' in name:   # 白い幹は残す: 根元からつながる、縦に長い白い所
        up = ndimage.binary_opening(pale, np.ones((14, 2))); up = ndimage.binary_dilation(up, iterations=4); pale &= ~up
        pale &= ndimage.uniform_filter(pale.astype(np.float32), 5) > .28
    elif 'mizunara' not in name and 'harunire' not in name: pale[:] = False
    core = (a > .80) & ~(pale if 'shirakamba' in name else ndimage.binary_dilation(pale))   # にじみは半透明。はっきりした所だけ残す
    lab, n = ndimage.label(core); size = ndimage.sum(core, lab, range(1, n + 1)); core &= np.isin(lab, 1 + np.where(size > 14)[0])
    lum = rgb.mean(2); solid = core & ndimage.binary_erosion(core, iterations=1); solid = solid if solid.any() else core
    i = ndimage.distance_transform_edt(~solid, return_distances=False, return_indices=True); rgb = np.where(solid[..., None], rgb, rgb[i[0], i[1]])   # ふち 1 点は内側の色
    al = np.where(core, 1., np.clip((a - .55) / .25, 0, 1) * ndimage.binary_dilation(core, iterations=1) * ~pale); return rgb, al.astype(np.float32), x, y
GAIN = {'mizunara': (1.26, 1.26, 1.14), 'kuri': (.84, .88, .84), 'konara': (.90, .94, .88), 'itayakaede': (.96, .94, .96), 'young': (.86, 1.02, .86)}   # 絵ごとの明るさをそろえる
YOUNG = np.array((.305, .375, .16))   # 若いミズナラの平均の色
def cell(name):
    young = name.endswith('*'); name = name.rstrip('*'); rgb, al, x, y = clean(name); g = np.array(GAIN['young' if young else name.split('_')[0]] if young or name.split('_')[0] in GAIN else (1, 1, 1))
    if young and 'konara' not in name: g = YOUNG / rgb[al > .5].mean(0)   # ほかの木の絵は、平均の色をミズナラの葉に合わせる
    rgb = np.clip(rgb * g, 0, 1).astype(np.float32)
    if not any(q in name for q in ('shirakamba', 'nanakamado')):   # 日なたの葉が白く飛んで花のように見えないように、明るい所を抑えて緑に寄せる
        l = rgb.mean(2, keepdims=True); k = np.clip((l - .36) / .30, 0, 1); rgb = rgb * np.where(l > .40, (.40 + (l - .40) * .38) / np.maximum(l, 1e-3), 1) * (1 + k * np.array([-.07, .05, -.20])); rgb = np.clip(rgb, 0, 1).astype(np.float32)
    y = y; ys, xs = np.where(al > .5); low = min(y + 2, ys.max()); al[low + 1:] = 0; ys, xs = np.where(al > .5); half = max(x - xs.min(), xs.max() - x) + 3; tall = low - ys.min() + 4; side = int(max(2 * half, tall)); s = CELL / side
    P = np.zeros((side, side, 4), np.float32); y0 = low + 1 - side; x0 = x - side // 2
    for yy in range(max(0, y0), low + 1):
        a, b = max(0, x0), min(rgb.shape[1], x0 + side); P[yy - y0, a - x0:b - x0, :3] = rgb[yy, a:b]; P[yy - y0, a - x0:b - x0, 3] = al[yy, a:b]
    # 色と透明を分けて縮める(ふちに色がまざらない)
    k = P[..., 3:]; i = ndimage.distance_transform_edt(k[..., 0] < .5, return_distances=False, return_indices=True); c = P[..., :3][i[0], i[1]]
    c = np.asarray(Image.fromarray((c * 255).astype(np.uint8)).resize((CELL, CELL), Image.LANCZOS)); a = np.asarray(Image.fromarray((k[..., 0] * 255).astype(np.uint8)).resize((CELL, CELL), Image.LANCZOS)).copy()
    a[:2] = 0; a[:, :2] = 0; a[:, -2:] = 0; print(name, '高さ', round(float((a > 127).any(1).mean()), 2), '幅', round(float((a > 127).any(0).mean()), 2)); return np.dstack([c, a])
own = np.load('/tmp/trees.npy') if os.path.exists('/tmp/trees.npy') else None
def mine(k):   # 自作の絵は、写真ふうの絵と並べてものっぺりしないように、明暗と色を強める
    c = own[k // 4 * CELL:(k // 4 + 1) * CELL, k % 4 * CELL:(k % 4 + 1) * CELL].astype(np.float32); g = c[..., :3]; on = c[..., 3] > 127; m = g[on].mean(0).mean(); l = g.mean(2, keepdims=True); g = l + (g - l) * .92; g = m * .84 + (g - m) * 1.15
    fine = l - ndimage.uniform_filter(l, (5, 5, 1)); return np.dstack([np.clip(g + fine * .5, 0, 255), c[..., 3:]]).astype(np.uint8)
SETS = {
  'akagi/trees': ['konara_A*', 'konara_C*', 'shirakamba_A', 'itayakaede_D', 'konara_A', 'sawagurumi_B*', 'kuri_B', 'itayakaede_A', 'itayakaede_B', 'shirakamba_D', 'itayakaede_C', 'sawagurumi_C*', 'shrub_A', 'shrub_B', 'miyakozasa_A', 'miyakozasa_D'],   # 枝だけが突き出た絵(mizunara_D, konara_D など)と、幹の太い巨木(mizunara_A〜D)は使わない(利用者の指示)。* = 若いミズナラ(幹の細いほかの木の絵を、色だけ寄せたもの)
  # 稚内: 0-3 ナナカマド(A・C = 実、B・D = 花)、4-6 カエデ、7-8 ミズナラ、9 ハルニレ、10-11 シラカンバ、12-13 低木、14-15 ササ
  'wakkanai/trees': ['nanakamado_A', 'nanakamado_B', 'nanakamado_C', 'nanakamado_D', 'itayakaede_A', 'itayakaede_B', 'itayakaede_C', 'konara_A*', 'konara_C*', 'harunire_D', 'shirakamba_D', 'shirakamba_A', 'shrub_A', 'shrub_B', 'miyakozasa_A', 'miyakozasa_D'],
  'harunako/trees': ['sawagurumi_B*', 'konara_C*', 'konara_A*', 'itayakaede_A', 'itayakaede_B', 'itayakaede_C', 'sawagurumi_A', 'sawagurumi_C', 'harunire_A', 'harunire_D', 'konara_A', 'kuri_B', 'shirakamba_D', 'shrub_A', 'miyakozasa_A', 'miyakozasa_D'],
}
for out, names in SETS.items():
    A = np.zeros((CELL * 4, CELL * 4, 4), np.uint8)
    for k, n in enumerate(names): A[k // 4 * CELL:(k // 4 + 1) * CELL, k % 4 * CELL:(k % 4 + 1) * CELL] = mine(n) if isinstance(n, int) else cell(n)
    p = os.path.join(HERE, '../../picture', out + '.webp'); os.makedirs(os.path.dirname(p), exist_ok=True); Image.fromarray(A).save(p, quality=86, alpha_quality=95, exact=True, method=6); print(out, os.path.getsize(p))
    bg = np.zeros(A.shape[:2] + (3,), np.float32) + ([159, 192, 224] if 'haru' in out else [60, 70, 60]); a = A[..., 3:] / 255.; Image.fromarray((A[..., :3] * a + bg * (1 - a)).astype(np.uint8)).save('/tmp/' + out.split('/')[0] + '.jpg', quality=90)
