# ちいかわタウン（試作）

4体を操作して町を歩き、車を運転し、ミッションをこなす、Three.jsの試作。

- 遊ぶ: `dist/index.html` をブラウザで開く（サーバー不要。モデルもThree.jsも埋め込み済み）
- 操作: PCはキーボードとマウス。スマートフォンとタブレットは、画面に触れると出る左のスティックと右のボタン（`src/touch.js`）。キャラの交代は左上の丸いボタン、集合と昼夜の切り替えは地図の隣の「☰」（`src/touch-menu.js`。項目は `addItem` で足す。顔の絵は `src/faces.js` がモデルから描く）。車もスティックだけで運転でき、上や横へ倒すと進み、下へ倒すと減速して後退し、離すと止まる。「アクセル」と「ブレーキ」のボタンでも運転できる
- スマートフォンの依頼の案内は左上の1行で、押すと元の文が開く（`src/hud.js`）。1行に出すのは依頼の `stages` の `short`（遊びを足す `play` は `short` を返す）で、10文字まで。地図は右上の丸で、自分を中心にする（`src/minimap.js`）
- 作り直す: `npm install && npm run build`
- テスト: `npm test`（計算）、`npm run test:browser`（ブラウザでの操作。`e2e/` にあり、画面写真を `test-results/` に残す）

モデルは `../assets/models/*.glb` を使う。モデルを作り直したら、もう一度ビルドする。

## ミッションと町の車

- 黄色い光に入ると依頼が始まり、ピンクの光が目的地になる。依頼の内容は、各エリアの `area.js` の `missions` で変えられる。進め方は `src/missions.js` にある。
- 町を走る車の動きは `src/traffic.js`、塗りと輪郭線は `src/style.js` にある。道、散歩道、置物、せりふは、各エリアのフォルダーにある。
- お店の品と値段は `src/shop.js` の `ITEMS`、帽子の形は `src/hats.js` にある。お金と買った物はブラウザ（localStorage）に保存される。
- 仲間はふだん自由行動で、Fキーか地図の下のボタン（タッチ画面は「☰」の中）で呼ぶと、ついて来て車にも一緒に乗る。並び方と自由行動は `src/party.js`、性格は `src/cast.js` の `CAST` の `mood` にある。
- 約8分で昼と夜が一周する。右下の「よる／ひる」ボタン（タッチ画面は「☰」の中）かNキーで、すぐ切り替えられる。時刻の計算は `src/daytime.js`、空と光の色は `src/camera.js`、夜に光る物は `src/props/night.js` にある。
- 効果音は、録音したファイルを使わず `src/audio.js` がその場で作る。どの出来事で何を鳴らすかは `src/sounds.js` にあり、`SOUNDS` に1行足して `emit(名前, { at: 場所, strength: 強さ })` を呼ぶと増やせる。右下の「消音」ボタン（タッチ画面は「☰」の中）かMキーで消せる。
- 音の確認は、鳴らした音の名前の記録 `game.audio.log` を読む（`npm run test:browser -- sound`）。聞いた感じは、人が聞いて確かめる。
- 描画が追いつかない機器では、`src/quality.js` が画質を自動で下げる。
- 町の住人の動きは `src/villagers.js`、見た目は `src/villager-view.js` にある。
- 1か所にとどまる住人は、エリアの `area.js` の `residents` に置く（ひな型に例がある）。持ち場の物の形は `src/props/residents.js`、専用のせりふは `src/voices.js` にある。住人の依頼は `missions` に `from` を付けて書き、よそのエリアを回るものは `quests` に書く。

## エリアの作り方

世界は、草原を中心に、東西南北へエリアを1つずつつないだ形をしている。
エリアは `src/areas/<名前>/` だけで完結し、ほかのエリアのファイルは読み込まない。

1. `src/areas/_template/` を写し、フォルダー名と `id` をそろえる。`side` に草原から見た方角を書く。
2. `area.js` に道、散歩道、置物、依頼を、`view.js` に見た目を書く。座標はエリアの中心が原点で、-Zが北。
3. `npm run build -- <名前>` で、登録前のまま試せる `dist/<名前>.html` ができる。`dist/<名前>.html#area=<名前>` と開くと、そのエリアから始まる。
4. `e2e.mjs` に、遊びを最後まで行う確認を書く。`PAGE=<名前> npm run test:browser -- <名前>` で、PCとスマートフォンの画面で実行される。
5. `src/areas/index.js` に1行足すと、ゲームに入る。`npm test` の共通の決まりも、自動でそのエリアを調べる。

知っておくこと:

- 通路とつながる分かれ目 `entry` は `outward(side, -21)` に置く。草原の出口と線がそろい、通路がまっすぐになる。
- `plants` には `hedge()` と `passageHedge(side)` を必ず入れる。外すと、囲いの外へ出られる。
- `solids` に書いた物だけにぶつかる。`landmarks` は地図と、物を散らすときによける場所に使う。
- 車で壊れる小物は、`landmarks` に `id` と `breaks` を書いて `solidsOf` で `solids` にし、`view.js` で `breakable(scene, mark.id, mesh, { lights })` に形と灯りを渡す。新しい `kind` は、`src/breaking.js` の `PROP_STYLES` に壊れ方を、`src/props/prop-break.js` の `BURSTS` に飛ぶ粒を足す。
- `build` が返した物は、キャラクターを隠すと半透明になり、遠くから見るときの簡略な形にも使われる。
- 地面は `props/ground.js` の `flat` で敷く。まとめて1回で描かれる。
- 集めて回る以外の遊びは、依頼の段階に `play` を書いて足す（約束は `src/missions.js` の `MissionBoard`）。目的地に置く物の形は、エリアに `markers: { 種類: () => 物 }` を持たせ、段階か場所の `kind` で選ぶ。
- `night: true` を付けた依頼は、暗くなると先に案内され、ひと晩に1度だけ遊べる。
- `doorstep` は、よそのエリアから届く荷物の受け取り場所。`errand` に届け先のエリアの `id`、品物、開始地点を書くと、エリアをまたぐ配達が依頼の最後に加わる。届け先が無い世界では、草原へ届ける。
- 地図に海などを塗るには、エリアに `paintMap(c, disc)` を持たせる。
- 夜の色は共有の光が変えるので、素材はそのままでよい。夜の飾りは、`build` で `scene.userData.night = (amount) => {...}` を入れると、夜の深さ（0〜1）が毎コマ渡る。窓や明かりは光源を足さず、`props/night.js` の `litPane` と `glowDisc` を使う。自分で光る `MeshBasicMaterial` は `userData.glow = true` にする（しないと夜は周りと同じだけ暗くなる）。`ShaderMaterial` や `SpriteMaterial` など、ほかの光に反応しない素材は暗くならない。
- 試験や画面写真で時刻を決めるには、`game.clock.set(秒)` を呼ぶ（`NIGHT_TIME` などは `src/daytime.js`）。夜の深さは `game.night` で分かる。
- 描く量と容量の上限は `e2e/budget.mjs` が調べる（`npm run test:browser -- budget-<名前>`）。
- 共通ファイルに足りないものがあれば、エリアの側で直さず、別の変更として扱う。

ブラウザは、別の作業場所で実行中の分も合わせて、同時に2つまでしか開かない。空くまで待つ。CPUの多いマシンでは、環境変数 `E2E_SLOTS` で数を増やせる。

遊びの確認では、キャラや車の位置を書き換えず、`e2e/pilot.mjs` の操縦役にキーだけで動かさせる。書き換えると、ふさがれた場所や足りない制限時間を見逃す。

## 共有用のファイルの大きさ

`dist/index.packed.html` は、1ファイル1MiBまでの共有先に置くための版で、上限を850KiBと決めている（`e2e/budget.mjs`）。
ビルドすると、何がどれだけ占めるかを表示する。新しいモデルも、読み込むだけで同じように詰められる。

モデルを文字に変えてからプログラムと圧縮するのをやめ、種類ごとに並べてから1回だけ圧縮するようにして、約141KiB減らした（`pack.mjs`）。モデルは1バイトも変えていない。

| 区分 | 変更前（b585754） | 変更後 |
| --- | ---: | ---: |
| プログラム | 304 KiB | 304 KiB |
| モデルの形 | 233 KiB | 185 KiB |
| モデルの絵 | 104 KiB | 104 KiB |
| モデルの説明（名前や骨組み） | 33 KiB | 13 KiB |
| モデルの動き | 13 KiB | 10 KiB |
| 画面のHTMLと、混ぜて圧縮することで増える分 | 131 KiB | 61 KiB |
| 合計 | 818 KiB | 677 KiB |

各区分は、それだけを圧縮したときの大きさ。変更前と変更後は、13体のモデルが同じ版で比べた。

## 主なファイル

描画に依存しない計算は、画面なしでテストできるよう描画と分けている。

| 役割 | 計算 | 描画・画面 |
| --- | --- | --- |
| 全体の進行 | - | `main.js` |
| 操作 | - | `controls.js`（キーとマウス）、`touch.js` |
| カメラと画質 | `quality.js` | `camera.js`、`style.js` |
| 昼と夜 | `daytime.js` | `camera.js`、`props/night.js` |
| キャラクター | `movement.js`、`party.js` | `cast.js`、`character.js`、`follow.js`、`hats.js` |
| 車 | `vehicle.js`、`traffic.js` | `car.js` |
| 住人 | `villagers.js` | `villager-view.js` |
| 世界のつながり | `world.js` | `area-view.js` |
| エリアの内容 | `areas/<名前>/area.js` | `areas/<名前>/view.js` |
| 道と物の置き方 | `layout.js`、`scenery.js` | `props/`（共通の形）、`minimap.js`、`markers.js` |
| ミッションとお店 | `missions.js`、`shop.js` | `hud.js`、`shop-panel.js` |

## 丸いおうち

- 草原の丸いおうちは、扉の前で E（スマートフォンは「おうちに入る」）を押すと入れる。部屋を歩き回り、扉の近くで同じ操作をすると外へ出る。
- 仲間を呼んでいるときは全員で入り、そうでなければ操作中のキャラだけが入る。壁と家具は通り抜けない。
- カメラは部屋の外へ出ない。壁を背にすると、見下ろす角度になって距離を保つ。
- 部屋の中では町の車と依頼の時間が止まる。依頼の途中は入れず、理由が出る。
- 部屋の明るさは昼も夜も同じで、窓の外の色だけが変わる。
- 部屋は `src/indoors.js`、`src/room.js`、`src/props/room.js` で作る。共有用のファイルは850KiB以下に保つ。
