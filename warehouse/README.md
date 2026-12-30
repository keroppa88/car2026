# warehouse(保管庫)

ゲームからは読み込まない、昔の物・ボツにした物の置き場。

## 2026-12-27 にボツにしたマップ

本筋(js・map・tools・メニュー)から外し、ここに保存した。外す直前のコミットは `3432dfc4bfd74102e1028baac080360cfe744e1a`。

| フォルダ | 中身 |
|---|---|
| `wangan/` | 首都高速湾岸線。`map/wangan-course.json`(道・地面・水面のデータ)、`tools/make_wangan.py`(そのデータを作る道具) |
| `machinami2/` | 街並み2(日本の街中・全12地区)。`js/neo-map.js`(道と地面)、`js/neo-city.js`(建物・木・草など) |
| `js-20261227/` | 外す直前の共通プログラムの丸ごとの写し(`main.js`・`game-config.js`・`osaka-map.js`・`osaka-mob.js`・`index.html`) |
| `retired-maps.patch` | 外した時に、共通プログラムから消した所の一覧(差分) |

### それぞれの情報

- 首都高速湾岸線(キー `wangan`):旧江戸川〜大田市場の南、約16km。西行き・東行きの2本で、終わりの手前で暗転してスタートへ戻る。設定は `js-20261227/game-config.js` の `wangan`。阪神高速のプログラム(`osaka-map.js`・`osaka-mob.js`)を共用していて、湾岸線だけの所(`data.mains`・`land`・`waterTiles`・`cuts`・`open`)は阪神高速から外した。
- 街並み2(キー `neo`):設定は `js-20261227/game-config.js` の `neo`(初代の街並みと共用していた物)。木と草は `js/tree-art.js`・`js/grass-tufts.js`、木の絵は `picture/akagi/trees.webp` を使う。ライトの広さ(`wakkanaiBeam`)と 12 地区からの開始位置は `js-20261227/main.js`。
  - 絵の決まり(`docs/real-look.md` にあった行): 街並み2(realLook なし):木は赤城山の絵を共用し、380 m ごとに分けて描く。草地は葉の明暗と短い草の株(`js/neo-city.js`)。

### 戻す時

`wangan/`・`machinami2/` のファイルを元の場所(`map/`・`tools/wangan/`・`js/`)へ戻し、`retired-maps.patch` を逆向きに当てる(`git apply -R warehouse/retired-maps.patch`)。本筋のプログラムがその後変わっていて当たらない時は、`js-20261227/` の写しを見て手で戻す。

## 2026-12-31 に廃止した自車

`180SX/`: 自車の「NISSAN 180SX」(利用者が作った GLB)。

| ファイル | 中身 |
|---|---|
| `smooth-fixed-v2.glb`・`smooth-fixed-v2-lights-on.glb` | 利用者の最終版(消灯・点灯) |
| `nissan180sx.glb` | 上の 2 つを 1 つにまとめた、ゲームで使っていた物 |
| `nissan180sx.jpeg` | 選択画面の写真 |
| `glb-car.js` | この車を読み込み、タイヤ・灯火を動かすプログラム |
| `mission.txt` | 廃止した緊急指令 2 本(逃走中の 180SX を追うミッション) |
| `nissan180sx.patch` | 共通プログラム(`js/main.js`・`js/game-config.js`)に入れていた所の一覧(差分) |

戻す時は、`nissan180sx.glb` を `model/`、`nissan180sx.jpeg` を `picture/`、`glb-car.js` を `js/` へ置き、`git apply warehouse/180SX/nissan180sx.patch`(版番号の行は手で直す)。

## それより前からある物

`main-check.mjs`・`mus.py`・`musiclist.txt`・`roadside_summer.zip`・`wakkanai-old.png`
