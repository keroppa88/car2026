#!/bin/bash
# 使い方: tools/tokyo_dsm/run_grid25.sh $(cat tools/tokyo_dsm/sheets_all.txt)  (2本に分けて並べると 15分ほど)。出力 /home/claude/pc/grid25
# 引数の図郭を順に: 落とす → 0.25m 格子 → 消す
for s in "$@"; do
  [ -f /home/claude/pc/grid25/$s.npz ] && continue
  d=/home/claude/pc/las/$s; mkdir -p $d
  curl -s --retry 3 -m 1200 -o $d/$s.zip https://gic-tokyo.s3.ap-northeast-1.amazonaws.com/2024/dig/lp/$s.zip || { echo FAIL $s; rm -rf $d; continue; }
  unzip -oq $d/$s.zip -d $d && python3 -I /home/claude/car2026/tools/tokyo_dsm/las_grid25.py $d/$s.las /home/claude/pc/grid25/$s.npz
  rm -rf $d
done
echo DONE
