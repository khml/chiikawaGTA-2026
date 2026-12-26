# ちいかわタウン Android試作版

[目標3.2](../docs/product/product-3.2.md)の0157と0158で使う、本人の端末向けの試作APK。
初めて開くときに、機内モードでも町が見えて遊べるかを確かめる。

## 手元で試す

1. Android端末にAPKをダウンロードし、インストールする。完了したら「開く」を押さずに閉じる。すでに同じ試作が入っている場合は、記録を守るため削除せず、初回の検査ができないことを伝える。
2. **最初に開く前に機内モードにし、Wi-Fiもオフにする。** 家と木のアイコン「ちいかわタウン（試作）」をタップする。測定画面が出ずに、町の景色と操作ボタンが出るか見る。
3. 左のスティックで歩きながら、もう1本の指で画面中央を横になぞる。視点が回り、指を離すと止まるか確かめる。
4. 停まっている車の横で「車に乗る」を押す。「アクセル」と左のスティックで進んで曲がる。「ブレーキ」を押し、停止したら離して「降りる」を押す。
5. 最初の操作後に効果音と町の曲が聞こえるか確かめる。右上の「☰」から「音を消す」「音を鳴らす」を試す。
6. ホームに戻り、アイコンを長押しして「試作情報」を開く。機種、Android、WebView、町の版、前回の描画を控える。続いて「自動で起動」を選び、町が見えるか試す。もう一度「試作情報」を開くと、自動で選ばれた描画方式を確認できる。

「試作情報」が出ない場合は分かる範囲でよい。画面が青一色になる、読み込みが止まる、音が聞こえないなどの場合は、最後に見えた画面や文言も伝える。試遊後は通信設定を元に戻せる。

| 返す内容 | 記入欄 |
| --- | --- |
| 機種、Android、WebView、町の版 |  |
| 初回の機内モード起動、町の景色 |  |
| 歩行と視点の同時操作、離したときの停止 |  |
| 乗車、加速、旋回、停止、降車 |  |
| 効果音、曲、消音と解除 |  |
| 通常起動と自動起動の描画方式、違い |  |

ブラウザの記録はそのまま残る。試作用の記録は別の保存領域に置く。
この試作版はセーブ移行や写真の書き出し、更新後の引き継ぎを確認する前の段階なので、試遊用の記録だけを使う。

## APKを作る

Linuxで確認した環境はNode.js 24.16.0とnpm、JDK 17、Android SDK Platform 36、Build Tools 36.0.0、Python 3。
`JAVA_HOME` と `ANDROID_HOME` を各インストール先に設定し、`java` と `npm` をPATHから使えるようにする。
初回の開発環境の準備にはネット接続が必要。リポジトリのルートから以下を実行する。

```sh
(cd prototype && npm ci)
cd android-town
./gradlew :app:assembleDebug :app:testDebugUnitTest :app:lintDebug
python3 verify_apk.py
```

- 成果物は `android-town/app/build/outputs/apk/debug/app-debug.apk`。アプリIDは `net.chiikawagta.town.preview`。Android 8.0（API 26）以上とWebGL 2が必要。動作の判定は使用する端末のWebViewで行う。
- Gradle Wrapper 9.1.0、Android Gradle Plugin 9.0.1の組み込みKotlin、AndroidX WebKit 1.18.0を使う。試作はビルド環境のデバッグ署名を使い、継続利用版の生成は無効にしている。
- `buildTown` が `prototype/` で `npm run build -- --android-town` を呼び、通常の `dist/site/` と同じ町を専用の `dist/android-town/site/` に作る。`stageDebugTown` はそこから `town/` に同期する。ブラウザ版とレース版の出力は書き換えない。
- `verify_apk.py` は同じビルドの配布元を使用する。署名の有効性、ID、起動画面、要求権限と全20ファイルの名前・内容を調べ、APKのSHA-256を表示する。署名者の本人確認や端末での動作は別途確認する。

## 読み込みの検査

起動先は `https://appassets.androidplatform.net/assets/town/index.html`。WebViewAssetLoaderがAPKの中から応答する。通常は `#renderer=webgl` を付け、自動選択では外す。URLを外部から受け取らず、通信権限とJavaScriptから端末を操作するブリッジは持たない。

- 空の生成先と2回目の両方で検査する。旧版が残る条件は、1回目の後に `app/build/generated/assets/stageDebugTown/town/assets/town-0000000000.js` を試験用に追加し、再ビルドと照合で取り除かれることを確かめる。
- 限定読み込みの単体試験は `TownUrlTest`。生成した全ファイルをWebViewの許可規則と照合するのは `TownSiteTest`。試験用の仮想端末では機内モードで外部URLのリンクを押しても町に留まること、レースのパスへの取得が403になることを確認する。
- 欠落時の確認には試験用WebViewのデバッグ機能で、起動時のGLB取得先を存在しない `assets/absent-0000000000.glb` に一時的に差し替える。404、読めなかったファイル名、「もう一度開く」の表示を確認し、差し替えを解除する。配布するAPKには手を加えない。
- Android 15の仮想端末でWebView 124を使った試験では、エミュレーターの `-gpu swiftshader` で地図とボタンだけが表示された。同じAPKで `-gpu swangle` にすると3Dの町が表示された。仮想端末の結果は本人の端末での合否や速度判定に使わない。
