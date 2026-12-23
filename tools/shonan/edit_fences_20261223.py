"""湘南 2026-12-23 の指示(paint/fences_20261223.json):
赤の線 = 柵。線のとおりに途切れずにつなぐ(fences)。
黄緑の塗り = その所の脇道に横断歩道(sideZebras: 塗りの中心)。停止線と、かかる白線の消しは js(shonan-summer.js)。
白の塗り = そこの横断歩道をなくす(noZebras: 塗りの形)。
黒の塗り = 道路の段(急に狭まる所)を埋める車道の面(roadPatches)。その所につないでいた細い道 2 本(前の指示の水色 25・26)は外す。
python3 tools/shonan/edit_fences_20261223.py → build_surfaces.py"""
import json
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
FILE = ROOT / 'map/shonan-city.json'
d = json.loads(FILE.read_text())
S = json.loads((ROOT / 'tools/shonan/paint/fences_20261223.json').read_text())
cen = lambda p: [round(sum(q[0] for q in p) / len(p), 2), round(sum(q[1] for q in p) / len(p), 2)]
d['fences'] = [s['pts'] for s in S if s['col'] == '赤' and len(s['pts']) > 1]
d['sideZebras'] = [cen(s['pts']) for s in S if s['col'] == '黄緑']
d['noZebras'] = [s['pts'] for s in S if s['col'] == '白']   # 形のまま(横断歩道の中心がこの形から 2.5m 以内なら消す)
d['roadPatches'] = [{'o': s['pts']} for s in S if s['col'] == '黒']
n = len(d['roads'])
if '--zebras-only' in __import__('sys').argv: FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':'))); raise SystemExit
gone = {((-4948.03, -696.13), (-4962.42, -693.15)), ((-4945.5, -695.07), (-4958.07, -688.04))}
d['roads'] = [r for r in d['roads'] if not (r.get('noLines') and (tuple(r['pts'][0]), tuple(r['pts'][-1])) in gone)]
print('柵', len(d['fences']), '横断歩道', len(d['sideZebras']), 'なくす横断歩道', len(d['noZebras']), '道路の面', len(d['roadPatches']), '外した道', n - len(d['roads']))
FILE.write_text(json.dumps(d, ensure_ascii=False, separators=(',', ':')))
