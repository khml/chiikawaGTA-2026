# ちいかわタウン（試作）

4体を操作して町を歩き、車を運転し、ミッションをこなす、Three.jsの試作。

- 遊ぶ: `dist/index.html` をブラウザで開く（サーバー不要。モデルもThree.jsも埋め込み済み）
- 操作: PCはキーボードとマウス。スマートフォンとタブレットは、画面に触れると出る左のスティックと右のボタン（`src/touch.js`）
- 作り直す: `npm install && npm run build`
- テスト: `npm test`（計算）、`npm run test:browser`（ブラウザでの操作。`e2e/` にあり、画面写真を `test-results/` に残す）

モデルは `../assets/models/*.glb` を使う。モデルを作り直したら、もう一度ビルドする。

## ミッションと町の車

- 黄色い光に入ると依頼が始まり、ピンクの光が目的地になる。依頼の内容は `src/missions.js` の `MISSIONS` で変えられる。
- 町を走る車の動きは `src/traffic.js`、道や散歩道の形は `src/layout.js`、置物の場所は `src/scenery.js`、その見た目は `src/town.js`、塗りと輪郭線は `src/style.js` にある。
- お店の品と値段は `src/shop.js` の `ITEMS`、帽子の形は `src/hats.js` にある。お金と買った物はブラウザ（localStorage）に保存される。
- 仲間はふだん自由行動で、Fキーか地図の下のボタンで呼ぶと、ついて来て車にも一緒に乗る。並び方と自由行動は `src/party.js`、性格は `src/cast.js` の `CAST` の `mood` にある。
- 描画が追いつかない機器では、`src/quality.js` が画質を自動で下げる。
- 町の住人の動きは `src/villagers.js`、見た目とせりふは `src/villager-view.js` にある。

## 主なファイル

描画に依存しない計算は、画面なしでテストできるよう描画と分けている。

| 役割 | 計算 | 描画・画面 |
| --- | --- | --- |
| 全体の進行 | - | `main.js` |
| 操作 | - | `controls.js`（キーとマウス）、`touch.js` |
| カメラと画質 | `quality.js` | `camera.js`、`style.js` |
| キャラクター | `movement.js`、`party.js` | `cast.js`、`character.js`、`follow.js`、`hats.js` |
| 車 | `vehicle.js`、`traffic.js` | `car.js` |
| 住人 | `villagers.js` | `villager-view.js` |
| エリアの内容 | `areas/<名前>/area.js` | `areas/<名前>/view.js` |
| 道と物の置き方 | `layout.js`、`scenery.js` | `props/`（共通の形）、`minimap.js`、`markers.js` |
| ミッションとお店 | `missions.js`、`shop.js` | `hud.js`、`shop-panel.js` |
