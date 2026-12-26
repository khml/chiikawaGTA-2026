# くさはらグランプリ Android版

アプリに同梱したレースをWebViewで開く。町の配布物とは別に管理し、外部の配布サーバーを使わない。

## 試作版を作る

JDK 17、Android SDKのAPI 36・Build Tools 36.0.0、Node.js 24.16.0、npm 11.13.0で確認。SDKの場所は ANDROID_HOME で指定する。Gradle 9.1.0 と Android Gradle Plugin 9.0.1 はプロジェクトが指定する。初回の依存物取得には通信が必要。

リポジトリのルートから次を実行する。依存物を用意済みなら npm ci を省略できる。

```sh
(cd prototype && npm ci)
cd android
./gradlew clean :app:assembleDebug :app:testDebugUnitTest
node --test assets.test.mjs
node assets.mjs ../prototype/dist/race-site app/build/outputs/apk/debug/app-debug.apk
"$ANDROID_HOME/build-tools/36.0.0/aapt" dump permissions app/build/outputs/apk/debug/app-debug.apk
```

試作版のIDは jp.kusahara.gp.debug。Android 8.0以上で、WebGL 2とゲーム本体のJavaScriptが動くWebViewを使う。実機での対応範囲は[目標3.1](../docs/product/product-3.1.md)の手順で確認する。

## 同梱内容を確認する

毎回 prototype/build.mjs が作り直す dist/race-site だけを取り込む。HTMLは通常用の index.html と測定用の bench.html の2つ。両方が同じJavaScriptと4モデルを相対パスで読む。上記検査は unzip を使って、APKの assets 以下にこれら7ファイルだけがあり、内容が一致することも確認する。

WebViewは同梱先のHTTPSオリジンに限定し、任意のファイル、外部URL、別のページへの移動を許可しない。マニフェストに android.permission.INTERNET がないことを確認する。
