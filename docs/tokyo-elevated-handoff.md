# 東京マップ(tokyo2): 高架の作り直し — 引き継ぎメモ(2026-12-17)

新しい会話はこのメモを読んでから始める。

## 作業の決まり(この会話で続けてきたもの)
- ブランチは main。変更のたびに、キャッシュの版(`?v=`)を上げる。
  - 対象: index.html の main.js、js/main.js の game-config.js・akagi-map.js など、js/game-config.js の各データの版。
- コミットのメッセージは日本語。最後に Co-Authored-By と Claude-Session の行を付ける。
- `git fetch -q && git rebase -q origin/main && git push -q origin main` のあと、「Deploy to GitHub Pages」が終わるまで待ってから報告する。
- 利用者はプログラミングの素人。答えは簡潔に、一段ずつ。先走らない。
- 意見を聞かれたときは意見を言って待つ。実行しろと言われるまで実行しない。
- 絵(塗った指示)の反映は CLAUDE.md のとおり。上から見た画面に重ねて、ずれを確かめてから報告する。

## 東京マップ(コースのキー: tokyo2、表示名「東京」)
- TOKYO(キー nihonbashi、日本橋)を元に、利用者が赤で塗った 5 か所を削った新しいマップ。TOKYO は変えずに残す。
- 作り方: `python3 tools/tokyo/make_tokyo.py`
  - 削る所は tools/tokyo/cut_areas.py にある。
  - map/nihonbashi-*.json を読み、map/tokyo-city.json、tokyo-bridges.json、tokyo-landmarks.json、tokyo-demo-route.json を書く。
  - 道・線路・川・首都高の線は境目で切る。交差点の番号(junctions)と、点ごとの高さ(hs)も付けかえる。
  - 建物などは重心が削る所にあれば消す。水・公園などは形を削る。
- 設定: js/game-config.js の `tokyo2`。js/main.js の OSM_COURSE に tokyo2 を足してある(街は js/osm-city.js が組み立てる)。
- コース選択: Others の TOKYO のすぐ後ろにある。
- 後回し: 自動運転(Y)とデモで周回する道すじ。map/tokyo-demo-route.json の 344 点のうち 31 点が、削った所を通っている。

## 高架の作り直し(これからやること)
利用者の指示:
- 阪神高速(osaka)のように、高架をきれいに作り直す。
- 車は走れなくてよい(見た目だけ)。ただし出入り口は「地面の道から入れそう」に見えるつなぎ方にする。
- 首都高だけでなく、電車などマップ上の高架すべてを対象にする。

### 今の東京マップの高架のしくみ(js/osm-city.js)
- `data.elevated`: OpenStreetMap の首都高の線。点ごとに高さ hs があり、車線数 lanes、高架か up を持つ。見た目だけの平らな板。
- `bridgeData`(map/tokyo-bridges.json): PLATEAU の橋梁モデルの三角形。kind が moto(首都高)と other(KK 線=東京高速道路など)。
  - 箱のように粗い形。tools/plateau/bridges_build.py で作った。
  - これと重なる首都高の OpenStreetMap の線は、tools/osm_to_city.py の --bridges で消してある。だから日本橋川沿いの都心環状線などは中心線が残っていない。
- `data.rails`: 線路。高架は h=8.6。`data.viaducts` は線路の高架をまとめた、れんがの塊の形(東京駅のまわり)。

### 困っていること: OpenStreetMap の元データが足りない
- 手元にあるのは tools/nihonbashi.osm だけ。範囲は北緯 35.6756〜35.6842、東経 139.7696〜139.7857(日本橋のまわり約 1.5km × 1km)。
- マップ全体を作ったときの大きい .osm はない。範囲は tools/tokyo-center-area.json。
- 利用者が claude.ai の設定(機能 → ファイル作成時にインターネットを使用 → 許可ウェブサイト)に `overpass-api.de` を足した。
  - 前の会話では反映されなかった(環境を始めたときの許可のまま動くため)。
  - 新しい会話なら使えるはず。まず `curl -s -o /dev/null -w "%{http_code}" https://overpass-api.de/api/status` で確かめる。
- 取るもの:
  - 東京マップの範囲(tokyo2 の area を経度緯度に戻す。原点と縮尺は tools/osm_to_city.py と同じ)の highway=motorway / motorway_link。
  - 東京高速道路(KK 線)。
  - railway(bridge・layer 付き)。
  - それらにつながる地面の道。
  - タグは layer・bridge・lanes・ref・name・oneway。

### 作り方の方針(阪神高速を手本に)
- 手本: tools/osaka/make_osaka.py(高さ・重なり・分岐)と js/osaka-map.js(路面・高欄・桁・柱の見た目)。
  - 高さ: OpenStreetMap の段(layer)から決めて、長くならす。
  - 上下に重なる所: 5.5m あける。
  - 分岐・合流: 同じ高さでつなぐ。
  - 降り口・登り口: 地面まで坂で下ろし、地面の道にそのままつながって見えるようにする(今回の「入れそう」の条件)。
  - 路面: 車線数に合わせた幅にし、白線・高欄(1.1m)・桁・柱を付ける。柱は下の道・川を避ける。
- 東京で作り直したら、PLATEAU の粗い橋(tokyo-bridges.json の moto・other)と、今の平らな板は使わない。電車の高架も同じつくりで作り直す。
- 進め方: 首都高 → 東京高速道路(KK 線) → 電車の高架の順に、一段ずつ利用者に見せて確かめる。

## 確かめ方(テストの道具)
- 読み込みの確認: test/lib/harness.mjs の startServer / openCourse(course: 'tokyo2')。
  - __voxDrive が出るまで待ち、pageerror と console.error を見る。
- 画面: `window.__mapDebug` の renderer・scene・THREE で、好きなカメラから描いて画像にする。
  - 真上の画面: 正投影で、カメラの up を (0,0,-1) にする(北が上)。
  - 斜めの画面: 高さ 100m くらいから見下ろす。
- 削った所の確認に使った絵: 範囲の外枠と赤の多角形を、cv2 で重ねて描いた。

## この日にあったこと(参考)
- 榛名湖(harunako)の月の切りかえで書き間違いがあり、ほかのマップが読み込めなくなっていた。直してある。
  - 行の途中に `;` で文を足すと、if の外に出る。必ず { } でくくる。
- 変更のあとは、榛名湖以外のマップ(tokyo2・nihonbashi・osaka・akagi など)も読み込めるか確かめる。
